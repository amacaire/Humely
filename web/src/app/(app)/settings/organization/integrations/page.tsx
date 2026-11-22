"use client";

import { useT } from '../../../../../lib/i18n';
import { SettingsPageHeader } from '../../../../../components/settings/SettingsPageHeader';
import { GoogleWorkspaceIntegrationCard, MicrosoftIntegrationCard } from '../../../../../components/integrations/MicrosoftIntegrationCard';
import { SentinelIntegrationCard } from '../../../../../components/integrations/SentinelIntegrationCard';

export default function OrganizationIntegrationsPage() {
  const t = useT();
  return (
    <div className="space-y-6">
      <SettingsPageHeader title={t('Intégrations')} description={t('Connectez Humely aux outils déjà utilisés par votre organisation.')} />
      <MicrosoftIntegrationCard />
      <GoogleWorkspaceIntegrationCard />
      <SentinelIntegrationCard />
    </div>
  );
}
