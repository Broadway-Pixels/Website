import assert from "node:assert/strict";
import test from "node:test";
import { isAllowedOrigin, isAllowedSupportOrigin, sendSupportEmails, sendTicketReply, validateSupportSubmission, validateTicketReply } from "../lib/support.mjs";

const validSubmission = {
  name: "River Samsel",
  email: "river@example.com",
  project: "Projects",
  topic: "Export will not finish",
  message: "The export stays at the final step every time I try it.",
  link: "https://example.com/project/123",
  company: "",
  requestId: "019f7c23-20f0-7fc1-a4c4-15c60685f833",
};

test("validates a complete project support request", () => {
  const result = validateSupportSubmission(validSubmission);
  assert.equal(result.ok, true);
  assert.equal(result.submission.email, "river@example.com");
  assert.equal(validateSupportSubmission({ ...validSubmission, project: "Projects" }).ok, true);
  assert.equal(validateSupportSubmission({ ...validSubmission, project: "Music" }).ok, true);
  assert.equal(validateSupportSubmission({ ...validSubmission, project: "Content" }).ok, true);
  assert.equal(validateSupportSubmission({ ...validSubmission, project: "Partnerships" }).ok, true);
  assert.equal(validateSupportSubmission({ ...validSubmission, project: "General", topic: "Music collaboration" }).ok, true);
});

test("rejects unknown projects and short messages", () => {
  assert.equal(validateSupportSubmission({ ...validSubmission, project: "Unknown" }).ok, false);
  assert.equal(validateSupportSubmission({ ...validSubmission, project: "Website" }).ok, false);
  assert.equal(validateSupportSubmission({ ...validSubmission, project: "ResellOps" }).ok, false);
  assert.equal(validateSupportSubmission({ ...validSubmission, project: "Shop Market Deals" }).ok, false);
  assert.equal(validateSupportSubmission({ ...validSubmission, project: "KixKan" }).ok, false);
  assert.equal(validateSupportSubmission({ ...validSubmission, project: "Autoclicker" }).ok, false);
  assert.equal(validateSupportSubmission({ ...validSubmission, project: "Steady" }).ok, false);
  assert.equal(validateSupportSubmission({ ...validSubmission, project: "Deletion Requests" }).ok, false);
  assert.equal(validateSupportSubmission({ ...validSubmission, message: "Too short" }).ok, false);
});

test("silently accepts honeypot submissions without sending", () => {
  const result = validateSupportSubmission({ ...validSubmission, company: "Spam Company" });
  assert.equal(result.ok, false);
  assert.equal(result.silent, true);
});

test("allows same-origin and configured origins", () => {
  assert.equal(isAllowedOrigin({ origin: "https://broadwaypixels.com", host: "broadwaypixels.com" }), true);
  assert.equal(isAllowedOrigin({ origin: "https://preview.example.com", host: "broadwaypixels.com" }, "https://preview.example.com"), true);
  assert.equal(isAllowedOrigin({ origin: "https://attacker.example", host: "broadwaypixels.com" }), false);
});

test("sends the support notification and branded confirmation with the ticket number", async () => {
  const requests = [];
  const fetchMock = async (url, options) => {
    requests.push({ url, options });
    return { ok: true, json: async () => ({ id: `email_${requests.length}` }) };
  };
  const result = await sendSupportEmails(
    { ...validSubmission, topic: "Issue <script>", message: "A long enough message with <script>alert(1)</script>." },
    "B4829173056",
    {
      RESEND_API_KEY: "re_test",
      SUPPORT_FROM_EMAIL: "Broadway Pixels Support <support@mail.broadwaypixels.com>",
      SUPPORT_TO_EMAIL: "Support@BroadwayPixels.com",
    },
    fetchMock,
  );

  assert.equal(result.ok, true);
  assert.equal(result.confirmationSent, true);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].url, "https://api.resend.com/emails");
  assert.equal(requests[0].options.headers["Idempotency-Key"], `support-admin-${validSubmission.requestId}`);
  assert.equal(requests[1].options.headers["Idempotency-Key"], `support-confirmation-${validSubmission.requestId}`);
  const notification = JSON.parse(requests[0].options.body);
  const confirmation = JSON.parse(requests[1].options.body);
  assert.equal(notification.reply_to, validSubmission.email);
  assert.equal(notification.to[0], "Support@BroadwayPixels.com");
  assert.match(notification.subject, /B4829173056/);
  assert.match(notification.html, /&lt;script&gt;/);
  assert.doesNotMatch(notification.html, /<script>/);
  assert.equal(confirmation.to[0], validSubmission.email);
  assert.equal(confirmation.reply_to, "Support@BroadwayPixels.com");
  assert.match(confirmation.subject, /B4829173056/);
  assert.match(confirmation.html, /broadwaypixels-logo\.png/);
  assert.doesNotMatch(confirmation.html, /border-radius:50%/);
  assert.match(confirmation.html, /We received your message\./);
});

