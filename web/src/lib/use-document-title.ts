"use client";

import { useEffect } from 'react';

/**
 * Sets the tab title from client-side data (e.g. an article loaded with the user's session, which the server can't fetch for
 * `generateMetadata`). Next streams its metadata and may write the route's static <title> AFTER this effect ran, so the title
 * is re-applied if it is replaced while the page is mounted. `null` leaves the route's own title alone.
 */
export function useDocumentTitle(title: string | null) {
  useEffect(() => {
    if (!title) return;
    document.title = title;
    const observer = new MutationObserver(() => { if (document.title !== title) document.title = title; });
    observer.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [title]);
}
