const assert = require('node:assert/strict');
const { test } = require('node:test');
const logger = require('firebase-functions/logger');
const { createContactHandler } = require('../contact');
const { createRateLimiter } = require('../rate-limit');

const enquiry = { name: 'Example & Co', email: 'hello@example.org', message: ' A <question>\nThanks! ' };

function setup(t, reserve = createRateLimiter()) {
  const previous = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = 'mock-key';
  t.after(() => {
    if (previous === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previous;
  });
  const send = t.mock.method(globalThis, 'fetch', async () => new Response('{}'));
  const log = t.mock.method(logger, 'error', () => {});
  const handler = createContactHandler(reserve);

  async function submit(body = enquiry, options = {}) {
    const response = {
      headers: {},
      set(name, value) { this.headers[name] = value; },
      status(code) { this.code = code; return this; },
      json(data) { this.data = data; }
    };
    await handler({
      method: 'POST',
      ip: '192.0.2.1',
      is: type => type === 'application/json',
      body,
      rawBody: Buffer.from(JSON.stringify(body)),
      ...options
    }, response);
    return response;
  }
  return { submit, send, log };
}

test('invalid requests are rejected before reserving or sending', async t => {
  const reserve = t.mock.fn();
  const { submit, send } = setup(t, reserve);
  const get = await submit(enquiry, { method: 'GET' });
  assert.equal(get.code, 405);
  assert.equal(get.headers.Allow, 'POST');
  assert.equal((await submit(enquiry, { is: () => false })).code, 415);
  assert.equal((await submit(enquiry, { rawBody: undefined })).code, 400);
  assert.equal((await submit(enquiry, { rawBody: Buffer.alloc(12 * 1024 + 1) })).code, 413);
  for (const body of [
    null, [], {}, { ...enquiry, name: ' ' }, { ...enquiry, name: 'one\ntwo' },
    { ...enquiry, name: 'a'.repeat(120) + ' ' }, { ...enquiry, email: 'invalid' },
    { ...enquiry, email: 'a'.repeat(250) + '@b.co' }, { ...enquiry, message: 123 },
    { ...enquiry, message: 'a'.repeat(1501) }, { ...enquiry, website: 'autofilled' }
  ]) assert.equal((await submit(body)).code, 400);
  assert.equal(reserve.mock.callCount(), 0);
  assert.equal(send.mock.callCount(), 0);
});

test('uses server-owned subject and recipient, escapes HTML and hashes client identity', async t => {
  const reserve = t.mock.fn(() => 0);
  const { submit, send } = setup(t, reserve);
  const res = await submit({ ...enquiry, website: '', subject: 'ignored', to: 'ignored@example.org' });
  assert.equal(res.code, 200);
  assert.equal(res.headers['Cache-Control'], 'no-store');
  assert.deepEqual(res.data, { ok: true });
  assert.match(reserve.mock.calls[0].arguments[0], /^[a-f0-9]{64}$/);
  const [url, request] = send.mock.calls[0].arguments;
  assert.equal(url, 'https://api.resend.com/emails');
  assert.equal(request.headers.Authorization, 'Bearer mock-key');
  const payload = JSON.parse(request.body);
  assert.deepEqual(payload.to, ['jtell1997@gmail.com']);
  assert.equal(payload.subject, 'Portfolio contact: Portfolio enquiry');
  assert.match(payload.html, /Example &amp; Co/);
  assert.match(payload.html, /A &lt;question&gt;<br>Thanks!/);
  assert.doesNotMatch(payload.text, /ignored/);
});

test('reserves before concurrent sends and returns a retry delay', async t => {
  let now = 0;
  const { submit, send } = setup(t, createRateLimiter(null, () => now));
  const results = await Promise.all(Array.from({ length: 4 }, () => submit()));
  assert.deepEqual(results.map(res => res.code), [200, 200, 200, 429]);
  assert.equal(results[3].headers['Retry-After'], '900');
  assert.equal(send.mock.callCount(), 3);
  assert.equal((await submit(enquiry, { ip: '192.0.2.2' })).code, 200);
  now += 900_000;
  assert.equal((await submit()).code, 200);
});

test('rolling hourly and daily limits apply across clients and expire', () => {
  const hour = 3_600_000;
  let now = 0;
  const reserve = createRateLimiter(null, () => now);
  for (let batch = 0; batch < 3; batch++) {
    for (let i = 0; i < 10; i++) assert.equal(reserve(String(i)), 0);
    assert.equal(reserve('another'), batch === 2 ? 22 * 3600 : 3600);
    now += hour;
  }
  assert.equal(reserve('another'), 21 * 3600);
  now = 24 * hour;
  assert.equal(reserve('another'), 0);
});

test('the optional shared store coordinates instances and only writes accepted attempts', async () => {
  let saved, writes = 0;
  const db = {
    doc: path => path,
    runTransaction: operation => operation({
      get: async ref => {
        assert.equal(ref, 'portfolioPrivate/contactLimits');
        return { data: () => saved };
      },
      set: (ref, data) => { saved = data; writes++; }
    })
  };
  const first = createRateLimiter(db, () => 1000);
  const second = createRateLimiter(db, () => 1000);
  assert.equal(await first('client'), 0);
  assert.equal(await second('client'), 0);
  assert.equal(await first('client'), 0);
  assert.equal(await second('client'), 900);
  assert.equal(writes, 3);
  assert.deepEqual(Object.keys(saved.attempts[0]), ['client', 'at']);
});

test('store failures prevent delivery and keep exception details private', async t => {
  const { submit, send, log } = setup(t, async () => { throw new Error('private'); });
  const res = await submit();
  assert.equal(res.code, 503);
  assert.equal(send.mock.callCount(), 0);
  assert.doesNotMatch(JSON.stringify([res.data, log.mock.calls[0].arguments]), /private/);
});

test('provider errors and timeouts do not expose provider responses', async t => {
  const { submit, send, log } = setup(t);
  send.mock.mockImplementationOnce(async () => new Response('private', { status: 403 }));
  assert.equal((await submit()).code, 502);
  assert.deepEqual(log.mock.calls[0].arguments, ['Resend request failed.', { status: 403 }]);
  send.mock.mockImplementationOnce(async () => { throw new Error('private'); });
  assert.equal((await submit()).code, 503);
  assert.doesNotMatch(JSON.stringify(log.mock.calls[1].arguments), /private/);
});
