"use client";

import { TEXT } from '../../../../lib/training';
import { CourseCatalog } from '../../../../components/training/CourseCatalog';

/** "Mes formations": the courses THIS organization created — draft, published (ready to assign) or archived. */
export default function MyCoursesPage() {
  return (
    <CourseCatalog
      scope="ORGANIZATION"
      title={TEXT.mine.title}
      subtitle={TEXT.mine.subtitle}
      emptyTitle="Aucune formation pour le moment"
      emptyText="Votre organisation n’a encore créé aucune formation."
    />
  );
}
