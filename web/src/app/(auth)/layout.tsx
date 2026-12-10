import { AuthPanel } from '../../components/auth/AuthPanel';
import { AppFrame } from '../../components/marketing/home/AppFrame';
import { MarketingPageView } from '../../components/marketing/MarketingPageView';
import { getAsset } from '../../lib/marketing-assets';
import '../../components/marketing/home/home.css';
import '../../components/auth/auth.css';

/**
 * The account pages share one frame: the form on paper (left), the ink panel (right, desktop only). The panel lives here, so going from /login to /signup
 * (or back) does not rebuild it — only its words change. The capture is resolved on the server (the asset registry reads the file's size). The page-view
 * tracker is purely additive, as in (marketing)/layout.tsx: it measures the signup funnel's entry.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const shot = getAsset('hero-dashboard');
  return (
    <div className="hm auth min-h-dvh bg-paper text-ink lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)] dark:bg-slate-950 dark:text-slate-100">
      <MarketingPageView />
      <div className="min-w-0">{children}</div>
      <AuthPanel
        caption={shot?.caption ?? ''}
        capture={<AppFrame asset="hero-dashboard" title="Humely · Tableau de bord" tone="dark" caption={false} sizes="(min-width: 1024px) 720px, 1px" />}
      />
    </div>
  );
}
