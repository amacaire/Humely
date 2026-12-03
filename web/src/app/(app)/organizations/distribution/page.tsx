import { redirect } from 'next/navigation';

/** This page no longer exists (see lib/portfolio-nav.ts): the old address leads to the clients list. */
export default function Page() {
  redirect('/organizations');
}
