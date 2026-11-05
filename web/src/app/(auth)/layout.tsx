import { MarketingPageView } from '../../components/marketing/MarketingPageView';

/** Same reasoning as (marketing)/layout.tsx: purely additive, just mounts the page-view tracker for /login and
 * /signup so the signup funnel's entry point is actually measured. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <MarketingPageView />
      {children}
    </>
  );
}
