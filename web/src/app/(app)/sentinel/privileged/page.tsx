"use client";

import { IdentityList } from '../../../../components/sentinel/IdentityList';
import { PageHeader } from '../../../../components/sentinel/ui';

export default function SentinelPrivilegedPage() {
  return (
    <div className="space-y-5">
      <PageHeader title="Comptes privilégiés" description="Les comptes détenant un rôle d’annuaire suivi ou membres d’un groupe sensible, tels qu’observés. Limité aux sources et au domaine réellement collectés : ce n’est pas un inventaire de toute la forêt." />
      <IdentityList privilegedOnly />
    </div>
  );
}
