import assert from 'node:assert/strict';
import test from 'node:test';
import { accountWidget } from '../account/turnstile.mjs';

test('a pending script renders the selected tab through the Cloudflare onload callback', async t => {
  const scripts = [], actions = [], removed = [];
  t.mock.method(globalThis, 'setTimeout', () => 1);
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  globalThis.window = { turnstile: {
    render(_container, options) { actions.push(options.action); return options.action; },
    remove(id) { removed.push(id); },
  }};
  globalThis.document = {
    createElement() { return { remove() {} }; },
    head: { append(script) { scripts.push(script); } },
  };

  const help = {}, retry = {};
  const widget = accountWidget({clientWidth: 345, dataset: {sitekey: 'fixture'}}, help, retry);
  const signIn = widget.show('account_signin');
  const signUp = widget.show('account_register');
  assert.equal(scripts.length, 1);
  assert.match(help.textContent, /Loading/);
  const url = new URL(scripts[0].src);
  assert.equal(url.searchParams.get('render'), 'explicit');
  window[url.searchParams.get('onload')]();
  await Promise.all([signIn, signUp]);
  assert.deepEqual(actions, ['account_register']);
  assert.equal(help.textContent, '');
  await widget.show('account_signin');
  assert.deepEqual(actions, ['account_register', 'account_signin']);
  assert.deepEqual(removed, ['account_register']);
});

test('a stalled loader offers a retry that uses a fresh script', async t => {
  let timerCallback;
  t.mock.method(globalThis, 'setTimeout', callback => { timerCallback = callback; return 1; });
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  let removals = 0, renders = 0;
  const scripts = [];
  globalThis.window = {};
  globalThis.document = {
    createElement() { return { remove() { removals++; } }; },
    head: { append(script) { scripts.push(script); } },
  };
  const help = {}, retry = {};
  const widget = accountWidget({clientWidth: 345, dataset: {sitekey: 'fixture'}}, help, retry);
  const first = widget.show('account_signin');
  timerCallback();
  await first;
  assert.match(help.textContent, /could not load/);
  assert.equal(retry.hidden, false);
  assert.equal(widget.token(), '');
  retry.onclick();
  assert.equal(removals, 1);
  assert.equal(scripts.length, 2);
  window.turnstile = { render() { renders++; return 'widget'; } };
  window[new URL(scripts[1].src).searchParams.get('onload')]();
  await Promise.resolve();
  assert.equal(renders, 1);
  assert.equal(retry.hidden, true);
  assert.equal(help.textContent, '');
});
