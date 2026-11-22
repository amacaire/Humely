'use client';

import { DirectoryIntegrationCard } from './DirectoryIntegrationCard';

/** The Microsoft 365 directories of the organisation (kept as an entry point: the card itself is shared with Google Workspace). */
export function MicrosoftIntegrationCard() {
  return <DirectoryIntegrationCard provider="microsoft" />;
}

/** The Google Workspace directories of the organisation: same card, same journey, read-only directory access (never a sign-in). */
export function GoogleWorkspaceIntegrationCard() {
  return <DirectoryIntegrationCard provider="google" />;
}
