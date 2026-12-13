-- Only aggregate measurements. Never persist requests, identities, IPs or referrers.
CREATE TABLE IF NOT EXISTS dashboard_site_catalog (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  sites_json TEXT NOT NULL CHECK (json_valid(sites_json)),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dashboard_site_views (
  host TEXT NOT NULL,
  day TEXT NOT NULL,
  views INTEGER NOT NULL CHECK (views >= 0),
  captured_at TEXT NOT NULL,
  PRIMARY KEY (host, day)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS dashboard_page_views (
  host TEXT NOT NULL,
  day TEXT NOT NULL,
  path TEXT NOT NULL,
  views INTEGER NOT NULL CHECK (views >= 0),
  captured_at TEXT NOT NULL,
  PRIMARY KEY (host, day, path)
) WITHOUT ROWID;
