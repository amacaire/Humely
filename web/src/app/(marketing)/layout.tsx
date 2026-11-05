import { MarketingPageView } from '../../components/marketing/MarketingPageView';

/** Purely additive: every page under this route group already composes its own header/footer inline, this layout
 * changes nothing about how they render. Its only job is mounting the page-view tracker once, here, so a future
 * page under (marketing) is tracked automatically instead of someone having to remember to add it. */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <MarketingPageView />
      {children}
    </>
  );
}
