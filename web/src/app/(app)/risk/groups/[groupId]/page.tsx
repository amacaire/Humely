"use client";

import { useParams } from 'next/navigation';
import { RiskDashboard } from '../../../../../components/risk/RiskDashboard';
import { GroupHeading } from '../../../../../components/risk/group/GroupHeading';

export default function RiskGroupPage() {
  const params = useParams<{ groupId: string }>();
  return (
    <div className="space-y-5">
      <RiskDashboard groupId={params.groupId} heading={(group) => <GroupHeading group={group} />} />
    </div>
  );
}
