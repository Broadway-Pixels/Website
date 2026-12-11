import { firebaseConfig } from "../account/config.mjs";
import { verifyTurnstile } from "./support-challenge.mjs";

// These are the only Identity Toolkit routes the isolated guest form client uses.
const operations = new Map([
  ["/v1/accounts:signInWithPassword", "account_signin"],
  ["/v1/accounts:signUp", "account_register"],
]);
const lookup = "/v1/accounts:lookup";
const config = "/v2/recaptchaConfig";
const passwordPolicy = "/v2/passwordPolicy";
const hosts = new Set(["broadwaypixels.com", "www.broadwaypixels.com"]);
export function isAccountAccessPath(path) {
  return operations.has(path) || path === lookup || path === config || path === passwordPolicy;
}

function error(status, message) {
  return Response.json({error: {code: status, message}}, {
    status, headers: {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
  });
}

export async function accountAccess(request, secret) {
  const url = new URL(request.url);
  if (url.protocol !== "https:" || !hosts.has(url.hostname) || !isAccountAccessPath(url.pathname))
    return error(404, "NOT_FOUND");
  if (request.method !== (url.pathname === config || url.pathname === passwordPolicy ? "GET" : "POST"))
    return error(405, "METHOD_NOT_ALLOWED");
  if (request.method === "POST" && request.headers.get("Origin") !== url.origin)
    return error(403, "WEB_CHALLENGE_REQUIRED");

  const action = operations.get(url.pathname);
  if (action) {
    const prefix = "bp_" + action + "=";
    const cookie = (request.headers.get("Cookie") || "").split(";").map(s => s.trim()).find(s => s.startsWith(prefix));
    const failure = await verifyTurnstile(cookie?.slice(prefix.length), secret, url.origin, action);
    if (failure) return error(failure.status, failure.status === 503 ? "WEB_CHALLENGE_UNAVAILABLE" : "WEB_CHALLENGE_REQUIRED");
  }

  // Preserve the SDK method and body. The worker never reads or logs passwords.
  // Build the destination from a fixed Google host and our own public project key.
  const google = new URL(url.pathname, "https://identitytoolkit.googleapis.com");
  google.searchParams.set("key", firebaseConfig.apiKey);
  if (url.pathname === config) {
    google.searchParams.set("clientType", "CLIENT_TYPE_WEB");
    google.searchParams.set("version", "RECAPTCHA_ENTERPRISE");
  }
  return new Response(null, {status: 307, headers: {
    Location: google.href, "Cache-Control": "private, no-store",
    "Referrer-Policy": "strict-origin-when-cross-origin",
  }});
}
