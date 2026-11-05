import type { Metadata } from 'next';
import type { ReactNode } from 'react';

/** The help centre's tab title (an article page then replaces it with its own title once loaded). */
export const metadata: Metadata = { title: 'Centre d’aide · Humely' };

export default function HelpLayout({ children }: { children: ReactNode }) {
  return children;
}
