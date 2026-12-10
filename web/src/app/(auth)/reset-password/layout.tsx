import type { Metadata } from 'next';

/** The page itself is a client component: its title and its exclusion from search engines are set here (robots.ts closes these paths too). */
export const metadata: Metadata = { title: 'Nouveau mot de passe · Humely', robots: { index: false, follow: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
