"use client";

import { useAuth } from '../../../../../../lib/auth-context';
import { PLATFORM_SCOPE } from '../../../../../../lib/training-scope';
import { StudioPage } from '../../../../../../components/course-studio/StudioPage';

/** The very same studio as /formations/:id/edit, on a platform course. Publishing it puts it in every organization's library. */
export default function AdminCourseStudioPage() {
  const { user } = useAuth();
  return <StudioPage scope={PLATFORM_SCOPE} allowed={Boolean(user?.isPlatformAdmin)} />;
}
