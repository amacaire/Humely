"use client";

import { SettingsPageHeader } from '../../../../../components/settings/SettingsPageHeader';
import { MicrosoftIntegrationCard } from '../../../../../components/integrations/MicrosoftIntegrationCard';
import { SentinelIntegrationCard } from '../../../../../components/integrations/SentinelIntegrationCard';

export default function OrganizationIntegrationsPage() {
  return (
    <div className="space-y-6">
      <SettingsPageHeader title="Intégrations" description="Connectez Humely aux outils déjà utilisés par votre organisation." />
      <MicrosoftIntegrationCard />
      <SentinelIntegrationCard />
    </div>
  );
}
