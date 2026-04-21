'use client';

import { useState, useCallback }                                   from 'react';
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, useSortable, arrayMove, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS }                                                     from '@dnd-kit/utilities';

// ── Default field values per section type ──────────────────────────────────────
const DEFAULTS = {
  hero:    { heading: '', subheading: '', backgroundImageUrl: '', ctaText: '', ctaLink: '' },
  text:    { heading: '', body: '' },
  gallery: { images: [] },
  contact: { email: '', phone: '', address: '' },
  custom:  { html: '' },
};

const TYPE_LABELS = { hero: '🦸 Hero', text: '📝 Text', gallery: '🖼 Gallery', contact: '📞 Contact', custom: '⚙️ Custom HTML' };

// ── Per-type field form ────────────────────────────────────────────────────────

function SectionFields({ section, onChange }) {
  const up = (field) => (e) => onChange({ ...section, [field]: e.target.value });

  const inputCls =
    'w-full px-3 py-2 rounded-lg bg-admin-bg border border-admin-border text-admin-text text-sm ' +
    'placeholder-admin-muted/40 focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-transparent';

  const labelCls = 'block text-xs font-medium text-admin-muted mb-1';

  switch (section.type) {
    case 'hero':
      return (
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className={labelCls}>Heading</label>
            <input className={inputCls} value={section.heading} onChange={up('heading')} placeholder="Main heading" />
          </div>
          <div className="col-span-2">
            <label className={labelCls}>Subheading</label>
            <input className={inputCls} value={section.subheading} onChange={up('subheading')} placeholder="Supporting text" />
          </div>
          <div className="col-span-2">
            <label className={labelCls}>Background Image URL</label>
            <input className={inputCls} value={section.backgroundImageUrl} onChange={up('backgroundImageUrl')} placeholder="https://..." />
          </div>
          <div>
            <label className={labelCls}>CTA Text</label>
            <input className={inputCls} value={section.ctaText} onChange={up('ctaText')} placeholder="Get Started" />
          </div>
          <div>
            <label className={labelCls}>CTA Link</label>
            <input className={inputCls} value={section.ctaLink} onChange={up('ctaLink')} placeholder="/contact" />
          </div>
        </div>
      );

    case 'text':
      return (
        <div className="space-y-3">
          <div>
            <label className={labelCls}>Heading</label>
            <input className={inputCls} value={section.heading} onChange={up('heading')} placeholder="Section heading" />
          </div>
          <div>
            <label className={labelCls}>Body</label>
            <textarea
              className={`${inputCls} min-h-[120px] resize-y`}
              value={section.body}
              onChange={up('body')}
              placeholder="Section content…"
            />
          </div>
        </div>
      );

    case 'gallery':
      return (
        <div className="space-y-3">
          {(section.images ?? []).map((img, i) => (
            <div key={i} className="flex gap-2 items-start">
              <div className="flex-1 space-y-1.5">
                <input
                  className={inputCls}
                  value={img.url}
                  placeholder="Image URL"
                  onChange={(e) => {
                    const imgs = [...section.images];
                    imgs[i] = { ...img, url: e.target.value };
                    onChange({ ...section, images: imgs });
                  }}
                />
                <input
                  className={inputCls}
                  value={img.caption}
                  placeholder="Caption (optional)"
                  onChange={(e) => {
                    const imgs = [...section.images];
                    imgs[i] = { ...img, caption: e.target.value };
                    onChange({ ...section, images: imgs });
                  }}
                />
              </div>
              <button
                onClick={() => onChange({ ...section, images: section.images.filter((_, j) => j !== i) })}
                className="mt-1 text-red-400 hover:text-red-300 transition-colors text-lg leading-none"
                aria-label="Remove image"
              >
                ×
              </button>
            </div>
          ))}
          <button
            onClick={() => onChange({ ...section, images: [...(section.images ?? []), { url: '', caption: '' }] })}
            className="text-brand-400 hover:text-brand-300 text-sm font-medium transition-colors"
          >
            + Add Image
          </button>
        </div>
      );

    case 'contact':
      return (
        <div className="space-y-3">
          {['email', 'phone', 'address'].map((f) => (
            <div key={f}>
              <label className={labelCls}>{f.charAt(0).toUpperCase() + f.slice(1)}</label>
              <input className={inputCls} value={section[f]} onChange={up(f)} placeholder={f} />
            </div>
          ))}
        </div>
      );

    case 'custom':
      return (
        <div>
          <label className={labelCls}>
            Custom HTML
            <span className="ml-2 text-amber-400 font-normal">⚠ Script tags are stripped on render.</span>
          </label>
          <textarea
            className={`${inputCls} min-h-[160px] resize-y font-mono text-xs`}
            value={section.html}
            onChange={up('html')}
            placeholder="<div>Your HTML here</div>"
            spellCheck={false}
          />
        </div>
      );

    default:
      return <p className="text-admin-muted text-sm">Unknown section type: {section.type}</p>;
  }
}

// ── Live preview ───────────────────────────────────────────────────────────────

