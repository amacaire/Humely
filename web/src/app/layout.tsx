import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';
import { THEME_INIT_SCRIPT } from '../lib/theme';
import { MOTION_INIT_SCRIPT } from '../lib/motion-init';
import { SITE_URL } from '../lib/site';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Humely | Human Risk Management',
  description: 'SaaS de sensibilisation au phishing et d’éducation des employés.',
  openGraph: { siteName: 'Humely', title: 'Humely | Human Risk Management', description: 'Faites de vos équipes votre première ligne de défense.', locale: 'fr_FR', type: 'website' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Runs before hydration so a returning dark-mode user never sees a flash of the light
            theme while the authenticated layout's own /me/preferences fetch is still in flight. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: MOTION_INIT_SCRIPT }} />
      </head>
      <body className="min-h-full bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
