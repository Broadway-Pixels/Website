const loginSection = document.querySelector("#dashboard-login");
const contentSection = document.querySelector("#dashboard-content");
const loginForm = document.querySelector("#dashboard-login-form");
const loginStatus = document.querySelector("#dashboard-login-status");
const dashboardStatus = document.querySelector("#dashboard-status");
const logoutButton = document.querySelector("#dashboard-logout");
const rangeButtons = document.querySelectorAll("[data-days]");
const ticketViewButtons = document.querySelectorAll("[data-ticket-view]");
const deletionProject = "Deletion Requests";
let selectedDays = 30;
let selectedTicketView = "open";
let dashboardTickets = [];

let loadVersion = 0;
function setAuthenticated(authenticated) {
  if (!authenticated) {
    loadVersion++;
    siteViews.clear();
  }
  loginSection.hidden = authenticated;
  contentSection.hidden = !authenticated;
  logoutButton.hidden = !authenticated;
}

function formatNumber(value) {
  return new Intl.NumberFormat().format(value || 0);
}

function titleCase(value) {
  return String(value).replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}

function renderList(target, items, labelKey) {
  target.replaceChildren();
  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "dashboard-empty";
    empty.textContent = "No visits recorded in this range yet.";
    target.append(empty);
    return;
  }

  const max = Math.max(...items.map((item) => item.views), 1);
  items.slice(0, 6).forEach((item) => {
    const row = document.createElement("div");
    row.className = "dashboard-list-row";
    const copy = document.createElement("div");
    const label = document.createElement("strong");
    label.textContent = item[labelKey];
    const bar = document.createElement("span");
    bar.style.setProperty("--bar-width", `${Math.max(4, (item.views / max) * 100)}%`);
    const value = document.createElement("b");
    value.textContent = formatNumber(item.views);
    copy.append(label, bar);
    row.append(copy, value);
    target.append(row);
  });
}

function renderChart(daily) {
  const chart = document.querySelector("#traffic-chart");
  chart.replaceChildren();
  const displayed = daily.length > 31 ? daily.filter((_, index) => index % 3 === 0 || index === daily.length - 1) : daily;
  const max = Math.max(...displayed.map((item) => item.views), 1);

  displayed.forEach((item) => {
    const column = document.createElement("div");
    column.className = "traffic-column";
    column.title = `${item.date}: ${formatNumber(item.views)} page views`;
    const value = document.createElement("span");
    value.textContent = item.views ? formatNumber(item.views) : "";
    const bar = document.createElement("i");
    bar.style.setProperty("--bar-height", `${Math.max(3, (item.views / max) * 100)}%`);
    const label = document.createElement("small");
    const date = new Date(`${item.date}T00:00:00Z`);
    label.textContent = date.toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
    column.append(value, bar, label);
    chart.append(column);
  });
}

function renderDevices(devices, total) {
  const target = document.querySelector("#device-breakdown");
  target.replaceChildren();
  if (!devices.length) {
    const empty = document.createElement("p");
    empty.className = "dashboard-empty";
    empty.textContent = "No device data recorded yet.";
    target.append(empty);
    return;
  }
  devices.forEach((device) => {
    const item = document.createElement("div");
    const value = document.createElement("strong");
    value.textContent = total ? `${Math.round((device.views / total) * 100)}%` : "0%";
    const label = document.createElement("span");
    label.textContent = titleCase(device.device);
    item.append(value, label);
    target.append(item);
  });
}

