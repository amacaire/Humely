"use client";

import { IdentityList } from '../../../../components/sentinel/IdentityList';
import { PageHeader } from '../../../../components/sentinel/ui';

export default function SentinelIdentitiesPage() {
  return (
    <div className="space-y-5">
      <PageHeader title="Comptes" description="L’inventaire tel que collecté dans chaque source. Un compte cloud et un compte local restent deux lignes, même s’ils appartiennent à la même personne." />
      <IdentityList />
    </div>
  );
}
