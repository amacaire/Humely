import { MarketingPageView } from '../../components/marketing/MarketingPageView';
import { AuthBackdrop } from '../../components/auth/AuthBackdrop';

/** The account pages share one backdrop that lives here, in the layout: going from /login to /signup (or back) does not rebuild it, so the light keeps
 * drifting across the navigation. The page-view tracker is purely additive, as in (marketing)/layout.tsx: it measures the signup funnel's entry. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AuthBackdrop />
      <MarketingPageView />
      {children}
    </>
  );
}
