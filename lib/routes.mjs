export const pages = new Map([
  ["/", "/index.html"],
  ["/account", "/account.html"],
  ["/account/privacy", "/account-privacy.html"],
  ["/account-logo.png", "/assets/broadwaypixels-logo.png"],
  ["/music", "/music.html"],
  ["/label", "/label.html"],
  ["/videos", "/content.html"],
  ["/projects", "/projects.html"],
  ["/dashboard", "/dashboard.html"],
  ["/privacy", "/privacy.html"],
  ["/terms", "/terms.html"],
  ["/steady/privacy", "/steady-privacy.html"],
  ["/steady/terms", "/steady-terms.html"],
  ["/match-mania/privacy", "/match-mania-privacy.html"],
  ["/delete-account", "/delete-account.html"],
]);

// Both production sites with routes on the main domain use these permanent redirects.
export const supportPageRedirects = new Map();
for (const [path, destination] of [["support", "contact"], ["contact", "contact"], ["faq", "faq"]]) {
  for (const suffix of ["", "/", ".html"]) {
    supportPageRedirects.set(`/${path}${suffix}`, `https://support.broadwaypixels.com/${destination}`);
  }
}

export const legacyPages = new Map([
  ...supportPageRedirects,
  ["/index.html", "/"],
  ["/account.html", "/account"],
  ["/account/", "/account"],
  ["/music.html", "/music"],
  ["/label.html", "/label"],
  ["/label/", "/label"],
  ["/content.html", "/videos"],
  ["/projects.html", "/projects"],
  ["/dashboard.html", "/dashboard"],
  ["/privacy.html", "/privacy"],
  ["/terms.html", "/terms"],
  ["/terms/", "/terms"],
  ["/steady-privacy.html", "/steady/privacy"],
  ["/steady-terms.html", "/steady/terms"],
  ["/music/", "/music"],
  ["/videos/", "/videos"],
  ["/projects/", "/projects"],
  ["/dashboard/", "/dashboard"],
  ["/privacy/", "/privacy"],
  ["/steady/privacy/", "/steady/privacy"],
  ["/steady/terms/", "/steady/terms"],
  ["/match-mania/privacy/", "/match-mania/privacy"],
  ["/delete-account.html", "/delete-account"],
  ["/delete-account/", "/delete-account"],
  ["/match-mania/delete-account", "/delete-account"],
  ["/match-mania/delete-account/", "/delete-account"],
  ["/match-mania/delete-account.html", "/delete-account"],
  ["/match-mania-delete-account.html", "/delete-account"],
]);

// Pages taken down for now. Temporary redirects, so browsers ask again if they return.
export const hiddenPages = new Map([["/fishadise", "/projects"]]);

// Preserve links from installed builds, bookmarks, and the former game name.
// The game's policies now live on its own site.
for (const base of ["tanktopia", "fishadise"]) {
  for (const path of [`/${base}/`, `/${base}.html`]) legacyPages.set(path, "/fishadise");
  for (const [page, target] of [["privacy", "https://fishadise.com/privacy"], ["eula", "https://fishadise.com/terms"]]) {
    for (const path of [`/${base}/${page}`, `/${base}/${page}/`, `/${base}/${page}.html`, `/${base}-${page}`, `/${base}-${page}.html`]) {
      hiddenPages.set(path, target);
    }
  }
}
legacyPages.set("/tanktopia", "/fishadise");

// Old image addresses that sent support emails and search results still use.
for (const [from, to] of [["broadway-pixels-logo-v2.png", "broadwaypixels-logo.png"], ["broadway-pixels-favicon.png", "broadwaypixels.png"], ["broadway-pixels-favicon-48.png", "broadwaypixels-48.png"]]) {
  legacyPages.set(`/assets/${from}`, `/assets/${to}`);
}

export function resolvePublicRequest(pathname) {
  if (hiddenPages.has(pathname)) return { type: "redirect", location: hiddenPages.get(pathname) };
  if (legacyPages.has(pathname)) return { type: "redirect", location: legacyPages.get(pathname) };
  if (pages.has(pathname)) return { type: "file", file: pages.get(pathname) };
  return { type: "file", file: pathname };
}
