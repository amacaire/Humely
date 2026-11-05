"use client";

import { useAuth } from '../../../../../lib/auth-context';
import { StudioPage } from '../../../../../components/course-studio/StudioPage';

export default function CourseStudioRoute() {
  const { hasPermission } = useAuth();
  return <StudioPage allowed={hasPermission('training.edit')} />;
}
