// Read public pages only. These checks never create a ticket or access customer data.
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

const site = "https://broadwaypixels.com";
const help = "https://support.broadwaypixels.com";

async function html(url) {
  const response = await fetch(url, {cache: "no-store"});
  assert.equal(response.status, 200, url);
  return response.text();
}

async function check() {
  const [home, support, contact, themes, account] = await Promise.all(
    [site + "/", help + "/", help + "/contact", help + "/themes", site + "/account"].map(html)
  );
  assert.ok(home.includes('href="' + help + '/">Support</a>'), "Homepage support link");
  assert.ok(support.includes('href="/faq"><strong>Music</strong>'), "Music category");
  assert.ok(support.includes('href="' + site + '/" aria-label="Broadway Pixels home"'), "Support logo");
  assert.ok(support.includes('href="' + site + '/account#tickets">My Account'), "Ticket portal link");
  assert.ok(contact.includes("<h1>Contact Us</h1>"), "Contact heading");
  assert.match(contact, /class="cf-turnstile"[^>]+data-action="support_request"/, "Ticket security check");
  assert.match(account, /<footer>.*?©\s*<time[^>]*>\d{4}<\/time> Broadway Pixels/s, "Account copyright");
  assert.match(account, /id="account-challenge" data-sitekey="[^"]+"/, "Account Turnstile widget");
  assert.ok(themes.includes("theme-step-preview.webp"), "Illustrated theme guide");
  assert.ok(account.includes('id="tickets"'), "My Tickets");
  for (const [oldPath, newPath] of [["/faq", "/faq"], ["/contact", "/contact"]]) {
    const res = await fetch(site + oldPath + "?from=bookmark", {redirect: "manual"});
    assert.ok([301, 302, 307, 308].includes(res.status), oldPath);
    assert.equal(res.headers.get("location"), help + newPath + "?from=bookmark", oldPath);
  }
  const guest = await fetch(site + "/api/account/tickets");
  assert.equal(guest.status, 401, "Ticket sign-in required");
}

for (let attempt = 1; ; attempt++) {
  try {
    await check();
    console.log("Verified homepage, help center, redirects, and ticket sign-in on production.");
    break;
  } catch (error) {
    if (attempt >= 8) throw error;
    await delay(5000);
  }
}
