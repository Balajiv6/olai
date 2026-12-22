import request from 'supertest';

/** Load a fresh copy of the app with specific env flags (routes read them at import time). */
function loadApp(env: Record<string, string | undefined>) {
  const saved: Record<string, string | undefined> = {};
  for (const k of Object.keys(env)) {
    saved[k] = process.env[k];
    if (env[k] === undefined) delete process.env[k];
    else process.env[k] = env[k];
  }
  let app: any;
  jest.isolateModules(() => {
    app = require('../app').default;
  });
  for (const k of Object.keys(env)) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  return app;
}

describe('test-only reset-lockout endpoint exposure', () => {
  it('does not exist unless ENABLE_TEST_ENDPOINTS=1', async () => {
    const app = loadApp({ ENABLE_TEST_ENDPOINTS: undefined, NODE_ENV: 'development' });
    const res = await request(app).post('/api/auth/test/reset-lockout').send({});
    expect(res.status).toBe(404);
    expect(res.body.error).toBeUndefined(); // generic Express 404, not the endpoint's own response
  });

  it('does not exist for any other flag value', async () => {
    const app = loadApp({ ENABLE_TEST_ENDPOINTS: 'true', NODE_ENV: 'development' });
    const res = await request(app).post('/api/auth/test/reset-lockout').send({});
    expect(res.status).toBe(404);
    expect(res.body.error).toBeUndefined();
  });

  it('never exists in production, even with the flag', async () => {
    const app = loadApp({ ENABLE_TEST_ENDPOINTS: '1', NODE_ENV: 'production', SESSION_SECRET: 'a-production-secret-123456' });
    const res = await request(app).post('/api/auth/test/reset-lockout').send({});
    expect(res.status).toBe(404);
    expect(res.body.error).toBeUndefined();
  });

  it('exists when explicitly enabled outside production', async () => {
    const app = loadApp({ ENABLE_TEST_ENDPOINTS: '1', NODE_ENV: 'test' });
    const res = await request(app).post('/api/auth/test/reset-lockout').send({});
    // Reaches the real handler (no auth file in this temp data dir state, or success if one exists)
    expect([200, 404]).toContain(res.status);
    expect(res.body.error === undefined || res.body.error === 'No auth data found.').toBe(true);
    expect(res.body.success === true || res.body.error === 'No auth data found.').toBe(true);
  });
});
