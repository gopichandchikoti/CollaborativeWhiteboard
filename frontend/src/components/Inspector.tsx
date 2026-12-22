import { useEffect, useRef, useState } from 'react';
import { Copy, Layers, Trash2 } from 'lucide-react';
import { BoardItem } from '../types/board';
import { t } from '../lib/content';
import { IconButton } from './ui';
import { resizeItem } from './Canvas/viewport';
import { moveItem } from './Canvas/geometry';

interface InspectorProps {
  item: BoardItem;
  onChange: (item: BoardItem) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  editing: boolean;
  onFront: () => void;
  onBack: () => void;
}
export function Inspector({ item, onChange, onDelete, onDuplicate, editing, onFront, onBack }: InspectorProps) {
  const form = useRef<HTMLFormElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const [saves, setSaves] = useState(0);
  useEffect(() => {
    if (editing) text.current?.focus();
  }, [editing, item.id]);
  // Fields the person has typed in keep their text; resetting after a save lets them follow other people's edits again.
  useEffect(() => form.current?.reset(), [saves]);
  return (
    <aside className="inspector" aria-label={t('selection.title')}>
      <div className="inspector-heading">
        <strong>{t(`tool.${item.type}`)}</strong>
        <div>
          <IconButton label={t('selection.duplicate')} onClick={onDuplicate}>
            <Copy size={16} />
          </IconButton>
          <IconButton label={t('selection.delete')} onClick={onDelete}>
            <Trash2 size={16} />
          </IconButton>
        </div>
      </div>
      <form
        key={item.id}
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const moved = moveItem(item, { x: Number(data.get('x')) - item.x, y: Number(data.get('y')) - item.y });
          const resized = resizeItem(moved, {
            x: moved.x + Number(data.get('width')),
            y: moved.y + Number(data.get('height')),
          });
          onChange({ ...resized, text: String(data.get('text') ?? item.text ?? '') });
          setSaves((count) => count + 1);
        }}
      >
        {item.type !== 'image' && (
          <label>
            {t('selection.text')}
            <textarea
              ref={text}
              id="object-text"
              name="text"
              rows={3}
              defaultValue={item.text ?? ''}
              maxLength={4000}
            />
          </label>
        )}
        <div className="dimension-grid">
          {(['x', 'y', 'width', 'height'] as const).map((key) => (
            <label key={key}>
              {t(`selection.${key}`)}
              <input
                name={key}
                type="number"
                step="any"
                required
                defaultValue={Math.round(item[key] * 100) / 100}
                min={key === 'width' || key === 'height' ? 20 : -1000000}
                max={key === 'width' || key === 'height' ? 100000 : 1000000}
              />
            </label>
          ))}
        </div>
        <button className="primary-button full-width">{t('common.save')}</button>
      </form>
      <div className="layer-controls">
        <button className="text-button" onClick={onFront}>
          <Layers size={15} />
          {t('selection.front')}
        </button>
        <button className="text-button" onClick={onBack}>
          {t('selection.back')}
        </button>
      </div>
    </aside>
  );
}
