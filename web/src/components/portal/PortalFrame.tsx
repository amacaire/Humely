import { OrgBrand } from '../brand/OrgBrand';

/**
 * The door of "Mon espace" (the page without a link, and the page of a link that stopped working): the brand at the top, one narrow column in the middle, nothing else.
 * White on purpose — it is a threshold, not the dashboard — and top-aligned on a phone, where the keyboard takes half the screen and a centred form would slide under it.
 */
export function PortalFrame({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col bg-white">
      <header className="px-5 py-5 sm:px-8 sm:py-6"><OrgBrand product="Mon espace" /></header>
      <div className="flex flex-1 items-start justify-center px-5 pb-16 pt-6 sm:items-center sm:px-8 sm:pb-28 sm:pt-0">
        <div className="w-full max-w-[27rem]">{children}</div>
      </div>
    </main>
  );
}