test("accepts the ticket if the notification sends but confirmation fails", async () => {
  let requestCount = 0;
  const result = await sendSupportEmails(validSubmission, "B4829173056", {
    RESEND_API_KEY: "re_test",
    SUPPORT_FROM_EMAIL: "Broadway Pixels Support <support@mail.broadwaypixels.com>",
  }, async () => {
    requestCount += 1;
    return requestCount === 1
      ? { ok: true, json: async () => ({ id: "email_admin" }) }
      : { ok: false, json: async () => ({ message: "failed" }) };
  });
  assert.equal(result.ok, true);
  assert.equal(result.confirmationSent, false);
});

test("fails safely when Resend is not configured", async () => {
  const result = await sendSupportEmails(validSubmission, "B4829173056", {});
  assert.equal(result.ok, false);
  assert.equal(result.status, 503);
});

test("validates and sends a branded dashboard reply", async () => {
  assert.equal(validateTicketReply({ message: "", requestId: validSubmission.requestId }).ok, false);
  assert.equal(validateTicketReply({ message: "Thanks!", requestId: "short" }).ok, false);
  const validation = validateTicketReply({ message: "Here is your update.", requestId: validSubmission.requestId });
  assert.equal(validation.ok, true);

  const requests = [];
  const result = await sendTicketReply({
    ticketId: "B4829173056",
    name: validSubmission.name,
    email: validSubmission.email,
    project: validSubmission.project,
    topic: validSubmission.topic,
  }, validation.reply, {
    RESEND_API_KEY: "re_test",
    SUPPORT_FROM_EMAIL: "Broadway Pixels Support <support@mail.broadwaypixels.com>",
    SUPPORT_TO_EMAIL: "Support@BroadwayPixels.com",
  }, async (url, options) => {
    requests.push({ url, options });
    return { ok: true, json: async () => ({ id: "email_reply" }) };
  });

  assert.equal(result.ok, true);
  assert.equal(result.id, "email_reply");
  assert.equal(requests.length, 1);
  assert.equal(requests[0].options.headers["Idempotency-Key"], `support-reply-B4829173056-${validSubmission.requestId}`);
  const payload = JSON.parse(requests[0].options.body);
  assert.equal(payload.to[0], validSubmission.email);
  assert.equal(payload.reply_to, "Support@BroadwayPixels.com");
  assert.match(payload.subject, /^\[B4829173056\] Re:/);
  assert.match(payload.html, /A reply from Broadway Pixels/);
  assert.match(payload.html, /broadwaypixels-logo\.png/);
});

test("accepts the help center origin for public forms only", async () => {
  const { readFile } = await import("node:fs/promises");
  const { vars } = JSON.parse(await readFile(new URL("../wrangler.jsonc", import.meta.url), "utf8"));
  const host = "broadwaypixels.com";
  const origin = "https://support.broadwaypixels.com";
  assert.equal(isAllowedSupportOrigin({ origin, host }, vars), true);
  assert.equal(isAllowedOrigin({ origin, host }, vars.ALLOWED_ORIGINS), false);
  assert.equal(isAllowedSupportOrigin({ origin: "https://unrelated.example", host }, vars), false);
});

test("only the staff notification includes a validated theme screenshot", async () => {
  const image = Buffer.from([0xff,0xd8,0xff,0xe0,...Array(96).fill(1),0xff,0xd9]).toString("base64");
  const data = {...validSubmission, topic: "Themes · Keybay · Setup", screenshot: image};
  for (const change of [{link:""}, {project:"Music"}, {topic:"General"}, {screenshot:"broken"},
    {screenshot:"A".repeat(100)}, {screenshot:"A".repeat(1400004)}]) {
    assert.equal(validateSupportSubmission({...data, ...change}).ok, false);
  }
  const {ok, submission} = validateSupportSubmission(data);
  assert.equal(ok, true);
  const mail = [];
  const result = await sendSupportEmails(submission, "B4829173056", {
    RESEND_API_KEY: "test", SUPPORT_FROM_EMAIL: "example@example.invalid",
  }, async (url, options) => {
    mail.push(JSON.parse(options.body));
    return {ok: true, json: async () => ({id: String(mail.length)})};
  });
  assert.equal(result.confirmationSent, true);
  assert.deepEqual(mail[0].attachments, [{filename:"storefront.jpg",content:image}]);
  assert.equal(JSON.stringify(mail[1]).includes(image), false);
  assert.equal(mail[1].attachments, undefined);
});
