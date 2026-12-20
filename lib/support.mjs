const projects = new Set([
  "Projects",
  "Music",
  "Content",
  "Partnerships",
  "General",
]);
export const deletionRequestsProject = "Deletion Requests";

const emailPattern = /^[^\s@<>,;"']+@[^\s@<>,;"']+\.[^\s@<>,;"']+$/;
const requestIdPattern = /^[a-zA-Z0-9-]{8,80}$/;

const clean = (value) => typeof value === "string" ? value.trim() : "";
const escapeHtml = (value) => value.replace(/[&<>"']/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#039;",
})[character]);

export function validateSupportSubmission(input) {
  const submission = {
    name: clean(input?.name),
    email: clean(input?.email).toLowerCase(),
    project: clean(input?.project),
    topic: clean(input?.topic),
    message: clean(input?.message),
    link: clean(input?.link),
    company: clean(input?.company),
    requestId: clean(input?.requestId),
  };

  if (submission.company) return { ok: false, silent: true, message: "Request received." };
  if (submission.name.length < 2 || submission.name.length > 80) return { ok: false, message: "Enter a valid name." };
  if (submission.email.length > 254 || !emailPattern.test(submission.email)) return { ok: false, message: "Enter a valid email address." };
  if (!projects.has(submission.project)) return { ok: false, message: "Choose a valid project." };
  if (submission.topic.length < 2 || submission.topic.length > 120) return { ok: false, message: "Enter a short description of the issue." };
  if (submission.message.length < 20 || submission.message.length > 5000) return { ok: false, message: "Add at least 20 characters and no more than 5,000." };
  if (submission.link) {
    try {
      const url = new URL(submission.link);
      if (!["http:", "https:"].includes(url.protocol) || submission.link.length > 500) throw new Error("Invalid URL");
    } catch {
      return { ok: false, message: "Enter a valid http or https link." };
    }
  }
  if (!requestIdPattern.test(submission.requestId)) return { ok: false, message: "Refresh the page and try again." };

  if (input?.screenshot !== undefined) {
    const image = input.screenshot;
    const invalid = { ok: false, message: "Please attach a smaller, valid screenshot." };
    if (submission.project !== "Projects" || !submission.topic.startsWith("Themes · ") ||
        !submission.link || typeof image !== "string" || image.length > 1400000 ||
        image.length < 64 || image.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) return invalid;
    try {
      const bytes = atob(image);
      if (!bytes.startsWith("\xff\xd8\xff") || !bytes.endsWith("\xff\xd9")) return invalid;
      submission.screenshot = image;
    } catch { return invalid; }
  }
  return { ok: true, submission };
}

export function validateDeletionRequest(input) {
  if (clean(input?.website)) return { ok: false, silent: true, message: "Request received." };

  const name = clean(input?.name);
  const email = clean(input?.email).toLowerCase();
  const game = clean(input?.game);
  const details = clean(input?.details);
  const requestId = clean(input?.requestId);
  if (name.length < 2 || name.length > 80) return { ok: false, message: "Enter a valid name." };
  if (email.length > 254 || !emailPattern.test(email)) return { ok: false, message: "Enter a valid email address." };
  if (game.length < 2 || game.length > 100 || /[\r\n]/.test(game)) return { ok: false, message: "Enter a valid game or website name." };
  if (details.length > 1000) return { ok: false, message: "Use 1,000 characters or fewer for account details." };
  if (input?.acknowledged !== true) return { ok: false, message: "Confirm that account deletion is permanent. Refresh the page if the checkbox is missing." };
  if (!requestIdPattern.test(requestId)) return { ok: false, message: "Refresh the page and try again." };

  return {
    ok: true,
    submission: {
      name,
      email,
      project: deletionRequestsProject,
      topic: game,
      message: details ? `Delete my account and its associated data.\n\n${details}` : "Delete my account and its associated data.",
      link: "",
      requestId: `deletion-${requestId}`,
    },
  };
}

export function isAllowedOrigin(headers, allowedOrigins = "") {
  const origin = headers.origin;
  if (!origin) return true;

  try {
    const originUrl = new URL(origin);
    if (headers.host && originUrl.host === headers.host) return true;
    const configured = allowedOrigins.split(",").map((value) => value.trim()).filter(Boolean);
    return configured.includes(originUrl.origin);
  } catch {
    return false;
  }
}

export function isAllowedSupportOrigin(headers, env) {
  // Browsers always send Origin on form POSTs, so a missing one is a script, not the form.
  if (!headers.origin) return false;
  return Boolean(env.SUPPORT_FORM_ORIGIN && headers.origin === env.SUPPORT_FORM_ORIGIN)
    || isAllowedOrigin(headers, env.ALLOWED_ORIGINS);
}