function SectionPreview({ section }) {
  switch (section.type) {
    case 'hero':
      return (
        <div className="bg-gray-800 rounded-lg p-4 text-center text-sm">
          {section.backgroundImageUrl && (
            <div className="text-admin-muted text-xs mb-2">🖼 {section.backgroundImageUrl}</div>
          )}
          <h3 className="font-bold text-white text-base">{section.heading || 'Heading'}</h3>
          {section.subheading && <p className="text-gray-400 text-xs mt-1">{section.subheading}</p>}
          {section.ctaText && (
            <span className="mt-2 inline-block px-3 py-1 bg-brand-600 text-white text-xs rounded-lg">
              {section.ctaText}
            </span>
          )}
        </div>
      );
    case 'text':
      return (
        <div className="space-y-1 text-sm">
          <p className="font-semibold text-admin-text">{section.heading || 'Heading'}</p>
          <p className="text-admin-muted text-xs line-clamp-3">{section.body || 'Body text…'}</p>
        </div>
      );
    case 'gallery':
      return (
        <p className="text-admin-muted text-sm">
          🖼 {(section.images ?? []).length} image(s)
        </p>
      );
    case 'contact':
      return (
        <div className="text-xs text-admin-muted space-y-0.5">
          {section.email   && <p>✉ {section.email}</p>}
          {section.phone   && <p>📞 {section.phone}</p>}
          {section.address && <p>📍 {section.address}</p>}
        </div>
      );
    case 'custom':
      return (
        <p className="text-admin-muted text-xs font-mono truncate">
          {section.html || '<empty>'}
        </p>
      );
    default:
      return null;
  }
}

// ── Sortable section item ──────────────────────────────────────────────────────

function SortableSection({ section, onUpdate, onRemove, expanded, onToggle }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: section.id });

  const style = {
    transform:  CSS.Transform.toString(transform),
    transition,
    opacity:    isDragging ? 0.5 : 1,
    zIndex:     isDragging ? 10 : 'auto',
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="bg-admin-bg border border-admin-border rounded-xl overflow-hidden"
    >
      {/* Header bar */}
      <div className="flex items-center gap-3 px-4 py-3">
        {/* Drag handle */}
        <button
          {...attributes}
          {...listeners}
          className="cursor-grab active:cursor-grabbing text-admin-muted hover:text-admin-text transition-colors"
          aria-label="Drag to reorder"
        >
          ⠿
        </button>

        <span className="text-sm font-medium text-admin-text flex-1">
          {TYPE_LABELS[section.type] ?? section.type}
        </span>

        {/* Collapsed preview */}
        {!expanded && (
          <span className="text-xs text-admin-muted truncate max-w-[200px]">
            {section.heading || section.html?.slice(0, 40) || '—'}
          </span>
        )}

        <button
          onClick={onToggle}
          className="text-admin-muted hover:text-admin-text transition-colors text-sm"
        >
          {expanded ? '▲' : '▼'}
        </button>
        <button
          onClick={() => onRemove(section.id)}
          className="text-red-400 hover:text-red-300 transition-colors text-lg leading-none"
          aria-label="Remove section"
        >
          ×
        </button>
      </div>

      {/* Expanded: fields + preview side-by-side */}
      {expanded && (
        <div className="border-t border-admin-border grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-admin-border">
          {/* Fields */}
          <div className="p-4">
            <SectionFields section={section} onChange={onUpdate} />
          </div>
          {/* Live preview */}
          <div className="p-4">
            <p className="text-xs font-medium text-admin-muted uppercase tracking-wider mb-3">Preview</p>
            <SectionPreview section={section} />
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main export ────────────────────────────────────────────────────────────────

/**
 * @param {{ sections: Array, onChange: function(Array): void }} props
 */
export default function SectionEditor({ sections = [], onChange }) {
  const [expandedId, setExpandedId] = useState(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } })
  );

  const handleDragEnd = useCallback(({ active, over }) => {
    if (!over || active.id === over.id) return;
    const oldIdx = sections.findIndex((s) => s.id === active.id);
    const newIdx = sections.findIndex((s) => s.id === over.id);
    if (oldIdx === -1 || newIdx === -1) return;
    onChange(arrayMove(sections, oldIdx, newIdx));
  }, [sections, onChange]);

  function addSection(type) {
    const id         = crypto.randomUUID();
    const newSection = { id, type, ...DEFAULTS[type] };
    onChange([...sections, newSection]);
    setExpandedId(id);
  }

  function updateSection(updated) {
    onChange(sections.map((s) => (s.id === updated.id ? updated : s)));
  }

  function removeSection(id) {
    onChange(sections.filter((s) => s.id !== id));
    if (expandedId === id) setExpandedId(null);
  }

  return (
    <div className="space-y-4">
      {/* Drag-and-drop list */}
      {sections.length > 0 && (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleDragEnd}
        >
          <SortableContext items={sections.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            <div className="space-y-2">
              {sections.map((section) => (
                <SortableSection
                  key={section.id}
                  section={section}
                  onUpdate={updateSection}
                  onRemove={removeSection}
                  expanded={expandedId === section.id}
                  onToggle={() => setExpandedId((id) => (id === section.id ? null : section.id))}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {sections.length === 0 && (
        <div className="border-2 border-dashed border-admin-border rounded-xl p-8 text-center text-admin-muted text-sm">
          No sections yet. Add one below.
        </div>
      )}

      {/* Add section buttons */}
      <div>
        <p className="text-xs font-medium text-admin-muted uppercase tracking-wider mb-2">Add Section</p>
        <div className="flex flex-wrap gap-2">
          {Object.entries(TYPE_LABELS).map(([type, label]) => (
            <button
              key={type}
              onClick={() => addSection(type)}
              className="px-3 py-1.5 rounded-lg bg-admin-bg border border-admin-border text-sm
                         text-admin-text hover:border-brand-500/50 hover:text-brand-400 transition-colors"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}