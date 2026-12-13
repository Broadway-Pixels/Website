import { execFileSync } from "node:child_process";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dateKey, shift } from "../lib/site-views.mjs";

const base = new URL("../", import.meta.url);
const db = "057326be-b089-47ba-a3f4-fc79bfba276a";
const studioAccount = "74e5863d8bfe799ac2e60352b3a05007";
const query = `query SiteViews($zone: String!, $from: Date!, $to: Date!) {
  viewer { zones(filter:{zoneTag:$zone}) {
    httpRequests1dGroups(limit:181, orderBy:[date_ASC], filter:{date_geq:$from, date_leq:$to}) {
      dimensions { date } sum { pageViews }
    }
  } }
}`;

function credentials() {
  const cli = fileURLToPath(new URL("node_modules/wrangler/bin/wrangler.js", base));
  const result = execFileSync(process.execPath, [cli, "auth", "token", "--json"], {
    cwd: base, encoding: "utf8", stdio: ["ignore","pipe","ignore"],
    env: { ...process.env, WRANGLER_SEND_METRICS:"false", WRANGLER_HIDE_BANNER:"true" }
  });
  const { token } = JSON.parse(result);
  if (!token) throw Error("Sign in with Wrangler to refresh site views.");
  return token;
}

function api(token) {
  return async (path, body) => {
    const response = await fetch("https://api.cloudflare.com/client/v4/" + path, {
      method: body ? "POST" : "GET", body: body && JSON.stringify(body),
      headers: { "Authorization": "Bearer " + token, "Content-Type": "application/json" },
      redirect: "error", signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) throw Error("Cloudflare returned HTTP " + response.status);
    const result = await response.json();
    if (result.errors?.length || result.success === false) throw Error("Cloudflare rejected the query");
    return result;
  };
}

function database(id) {
  return `accounts/${studioAccount}/d1/database/${id}/query`;
}

export function validateRows(host, groups, from, captured_at) {
  if (!Array.isArray(groups)) throw Error("Missing data");
  const days = new Set();
  return groups.map(({dimensions:{date:day}, sum:{pageViews:views}}) => {
    if (!Number.isSafeInteger(views) || views < 0 || dateKey(day) !== day || day < from ||
      day > captured_at.slice(0,10) || days.has(day)) throw Error("Invalid domain totals");
    days.add(day);
    return { host, day, views, captured_at };
  });
}

export function filteredPages(rows, captured_at, {host, adjustment}) {
  return rows.map(({day, page:path, views}) => {
    if (dateKey(day) !== day || !/^\/(?:(?:guides\/)?[a-z0-9-]+\.html)?$/.test(path) ||
        !Number.isSafeInteger(views) || views < 0) throw Error("Invalid page record");
    // Exclude only the documented internal check from the matching day and page.
    const exclude = day === adjustment?.day && path === adjustment?.path ? adjustment.exclude : 0;
    if (!Number.isSafeInteger(exclude) || exclude < 0 || views < exclude) throw Error("Check the verification adjustment");
    return { host, day, path, views:views-exclude, captured_at };
  });
}

export function catalog(config) {
  if (!config.sites?.length) throw Error("Site list is empty.");
  const hosts = new Set();
  return config.sites.map(({host, name, category, type, counter = "none", since = null, note = ""}) => {
    if (!/^[a-z0-9][a-z0-9.-]+\.[a-z]+$/.test(host) || hosts.has(host) ||
        ![name, category].every(v=>typeof v==="string" && /^[a-z0-9]/i.test(v)) ||
        !["external","redirect","zone"].includes(type) || !["studio","eastern","none"].includes(counter)) {
      throw Error("Invalid or duplicate catalog entry");
    }
    hosts.add(host);
    return {host,name,category,type,counter,since,note};
  });
}
export async function collect(call, config, now = new Date()) {
  const sites = catalog(config);
  const source = config.pageSource;
  const captured = now.toISOString(), to = dateKey(now), from = shift(to, -180);
  const rows = [], failed = [], zones = new Map();
  let pages = [];
  for (let page = 1; page <= 100; page++) {
    const r = await call(`zones?account.id=${studioAccount}&per_page=50&page=${page}`);
    for (const z of r.result) {
      if (z.account?.id === studioAccount && z.status === "active") zones.set(z.name, z.id);
    }
    if (page >= (r.result_info?.total_pages ?? 1)) break;
  }
  for (const site of sites.filter(s => s.type !== "external")) {
    const zone = zones.get(site.host);
    try {
      if (!zone) throw Error("Zone not available");
      const result = await call("graphql", {query, variables:{zone,from,to}});
      const groups = result.data.viewer.zones[0].httpRequests1dGroups;
      rows.push(...validateRows(site.host, groups, from, captured));
    } catch {
      failed.push(site.host);
    }
  }
  if (source) try {
    if (!sites.some(s=>s.host === source.host && s.counter === "eastern") ||
        !/^[a-f0-9-]{36}$/.test(source.database)) throw Error("Invalid page source");
    const result = await call(database(source.database), {sql:"SELECT day, page, views FROM page_views WHERE day BETWEEN ? AND ? ORDER BY day, page",params:[from,to]});
    pages = filteredPages(result.result[0].results, captured, source);
  } catch {
    failed.push("Page breakdown");
  }
  return {sites, rows, pages, failed, captured};
}

// Parameterized batches and idempotent replacements. Never overwrite a newer observation.
export async function save(call, {sites, rows, pages, captured}) {
  if (!rows.length) throw Error("No domain data available, keeping the prior capture.");
  for (const [list, table, keys] of [[rows, "dashboard_site_views", "host,day"], [pages, "dashboard_page_views", "host,day,path"]]) {
    const fields = keys + ",views,captured_at";
    const extract = fields.split(",").map(field => `json_extract(value, '$.${field}')`).join(",");
    const sql = `INSERT INTO ${table} (${fields}) SELECT ${extract} FROM json_each(?) WHERE true
      ON CONFLICT (${keys}) DO UPDATE SET views=excluded.views, captured_at=excluded.captured_at
      WHERE excluded.captured_at > ${table}.captured_at`;
    for (let i = 0; i < list.length; i += 400) {
      const response = await call(database(db), {sql, params:[JSON.stringify(list.slice(i, i + 400))]});
      if (!response.result?.[0]?.success) throw Error("Could not confirm aggregate storage");
    }
  }
  const catalogResult = await call(database(db), {
    sql: "INSERT INTO dashboard_site_catalog(id,sites_json,updated_at) VALUES(1,?,?) ON CONFLICT(id) DO UPDATE SET sites_json=excluded.sites_json, updated_at=excluded.updated_at WHERE excluded.updated_at > dashboard_site_catalog.updated_at",
    params: [JSON.stringify(sites), captured]
  });
  if (!catalogResult.result?.[0]?.success) throw Error("Catalog sync failed");
}

async function run() {
  const mode = process.argv[2];
  if (!["--preview","--apply"].includes(mode)) throw Error("Choose --preview or --apply");
  const call = api(credentials());
  const config = JSON.parse(await readFile(process.env.SITE_VIEWS_CONFIG || new URL("data/catalog.json",base), "utf8"));
  const capture = await collect(call, config);
  if (mode === "--apply") await save(call, capture);
  else {
    await mkdir(new URL("data/",base),{recursive:true});
    await writeFile(new URL("data/site-views.json",base), JSON.stringify(capture), {mode:0o600});
  }
  console.log(mode, new Set(capture.rows.map(r=>r.host)).size, "domains,", capture.rows.length, "daily totals,", capture.pages.length, "page records.");
  if (capture.failed.length) {
    console.error("Refresh failed for", capture.failed.join(", "));
    process.exitCode = 1;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(error => {console.error("Site views refresh failed.", error.message);process.exitCode=1;});
}
