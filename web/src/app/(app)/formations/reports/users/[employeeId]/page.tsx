"use client";

import { useParams } from 'next/navigation';
import { ReportDetail } from '../../../../../../components/training-report/ReportDetail';

export default function UserReportPage() {
  const { employeeId } = useParams<{ employeeId: string }>();
  return <ReportDetail kind="user" id={employeeId} />;
}
