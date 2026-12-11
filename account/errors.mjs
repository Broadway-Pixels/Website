export function accountErrorMessage(code, formMode) {
  switch (code) {
    case 'auth/web-challenge-required':
      return 'Complete the security check and try again.';
    case 'auth/web-challenge-unavailable':
      return 'The security check is unavailable. Please try again in a moment.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a little and try again.';
    case 'auth/requires-recent-login':
      return 'For your security, sign out and sign in again before retrying.';
    case 'auth/network-request-failed':
      return 'Could not connect. Check your connection and try again.';
  }
  if (formMode === 'signin' || formMode === 'register') {
    switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        if (formMode === 'signin') {
          return 'That email and password didn’t work together. You can reset your password below. If you’ve only sent a support ticket, choose Create Account.';
        }
        break;
      case 'auth/email-already-in-use':
        return 'Try signing in with this email or use the password reset option on the Sign In tab.';
      case 'auth/invalid-email':
        return 'Check that you entered your full email.';
      case 'auth/weak-password':
      case 'auth/password-does-not-meet-requirements':
        return 'Choose a stronger password and try again.';
      case 'auth/captcha-check-failed':
      case 'auth/invalid-recaptcha-token':
      case 'auth/missing-recaptcha-token':
        return 'We couldn’t verify this attempt. Refresh the page and try the security check again.';
    }
    // Firebase errors can contain provider responses. Only display a short SDK code.
    const reference = typeof code === 'string' && /^auth\/[a-z][a-z-]{1,48}$/.test(code)
      ? ' Reference: ' + code.slice(5) + '.' : '';
    return 'We couldn’t finish your request. Try again in a moment. If it keeps happening, contact support.' + reference;
  }
  return 'Could not complete that request. Check your details and try again.';
}
