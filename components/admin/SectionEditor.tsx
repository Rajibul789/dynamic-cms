"use client";

import { useState, useEffect, useRef } from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Section, SectionType } from "@/types";

// ── Each section gets a local DnD ID (not persisted) ─────────────────────────

type SectionWithId = Section & { _dndId: string };

function addDndIds(sections: Section[]): SectionWithId[] {
  return sections.map((s) => ({ ...s, _dndId: crypto.randomUUID() }));
}

function stripDndIds(sections: SectionWithId[]): Section[] {
  return sections.map(({ _dndId: _removed, ...s }) => s as Section);
}

// ── Sortable item wrapper ─────────────────────────────────────────────────────

function SortableItem({
  id,
  children,
}: {
  id: string;
  children: React.ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.4 : 1,
        zIndex: isDragging ? 1 : 0,
        position: "relative",
      }}
      className="border border-surface-200 rounded-xl bg-white shadow-card overflow-hidden"
    >
      <div
        {...attributes}
        {...listeners}
        className="absolute left-0 top-0 bottom-0 w-8 flex items-center justify-center cursor-grab active:cursor-grabbing text-surface-300 hover:text-surface-500 hover:bg-surface-50 transition-colors"
        aria-label="Drag to reorder section"
      >
        <svg
          width="12"
          height="20"
          viewBox="0 0 12 20"
          fill="currentColor"
          aria-hidden="true"
        >
          <circle cx="2" cy="4" r="2" />
          <circle cx="10" cy="4" r="2" />
          <circle cx="2" cy="10" r="2" />
          <circle cx="10" cy="10" r="2" />
          <circle cx="2" cy="16" r="2" />
          <circle cx="10" cy="16" r="2" />
        </svg>
      </div>
      {children}
    </div>
  );
}

// ── Section field editors ─────────────────────────────────────────────────────

function HeroEditor({
  section,
  onChange,
}: {
  section: Section & { type: "hero" };
  onChange: (s: Section) => void;
}) {
  const u = (field: string, value: string) =>
    onChange({ ...section, [field]: value });
  return (
    <div className="space-y-3">
      <div>
        <label className="form-label">Heading</label>
        <input
          className="form-input"
          value={section.heading}
          onChange={(e) => u("heading", e.target.value)}
          placeholder="Main heading"
        />
      </div>
      <div>
        <label className="form-label">Subheading</label>
        <input
          className="form-input"
          value={section.subheading}
          onChange={(e) => u("subheading", e.target.value)}
          placeholder="Supporting text"
        />
      </div>
      <div>
        <label className="form-label">Background Image URL</label>
        <input
          className="form-input"
          value={section.backgroundImageUrl}
          onChange={(e) => u("backgroundImageUrl", e.target.value)}
          placeholder="https://…"
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="form-label">CTA Text</label>
          <input
            className="form-input"
            value={section.ctaText}
            onChange={(e) => u("ctaText", e.target.value)}
            placeholder="Get started"
          />
        </div>
        <div>
          <label className="form-label">CTA Link</label>
          <input
            className="form-input"
            value={section.ctaLink}
            onChange={(e) => u("ctaLink", e.target.value)}
            placeholder="/contact"
          />
        </div>
      </div>
    </div>
  );
}

function TextEditor({
  section,
  onChange,
}: {
  section: Section & { type: "text" };
  onChange: (s: Section) => void;
}) {
  return (
    <div className="space-y-3">
      <div>
        <label className="form-label">Heading</label>
        <input
          className="form-input"
          value={section.heading}
          onChange={(e) => onChange({ ...section, heading: e.target.value })}
          placeholder="Section heading"
        />
      </div>
      <div>
        <label className="form-label">Body</label>
        <textarea
          className="form-input min-h-[120px] resize-y"
          value={section.body}
          onChange={(e) => onChange({ ...section, body: e.target.value })}
          placeholder="Section content…"
        />
      </div>
    </div>
  );
}

