/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type AuthErrorContext = 'signin' | 'register' | 'google' | 'reset';

const CODE_MESSAGES: Record<string, string> = {
  'auth/invalid-credential':
    'Incorrect Email, Student ID, or Password. Please double-check and try again.',
  'auth/wrong-password': 'Incorrect password. Please try again or use Forgot Password.',
  'auth/user-not-found': 'No account found with those details. Please check or register first.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/email-already-in-use':
    'An account with this email already exists. Try signing in or using Forgot Password.',
  'auth/weak-password': 'Password is too weak. Please use at least 6 characters.',
  'auth/too-many-requests':
    'Too many attempts in a short time. Please wait a few minutes and try again.',
  'auth/network-request-failed':
    'Network error. Check your internet connection and try again.',
  'auth/user-disabled':
    'This account has been disabled. Please contact an Academic X Admin.',
  'auth/popup-closed-by-user':
    'Google sign-in popup was closed before completing login.',
  'auth/popup-blocked':
    'Sign-in popup was blocked by your browser. Please allow popups and try again.',
  'auth/cancelled-popup-request':
    'A sign-in popup is already open. Please finish or close it first.',
  'auth/account-exists-with-different-credential':
    'This email is linked to another sign-in method. Sign in with your original method first.',
  'auth/operation-not-allowed':
    'This sign-in method is currently disabled on the authentication server.',
  'auth/requires-recent-login':
    'For security, please sign out and sign back in before completing this action.',
  'auth/missing-password': 'Please enter your password.',
  'auth/missing-email': 'Please enter your registered email address.',
};

function extractAuthCode(err: unknown): string {
  if (!err || typeof err !== 'object') return '';
  const maybeCode = (err as { code?: unknown }).code;
  if (typeof maybeCode === 'string' && maybeCode.startsWith('auth/')) {
    return maybeCode;
  }
  const msg = String((err as { message?: unknown }).message || '');
  const match = msg.match(/\((auth\/[a-z0-9-]+)\)/i);
  return match ? match[1].toLowerCase() : '';
}

/**
 * Normalizes Firebase Auth and Student ID authentication errors into clear,
 * plain-language messages without exposing raw SDK boilerplate.
 */
export function formatAuthErrorMessage(
  err: unknown,
  context: AuthErrorContext = 'signin'
): string {
  if (context === 'google' && typeof err === 'object' && err) {
    const native = err as { code?: string; message?: string };
    if (native.code === 'UNIMPLEMENTED' || /FirebaseAuthentication.+not implemented/i.test(native.message || '')) {
      return 'Google sign-in is missing from this build. Update Academic X or sign in with your email.';
    }
    if (/DEVELOPER_ERROR|\b28444\b|not correctly configured/i.test(native.message || '')) {
      return 'Google sign-in is not configured for this Android build. Please contact the app developer.';
    }
  }
  const code = extractAuthCode(err);
  if (code && CODE_MESSAGES[code]) {
    if (context === 'signin' && code === 'auth/invalid-credential') {
      return 'Invalid credentials. Check your Email / Student ID and Password, or sign in once with Email + Password if you recently changed your password.';
    }
    return CODE_MESSAGES[code];
  }

  const rawMessage =
    typeof err === 'string'
      ? err
      : err && typeof err === 'object' && 'message' in err
        ? String((err as { message?: unknown }).message || '')
        : '';

  const cleaned = rawMessage
    .replace(/^Firebase:\s*Error\s*\([^)]+\)\.?\s*/i, '')
    .replace(/^FirebaseError:\s*/i, '')
    .trim();

  if (cleaned) return cleaned;

  switch (context) {
    case 'register':
      return 'Could not create your account. Please verify your details and try again.';
    case 'google':
      return 'Google sign-in could not be completed. Please try again.';
    case 'reset':
      return 'Could not send password reset email. Please try again.';
    default:
      return 'Unable to sign in right now. Please try again.';
  }
}
