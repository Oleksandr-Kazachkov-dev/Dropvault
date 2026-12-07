import { createHmac, timingSafeEqual } from 'node:crypto';

/** How old (or early) a signature may be before it counts as a replay. */
const TOLERANCE_SECONDS = 300;

/**
 * Checks a `t=<unix seconds>,v1=<hex>` header, where v1 is
 * HMAC-SHA256(secret, "<t>.<raw body>").
 */
export function verifySignature(
  rawBody: Buffer,
  header: string | undefined,
  secret: string,
  nowSeconds: number,
): boolean {
  const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header ?? '');
  if (!match) return false;
  const [, timestamp, signature] = match;
  if (Math.abs(nowSeconds - Number(timestamp)) > TOLERANCE_SECONDS) {
    return false;
  }

  const expected = createHmac('sha256', secret)
    .update(`${timestamp}.`)
    .update(rawBody)
    .digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'hex'));
}
