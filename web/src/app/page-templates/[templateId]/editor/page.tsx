"use client";

import { StudioRoute } from '../../../../components/studio/StudioRoute';

/**
 * Deliberately outside the (app) route group — no sidebar, no app header: the Studio takes the whole viewport. Opened in
 * its own tab from the page library; see components/studio/StudioEditor.tsx.
 */
export default function PageTemplateStudioPage() {
  return <StudioRoute kind="page" />;
}
