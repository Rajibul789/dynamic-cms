import { z } from "zod";

// ── Auth ──────────────────────────────────────────────────────────────────────

export const LoginSchema = z.object({
  email: z
    .string()
    .min(1, "Email is required")
    .email("Enter a valid email address"),
  password: z
    .string()
    .min(1, "Password is required")
    .min(8, "Password must be at least 8 characters"),
});

export type LoginInput = z.infer<typeof LoginSchema>;

// ── Sections ──────────────────────────────────────────────────────────────────

export const HeroSectionSchema = z.object({
  type: z.literal("hero"),
  heading: z.string().min(1, "Heading is required").max(200),
  subheading: z.string().max(500).default(""),
  backgroundImageUrl: z.string().url("Must be a valid URL").or(z.literal("")).default(""),
  ctaText: z.string().max(100).default(""),
  ctaLink: z.string().max(500).default(""),
});

export const TextSectionSchema = z.object({
  type: z.literal("text"),
  heading: z.string().min(1, "Heading is required").max(200),
  body: z.string().min(1, "Body content is required"),
});

export const GalleryImageSchema = z.object({
  url: z.string().url("Must be a valid URL"),
  caption: z.string().max(300).default(""),
});

export const GallerySectionSchema = z.object({
  type: z.literal("gallery"),
  images: z
    .array(GalleryImageSchema)
    .min(1, "Add at least one image")
    .max(50, "Maximum 50 images per gallery"),
});

export const ContactSectionSchema = z.object({
  type: z.literal("contact"),
  email: z.string().email("Must be a valid email").or(z.literal("")).default(""),
  phone: z.string().max(30).default(""),
  address: z.string().max(500).default(""),
});

export const CustomSectionSchema = z.object({
  type: z.literal("custom"),
  html: z.string().min(1, "HTML content is required"),
});

export const SectionSchema = z.discriminatedUnion("type", [
  HeroSectionSchema,
  TextSectionSchema,
  GallerySectionSchema,
  ContactSectionSchema,
  CustomSectionSchema,
]);

// ── Page ──────────────────────────────────────────────────────────────────────

export const SlugSchema = z
  .string()
  .min(1, "Slug is required")
  .max(100)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    "Slug must be lowercase letters, numbers, and hyphens only"
  );

export const PageCreateSchema = z.object({
  title: z.string().min(1, "Title is required").max(200),
  slug: SlugSchema,
  metaDescription: z.string().max(300).default(""),
  sections: z.array(SectionSchema).default([]),
  isPublished: z.boolean().default(false),
});

export const PageUpdateSchema = PageCreateSchema.partial().extend({
  updatedAt: z.string().optional(), // for optimistic lock check
});

export type PageCreateInput = z.infer<typeof PageCreateSchema>;
export type PageUpdateInput = z.infer<typeof PageUpdateSchema>;

// ── Settings ──────────────────────────────────────────────────────────────────

export const SocialLinksSchema = z.object({
  facebook: z.string().url("Must be a valid URL").or(z.literal("")).default(""),
  twitter: z.string().url("Must be a valid URL").or(z.literal("")).default(""),
  instagram: z.string().url("Must be a valid URL").or(z.literal("")).default(""),
});

export const SettingsSchema = z.object({
  siteName: z.string().min(1, "Site name is required").max(100),
  logoUrl: z.string().url("Must be a valid URL").or(z.literal("")).default(""),
  primaryColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Must be a valid hex colour (e.g. #3B82F6)")
    .default("#3B82F6"),
  socialLinks: SocialLinksSchema.default({ facebook: "", twitter: "", instagram: "" }),
  contactEmail: z.string().email("Must be a valid email").or(z.literal("")).default(""),
  footerText: z.string().max(500).default(""),
});

export type SettingsInput = z.infer<typeof SettingsSchema>;

// ── Media Upload ──────────────────────────────────────────────────────────────

const ALLOWED_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "image/svg+xml",
  "application/pdf",
] as const;

export const MediaUploadSchema = z.object({
  filename: z.string().min(1).max(255),
  mimeType: z.enum(ALLOWED_MIME_TYPES, {
    errorMap: () => ({
      message: `Allowed types: ${ALLOWED_MIME_TYPES.join(", ")}`,
    }),
  }),
  sizeBytes: z
    .number()
    .min(1, "File cannot be empty")
    .max(5 * 1024 * 1024, "File must be under 5MB"),
});

export type MediaUploadInput = z.infer<typeof MediaUploadSchema>;

export { ALLOWED_MIME_TYPES };

// ── Pagination / Query ────────────────────────────────────────────────────────

export const PaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PaginationInput = z.infer<typeof PaginationSchema>;
