"use client";

import { TEXT } from '../../../lib/training';
import { CourseCatalog } from '../../../components/training/CourseCatalog';

/** The Humely library: courses provided and maintained by Humely. The organization's own courses live in "Mes formations". */
export default function CourseLibraryPage() {
  return (
    <CourseCatalog
      scope="PLATFORM"
      title={TEXT.library.title}
      subtitle={TEXT.library.subtitle}
      emptyTitle="Aucune formation disponible"
      emptyText="Aucune formation Humely n’est disponible pour le moment."
    />
  );
}
