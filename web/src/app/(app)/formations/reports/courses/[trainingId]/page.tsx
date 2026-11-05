"use client";

import { useParams } from 'next/navigation';
import { ReportDetail } from '../../../../../../components/training-report/ReportDetail';

export default function CourseReportPage() {
  const { trainingId } = useParams<{ trainingId: string }>();
  return <ReportDetail kind="course" id={trainingId} />;
}
