import assert from "node:assert/strict";
import test from "node:test";
import { resolvePublicRequest } from "../lib/routes.mjs";

test("serves clean public page routes from the existing HTML templates", () => {
  assert.deepEqual(resolvePublicRequest("/"), { type: "file", file: "/index.html" });
  assert.deepEqual(resolvePublicRequest("/music"), { type: "file", file: "/music.html" });
  assert.deepEqual(resolvePublicRequest("/videos"), { type: "file", file: "/content.html" });
  assert.deepEqual(resolvePublicRequest("/projects"), { type: "file", file: "/projects.html" });
  assert.deepEqual(resolvePublicRequest("/dashboard"), { type: "file", file: "/dashboard.html" });
  assert.deepEqual(resolvePublicRequest("/privacy"), { type: "file", file: "/privacy.html" });
  assert.deepEqual(resolvePublicRequest("/fishadise/eula"), { type: "redirect", location: "https://fishadise.com/terms" });
  assert.deepEqual(resolvePublicRequest("/steady/privacy"), { type: "file", file: "/steady-privacy.html" });
  assert.deepEqual(resolvePublicRequest("/steady/terms"), { type: "file", file: "/steady-terms.html" });
});

test("redirects legacy HTML and trailing-slash URLs", () => {
  assert.deepEqual(resolvePublicRequest("/index.html"), { type: "redirect", location: "/" });
  assert.deepEqual(resolvePublicRequest("/content.html"), { type: "redirect", location: "/videos" });
  assert.deepEqual(resolvePublicRequest("/dashboard.html"), { type: "redirect", location: "/dashboard" });
  assert.deepEqual(resolvePublicRequest("/privacy.html"), { type: "redirect", location: "/privacy" });
  assert.deepEqual(resolvePublicRequest("/tanktopia-eula.html"), { type: "redirect", location: "https://fishadise.com/terms" });
  assert.deepEqual(resolvePublicRequest("/privacy/"), { type: "redirect", location: "/privacy" });
  assert.deepEqual(resolvePublicRequest("/tanktopia/eula/"), { type: "redirect", location: "https://fishadise.com/terms" });
  assert.deepEqual(resolvePublicRequest("/steady-privacy.html"), { type: "redirect", location: "/steady/privacy" });
  assert.deepEqual(resolvePublicRequest("/steady-terms.html"), { type: "redirect", location: "/steady/terms" });
  assert.deepEqual(resolvePublicRequest("/steady/privacy/"), { type: "redirect", location: "/steady/privacy" });
  assert.deepEqual(resolvePublicRequest("/steady/terms/"), { type: "redirect", location: "/steady/terms" });
});

test("leaves asset and unknown paths for the public-file allowlist", () => {
  assert.deepEqual(resolvePublicRequest("/assets/logo.png"), { type: "file", file: "/assets/logo.png" });
  assert.deepEqual(resolvePublicRequest("/missing"), { type: "file", file: "/missing" });
});

test("Fishadise preserves former landing and policy links", () => {
  assert.deepEqual(resolvePublicRequest("/fishadise"), { type: "redirect", location: "/projects" });
  assert.deepEqual(resolvePublicRequest("/tanktopia"), { type: "redirect", location: "/fishadise" });
  for (const base of ["fishadise", "tanktopia"]) {
    assert.deepEqual(resolvePublicRequest(`/${base}/privacy`), { type: "redirect", location: "https://fishadise.com/privacy" });
    assert.deepEqual(resolvePublicRequest(`/${base}/eula`), { type: "redirect", location: "https://fishadise.com/terms" });
  }
});

test("serves the shared game deletion page and preserves Match Mania links", () => {
  assert.deepEqual(resolvePublicRequest("/delete-account"), { type: "file", file: "/delete-account.html" });
  assert.deepEqual(resolvePublicRequest("/match-mania/privacy"), { type: "file", file: "/match-mania-privacy.html" });
  for (const path of [
    "/delete-account/",
    "/delete-account.html",
    "/match-mania/delete-account",
    "/match-mania/delete-account/",
    "/match-mania/delete-account.html",
    "/match-mania-delete-account.html",
  ]) {
    assert.deepEqual(resolvePublicRequest(path), { type: "redirect", location: "/delete-account" });
  }
});

test("old contact and FAQ addresses point at their support center pages", () => {
  for (const [path, destination] of [["support", "contact"], ["contact", "contact"], ["faq", "faq"]]) {
    for (const suffix of ["", "/", ".html"]) {
      assert.deepEqual(resolvePublicRequest(`/${path}${suffix}`), {
        type: "redirect", location: `https://support.broadwaypixels.com/${destination}`,
      });
    }
  }
});
