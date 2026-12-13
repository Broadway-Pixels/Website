const siteViews = (() => {
  const $ = selector => document.querySelector(selector);
  const container = $("#site-views");
  const results = $("#site-results");
  const filter = $("#site-filter");
  const search = $("#site-search");
  const download = $("#views-download");
  const formatter = new Intl.NumberFormat();
  const fmt = n => n == null ? "—" : formatter.format(n);
  const date = day => new Date(day + "T12:00:00Z").toLocaleDateString("en-US", {month:"short",day:"numeric",timeZone:"UTC"});
  const stamp = when => new Date(when).toLocaleString("en-US", {month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"});
  const total = values => values.some(n => n != null) ? values.reduce((a,b) => a + (b ?? 0),0) : null;
  const dayAt = i => new Date(Date.parse(report.start) + i * 86400000).toISOString().slice(0,10);
  const active = () => /^#views(?:\/|$)/.test(location.hash);
  const selected = () => location.hash.split("/")[1] || "";
  let report;
  let visible = [];

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function link(hash, label) {
    const a = el("a", "view-link", label);
    a.href = hash;
    return a;
  }
  function layout(show) {
    $("#dashboard-overview").hidden = show;
    container.hidden = !show;
    document.querySelectorAll(".dashboard-nav a").forEach(a => {
      if ((a.hash === "#views") === show) a.setAttribute("aria-current","page");
      else a.removeAttribute("aria-current");
    });
    $("#dashboard-brand").textContent = show ? "Broadway Pixels" : "BroadwayPixels.com";
    $("#dashboard-title").textContent = show ? "Site Views" : "Website Stats";
    $("#dashboard-updated").textContent = "";
    results.replaceChildren();
    report = null;
    visible = [];
    download.disabled = true;
    container.querySelector(".view-tools").hidden = true;
  }
  function clear() {
    layout(false);
    filter.replaceChildren(new Option("All categories",""));
    search.value = "";
  }
  function metric(label, value, note) {
    const card = el("div");
    card.append(el("span","",label),el("strong","",value),el("small","",note));
    return card;
  }
  function change(site) {
    if (site.previous == null) return el("span","view-delta","—");
    const diff = site.views - site.previous;
    const pct = site.previous === 0 ? (diff ? "New" : "0%") :
      (diff > 0 ? "+" : "") + (100 * diff / site.previous).toLocaleString("en-US",{maximumFractionDigits:1}) + "%";
    const node = el("span","view-delta " + (diff > 0 ? "view-up" : diff < 0 ? "view-down" : ""), pct);
    node.title = fmt(site.previous) + " views in the previous " + report.days + " days";
    return node;
  }
  function bars(site, large = false) {
    const chart = el("div", large ? "view-bars view-large" : "view-bars");
    const max = Math.max(1, ...site.daily);
    for (const [i,n] of site.daily.entries()) {
      const bar = el("i",n == null ? "missing" : n === 0 ? "zero" : "");
      bar.style.height = (n == null || !n ? 3 : Math.max(5, n / max * 100)) + "%";
      bar.title = dayAt(i) + " · " + (n == null ? "No reading" : fmt(n) + " views");
      chart.append(bar);
    }
    chart.setAttribute("aria-hidden","true");
    return chart;
  }
  function coverage(site) {
    if (site.type === "external") return "Not connected";
    if (!site.captured) return "No readings";
    if (Date.now() - Date.parse(site.captured) > 86400000) return "Last synced " + stamp(site.captured);
    if (!site.covered) return site.today == null ? "No recent data" : "Today only";
    if (site.covered < report.days) return site.covered + " of " + report.days + " days";
    return site.type === "redirect" ? "Redirect only" : "";
  }
  function domainRow(site) {
    const row = link("#views/" + site.host);
    row.className = "view-row";
    const label = el("span","view-site");
    label.append(el("strong","",site.name), el("small","",site.host));
    const status = coverage(site);
    if (status) label.append(el("small","view-status",status));
    const views = el("strong","view-count",fmt(site.views));
    const today = el("span","view-today",fmt(site.today));
    row.append(label, bars(site), views, change(site), today, el("span","view-open","›"));
    row.setAttribute("aria-label", [site.name, status, "Period views " + fmt(site.views), "Today " + fmt(site.today), "View details"].filter(Boolean).join(". "));
    return row;
  }
  function showGroup(category, list) {
    const group = el("section","view-group");
    const heading = el("div","view-group-heading");
    heading.append(el("h2","",category),el("span","",fmt(total(list.map(s=>s.views))) + " views"));
    const columns = el("div","view-row view-columns");
    for (const text of ["Website","Daily trend","Views","vs. prior","Today",""]) columns.append(el("span","",text));
    group.append(heading, columns);
    list.sort((a,b)=>(b.views ?? -1)-(a.views ?? -1) || a.name.localeCompare(b.name));
    for (const site of list) group.append(domainRow(site));
    results.append(group);
  }
  function detail(site) {
    $("#dashboard-title").textContent = site.name;
    $("#dashboard-brand").textContent = site.category;
    const nav = el("div","view-back");
    nav.append(link("#views","← All sites"), el("span","",site.host));
    results.append(nav);
    if (!site.captured && !report.pages?.rows.length) {
      results.append(el("p","view-note",site.type === "external" ? "This site is outside the connected Cloudflare zones. No traffic has been imported." : "Cloudflare has no daily readings for this domain yet."));
      return;
    }
    const cards = el("div","view-metrics");
    cards.append(metric("Page views",fmt(site.views),site.covered + " of " + report.days + " days reported"),
      metric("Previous period",fmt(site.previous),site.previous == null ? "Incomplete comparison" : "Prior " + report.days + " days"),
      metric("Today so far",fmt(site.today),"Partial day · UTC"));
    results.append(cards);
    if (site.type === "redirect") results.append(el("p","view-note",site.note || "This domain is a redirect."));
    const trend = el("section","view-group view-detail");
    trend.append(el("h2","","Daily page views"));
    if (site.covered) {
      const labels = el("div","view-axis");
      labels.append(el("span","",date(report.start)), el("span","","Peak " + fmt(Math.max(...site.daily))), el("span","",date(report.end)));
      trend.append(bars(site,true), labels);
      const table = el("details","view-breakdown");
      table.append(el("summary","","Show daily totals"));
      for (let i=report.days-1;i>=0;i--) {
        const row = el("div","view-data");
        row.append(el("span","",dayAt(i)),el("b","",fmt(site.daily[i])));
        table.append(row);
      }
      trend.append(table);
    } else trend.append(el("p","view-note","No completed days were reported for this range."));
    results.append(trend);
    if (report.pages?.host === site.host) {
      const pages = report.pages;
      const block = el("section","view-group view-detail");
      block.append(el("h2","","First-party page views"),el("p","view-note",pages.start + " – " + pages.end + " · " + pages.zone +
        ". The site’s own counter uses different filters. These views are separate from Cloudflare totals."));
      if (site.counter === "eastern") {
        const asOf = pages.rows.map(r=>r.captured).filter(Boolean).sort().at(-1);
        block.append(el("p","view-note",site.note + (asOf ? " Updated " + stamp(asOf) + "." : "")));
      }
      if (!pages.rows.length) block.append(el("p","view-note","No page readings available."));
      else {
        const line = el("div","view-data");
        line.append(el("b","","Recorded views"),el("b","",fmt(total(pages.rows.map(p=>p.views)))));
        block.append(line);
        for (const p of pages.rows) {
          const row = el("div","view-data");
          row.append(el("span","",p.path),el("b","",fmt(p.views)));
          block.append(row);
        }
      }
      results.append(block);
    }
    if (site.captured) results.append(el("p","view-note","Cloudflare last synced " + stamp(site.captured) + ". Missing readings appear as dashes."));
  }
  function draw() {
    if (!report) return;
    results.replaceChildren();
    const site = report.sites.find(s=>s.host===selected());
    container.classList.toggle("single",!!site);
    const term = search.value.toLowerCase().trim();
    visible = site ? [site] : report.sites.filter(s=>(!filter.value || s.category === filter.value) &&
      (s.host + " " + s.name).toLowerCase().includes(term));
    download.disabled = !visible.length;
    if (site) return detail(site);
    if (!report.sites.length) {
      results.append(el("p","view-note","No sites have been imported yet."));
      return;
    }
    if (!visible.length) {
      results.append(el("p","view-note","No sites match this search and category."));
      return;
    }
    const withData = visible.filter(s=>s.views != null);
    const cards = el("div","view-metrics");
    cards.append(metric("Page views",fmt(total(visible.map(s=>s.views))), withData.length + (withData.length === 1 ? " site reporting" : " sites reporting")),
      metric("Today so far",fmt(total(visible.map(s=>s.today))),"Partial day · UTC"),
      metric("Full coverage",visible.filter(s=>s.covered===report.days).length + " / " + visible.length,"Sites with all " + report.days + " days"));
    results.append(cards,el("p","view-note","Cloudflare counts include subdomains and may include automated traffic. Totals include available days. Dashes mean no reading or no complete comparison."));
    for (const category of new Set(visible.map(s=>s.category))) showGroup(category, visible.filter(s=>s.category===category));
  }
  function render(data) {
    report = data;
    const chosen = data.sites.find(s=>s.host===selected());
    const last = chosen ? chosen.captured : data.sites.map(s=>s.captured).filter(Boolean).sort().at(-1);
    $("#dashboard-updated").textContent = data.start + " – " + data.end + " UTC" + (last ? "  ·  Last sync " + stamp(last) : "  ·  Awaiting first sync");
    const value = filter.value;
    filter.replaceChildren(new Option("All categories",""));
    for (const category of new Set(data.sites.map(s=>s.category))) filter.add(new Option(category,category));
    if (value) filter.value = value;
    container.querySelector(".view-tools").hidden = false;
    draw();
  }
  function csv() {
    if (!report || !visible.length) return;
    const data = [["Category","Site","Domain","Date UTC","Cloudflare page views","Day status","Latest site sync UTC"]];
    for (const s of visible) {
      [...s.daily,s.today].forEach((n,i)=>data.push([s.category,s.name,s.host,dayAt(i),n,n==null?"Unavailable":i===report.days?"Partial":"Complete",s.captured]));
    }
    const blob = new Blob([data.map(row=>row.map(cell=>'"'+String(cell??"").replaceAll('"','""')+'"').join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"});
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "site-views-" + report.start + "-to-" + report.today + ".csv";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  }
  filter.addEventListener("change",draw);
  search.addEventListener("input",draw);
  download.addEventListener("click",csv);
  return {active, layout, clear, render, url: days => "/api/dashboard/site-views?" + new URLSearchParams({days,site:selected()})};
})();
