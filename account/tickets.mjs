import {ticketRequest} from './ticket-client.mjs';

const byId = id => document.getElementById(id);
const dateFormat = new Intl.DateTimeFormat(undefined, {dateStyle: 'medium', timeStyle: 'short'});

function timeLabel(value) {
  const date = new Date(value);
  return value && Number.isFinite(date.getTime()) ? dateFormat.format(date) : '';
}

function ticketMeta(ticket) {
  const status = ticket.status === 'closed' ? 'Closed' : 'Open';
  return [ticket.ticketId, status, timeLabel(ticket.updatedAt || ticket.createdAt)].filter(Boolean).join(' · ');
}

export function attachTickets() {
  const controls = byId('ticket-controls');
  const status = byId('ticket-status');
  const reply = byId('ticket-reply');
  let session;
  let focusTickets = false;

  function handleTicketBookmark() {
    focusTickets = location.hash === '#tickets';
    if (!focusTickets) return;
    history.replaceState(history.state, '', location.pathname + location.search);
    if (session) {
      byId('tickets').focus();
      focusTickets = false;
    }
  }

  handleTicketBookmark();
  window.addEventListener('hashchange', handleTicketBookmark);

  function announce(message, error = false) {
    status.textContent = message;
    status.classList.toggle('error', error);
  }

  function request(path, body) {
    return ticketRequest(session.user, path, {signal: session.controller.signal, body});
  }

  async function run(action) {
    const active = session;
    if (!active || active.busy) return;
    active.busy = true;
    controls.disabled = true;
    try {
      await action(active);
    } catch (error) {
      if (active === session) announce(error instanceof TypeError ? 'Could not connect. Check your connection and try again.' : error.message, true);
    } finally {
      if (active === session) {
        active.busy = false;
        controls.disabled = false;
      }
    }
  }

  function showList() {
    byId('ticket-detail').hidden = true;
    byId('ticket-overview').hidden = false;
    const list = byId('ticket-list');
    list.replaceChildren();
    for (const ticket of session.tickets.values()) {
      const item = document.createElement('li');
      const button = document.createElement('button');
      const title = document.createElement('strong');
      const meta = document.createElement('small');
      button.type = 'button';
      title.textContent = ticket.topic || ticket.ticketId;
      meta.textContent = ticketMeta(ticket);
      button.append(title, meta);
      button.onclick = () => run(async active => {
        announce('Loading ticket…');
        const {ticket: detail} = await request('/' + encodeURIComponent(ticket.ticketId));
        if (active !== session) return;
        showDetail(detail);
        announce('');
        byId('ticket-title').focus();
      });
      item.append(button);
      list.append(item);
    }
    byId('ticket-more').hidden = !session.cursor;
  }

  function loadList(more = false) {
    return run(async active => {
      announce('Loading tickets…');
      const suffix = more ? '?cursor=' + encodeURIComponent(active.cursor) : '';
      const {tickets, nextCursor} = await request(suffix);
      if (active !== session) return;
      if (!more) active.tickets.clear();
      for (const ticket of tickets) active.tickets.set(ticket.ticketId, ticket);
      active.cursor = nextCursor;
      showList();
      announce(active.tickets.size ? '' : 'No tickets yet for this email.');
    });
  }

  function showDetail(ticket) {
    session.ticket = ticket;
    session.tickets.set(ticket.ticketId, ticket);
    byId('ticket-overview').hidden = true;
    byId('ticket-detail').hidden = false;
    byId('ticket-title').textContent = ticket.topic || ticket.ticketId;
    byId('ticket-meta').textContent = ticketMeta(ticket);
    const thread = byId('ticket-thread');
    thread.replaceChildren();
    for (const entry of [{author: 'customer', message: ticket.message, sentAt: ticket.createdAt}, ...ticket.replies]) {
      const item = document.createElement('li');
      const author = document.createElement('strong');
      const time = document.createElement('time');
      const text = document.createElement('p');
      author.textContent = entry.author === 'customer' ? 'You' : 'Support';
      time.dateTime = entry.sentAt;
      time.textContent = timeLabel(entry.sentAt);
      text.textContent = entry.message;
      item.append(author, time, text);
      thread.append(item);
    }
    byId('ticket-close-confirm').hidden = true;
    byId('ticket-reply-form').hidden = ticket.status === 'closed';
    reply.value = session.drafts.get(ticket.ticketId)?.value || '';
    reply.setCustomValidity('');
  }

  function updateDraft() {
    const key = session.ticket.ticketId;
    const draft = session.drafts.get(key);
    if (draft?.value !== reply.value) session.drafts.set(key, {value: reply.value, requestId: crypto.randomUUID()});
    return session.drafts.get(key);
  }

  function save(action, body) {
    return run(async active => {
      const ticket = active.ticket;
      const path = '/' + encodeURIComponent(ticket.ticketId);
      announce(action === 'reply' ? 'Sending reply…' : 'Closing ticket…');
      await request(path + '/' + action, body);
      if (active !== session) return;
      active.drafts.delete(ticket.ticketId);
      reply.value = '';
      const result = action === 'reply' ? 'Reply sent.' : 'Ticket closed.';
      if (action === 'close') showDetail({...ticket, status: 'closed'});
      try {
        const {ticket: updated} = await request(path);
        if (active !== session) return;
        showDetail(updated);
        announce(result);
      } catch {
        if (active === session) announce(result + ' Open the ticket again to refresh the conversation.');
      }
      if (active === session && action === 'close') byId('ticket-title').focus();
    });
  }

  byId('ticket-more').onclick = () => loadList(true);
  byId('ticket-refresh').onclick = () => loadList();
  byId('ticket-back').onclick = () => {
    const selected = session.ticket.ticketId;
    showList();
    announce('');
    const index = [...session.tickets.keys()].indexOf(selected);
    byId('ticket-list').querySelectorAll('button')[index]?.focus();
  };
  reply.oninput = () => { reply.setCustomValidity(''); updateDraft(); };
  byId('ticket-reply-form').onsubmit = event => {
    event.preventDefault();
    const message = reply.value.trim();
    if (!message) {
      reply.setCustomValidity('Enter a reply.');
      reply.reportValidity();
      return;
    }
    save('reply', {message, requestId: updateDraft().requestId});
  };
  byId('ticket-close').onclick = () => {
    byId('ticket-reply-form').hidden = true;
    byId('ticket-close-confirm').hidden = false;
    byId('ticket-cancel-close').focus();
  };
  byId('ticket-cancel-close').onclick = () => {
    byId('ticket-close-confirm').hidden = true;
    byId('ticket-reply-form').hidden = false;
    byId('ticket-close').focus();
  };
  byId('ticket-confirm-close').onclick = () => save('close', {});

  return function setTicketUser(user) {
    if (session && user?.uid === session.user.uid && user.email === session.email && user.emailVerified === session.verified) return;
    session?.controller.abort();
    session = undefined;
    byId('ticket-list').replaceChildren();
    byId('ticket-thread').replaceChildren();
    byId('ticket-meta').textContent = '';
    byId('ticket-title').textContent = '';
    reply.value = '';
    byId('ticket-overview').hidden = false;
    byId('ticket-detail').hidden = true;
    byId('ticket-more').hidden = true;
    byId('ticket-refresh').hidden = true;
    controls.disabled = true;
    announce('');
    if (!user) return;
    session = {user, email: user.email, verified: user.emailVerified, controller: new AbortController(), tickets: new Map(), drafts: new Map()};
    if (focusTickets) {
      byId('tickets').focus();
      focusTickets = false;
    }
    if (!user.emailVerified || !user.email) {
      announce('Verify your email in Profile, then refresh your account to see your tickets.');
      return;
    }
    byId('ticket-refresh').hidden = false;
    loadList();
  };
}
