export const dateKey = date => new Date(date).toISOString().slice(0, 10);
export const shift = (day, offset) => dateKey(Date.parse(day) + offset * 86400000);
export function viewRange(params, now = new Date()) {
  const days = [7, 30, 90].includes(Number(params.get("days"))) ? Number(params.get("days")) : 30;
  const today = dateKey(now);
  return { days, today, start: shift(today, -days), end: shift(today, -1), prior: shift(today, -days * 2) };
}

const sum = rows => rows.length ? rows.reduce((n, r) => n + r.views, 0) : null;
export function siteReport(range, sites, rows, pages = null) {
  const { days, start, end, today, prior } = range;
  const byHost = new Map();
  for (const row of rows) {
    if (!Number.isSafeInteger(row.views) || row.views < 0 || row.day < prior || row.day > today) continue;
    if (!byHost.has(row.host)) byHost.set(row.host, new Map());
    byHost.get(row.host).set(row.day, row);
  }
  const results = sites.map(site => {
    const data = site.type === "external" ? undefined : byHost.get(site.host);
    const period = Array.from({length: days}, (_, i) => shift(start, i));
    // Never count an intraday snapshot as a completed day after midnight.
    const completed = day => data?.get(day)?.captured_at.slice(0, 10) > day ? data.get(day) : null;
    const current = period.map(completed).filter(Boolean);
    const previous = period.map(day => completed(shift(day, -days))).filter(Boolean);
    const captured = [...(data?.values() || [])].map(r => r.captured_at).sort().at(-1) || null;
    return { ...site, views: sum(current), covered: current.length, captured,
      today: data?.get(today)?.views ?? null, lastDay: completed(end)?.views ?? null,
      previous: current.length === days && previous.length === days ? sum(previous) : null,
      daily: period.map(day => completed(day)?.views ?? null) };
  });
  return { ...range, sites: results, pages };
}

export function easternPeriod(range, site, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone:"America/New_York", year:"numeric", month:"2-digit", day:"2-digit"
  }).formatToParts(now);
  const { year, month, day } = Object.fromEntries(parts.map(p => [p.type,p.value]));
  const end = [year,month,day].join("-");
  const from = shift(end, 1 - range.days);
  return { host:site.host, start:site.since && from < site.since ? site.since : from, end, zone:"Eastern, including today" };
}

export async function readSiteViews(db, params, now = new Date()) {
  const range = viewRange(params, now);
  const { start, today, prior } = range;
  const host = params.get("site");
  const catalog = await db.prepare("SELECT sites_json FROM dashboard_site_catalog WHERE id=1").first();
  const sites = JSON.parse(catalog?.sites_json ?? "[]");
  const site = sites.find(s => s.host === host);
  const rows = await db.prepare("SELECT host, day, views, captured_at FROM dashboard_site_views WHERE day BETWEEN ? AND ? ORDER BY host, day")
    .bind(prior, today).all();
  let pages = null;
  if (site?.counter === "studio") {
    const r = await db.prepare("SELECT path, COUNT(*) AS views FROM analytics_events WHERE timestamp >= ? AND timestamp < ? GROUP BY path ORDER BY views DESC, path")
      .bind(start + "T00:00:00.000Z", today + "T00:00:00.000Z").all();
    pages = { host, start, end: range.end, zone: "UTC", rows: r.results };
  } else if (site?.counter === "eastern") {
    const period = easternPeriod(range, site, now);
    const r = await db.prepare("SELECT path, SUM(views) AS views, MAX(captured_at) AS captured FROM dashboard_page_views WHERE host = ? AND day BETWEEN ? AND ? GROUP BY path ORDER BY views DESC, path")
      .bind(host, period.start, period.end).all();
    pages = { ...period, rows: r.results };
  }
  return siteReport(range, sites, rows.results, pages);
}
