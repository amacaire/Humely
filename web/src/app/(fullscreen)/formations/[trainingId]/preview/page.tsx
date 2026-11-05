"use client";

import { useSearchParams } from 'next/navigation';
import { CoursePreview } from '../../../../../components/course-player/CoursePreview';

export default function CoursePreviewPage() {
  // ?published=1 plays the published version (from the library); by default the studio's saved draft.
  const published = useSearchParams().get('published') === '1';
  return <CoursePreview mode={published ? 'published' : 'draft'} />;
}
