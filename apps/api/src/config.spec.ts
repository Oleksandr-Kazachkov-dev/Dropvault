describe('config', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // An empty HMAC key would let anyone sign a "payment succeeded" webhook.
  it('treats an empty WEBHOOK_SECRET as unset, never as an empty key', async () => {
    vi.stubEnv('WEBHOOK_SECRET', '');
    vi.resetModules();

    const { config } = await import('./config.js');

    expect(config.webhookSecret).toBe('dev-webhook-secret');
  });
});