function GalleryEditor({
  section,
  onChange,
}: {
  section: Section & { type: "gallery" };
  onChange: (s: Section) => void;
}) {
  const addImage = () =>
    onChange({
      ...section,
      images: [...section.images, { url: "", caption: "" }],
    });
  const removeImage = (i: number) =>
    onChange({
      ...section,
      images: section.images.filter((_, idx) => idx !== i),
    });
  const updateImage = (
    i: number,
    field: "url" | "caption",
    val: string
  ) =>
    onChange({
      ...section,
      images: section.images.map((img, idx) =>
        idx === i ? { ...img, [field]: val } : img
      ),
    });

  return (
    <div className="space-y-3">
      {section.images.map((img, i) => (
        <div key={i} className="flex gap-2 items-start">
          <div className="flex-1 space-y-2">
            <input
              className="form-input text-sm"
              value={img.url}
              onChange={(e) => updateImage(i, "url", e.target.value)}
              placeholder="Image URL"
            />
            <input
              className="form-input text-sm"
              value={img.caption}
              onChange={(e) => updateImage(i, "caption", e.target.value)}
              placeholder="Caption (optional)"
            />
          </div>
          <button
            type="button"
            onClick={() => removeImage(i)}
            className="btn-ghost text-danger-DEFAULT p-2 mt-1"
            title="Remove image"
          >
            ✕
          </button>
        </div>
      ))}
      <button type="button" onClick={addImage} className="btn-secondary text-sm">
        + Add Image
      </button>
    </div>
  );
}

function ContactEditor({
  section,
  onChange,
}: {
  section: Section & { type: "contact" };
  onChange: (s: Section) => void;
}) {
  const u = (field: string, value: string) =>
    onChange({ ...section, [field]: value });
  return (
    <div className="space-y-3">
      <div>
        <label className="form-label">Email</label>
        <input
          className="form-input"
          type="email"
          value={section.email}
          onChange={(e) => u("email", e.target.value)}
        />
      </div>
      <div>
        <label className="form-label">Phone</label>
        <input
          className="form-input"
          value={section.phone}
          onChange={(e) => u("phone", e.target.value)}
        />
      </div>
      <div>
        <label className="form-label">Address</label>
        <textarea
          className="form-input"
          value={section.address}
          onChange={(e) => u("address", e.target.value)}
          rows={2}
        />
      </div>
    </div>
  );
}

function CustomEditor({
  section,
  onChange,
}: {
  section: Section & { type: "custom" };
  onChange: (s: Section) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="rounded-lg bg-warning-light border border-warning-DEFAULT/30 px-3 py-2 text-xs text-warning-dark flex gap-2">
        <span aria-hidden="true">⚠️</span>
        <span>
          Script tags and dangerous attributes are automatically stripped before
          saving.
        </span>
      </div>
      <textarea
        className="form-input font-mono text-sm min-h-[160px] resize-y"
        value={section.html}
        onChange={(e) => onChange({ ...section, html: e.target.value })}
        placeholder="<div>Custom HTML content…</div>"
      />
    </div>
  );
}

// ── Section type metadata ─────────────────────────────────────────────────────

const SECTION_LABELS: Record<SectionType, string> = {
  hero:    "🦸 Hero Banner",
  text:    "📝 Text Block",
  gallery: "🖼️ Image Gallery",
  contact: "📬 Contact Info",
  custom:  "🔧 Custom HTML",
};

const SECTION_DEFAULTS: Record<SectionType, Section> = {
  hero:    { type: "hero", heading: "", subheading: "", backgroundImageUrl: "", ctaText: "", ctaLink: "" },
  text:    { type: "text", heading: "", body: "" },
  gallery: { type: "gallery", images: [] },
  contact: { type: "contact", email: "", phone: "", address: "" },
  custom:  { type: "custom", html: "" },
};

// ── Main SectionEditor component ──────────────────────────────────────────────

interface SectionEditorProps {
  sections: Section[];
  onChange: (sections: Section[]) => void;
}

