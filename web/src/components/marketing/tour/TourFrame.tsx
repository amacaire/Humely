'use client';

import dynamic from 'next/dynamic';
import { useEffect, useSyncExternalStore } from 'react';

const TourApp = dynamic(() => import('./TourApp').then((m) => m.TourApp), { ssr: false });

const subscribe = () => () => undefined;
/** Framed by this site, or opened on its own (a shared link, a search engine that ignored noindex). Unknown on the server. */
const framed = () => window.parent !== window;

/** The tour only exists inside the page that explains it: opened on its own, it sends the visitor there. */
export function TourFrame() {
  const inFrame = useSyncExternalStore(subscribe, framed, () => null);
  useEffect(() => { if (inFrame === false) window.location.replace('/produits/simulation#visite-guidee'); }, [inFrame]);
  return inFrame ? <TourApp /> : null;
}
