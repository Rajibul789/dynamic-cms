import { redirect } from 'next/navigation';

/**
 * /worker/signup → bridges to the existing combined signup form, pre-set
 * to the worker role via ?role=worker (see SignupForm.jsx's deep-link
 * support added in Part 1).
 *
 * This reserves the clean, final URL that the new /get-started chooser
 * page links to ("Create Worker Account") ahead of Part 3, which will
 * replace this file's content with the fully rebuilt, dedicated worker
 * signup page — at which point this redirect goes away entirely.
 */
export default function WorkerSignupRedirect() {
  redirect('/auth/signup?role=worker');
}
