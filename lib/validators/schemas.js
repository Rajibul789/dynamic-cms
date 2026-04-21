import { z } from 'zod';

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email:    z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

// ─── Section types ────────────────────────────────────────────────────────────

const heroSchema = z.object({
  type:                z.literal('hero'),
  heading:             z.string().min(1, 'Heading is required'),
  subheading:          z.string().default(''),
  backgroundImageUrl:  z.string().default(''),
  ctaText:             z.string().default(''),
  ctaLink:             z.string().default(''),
});

const textSchema = z.object({
  type:    z.literal('text'),
  heading: z.string().min(1, 'Heading is required'),
  body:    z.string().min(1, 'Body text is required'),
});

const gallerySchema = z.object({
  type:   z.literal('gallery'),
  images: z.array(
    z.object({
      url:     z.string().min(1, 'Image URL required'),
      caption: z.string().default(''),
    }),
  ).default([]),
});

const contactSchema = z.object({
  type:    z.literal('contact'),
  email:   z.string().email().or(z.literal('')).default(''),
  phone:   z.string().default(''),
  address: z.string().default(''),
});

const customSchema = z.object({
  type: z.literal('custom'),
  html: z.string().default(''),
});

// A section is any of the above, plus a local UUID (id) for DnD keying
export const sectionSchema = z.discriminatedUnion('type', [
  heroSchema,
  textSchema,
  gallerySchema,
  contactSchema,
  customSchema,
]).and(z.object({ id: z.string() }));

// ─── Page ─────────────────────────────────────────────────────────────────────

export const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const pageSchema = z.object({
  title: z
    .string()
    .min(1, 'Title is required')
    .max(200, 'Title must be 200 characters or fewer'),
  slug: z
    .string()
    .min(1, 'Slug is required')
    .max(100, 'Slug must be 100 characters or fewer')
    .regex(slugRegex, 'Slug may only contain lowercase letters, numbers, and hyphens'),
  metaDescription: z
    .string()
    .max(160, 'Meta description must be 160 characters or fewer')
    .optional()
    .default(''),
  sections:    z.array(sectionSchema).default([]),
  isPublished: z.boolean().default(false),
});

// ─── Media ────────────────────────────────────────────────────────────────────

export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/svg+xml',
  'application/pdf',
];

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const mediaRecordSchema = z.object({
  url:        z.string().min(1),
  filename:   z.string().min(1),
  mimeType:   z.string().min(1),
  sizeBytes:  z.number().int().positive(),
  uploadedBy: z.string().min(1),
});

// ─── Settings ─────────────────────────────────────────────────────────────────

export const settingsSchema = z.object({
  siteName: z
    .string()
    .min(1, 'Site name is required')
    .max(100),
  logoUrl: z
    .string()
    .url('Must be a valid URL')
    .or(z.literal(''))
    .optional()
    .default(''),
  primaryColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Must be a valid 6-digit hex color (e.g. #3B82F6)')
    .default('#3B82F6'),
  socialLinks: z.object({
    facebook:  z.string().url().or(z.literal('')).optional().default(''),
    twitter:   z.string().url().or(z.literal('')).optional().default(''),
    instagram: z.string().url().or(z.literal('')).optional().default(''),
  }).default({}),
  contactEmail: z
    .string()
    .email('Must be a valid email')
    .or(z.literal(''))
    .optional()
    .default(''),
  footerText: z
    .string()
    .max(500, 'Footer text must be 500 characters or fewer')
    .optional()
    .default(''),
});