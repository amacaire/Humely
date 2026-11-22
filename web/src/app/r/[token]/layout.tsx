import type { Metadata } from 'next';

// A shared report is private to whoever holds the link: never indexed, never followed, and the link never leaves in a Referer header.
export const metadata: Metadata = {
  title: 'Rapport de simulation de phishing | Humely',
  robots: { index: false, follow: false, nocache: true },
  referrer: 'no-referrer',
};

export default function SharedReportLayout({ children }: { children: React.ReactNode }) {
  return children;
}
