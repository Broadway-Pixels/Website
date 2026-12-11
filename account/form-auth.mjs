import { initializeApp } from 'firebase/app';
import {
  initializeAuth, inMemoryPersistence, initializeRecaptchaConfig, updateCurrentUser,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut,
} from 'firebase/auth';
import { firebaseConfig } from './config.mjs';

let guestAuth;
let auditReady;

export async function authenticateForm(auth, email, password, register, token) {
  if (!guestAuth) {
    // Only this in-memory SDK instance sends guest operations through the website.
    // The user's persistent account, renewals and signed-in actions use the normal SDK.
    guestAuth = initializeAuth(initializeApp(firebaseConfig, 'account-form'), {persistence: inMemoryPersistence});
    guestAuth.config.apiHost = location.host;
  }
  if (!auditReady) {
    auditReady = initializeRecaptchaConfig(guestAuth).catch(() => {
      auditReady = undefined;
      console.warn('Unable to preload Firebase sign-in auditing.');
    });
  }
  await auditReady;
  const action = register ? 'account_register' : 'account_signin';
  const path = register ? '/v1/accounts:signUp' : '/v1/accounts:signInWithPassword';
  const cookie = 'bp_' + action + '=';
  const attributes = '; Path=' + path + '; Secure; SameSite=Strict';
  async function submit() {
    document.cookie = cookie + token + attributes + '; Max-Age=300';
    try {
      const operation = register ? createUserWithEmailAndPassword : signInWithEmailAndPassword;
      const result = await operation(guestAuth, email, password);
      await updateCurrentUser(auth, result.user);
      return auth.currentUser;
    } finally {
      document.cookie = cookie + attributes + '; Max-Age=0';
      await signOut(guestAuth);
    }
  }
  // Keep simultaneous submissions in separate tabs from consuming each other's token.
  return navigator.locks ? navigator.locks.request(action, submit) : submit();
}