export function validateTicketReply(input) {
  const message = clean(input?.message);
  const requestId = clean(input?.requestId);
  if (message.length < 2 || message.length > 5000) return { ok: false, message: "Write a reply between 2 and 5,000 characters." };
  if (!requestIdPattern.test(requestId)) return { ok: false, message: "Refresh the dashboard and try again." };
  return { ok: true, reply: { message, requestId } };
}

async function postResendEmail(payload, idempotencyKey, env, fetchImpl) {
  const response = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(payload),
  });
  const result = await response.json().catch(() => ({}));
  return response.ok && result.id ? { ok: true, id: result.id } : { ok: false };
}

export async function sendTicketReply(ticket, reply, env, fetchImpl = fetch) {
  if (!env.RESEND_API_KEY || !env.SUPPORT_FROM_EMAIL) {
    return { ok: false, status: 503, message: "Support email is not configured." };
  }

  const safeName = escapeHtml(ticket.name);
  const safeTicketId = escapeHtml(ticket.ticketId);
  const safeMessage = escapeHtml(reply.message);
  const subjectTopic = String(ticket.topic).replace(/[\r\n]+/g, " ");
  const replyTo = env.SUPPORT_TO_EMAIL || "Support@BroadwayPixels.com";
  const logoUrl = env.SUPPORT_LOGO_URL || "https://broadwaypixels.com/assets/broadwaypixels-logo.png?v=20260722-1";
  try {
    const result = await postResendEmail({
      from: env.SUPPORT_FROM_EMAIL,
      to: [ticket.email],
      reply_to: replyTo,
      subject: `[${ticket.ticketId}] Re: ${subjectTopic}`,
      html: `
        <div style="font-family:Arial,sans-serif;color:#10224a;line-height:1.6;max-width:620px;margin:auto">
          <img src="${logoUrl}" alt="Broadway Pixels" width="190" style="display:block;width:190px;max-width:45%;height:auto;margin:0 0 24px">
          <p style="color:#1557d6;font-weight:700;margin:0">Ticket ${safeTicketId}</p>
          <h1 style="margin:4px 0 18px">A reply from Broadway Pixels</h1>
          <p>Hi ${safeName},</p>
          <div style="background:#eef4ff;border:1px solid #bfd3f7;border-radius:12px;padding:18px 20px;margin:24px 0">
            <p style="margin:0;white-space:pre-wrap">${safeMessage.replace(/\n/g, "<br>")}</p>
          </div>
          <p>Reply to this email if you need anything else. Please keep <strong>${safeTicketId}</strong> in the subject line.</p>
        </div>
      `,
      text: [
        `Hi ${ticket.name},`,
        "",
        reply.message,
        "",
        `Reply to this email if you need anything else. Please keep ${ticket.ticketId} in the subject line.`,
      ].join("\n"),
      tags: [{ name: "project", value: String(ticket.project).toLowerCase().replace(/[^a-z0-9_-]+/g, "_").slice(0, 256) }, { name: "type", value: "support_reply" }],
    }, `support-reply-${ticket.ticketId}-${reply.requestId}`, env, fetchImpl);
    return result.ok
      ? { ok: true, status: 200, id: result.id }
      : { ok: false, status: 502, message: "Email service is temporarily unavailable." };
  } catch (error) {
    console.error(`Support reply failed for ${ticket.ticketId}`, error);
    return { ok: false, status: 502, message: "Email service is temporarily unavailable." };
  }
}

