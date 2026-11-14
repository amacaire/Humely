"use client";

import type { DocumentItem } from '../../lib/course-content';
import type { TrainingScopeConfig } from '../../lib/training-scope';
import { useCourseFileUrl } from './course-files';
import { fieldClass, labelClass } from './field-styles';
import { FileSlot } from './FileSlot';

/** A PDF (charter, procedure…) the learner can open and save. The file goes to private storage; the course only keeps its id. */
export function DocumentEditor({ item, onChange, scope, trainingId }: { item: DocumentItem; onChange: (item: DocumentItem) => void; scope: TrainingScopeConfig; trainingId: string }) {
  const openUrl = useCourseFileUrl(item.assetId);
  return (
    <div className="space-y-6 p-6 sm:p-8">
      <div>
        <label htmlFor="doc-title" className={labelClass}>Titre</label>
        <input id="doc-title" value={item.title} onChange={(e) => onChange({ ...item, title: e.target.value })} maxLength={200} placeholder="Ex. Charte d’utilisation des outils informatiques" className={`mt-1.5 ${fieldClass}`} />
      </div>
      <div>
        <label htmlFor="doc-desc" className={labelClass}>Description</label>
        <textarea id="doc-desc" value={item.description} onChange={(e) => onChange({ ...item, description: e.target.value })} maxLength={2000} rows={3} placeholder="À quoi sert ce document, et ce que l’apprenant doit en retenir." className={`mt-1.5 ${fieldClass}`} />
      </div>
      <FileSlot
        id="doc-file" label="Fichier PDF" kind="document" accept="application/pdf,.pdf" maxBytes={20 * 1024 * 1024}
        current={item.assetId ? { name: item.fileName || 'Document.pdf', size: item.fileSize } : null}
        hint="PDF, 20 Mo au maximum. Le fichier reste privé : seules les personnes à qui la formation est assignée peuvent l’ouvrir."
        scope={scope} trainingId={trainingId} openUrl={openUrl}
        onUploaded={(file) => onChange({ ...item, assetId: file.assetId, fileName: file.name, fileSize: file.size })}
        onRemove={() => onChange({ ...item, assetId: '', fileName: '', fileSize: 0 })}
      />
    </div>
  );
}
