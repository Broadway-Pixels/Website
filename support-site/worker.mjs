const formRoutes = new Set(["/api/support", "/api/deletion-requests"]);
const aliases = new Map([["/get-support", "/contact"], ["/get-support.html", "/contact"], ["/support", "/contact"], ["/docs", "/"], ["/docs/steady-app-support", "/docs/steady-help"], ["/docs/steady-app-support.html", "/docs/steady-help"], ["/docs/music", "/faq"], ["/docs/music.html", "/faq"], ["/faq.html", "/faq"]]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (formRoutes.has(url.pathname)) {
      if (request.method !== "POST") return new Response(null, {status: 405, headers: {Allow: "POST"}});
      if (request.headers.get("Origin") !== url.origin) {
        return Response.json({message: "Use the support form to send your request."}, {status: 403});
      }
      return env.TICKETS.fetch(request);
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, {status: 405, headers: {Allow: "GET, HEAD"}});
    }
    if (["/terms", "/terms/", "/terms.html"].includes(url.pathname)) {
      return Response.redirect("https://broadwaypixels.com/terms" + url.search, 308);
    }
    const target = aliases.get(url.pathname.replace(/\/$/, ""));
    if (target) {
      url.pathname = target;
      return Response.redirect(url, 302);
    }
    return env.ASSETS.fetch(request);
  }
};
