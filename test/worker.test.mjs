import assert from "node:assert/strict";
import test from "node:test";
import {
  clearDashboardSessionCookie,
  createDashboardSession,
  dashboardConfigured,
  dashboardSessionCookie,
  readDashboardSession,
  verifyDashboardCredentials,
  verifyDashboardSession,
} from "../worker/auth.mjs";
import { normalizeTrafficSource, validatePageView } from "../worker/store.mjs";
import { verifySupportChallenge } from "../lib/support-challenge.mjs";
import { handleRequest } from "../worker/index.mjs";
import supportSite from "../support-site/worker.mjs";

const env = {
  DASHBOARD_USERNAME: "broadwaypixels",
  DASHBOARD_PASSWORD: "a-strong-dashboard-password",
  DASHBOARD_SESSION_SECRET: "a-session-secret-that-is-at-least-thirty-two-characters",
};

test("Cloudflare dashboard auth signs and verifies secure sessions", async () => {
  const now = Date.parse("2026-08-29T12:00:00.000Z");
  assert.equal(dashboardConfigured(env), true);
  assert.equal(verifyDashboardCredentials({ username: env.DASHBOARD_USERNAME, password: env.DASHBOARD_PASSWORD }, env), true);
  const token = await createDashboardSession(env, now);
  assert.equal(await verifyDashboardSession(token, env, now + 1_000), true);
  assert.equal(await verifyDashboardSession(`${token}tampered`, env, now + 1_000), false);
  assert.equal(readDashboardSession(`other=value; ${dashboardSessionCookie(token)}`), token);
  assert.match(clearDashboardSessionCookie(), /Max-Age=0/);
});

test("Cloudflare analytics validation matches the existing privacy rules", () => {
  const view = {
    path: "/projects",
    sessionId: "019f7c23-20f0-7fc1-a4c4-15c60685f833",
    device: "mobile",
    source: "www.broadwaypixels.com",
  };
  assert.equal(validatePageView(view).ok, true);
  assert.equal(validatePageView(view).event.source, "internal");
  assert.equal(normalizeTrafficSource("l.instagram.com"), "l.instagram.com");
  assert.equal(validatePageView({ ...view, path: "/dashboard" }).ok, false);
});

test("deletion requests create a dedicated ticket and notification", async (t) => {
  const emails = [];
  const tickets = [];
  const requestsEnv = {
    RESEND_API_KEY: "re_test",
    SUPPORT_TURNSTILE_SECRET: "test-only",
    SUPPORT_FROM_EMAIL: "support@example.com",
    DB: {
      prepare(statement) {
        return { bind: (...parameters) => ({
          first: async () => ({ count: 1 }),
          run: async () => { if (statement.includes("INSERT INTO tickets")) tickets.push(parameters); },
        }) };
      },
    },
  };
  t.mock.method(globalThis, "fetch", async (_url, options) => {
    if (_url === "https://challenges.cloudflare.com/turnstile/v0/siteverify") {
      assert.equal(options.body.get("secret"), "test-only");
      return Response.json({success: true, hostname: "broadwaypixels.com", action: "support_request"});
    }
    emails.push({ key: options.headers["Idempotency-Key"], ...JSON.parse(options.body) });
    return Response.json({ id: `email-${emails.length}` });
  });
  const submit = (body) => handleRequest(new Request("https://broadwaypixels.com/api/deletion-requests", {
    method: "POST",
    headers: { Origin: "https://broadwaypixels.com", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }), requestsEnv);
  const input = {
    name: "Example Player",
    email: "player@example.com",
    game: "Kitty Match Mania",
    requestId: "example-request-id",
    project: "General",
    acknowledged: true,
  };
  assert.equal((await submit({ ...input, game: "" })).status, 422);
  assert.deepEqual(await (await submit({ ...input, website: "spam", acknowledged: false })).json(), { message: "Request received." });
  for (const acknowledged of [undefined, false, "true"]) {
    const response = await submit({ ...input, acknowledged });
    assert.equal(response.status, 422);
    assert.equal((await response.json()).message, "Confirm that account deletion is permanent. Refresh the page if the checkbox is missing.");
  }
  assert.equal(tickets.length, 0);
  assert.equal(emails.length, 0);

  assert.equal((await submit(input)).status, 403);
  assert.equal(emails.length, 0);
  assert.equal(tickets.length, 0);
  input.challengeToken = "fixture";
  const response = await submit(input);
  assert.equal(response.status, 200);
  const { ticketId, confirmationSent } = await response.json();
  assert.match(ticketId, /^B\d{10}$/);
  assert.equal(confirmationSent, true);
  assert.deepEqual(tickets[0].slice(0, 5), [ticketId, input.name, input.email, "Deletion Requests", input.game]);
  assert.match(emails[0].subject, /\[Deletion Requests\] Kitty Match Mania/);
  assert.equal(emails[0].key, "support-admin-deletion-example-request-id");
  assert.match(emails[1].text, /received your deletion request/);
  const websiteResponse = await submit({ ...input, game: "Website", website: "", requestId: "example-website-request-id" });
  assert.equal(websiteResponse.status, 200);
  assert.equal(tickets[1][3], "Deletion Requests");
  assert.equal(tickets[1][4], "Website");
  assert.match(emails[2].subject, /\[Deletion Requests\] Website/);
  assert.match(emails[3].text, /Game or website: Website/);
});

test("the public ticket route requires a valid CAPTCHA before it sends mail or saves a ticket", async t => {
  const origin = "https://support.broadwaypixels.com";
  const website = {
    SUPPORT_FORM_ORIGIN: origin,
    SUPPORT_TURNSTILE_SECRET: "test-only",
    DB: {
      prepare(sql) {
        assert.match(sql, /INSERT INTO rate_limits/i);
        return { bind: () => ({ first: async () => ({count: 1}) }) };
      },
    },
  };
  const provider = t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, "https://challenges.cloudflare.com/turnstile/v0/siteverify");
    return Response.json({success: false});
  });
  const ticket = {name: "Test User", email: "support@example.test", project: "General",
    topic: "Help", message: "This is a local form validation test.", requestId: "example-request-id"};
  for (const challengeToken of [undefined, "expired-test-response"]) {
    const request = new Request(origin + "/api/support", {
      method: "POST", headers: {Origin: origin, "Content-Type": "application/json"},
      body: JSON.stringify({...ticket, challengeToken}),
    });
    const response = await supportSite.fetch(request, {TICKETS: {fetch: req => handleRequest(req, website)}});
    assert.equal(response.status, 403);
    assert.equal((await response.json()).message, "Complete the security check and try again.");
  }
  assert.equal(provider.mock.callCount(), 1);
});

test("support verification requires the form hostname and action from Cloudflare", async t => {
  const origin = "https://support.broadwaypixels.com";
  let verdict = {success: true, hostname: "support.broadwaypixels.com", action: "support_request"};
  const verify = t.mock.method(globalThis, "fetch", async () => Response.json(verdict));
  assert.equal(await verifySupportChallenge("fixture", "test-only", origin), null);
  for (const invalid of [
    {...verdict, hostname: "other.example"},
    {...verdict, action: "other_form"},
    {success: false, "error-codes": ["timeout-or-duplicate"]},
  ]) {
    verdict = invalid;
    assert.equal((await verifySupportChallenge("fixture", "test-only", origin)).status, 403);
  }
  verify.mock.mockImplementation(async () => { throw new Error("offline"); });
  assert.equal((await verifySupportChallenge("fixture", "test-only", origin)).status, 503);
  assert.equal((await verifySupportChallenge("fixture", "", origin)).status, 503);
});
