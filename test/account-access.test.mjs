import assert from "node:assert/strict";
import test from "node:test";
import { handleRequest } from "../worker/index.mjs";
import { firebaseConfig } from "../account/config.mjs";
import { isAccountAccessPath } from "../lib/account-access.mjs";

const origin = "https://broadwaypixels.com";
const env = {SUPPORT_TURNSTILE_SECRET: "fixture"};
for (const [route, action] of [
  ["/v1/accounts:signInWithPassword", "account_signin"],
  ["/v1/accounts:signUp", "account_register"],
]) {
  test(action + " verifies the Cloudflare result before forwarding the original SDK operation", async t => {
    const send = (token, requestOrigin = origin, bindings = env) => handleRequest(new Request(origin + route + "?key=other", {
      method: "POST",
      headers: {Origin: requestOrigin, Cookie: token ? "bp_" + action + "=" + token : ""},
      body: "{}",
    }), bindings);
    let verdict = {success: true, hostname: "broadwaypixels.com", action};
    const provider = t.mock.method(globalThis, "fetch", async (url, init) => {
      assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
      assert.equal(init.body.get("response"), "sample-token");
      return Response.json(verdict);
    });
    assert.equal((await send("")).status, 403);
    assert.equal((await send("sample-token", "https://other.example")).status, 403);
    assert.equal((await send("sample-token", origin, {})).status, 503);
    assert.equal(provider.mock.callCount(), 0);
    const allowed = await send("sample-token");
    assert.equal(allowed.status, 307);
    assert.equal(allowed.headers.get("Location"), "https://identitytoolkit.googleapis.com" + route + "?key=" + firebaseConfig.apiKey);
    assert.match(allowed.headers.get("Cache-Control"), /no-store/);
    for (const invalid of [
      {...verdict, action: "support_request"},
      {...verdict, action: action === "account_signin" ? "account_register" : "account_signin"},
      {...verdict, hostname: "www.broadwaypixels.com"},
      {success: false, "error-codes": ["timeout-or-duplicate"]},
    ]) {
      verdict = invalid;
      const denied = await send("sample-token");
      assert.equal(denied.status, 403);
      assert.equal(denied.headers.get("Location"), null);
    }
  });
}
test("reset, refresh and signed-in account changes are outside the guest gateway", () => {
  for (const path of ["/v1/accounts:sendOobCode", "/v1/accounts:update", "/v1/accounts:delete", "/v1/token", "/api/account/tickets"]) {
    assert.equal(isAccountAccessPath(path), false, path);
  }
});
