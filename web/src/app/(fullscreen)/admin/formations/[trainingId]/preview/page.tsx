"use client";

import { CoursePreview } from '../../../../../../components/course-player/CoursePreview';
import { PLATFORM_SCOPE } from '../../../../../../lib/training-scope';

export default function AdminCoursePreviewPage() {
  return <CoursePreview scope={PLATFORM_SCOPE} />;
}
