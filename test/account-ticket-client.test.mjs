import assert from 'node:assert/strict';
import test from 'node:test';
import {ticketRequest} from '../account/ticket-client.mjs';

test('fetches ticket pages with the signed-in identity and no browser cache', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => Response.json({tickets: [], nextCursor: null}));
  const controller = new AbortController();
  assert.deepEqual(await ticketRequest({getIdToken: async () => 'test-token'}, '?cursor=page2', {
    signal: controller.signal,
  }), {tickets: [], nextCursor: null});
  const [url, options] = fetch.mock.calls[0].arguments;
  assert.equal(url, '/api/account/tickets?cursor=page2');
  assert.equal(options.headers.Authorization, 'Bearer test-token');
  assert.equal(options.cache, 'no-store');
  assert.equal(options.redirect, 'error');
  assert.equal(options.signal, controller.signal);
});

test('sends a reply retry using the same request ID', async t => {
  const user = {getIdToken: async () => 'test-token'};
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (path, options) => {
    requests.push(options);
    return requests.length === 1 ? new Response(null, {status: 503}) : Response.json({ok: true});
  });
  const body = {message: 'My reply', requestId: crypto.randomUUID()};
  const submit = () => ticketRequest(user, '/B0000000042/reply', {body});
  await assert.rejects(submit, /try again/);
  assert.deepEqual(await submit(), {ok: true});
  assert.equal(requests[1].method, 'POST');
  assert.equal(requests[1].headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(requests[0].body), body);
  assert.equal(requests[0].body, requests[1].body);
});

test('explains a verification requirement without rendering untrusted response text', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('server detail', {status: 403}));
  await assert.rejects(ticketRequest({getIdToken: async () => 'test-token'}, ''), /Verify your email address/);
});
