// The API determines ownership from Firebase's signed identity on each request.
export async function ticketRequest(user, path, {signal, body} = {}) {
  const token = await user.getIdToken();
  const options = {
    signal, cache: 'no-store', credentials: 'omit', redirect: 'error',
    headers: {Authorization: 'Bearer ' + token},
  };
  if (body !== undefined) {
    options.method = 'POST';
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const response = await fetch('/api/account/tickets' + path, options);
  if (!response.ok) {
    const messages = {
      401: 'Sign out and sign in again to manage your tickets.',
      403: 'Verify your email address, then refresh your account to see your tickets.',
      404: 'This ticket is no longer available.',
      409: 'This ticket has changed. Open it again to see its latest status.',
      429: 'Too many requests. Wait a moment before trying again.',
    };
    throw new Error(messages[response.status] || 'Could not reach support. Please try again.');
  }
  return response.json();
}
