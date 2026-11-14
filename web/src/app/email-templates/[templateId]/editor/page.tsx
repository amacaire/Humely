"use client";

import { StudioRoute } from '../../../../components/studio/StudioRoute';

/** The e-mail counterpart of the page Studio — the same editor (components/studio/StudioEditor.tsx), `kind="email"`. */
export default function EmailTemplateStudioPage() {
  return <StudioRoute kind="email" />;
}
