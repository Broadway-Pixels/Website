import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { easternPeriod, readSiteViews, shift, siteReport, viewRange } from "../lib/site-views.mjs";
import { catalog, collect, filteredPages, save, validateRows } from "../scripts/sync-site-views.mjs";
import { handleRequest } from "../worker/index.mjs";
import { createDashboardSession, dashboardSessionCookie } from "../worker/auth.mjs";

const now = new Date("2026-12-13T02:00:00Z");
const params = new URLSearchParams("days=7&site=site.example");
const range = viewRange(params, now);
const site = {host:"site.example",name:"Test",category:"Studio",counter:"eastern",type:"zone"};
const external = {...site,host:"extra.example",type:"external",counter:"none"};
const sites = [site,external];
const rows = Array.from({length:15},(_,i)=>({day:shift(range.prior,i),host:site.host,views:i,captured_at:now.toISOString()}));

test("UTC completed-day comparison excludes today and partial historical data", () => {
  const report = siteReport(range,sites,rows);
  assert.equal(report.sites[0].views,70);
  assert.equal(report.sites[0].previous,21);
  assert.equal(report.sites[0].today,14);
  assert.equal(report.sites[1].views,null);
  const stale = siteReport(range,sites,[...rows.slice(0,13),{...rows[13],captured_at:"2026-12-12T20:00:00Z"}]).sites[0];
  assert.equal(stale.previous,null);
  assert.equal(stale.covered,6);
  assert.equal(stale.daily.at(-1),null);
  assert.equal(stale.today,null);
  assert.equal(viewRange(new URLSearchParams("days=-100"),now).days,30);
  assert.equal(easternPeriod(range,site,now).end,"2026-12-12");
  assert.equal(shift("2024-03-01",-1),"2024-02-29");
});

test("zero counts survive, unknown hosts stay private and catalog drops configuration fields",()=>{
  const data = siteReport(range,sites,[{...rows[13],views:0},{...rows[13],host:"private.example"}]);
  assert.equal(data.sites[0].views,0);
  assert.equal(data.sites[1].views,null);
  assert.ok(!JSON.stringify(data).includes("private.example"));
  assert.ok(!JSON.stringify(catalog({sites:[{...site,internal:"internal-id"}]})).includes("internal-id"));
  assert.throws(()=>catalog({sites:[site,site]}));
  assert.throws(()=>catalog({sites:[{...site,name:"=BAD()"}]}));
});

test("collector rejects invalid totals, duplicate dates, arbitrary URLs and double adjustments",()=>{
  const group = {dimensions:{date:range.today},sum:{pageViews:3}};
  assert.throws(()=>validateRows(site.host,[group,group],range.start,now.toISOString()));
  assert.throws(()=>validateRows(site.host,[{...group,sum:{pageViews:null}}],range.start,now.toISOString()));
  const config = {host:site.host,adjustment:{path:"/privacy.html",day:range.end,exclude:1}};
  const raw = {page:"/privacy.html",day:range.end,views:1};
  assert.deepEqual(filteredPages([raw,{...raw,page:"/"}],"now",config).map(p=>p.views),[0,1]);
  assert.throws(()=>filteredPages([{...raw,page:"/?secret"}],"now",config));
});

test("a blocked zone is reported without inventing zero readings or importing other domains",async()=>{
  const result = await collect(async path=>{
    assert.ok(path.startsWith("zones?"));
    return {result:[]};
  },{sites},now);
  assert.deepEqual(result.failed,[site.host]);
  assert.deepEqual(result.rows,[]);
  await assert.rejects(save(()=>assert.fail("Must not write"),result),/No domain data/);
});

function memoryDb(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(()=>sql.close());
  sql.exec(readFileSync(new URL("../migrations/0003_site_views.sql",import.meta.url),"utf8"));
  return {
    async call(_,body) {
      sql.prepare(body.sql).run(...body.params);
      return {result:[{success:true}]};
    },
    prepare(query) {
      const statement = sql.prepare(query);
      return {first:()=>statement.get(),bind:(...args)=>({all:()=>({results:statement.all(...args)})})};
    }
  };
}

test("the production SQL keeps newer readings across retries and separates site counters",async t=>{
  const db = memoryDb(t);
  const capture = {sites,rows,captured:now.toISOString(),pages:[{...rows[13],path:"/",views:4}]};
  await save(db.call,capture);
  await save(db.call,capture);
  await save(db.call,{...capture,rows:[{...rows[13],views:100,captured_at:"2026-12-12T01:00:00Z"}]});
  const report = await readSiteViews(db,params,now);
  assert.equal(report.sites[0].views,70);
  assert.equal(report.pages.rows[0].views,4);
  assert.equal(report.pages.end,"2026-12-12");
  assert.equal((await readSiteViews(db,new URLSearchParams("site=unknown"),now)).pages,null);
});

test("site views require a staff session, reject writes and disable caching", async t=>{
  const env = {DB:memoryDb(t),DASHBOARD_USERNAME:"staff",DASHBOARD_PASSWORD:"example-long-password",
    DASHBOARD_SESSION_SECRET:"testing-only-dashboard-signature-123456"};
  const url = "https://broadwaypixels.com/api/dashboard/site-views?days=7";
  const anon = await handleRequest(new Request(url),env);
  assert.equal(anon.status,401);
  assert.equal(anon.headers.get("Cache-Control"),"no-store");
  assert.equal((await handleRequest(new Request(url,{method:"POST"}),env)).status,405);
  const cookie = dashboardSessionCookie(await createDashboardSession(env)).split(";")[0];
  const allowed = await handleRequest(new Request(url,{headers:{cookie}}),env);
  assert.equal(allowed.status,200);
  assert.equal(allowed.headers.get("Cache-Control"),"no-store");
  assert.equal((await allowed.json()).days,7);
});
