"use client";

import { TEXT_STYLES, TEXT_STYLE_HINT, TEXT_STYLE_LABEL, styleOf, type TextItem, type TextStyle } from '../../lib/text-style';
import type { TrainingScopeConfig } from '../../lib/training-scope';
import { ChipGroup, type ChipOption } from '../training/ChipGroup';
import { hintClass, labelClass } from './field-styles';
import { PedagogicalEditor } from './PedagogicalEditor';
import { SlideEditor } from './SlideEditor';

const STYLE_OPTIONS: ChipOption<TextStyle>[] = TEXT_STYLES.map((style) => ({ value: style, label: TEXT_STYLE_LABEL[style] }));

/**
 * The one "Texte" content: a style to pick (plain text, a point to retain, a security tip, a point of attention, a recap), then the fields that style needs. Under the
 * hood the content stays the same four types it always was; `onStyleChange` converts between them (the caller offers an undo when something could not be kept).
 */
export function TextEditor({ item, onChange, onStyleChange, scope, trainingId }: { item: TextItem; onChange: (item: TextItem) => void; onStyleChange: (style: TextStyle) => void; scope: TrainingScopeConfig; trainingId: string }) {
  const style = styleOf(item);
  return (
    <div>
      <div className="border-b border-slate-100 dark:border-slate-800 p-5 sm:p-6">
        <span className={labelClass}>Style</span>
        <div className="mt-1.5"><ChipGroup label="Style du texte" options={STYLE_OPTIONS} value={style} onChange={onStyleChange} /></div>
        <p className={hintClass}>{TEXT_STYLE_HINT[style]}</p>
      </div>
      {item.type === 'SLIDE'
        ? <SlideEditor key={item.id} item={item} onChange={onChange} scope={scope} trainingId={trainingId} />
        // The pedagogical editor only edits the fields of the item it is given (it never changes its type), so what it hands back is still one of the text types.
        : <PedagogicalEditor key={item.id} item={item} onChange={(next) => onChange(next as TextItem)} />}
    </div>
  );
}
