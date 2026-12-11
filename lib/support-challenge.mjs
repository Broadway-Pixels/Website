const supportHosts = new Set(["support.broadwaypixels.com", "broadwaypixels.com", "www.broadwaypixels.com"]);
const retry = {status: 403, message: "Complete the security check and try again."};
const unavailable = {status: 503, message: "The security check is unavailable. Please try again in a moment."};

export function verifySupportChallenge(token, secret, origin) {
  return verifyTurnstile(token, secret, origin, "support_request");
}

export async function verifyTurnstile(token, secret, origin, expectedAction) {
  if (!secret) return unavailable;
  if (typeof token !== "string" || !token || token.length > 2048) return retry;
  try {
    const hostname = new URL(origin).hostname;
    if (!supportHosts.has(hostname)) return retry;
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({secret, response: token}),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return unavailable;
    const result = await response.json();
    if (result.success === true && result.hostname === hostname && result.action === expectedAction) return null;
    return retry;
  } catch {
    return unavailable;
  }
}
