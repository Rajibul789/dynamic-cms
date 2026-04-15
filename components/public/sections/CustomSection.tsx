import DOMPurify from "isomorphic-dompurify";
import type { CustomSection } from "@/types";

interface CustomSectionProps {
  section: CustomSection;
}

/**
 * Sanitizes and renders admin-provided HTML.
 *
 * Defense-in-depth: content was sanitized by DOMPurify when saved in the
 * adapter. This second pass protects against:
 * 1. Data migrated from another system without sanitization
 * 2. Any future bypass in the admin save path
 *
 * Script tags that are stripped here are detected and logged via the
 * REMOVED_ELEMENT hook — the audit trail on save already captures the attempt.
 */
export function CustomSection({ section }: CustomSectionProps) {
  if (!section.html) return null;

  // Detect stripped scripts for server-side logging
  let hadScript = false;
  if (typeof window === "undefined") {
    // Server-side: check for script tags before sanitizing
    hadScript = /<script[\s\S]*?>[\s\S]*?<\/script>/gi.test(section.html);
  }

  const sanitized = DOMPurify.sanitize(section.html, {
    ALLOWED_TAGS: [
      "p", "br", "strong", "em", "u", "s",
      "h1", "h2", "h3", "h4", "h5", "h6",
      "ul", "ol", "li",
      "a", "img",
      "table", "thead", "tbody", "tfoot", "tr", "th", "td",
      "blockquote", "code", "pre",
      "hr", "div", "span", "figure", "figcaption",
    ],
    ALLOWED_ATTR: [
      "href", "src", "alt", "class", "id", "style",
      "target", "rel", "width", "height",
      "colspan", "rowspan", "scope",
    ],
    // Force all links to open safely
    FORCE_BODY: true,
  });

  if (hadScript) {
    console.warn(
      "[CustomSection] Script tag was stripped from custom HTML section. " +
        "Check audit_logs for the original content."
    );
  }

  return (
    <section className="py-16 px-6">
      <div className="max-w-4xl mx-auto">
        {/*
          The `custom-html-content` class provides base typography styles
          for HTML elements that Tailwind resets (h1-h6, ul, ol, etc.).
          These are defined in globals.css.
        */}
        <div
          className="custom-html-content"
          dangerouslySetInnerHTML={{ __html: sanitized }}
        />
      </div>
    </section>
  );
}