export function SectionEditor({ sections, onChange }: SectionEditorProps) {
  const [items, setItems] = useState<SectionWithId[]>(() =>
    addDndIds(sections)
  );
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [showTypeMenu, setShowTypeMenu] = useState(false);

  // FIX: Sync internal `items` state when the `sections` prop changes externally.
  //
  // Bug scenario: navigating from edit Page A → edit Page B while Page A's
  // sections are cached in the store. The store sets currentPage=null then
  // currentPage=PageB. The edit page unmounts PageForm (showing loader) then
  // remounts it with PageB's data. On remount, `useState(() => addDndIds(sections))`
  // runs with PageB's sections — this is correct.
  //
  // However, to guard against any future scenario where sections prop changes
  // AFTER mount (e.g., external refresh), we compare by serialised content and
  // reset the internal state if a meaningful external change is detected.
  // We use a ref to track the previous external value to avoid resetting on
  // every parent render that happens to create a new array reference.
  const prevExternalRef = useRef<string>(JSON.stringify(sections));

  useEffect(() => {
    const serialized = JSON.stringify(sections);
    if (serialized !== prevExternalRef.current) {
      prevExternalRef.current = serialized;
      // Only sync if the new sections differ from what the user is currently editing.
      // Comparing serialised current items (stripped of DnD IDs) vs new prop prevents
      // overwriting in-progress user edits with an identical server snapshot.
      const currentStripped = JSON.stringify(stripDndIds(items));
      if (currentStripped !== serialized) {
        setItems(addDndIds(sections));
        setExpanded(new Set()); // collapse all on external reset
      }
    }
  }, [sections]); // eslint-disable-line react-hooks/exhaustive-deps
  // ^ items intentionally omitted: including it would cause an infinite loop
  //   (commit → onChange → parent re-render → sections prop → effect → setItems → ...)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const commit = (next: SectionWithId[]) => {
    setItems(next);
    onChange(stripDndIds(next));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = items.findIndex((s) => s._dndId === active.id);
    const newIndex = items.findIndex((s) => s._dndId === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      commit(arrayMove(items, oldIndex, newIndex));
    }
  };

  const addSection = (type: SectionType) => {
    const newSection: SectionWithId = {
      ...SECTION_DEFAULTS[type],
      _dndId: crypto.randomUUID(),
    };
    const next = [...items, newSection];
    commit(next);
    setExpanded((e) => new Set([...e, newSection._dndId]));
    setShowTypeMenu(false);
  };

  const updateSection = (id: string, updated: Section) => {
    commit(items.map((s) => (s._dndId === id ? { ...updated, _dndId: id } : s)));
  };

  const deleteSection = (id: string) => {
    commit(items.filter((s) => s._dndId !== id));
    setExpanded((e) => {
      const n = new Set(e);
      n.delete(id);
      return n;
    });
  };

  const toggleExpand = (id: string) => {
    setExpanded((e) => {
      const n = new Set(e);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  const renderEditor = (section: Section, id: string) => {
    const props = { onChange: (s: Section) => updateSection(id, s) };
    switch (section.type) {
      case "hero":    return <HeroEditor    section={section} {...props} />;
      case "text":    return <TextEditor    section={section} {...props} />;
      case "gallery": return <GalleryEditor section={section} {...props} />;
      case "contact": return <ContactEditor section={section} {...props} />;
      case "custom":  return <CustomEditor  section={section} {...props} />;
    }
  };

  return (
    <div className="space-y-3">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext
          items={items.map((s) => s._dndId)}
          strategy={verticalListSortingStrategy}
        >
          {items.map((section) => {
            const isOpen = expanded.has(section._dndId);
            return (
              <SortableItem key={section._dndId} id={section._dndId}>
                <div className="pl-8 pr-2">
                  {/* Header row */}
                  <div className="flex items-center justify-between py-3 pr-2">
                    <button
                      type="button"
                      onClick={() => toggleExpand(section._dndId)}
                      className="flex items-center gap-2 text-left flex-1 min-w-0"
                    >
                      <span className="text-xs font-medium text-surface-500 uppercase tracking-wide shrink-0">
                        {SECTION_LABELS[section.type]}
                      </span>
                      {section.type === "hero" && section.heading && (
                        <span className="text-sm text-surface-700 truncate">
                          — {section.heading}
                        </span>
                      )}
                      {section.type === "text" && section.heading && (
                        <span className="text-sm text-surface-700 truncate">
                          — {section.heading}
                        </span>
                      )}
                      <span className="ml-auto shrink-0 text-surface-400 text-xs">
                        {isOpen ? "▲" : "▼"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSection(section._dndId)}
                      className="btn-ghost text-xs text-danger-DEFAULT hover:bg-danger-light ml-2 shrink-0 py-1 px-2"
                    >
                      Remove
                    </button>
                  </div>

                  {/* Field editors */}
                  {isOpen && (
                    <div className="pb-4 pr-2 border-t border-surface-100 pt-3">
                      {renderEditor(section, section._dndId)}
                    </div>
                  )}
                </div>
              </SortableItem>
            );
          })}
        </SortableContext>
      </DndContext>

      {/* Add section control */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowTypeMenu((v) => !v)}
          className="btn-secondary w-full text-sm"
        >
          + Add Section
        </button>
        {showTypeMenu && (
          <div className="absolute top-full left-0 right-0 mt-1 bg-white border border-surface-200 rounded-xl shadow-elevated z-50 overflow-hidden animate-fade-in">
            {(Object.keys(SECTION_LABELS) as SectionType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => addSection(type)}
                className="w-full text-left px-4 py-3 text-sm hover:bg-surface-50 transition-colors border-b border-surface-100 last:border-0"
              >
                {SECTION_LABELS[type]}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