export async function sendSupportEmails(submission, ticketId, env, fetchImpl = fetch) {
  if (!env.RESEND_API_KEY || !env.SUPPORT_FROM_EMAIL) {
    return { ok: false, status: 503, message: "Support email is not configured." };
  }

  const to = env.SUPPORT_TO_EMAIL || "Support@BroadwayPixels.com";
  const safe = Object.fromEntries(Object.entries(submission).filter(([key]) => key !== "screenshot").map(([key, value]) => [key, escapeHtml(value)]));
  const safeTicketId = escapeHtml(ticketId);
  const subjectTopic = submission.topic.replace(/[\r\n]+/g, " ");
  const logoUrl = env.SUPPORT_LOGO_URL || "https://broadwaypixels.com/assets/broadwaypixels-logo.png?v=20260722-1";
  const projectTag = submission.project.toLowerCase().replace(/[^a-z0-9_-]+/g, "_").slice(0, 256);
  const isDeletion = submission.project === deletionRequestsProject;
  const topicLabel = isDeletion ? "Game or website" : "Subject";
  const confirmationHeading = isDeletion ? "We received your deletion request." : "We received your message.";
  const adminText = [
    `Ticket: ${ticketId}`,
    `Project: ${submission.project}`,
    ...(isDeletion ? [`${topicLabel}: ${submission.topic}`] : []),
    `Name: ${submission.name}`,
    `Email: ${submission.email}`,
    submission.link ? `Link: ${submission.link}` : "Link: Not provided",
    "",
    submission.message,
  ].join("\n");
  const adminHtml = `
    <div style="font-family:Arial,sans-serif;color:#10224a;line-height:1.6;max-width:680px;margin:auto">
    <img src="${logoUrl}" alt="Broadway Pixels" width="190" style="display:block;width:190px;max-width:45%;height:auto;margin:0 0 24px">
    <p style="color:#1557d6;font-weight:700;margin:0">Ticket ${safeTicketId}</p>
    <h1 style="margin:4px 0 24px">${isDeletion ? "New account deletion request" : "New Broadway Pixels support request"}</h1>
    <p><strong>Project:</strong> ${safe.project}</p>
    <p><strong>Name:</strong> ${safe.name}</p>
    <p><strong>Email:</strong> ${safe.email}</p>
    <p><strong>Helpful link:</strong> ${safe.link ? `<a href="${safe.link}">${safe.link}</a>` : "Not provided"}</p>
    <h2>${safe.topic}</h2>
    <p>${safe.message.replace(/\n/g, "<br>")}</p>
    </div>
  `;
  const confirmationText = [
    `Hi ${submission.name},`,
    "",
    isDeletion ? "Broadway Pixels received your deletion request." : "Broadway Pixels received your message.",
    `Ticket number: ${ticketId}`,
    `Project: ${submission.project}`,
    `${topicLabel}: ${submission.topic}`,
    "",
    "Keep this number for your records. You can reply to this email if you need to add anything.",
  ].join("\n");
  const confirmationHtml = `
    <div style="font-family:Arial,sans-serif;color:#10224a;line-height:1.6;max-width:620px;margin:auto">
      <img src="${logoUrl}" alt="Broadway Pixels" width="190" style="display:block;width:190px;max-width:45%;height:auto;margin:0 0 24px">
      <p style="color:#1557d6;font-weight:700;margin:0">Ticket ${safeTicketId}</p>
      <h1 style="margin:4px 0 18px">${confirmationHeading}</h1>
      <p>Hi ${safe.name},</p>
      ${isDeletion ? "" : "<p>Thanks for contacting Broadway Pixels. Your request has been added to the support queue.</p>"}
      <div style="background:#eef4ff;border:1px solid #bfd3f7;border-radius:12px;padding:18px 20px;margin:24px 0">
        <p style="margin:0 0 6px"><strong>Project:</strong> ${safe.project}</p>
        <p style="margin:0"><strong>${topicLabel}:</strong> ${safe.topic}</p>
      </div>
      <p>Keep <strong>${safeTicketId}</strong> for your records. Reply to this email if you need to add anything.</p>
    </div>
  `;

  try {
    const admin = await postResendEmail({
      from: env.SUPPORT_FROM_EMAIL,
      to: [to],
      reply_to: submission.email,
      subject: `[${ticketId}] [${submission.project}] ${subjectTopic}`,
      html: adminHtml,
      text: adminText,
      ...(submission.screenshot ? { attachments: [
        { filename: "storefront.jpg", content: submission.screenshot },
      ] } : {}),
      tags: [{ name: "project", value: projectTag }, { name: "type", value: "support_ticket" }],
    }, `support-admin-${submission.requestId}`, env, fetchImpl);
    if (!admin.ok) return { ok: false, status: 502, message: "Email service is temporarily unavailable." };

    let confirmation;
    try {
      confirmation = await postResendEmail({
        from: env.SUPPORT_FROM_EMAIL,
        to: [submission.email],
        reply_to: to,
        subject: `Broadway Pixels received your request - ${ticketId}`,
        html: confirmationHtml,
        text: confirmationText,
        tags: [{ name: "project", value: projectTag }, { name: "type", value: "support_confirmation" }],
      }, `support-confirmation-${submission.requestId}`, env, fetchImpl);
    } catch (error) {
      console.error(`Support confirmation failed for ${ticketId}`, error);
      return { ok: true, status: 200, id: admin.id, confirmationSent: false };
    }

    if (!confirmation.ok) {
      console.error(`Support confirmation failed for ${ticketId}`);
      return { ok: true, status: 200, id: admin.id, confirmationSent: false };
    }

    return {
      ok: true,
      status: 200,
      id: admin.id,
      confirmationId: confirmation.id,
      confirmationSent: true,
    };
  } catch (error) {
    console.error("Resend request failed", error);
    return { ok: false, status: 502, message: "Email service is temporarily unavailable." };
  }
}