function requestId() {
  return globalThis.crypto?.randomUUID?.() || `dashboard-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function setDashboardMessage(message, error = false) {
  dashboardStatus.textContent = message;
  dashboardStatus.className = `dashboard-status${error ? " dashboard-status-error" : ""}`;
}

async function ticketAction(ticketId, action, options = {}) {
  const response = await fetch(`/api/dashboard/tickets/${ticketId}${action === "delete" ? "" : `/${action}`}`, {
    method: action === "delete" ? "DELETE" : "POST",
    headers: { Accept: "application/json", ...(options.body ? { "Content-Type": "application/json" } : {}) },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const result = await response.json();
  if (response.status === 401) {
    setAuthenticated(false);
    throw new Error("Your dashboard session expired. Sign in again.");
  }
  if (!response.ok) throw new Error(result.message || "The ticket could not be updated.");
  return result;
}

function ticketConversation(ticket) {
  const details = document.createElement("details");
  const summary = document.createElement("summary");
  summary.textContent = "Conversation (" + ticket.replyCount + ")";
  const thread = document.createElement("div");
  thread.setAttribute("aria-live", "polite");
  details.append(summary, thread);
  let loading = false;
  details.addEventListener("toggle", async () => {
    if (!details.open || loading) return;
    loading = true;
    thread.textContent = "Loading replies…";
    try {
      const result = await fetch("/api/dashboard/tickets/" + ticket.ticketId, {headers: {Accept: "application/json"}});
      if (!result.ok) throw new Error();
      const {replies} = await result.json();
      thread.replaceChildren();
      for (const reply of replies) {
        const byline = document.createElement("strong");
        byline.textContent = (reply.author === "customer" ? "Customer" : "Support") + " · " + new Date(reply.sentAt).toLocaleString();
        const body = document.createElement("p");
        body.className = "ticket-card-message";
        body.textContent = reply.message;
        thread.append(byline, body);
      }
    } catch {
      thread.textContent = "Replies could not be loaded. Close and reopen the conversation to retry.";
    } finally { loading = false; }
  });
  return details;
}

function renderTickets() {
  const target = document.querySelector("#ticket-list");
  const count = document.querySelector("#ticket-count");
  const contactTickets = dashboardTickets.filter((ticket) => ticket.project !== deletionProject);
  const openTickets = contactTickets.filter((ticket) => ticket.status !== "archived");
  const archivedTickets = contactTickets.filter((ticket) => ticket.status === "archived");
  const deletionTickets = dashboardTickets.filter((ticket) => ticket.project === deletionProject);
  const views = {
    open: { tickets: openTickets, emptyMessage: "No open support tickets." },
    archived: { tickets: archivedTickets, emptyMessage: "No archived tickets." },
    deletion: { tickets: deletionTickets, emptyMessage: "No account deletion requests." },
  };
  const { tickets, emptyMessage } = views[selectedTicketView];
  target.replaceChildren();
  count.textContent = selectedTicketView === "deletion"
    ? `${formatNumber(deletionTickets.length)} total`
    : `${formatNumber(openTickets.length)} open`;
  document.querySelector("#open-ticket-count").textContent = formatNumber(openTickets.length);
  document.querySelector("#archived-ticket-count").textContent = formatNumber(archivedTickets.length);
  document.querySelector("#deletion-ticket-count").textContent = formatNumber(deletionTickets.length);
  ticketViewButtons.forEach((button) => {
    const active = button.dataset.ticketView === selectedTicketView;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });

  if (!tickets.length) {
    const empty = document.createElement("p");
    empty.className = "dashboard-empty";
    empty.textContent = emptyMessage;
    target.append(empty);
    return;
  }

  tickets.forEach((ticket) => {
    const card = document.createElement("article");
    card.className = "ticket-card";
    card.dataset.status = ticket.status;

    const header = document.createElement("div");
    header.className = "ticket-card-header";
    const identity = document.createElement("div");
    const ticketId = document.createElement("strong");
    ticketId.className = "ticket-card-id";
    ticketId.textContent = ticket.ticketId;
    const meta = document.createElement("p");
    meta.className = "ticket-card-meta";
    const status = ticket.status === "archived" ? "Archived" : "Open";
    const category = ticket.project === deletionProject ? `${ticket.project} (${status})` : ticket.project;
    meta.textContent = `${category} | ${ticket.name} | ${ticket.email}`;
    identity.append(ticketId, meta);
    const time = document.createElement("time");
    time.dateTime = ticket.createdAt;
    time.textContent = new Date(ticket.createdAt).toLocaleString();
    header.append(identity, time);

    const topic = document.createElement("h3");
    topic.textContent = ticket.topic;
    const message = document.createElement("p");
    message.className = "ticket-card-message";
    message.textContent = ticket.message;

    const footer = document.createElement("div");
    footer.className = "ticket-card-footer";
    const actions = document.createElement("div");
    actions.className = "ticket-actions";
    const replyButton = document.createElement("button");
    replyButton.className = "ticket-action ticket-action-primary";
    replyButton.type = "button";
    replyButton.textContent = "Reply";
    const emailLink = document.createElement("a");
    emailLink.className = "ticket-action";
    emailLink.href = `mailto:${ticket.email}?subject=${encodeURIComponent(`[${ticket.ticketId}] ${ticket.topic}`)}`;
    emailLink.textContent = "Email App";
    const archiveButton = document.createElement("button");
    archiveButton.className = "ticket-action";
    archiveButton.type = "button";
    archiveButton.textContent = ticket.status === "archived" ? "Restore" : "Archive";
    const deleteButton = document.createElement("button");
    deleteButton.className = "ticket-action ticket-action-danger";
    deleteButton.type = "button";
    deleteButton.textContent = "Delete";
    actions.append(replyButton, emailLink, archiveButton, deleteButton);
    if (ticket.link) {
      const helpfulLink = document.createElement("a");
      helpfulLink.className = "ticket-action";
      helpfulLink.href = ticket.link;
      helpfulLink.target = "_blank";
      helpfulLink.rel = "noreferrer";
      helpfulLink.textContent = "Helpful Link";
      actions.insertBefore(helpfulLink, archiveButton);
    }
    const delivery = document.createElement("div");
    delivery.className = "ticket-delivery";
    const confirmation = document.createElement("span");
    confirmation.className = `ticket-confirmation${ticket.confirmationSent ? "" : " ticket-confirmation-warning"}`;
    confirmation.textContent = ticket.confirmationSent ? "Confirmation sent" : "Confirmation needs follow-up";
    delivery.append(confirmation);
    if (ticket.replyCount) {
      const replySummary = document.createElement("span");
      replySummary.textContent = `${ticket.replyCount} ${ticket.replyCount === 1 ? "reply" : "replies"}${ticket.lastRepliedAt ? ` · Last ${new Date(ticket.lastRepliedAt).toLocaleString()}` : ""}`;
      delivery.append(replySummary);
    }
    footer.append(actions, delivery);

    const replyForm = document.createElement("form");
    replyForm.className = "ticket-reply-form";
    replyForm.hidden = true;
    const replyLabel = document.createElement("label");
    replyLabel.htmlFor = `reply-${ticket.ticketId}`;
    replyLabel.textContent = `Reply to ${ticket.name}`;
    const replyTextarea = document.createElement("textarea");
    replyTextarea.id = `reply-${ticket.ticketId}`;
    replyTextarea.name = "message";
    replyTextarea.rows = 5;
    replyTextarea.minLength = 2;
    replyTextarea.maxLength = 5000;
    replyTextarea.required = true;
    replyTextarea.placeholder = "Write your reply";
    const replyFormActions = document.createElement("div");
    replyFormActions.className = "ticket-reply-actions";
    const sendButton = document.createElement("button");
    sendButton.className = "ticket-action ticket-action-primary";
    sendButton.type = "submit";
    sendButton.textContent = "Send Reply";
    const cancelButton = document.createElement("button");
    cancelButton.className = "ticket-action";
    cancelButton.type = "button";
    cancelButton.textContent = "Cancel";
    const replyStatus = document.createElement("p");
    replyStatus.className = "form-status";
    replyStatus.setAttribute("role", "status");
    replyStatus.setAttribute("aria-live", "polite");
    replyFormActions.append(sendButton, cancelButton);
    replyForm.append(replyLabel, replyTextarea, replyFormActions, replyStatus);

    replyButton.addEventListener("click", () => {
      replyForm.hidden = false;
      replyTextarea.focus();
    });
    cancelButton.addEventListener("click", () => {
      replyForm.hidden = true;
      replyStatus.textContent = "";
    });
    replyForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      sendButton.disabled = true;
      replyStatus.textContent = "Sending reply.";
      replyStatus.className = "form-status form-status-pending";
      try {
        const result = await ticketAction(ticket.ticketId, "reply", { body: { message: replyTextarea.value, requestId: requestId() } });
        ticket.replyCount = (ticket.replyCount || 0) + 1;
        ticket.lastRepliedAt = result.repliedAt;
        setDashboardMessage(`Reply sent for ${ticket.ticketId}.`);
        renderTickets();
      } catch (error) {
        replyStatus.textContent = error.message;
        replyStatus.className = "form-status form-status-error";
        sendButton.disabled = false;
      }
    });
    archiveButton.addEventListener("click", async () => {
      archiveButton.disabled = true;
      try {
        const action = ticket.status === "archived" ? "unarchive" : "archive";
        const result = await ticketAction(ticket.ticketId, action);
        ticket.status = result.status;
        setDashboardMessage(`${ticket.ticketId} ${result.status === "archived" ? "archived" : "restored"}.`);
        renderTickets();
      } catch (error) {
        setDashboardMessage(error.message, true);
        archiveButton.disabled = false;
      }
    });
    deleteButton.addEventListener("click", async () => {
      if (!globalThis.confirm(`Permanently delete ${ticket.ticketId}? This cannot be undone.`)) return;
      deleteButton.disabled = true;
      try {
        await ticketAction(ticket.ticketId, "delete");
        dashboardTickets = dashboardTickets.filter((item) => item.ticketId !== ticket.ticketId);
        setDashboardMessage(`${ticket.ticketId} deleted.`);
        renderTickets();
      } catch (error) {
        setDashboardMessage(error.message, true);
        deleteButton.disabled = false;
      }
    });

    card.append(header, topic, message);
    if (ticket.replyCount) card.append(ticketConversation(ticket));
    card.append(footer, replyForm);
    target.append(card);
  });
}

function renderStats(stats) {
  document.querySelector("#metric-views").textContent = formatNumber(stats.totals.pageViews);
  document.querySelector("#metric-sessions").textContent = formatNumber(stats.totals.sessions);
  document.querySelector("#metric-today").textContent = formatNumber(stats.totals.todayViews);
  document.querySelector("#metric-live").textContent = formatNumber(stats.totals.liveSessions);
  document.querySelector("#metric-range").textContent = `Last ${stats.rangeDays} days`;
  document.querySelector("#dashboard-updated").textContent = `Updated ${new Date(stats.generatedAt).toLocaleString()}`;
  renderChart(stats.daily);
  renderList(document.querySelector("#top-pages"), stats.pages, "name");
  renderList(document.querySelector("#traffic-sources"), stats.sources.map((source) => ({ ...source, source: source.source === "direct" ? "Direct" : source.source === "internal" ? "Broadway Pixels" : source.source })), "source");
  renderDevices(stats.devices, stats.totals.pageViews);
}

async function loadStats() {
  const version = ++loadVersion;
  const showingViews = siteViews.active();
  siteViews.layout(showingViews);
  dashboardStatus.textContent = "Loading dashboard.";
  try {
    if (showingViews) {
      const response = await fetch(siteViews.url(selectedDays), { cache: "no-store" });
      if (version !== loadVersion) return;
      if (response.status === 401) return setAuthenticated(false);
      const report = await response.json();
      if (version !== loadVersion) return;
      if (!response.ok) throw new Error(report.message || "Site views could not be loaded.");
      setAuthenticated(true);
      siteViews.render(report);
      setDashboardMessage("");
      return;
    }
    const [statsResponse, ticketsResponse] = await Promise.all([
      fetch(`/api/dashboard/stats?days=${selectedDays}`, { headers: { Accept: "application/json" } }),
      fetch("/api/dashboard/tickets?limit=100", { headers: { Accept: "application/json" } }),
    ]);
    if (version !== loadVersion) return;
    if (statsResponse.status === 401 || ticketsResponse.status === 401) {
      setAuthenticated(false);
      dashboardStatus.textContent = "";
      return;
    }
    const [result, ticketResult] = await Promise.all([statsResponse.json(), ticketsResponse.json()]);
    if (version !== loadVersion) return;
    if (!statsResponse.ok) throw new Error(result.message || "Stats could not be loaded.");
    if (!ticketsResponse.ok) throw new Error(ticketResult.message || "Tickets could not be loaded.");
    setAuthenticated(true);
    renderStats(result);
    dashboardTickets = ticketResult.tickets || [];
    renderTickets();
    setDashboardMessage("");
  } catch (error) {
    if (version !== loadVersion) return;
    if (contentSection.hidden) {
      loginStatus.textContent = error.message;
      loginStatus.className = "form-status form-status-error";
      return;
    }
    dashboardStatus.textContent = error.message;
    dashboardStatus.className = "dashboard-status dashboard-status-error";
  }
}

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const submitButton = loginForm.querySelector("button[type='submit']");
  submitButton.disabled = true;
  loginStatus.textContent = "Signing in.";
  loginStatus.className = "form-status form-status-pending";
  const formData = new FormData(loginForm);
  try {
    const response = await fetch("/api/dashboard/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ username: formData.get("username"), password: formData.get("password") }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "Sign in failed.");
    setAuthenticated(true);
    loginForm.reset();
    loginStatus.textContent = "";
    await loadStats();
  } catch (error) {
    loginStatus.textContent = error.message;
    loginStatus.className = "form-status form-status-error";
  } finally {
    submitButton.disabled = false;
  }
});

logoutButton?.addEventListener("click", async () => {
  await fetch("/api/dashboard/logout", { method: "POST", headers: { Accept: "application/json" } });
  setAuthenticated(false);
});

rangeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedDays = Number(button.dataset.days);
    rangeButtons.forEach((item) => item.classList.toggle("active", item === button));
    loadStats();
  });
});

ticketViewButtons.forEach((button) => {
  button.addEventListener("click", () => {
    selectedTicketView = button.dataset.ticketView;
    renderTickets();
  });
});

async function initializeDashboard() {
  try {
    const response = await fetch("/api/dashboard/session", { headers: { Accept: "application/json" } });
    const result = await response.json();
    if (result.authenticated) { setAuthenticated(true); await loadStats(); }
    else setAuthenticated(false);
  } catch {
    setAuthenticated(false);
  }
}

window.addEventListener("hashchange", () => {
  if (!contentSection.hidden && /^(#views(?:\/.*)?|#overview|)$/.test(location.hash)) {
    window.scrollTo({ top:0, behavior:'instant' });
    loadStats();
  }
});
initializeDashboard();
