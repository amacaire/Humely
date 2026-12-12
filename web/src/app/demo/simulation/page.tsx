import type { Metadata } from 'next';
import { TourFrame } from '../../../components/marketing/tour/TourFrame';
import '../../../components/marketing/tour/tour.css';

// The guided tour's own document, framed by the « Visite guidée » section of /produits/simulation (never a page of the site on its own:
// opened directly, it sends the visitor to that section). Its headers (next.config.ts, /demo/:path*) forbid any call to the API, any form
// submission, and any framing by another site.
export const metadata: Metadata = {
  title: 'Visite guidée · Humely Simulation',
  robots: { index: false, follow: false },
};

export default function SimulationTourPage() {
  return <TourFrame />;
}
