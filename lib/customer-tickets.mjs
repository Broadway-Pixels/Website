import { firebaseConfig } from "../account/config.mjs";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pageSize = 30;
const response = (status, data) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
const error = (status, message) => response(status, {message});

async function identify(request) {
  const token = /^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(request.headers.get("Authorization") || "")?.[1];
  if (!token || token.length > 12000) return null;
  let claims;
  try {
    claims = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))));
  } catch { return null; }
  // The decoded claims select the expected project. Google authenticates the token below.
  if (claims?.aud !== firebaseConfig.projectId || claims.iss !== "https://securetoken.google.com/" + firebaseConfig.projectId || !claims.sub) return null;
  const result = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + firebaseConfig.apiKey, {
    method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({idToken: token}), redirect: "manual",
  });
  if (!result.ok) {
    const detail = (await result.json().catch(() => ({}))).error?.message;
    if (result.status === 400 && ["INVALID_ID_TOKEN","TOKEN_EXPIRED","USER_NOT_FOUND","USER_DISABLED","CREDENTIAL_MISMATCH"].includes(detail)) return null;
    throw new Error("Firebase account lookup unavailable");
  }
  const user = (await result.json()).users?.[0];
  if (!user || user.disabled || user.localId !== claims.sub || claims.auth_time < Number(user.validSince || 0)) return null;
  if (!user.emailVerified || !user.email || claims.email_verified !== true || user.email.toLowerCase() !== String(claims.email).toLowerCase()) {
    return {verified: false};
  }
  return {verified: true, uid: user.localId, email: user.email.toLowerCase()};
}

export function publicSummary(ticket) {
  return {ticketId: ticket.ticketId, topic: ticket.topic, status: ticket.status === "archived" ? "closed" : "open",
    createdAt: ticket.createdAt, updatedAt: ticket.updatedAt || ticket.createdAt};
}

export function publicReply(reply) {
  return {author: reply.author === "customer" ? "customer" : "support", message: reply.message, sentAt: reply.sentAt};
}

export async function customerTickets(request, store, limited) {
  const url = new URL(request.url);
  const match = /^\/api\/account\/tickets(?:\/(B\d{10})(?:\/(reply|close))?)?$/.exec(url.pathname);
  if (!match) return error(404, "Ticket not found.");
  const [, id, action] = match;
  if (request.method !== (action ? "POST" : "GET")) return error(405, "Method not allowed.");
  if (action && request.headers.get("Origin") !== url.origin) return error(403, "Request origin is not allowed.");
  try {
    if (!request.headers.has("Authorization")) return error(401, "Sign in to manage tickets.");
    if (await limited()) return error(429, "Please try again in a few minutes.");
    const owner = await identify(request);
    if (!owner) return error(401, "Sign in again to manage tickets.");
    if (!owner.verified) return error(403, "Verify your email address to manage tickets.");
    await store.claimTickets(owner);
    if (!id) {
      const cursor = url.searchParams.get("cursor") || "";
      const parts = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z)_(B\d{10})$/.exec(cursor);
      if (cursor && !parts) return error(400, "Invalid page.");
      const all = await store.listCustomerTickets(owner.uid, parts?.[1] || "", parts?.[2] || "", pageSize + 1);
      const tickets = all.slice(0, pageSize).map(publicSummary);
      const last = tickets.at(-1);
      return response(200, {tickets, nextCursor: all.length > pageSize ? last.createdAt + "_" + last.ticketId : null});
    }
    if (!action) {
      const ticket = await store.customerThread(owner.uid, id);
      if (!ticket) return error(404, "Ticket not found.");
      return response(200, {ticket: {...publicSummary(ticket), message: ticket.message, replies: ticket.replies.map(publicReply)}});
    }
    if (action === "close") {
      if (!await store.closeCustomerTicket(owner.uid, id)) return error(404, "Ticket not found.");
      return response(200, {ok:true});
    }
    if (!request.headers.get("Content-Type")?.startsWith("application/json")) return error(415, "Use a JSON request.");
    let body;
    try {
      if (Number(request.headers.get("Content-Length")) > 32000) return error(413, "Reply is too long.");
      const reader = request.body?.getReader();
      if (!reader) return error(400, "Invalid reply.");
      const decoder = new TextDecoder();
      let bytes = 0, raw = "";
      while (true) {
        const {value, done} = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 32000) {
          await reader.cancel();
          return error(413, "Reply is too long.");
        }
        raw += decoder.decode(value, {stream:true});
      }
      body = JSON.parse(raw + decoder.decode());
    } catch { return error(400, "Invalid reply."); }
    const message = typeof body?.message === "string" ? body.message.trim() : "";
    if (!message || message.length > 5000 || !uuid.test(body?.requestId)) return error(422, "Enter a reply of up to 5,000 characters and try again.");
    const status = await store.customerReply(owner.uid, id, message, body.requestId);
    if (status === "missing") return error(404, "Ticket not found.");
    if (status === "closed") return error(409, "This ticket is closed.");
    if (status === "conflict") return error(409, "This reply has already been sent with different text.");
    return response(200, {ok:true});
  } catch {
    return error(503, "Tickets are temporarily unavailable. Please try again.");
  }
}
