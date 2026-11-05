"use client";

import { TEXT } from '../../../lib/training';
import { CourseCatalog } from '../../../components/training/CourseCatalog';

/** The Humely library: courses provided and maintained by Humely. The organization's own courses live in "Mes cours". */
export default function CourseLibraryPage() {
  return (
    <CourseCatalog
      scope="PLATFORM"
      title={TEXT.library.title}
      subtitle={TEXT.library.subtitle}
      emptyTitle="Aucun cours disponible"
      emptyText="Aucun cours Humely n’est disponible pour le moment."
    />
  );
}
