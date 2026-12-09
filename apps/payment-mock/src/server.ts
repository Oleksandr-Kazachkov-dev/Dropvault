/**
 * A pretend payment provider. The store asks it for a session, the player pays
 * on its page, and it tells the store through a signed webhook. The redirect
 * back to the store carries no result on purpose.
 */
import { randomUUID } from 'node:crypto';
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { signatureHeader } from './sign.js';

const port = Number(process.env.PORT ?? 4100);
const publicUrl = process.env.PUBLIC_URL ?? `http://localhost:${port}`;
const webhookUrl =
  process.env.WEBHOOK_URL ?? 'http://localhost:4000/api/webhooks/payment';
// Same rule as the store: an empty value falls back, it is not an empty key.
const secret = process.env.WEBHOOK_SECRET || 'dev-webhook-secret';

// Like a real provider: back off, then keep trying for about ten minutes, so a
// store that is restarting does not lose a payment. Each try is signed afresh.
const RETRY_DELAYS_MS = [
  500,
  1000,
  2000,
  4000,
  8000,
  16_000,
  30_000,
  ...Array<number>(9).fill(60_000),
];

interface Session {
  orderId: string;
  amountCents: number;
  description: string;
  returnUrl: string;
  status: 'open' | 'failed' | 'succeeded';
}

interface PaymentEvent {
  id: string;
  type: 'payment.succeeded' | 'payment.failed';
  created: number;
  data: { sessionId: string; orderId: string; amountCents: number };
}

// In memory: restarting the mock forgets its sessions.
const sessions = new Map<string, Session>();

const unixSeconds = () => Math.floor(Date.now() / 1000);

/** Retries with the same event id until the store answers 2xx. */
async function deliver(event: PaymentEvent): Promise<boolean> {
  const body = JSON.stringify(event);
  for (let attempt = 1; ; attempt++) {
    const label = `${event.type} ${event.id} attempt ${attempt}`;
    try {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-mock-signature': signatureHeader(body, secret, unixSeconds()),
        },
        body,
        signal: AbortSignal.timeout(5000),
      });
      console.log(`${label}: ${response.status} ${await response.text()}`);
      if (response.ok) return true;
    } catch (error) {
      console.log(`${label}: ${(error as Error).message}`);
    }

    const delay = RETRY_DELAYS_MS[attempt - 1];
    if (delay === undefined) {
      console.log(`${event.type} ${event.id}: giving up`);
      return false;
    }
    await sleep(delay);
  }
}

async function readBody(request: IncomingMessage): Promise<string> {
  let body = '';
  for await (const chunk of request) {
    body += String(chunk);
    if (body.length > 10_000) throw new Error('Body too large');
  }
  return body;
}

function send(
  response: ServerResponse,
  status: number,
  body: unknown,
  type = 'application/json',
): void {
  response.writeHead(status, { 'content-type': `${type}; charset=utf-8` });
  response.end(typeof body === 'string' ? body : JSON.stringify(body));
}

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function page(id: string, session: Session): string {
  const amount = `$${(session.amountCents / 100).toFixed(2)}`;
  const action =
    session.status === 'succeeded'
      ? `<p><strong>Already paid.</strong></p>
         <p><a href="${escapeHtml(session.returnUrl)}">Back to the store</a></p>`
      : `<form method="post" action="/pay/${id}/complete">
           <label><input type="checkbox" name="duplicate"> Deliver the webhook twice</label>
           <button class="ok" name="outcome" value="succeeded">Pay (succeed)</button>
           <button name="outcome" value="failed">Fail payment</button>
         </form>`;
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>MockPay checkout</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #f4f4f5; color: #18181b; }
    main { max-width: 24rem; margin: 3rem auto; background: #fff; padding: 2rem; border-radius: 12px; }
    label, button { display: block; width: 100%; margin-top: 1rem; }
    button { padding: .75rem; border: 1px solid #d4d4d8; border-radius: 8px; background: #fff; font-size: 1rem; cursor: pointer; }
    button.ok { background: #166534; border-color: #166534; color: #fff; }
  </style>
</head>
<body>
  <main>
    <h1>MockPay</h1>
    <p>${escapeHtml(session.description)}</p>
    <p><strong>${amount}</strong></p>
    ${action}
  </main>
</body>
</html>`;
}

function parseSession(body: string): Session | null {
  const { orderId, amountCents, description, returnUrl } = JSON.parse(
    body,
  ) as Partial<Record<keyof Session, unknown>>;
  if (
    typeof orderId !== 'string' ||
    typeof amountCents !== 'number' ||
    !Number.isInteger(amountCents) ||
    amountCents <= 0 ||
    typeof description !== 'string' ||
    typeof returnUrl !== 'string' ||
    !/^https?:\/\//.test(returnUrl)
  ) {
    return null;
  }
  return { orderId, amountCents, description, returnUrl, status: 'open' };
}

async function handle(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const { pathname } = new URL(request.url ?? '/', publicUrl);
  const route = `${request.method} ${pathname}`;

  if (route === 'GET /health') return send(response, 200, { ok: true });

  if (route === 'POST /sessions') {
    const session = parseSession(await readBody(request));
    if (!session) return send(response, 400, { error: 'Invalid session' });
    const sessionId = `sess_${randomUUID()}`;
    sessions.set(sessionId, session);
    return send(response, 201, {
      sessionId,
      payUrl: `${publicUrl}/pay/${sessionId}`,
    });
  }

  const match = /^\/pay\/([\w-]+)(\/complete)?$/.exec(pathname);
  const id = match?.[1] ?? '';
  const session = sessions.get(id);
  if (!match || !session) {
    return send(response, 404, 'Unknown payment session', 'text/plain');
  }

  if (request.method === 'GET' && !match[2]) {
    return send(response, 200, page(id, session), 'text/html');
  }
  if (request.method !== 'POST' || !match[2]) {
    return send(response, 405, 'Method not allowed', 'text/plain');
  }

  const form = new URLSearchParams(await readBody(request));
  const outcome = form.get('outcome');
  if (outcome !== 'succeeded' && outcome !== 'failed') {
    return send(response, 400, 'Choose an outcome', 'text/plain');
  }

  const alreadyPaid = session.status === 'succeeded';
  if (!alreadyPaid) session.status = outcome;
  response.writeHead(303, { location: session.returnUrl }).end();
  if (alreadyPaid) return;

  const event: PaymentEvent = {
    id: `evt_${randomUUID()}`,
    type: `payment.${outcome}`,
    created: unixSeconds(),
    data: {
      sessionId: id,
      orderId: session.orderId,
      amountCents: session.amountCents,
    },
  };
  // After the redirect: the store learns the result from the webhook only.
  if ((await deliver(event)) && form.get('duplicate') === 'on') {
    await deliver(event);
  }
}

createServer((request, response) => {
  handle(request, response).catch((error: unknown) => {
    console.error(error);
    if (!response.headersSent) send(response, 400, { error: 'Bad request' });
  });
}).listen(port, '0.0.0.0', () => {
  console.log(`MockPay on ${publicUrl}, webhooks to ${webhookUrl}`);
});
