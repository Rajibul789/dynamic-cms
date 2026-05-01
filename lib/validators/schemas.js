import { z } from 'zod';

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email:    z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const signupSchema = z
  .object({
    name:            z.string().min(2, 'Name must be at least 2 characters').max(80),
    email:           z.string().email('Enter a valid email address'),
    password:        z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8),
    role:            z.enum(['customer', 'worker'], { required_error: 'Select a role' }),
    categoryId:      z.string().optional(),
    categoryName:    z.string().optional(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords don't match",
    path:    ['confirmPassword'],
  })
  .refine(
    (d) => d.role !== 'worker' || (!!d.categoryId && d.categoryId.length > 0),
    {
      message: 'Workers must select a service category',
      path:    ['categoryId'],
    },
  );

// ─── Section types ────────────────────────────────────────────────────────────
//
// These schemas validate individual page sections before they are saved to
// Firestore. They are used by:
//   - serializeSections() in lib/adapters/firebase-adapter.js
//   - The page editor form to validate section fields inline
//   - API routes that accept page data
//
// Every section must have an `id` (UUID string) and a `type` string.
// Fields beyond that depend on the section type.

export const heroSectionSchema = z.object({
  id:                 z.string().uuid('Section id must be a valid UUID'),
  type:               z.literal('hero'),
  heading:            z.string().max(200, 'Heading must be 200 characters or fewer').default(''),
  subheading:         z.string().max(400, 'Subheading must be 400 characters or fewer').default(''),
  backgroundImageUrl: z.string().url('Enter a valid image URL').or(z.literal('')).default(''),
  ctaText:            z.string().max(60, 'CTA text must be 60 characters or fewer').default(''),
  ctaLink:            z.string().max(500).default(''),
});

export const textSectionSchema = z.object({
  id:      z.string().uuid('Section id must be a valid UUID'),
  type:    z.literal('text'),
  heading: z.string().max(200, 'Heading must be 200 characters or fewer').default(''),
  body:    z.string().max(10_000, 'Body must be 10,000 characters or fewer').default(''),
});

export const galleryImageSchema = z.object({
  url:     z.string().url('Enter a valid image URL').or(z.literal('')).default(''),
  caption: z.string().max(200, 'Caption must be 200 characters or fewer').default(''),
});

export const gallerySectionSchema = z.object({
  id:      z.string().uuid('Section id must be a valid UUID'),
  type:    z.literal('gallery'),
  heading: z.string().max(200).optional().default(''),
  images:  z.array(galleryImageSchema).max(50, 'Gallery cannot exceed 50 images').default([]),
});

export const contactSectionSchema = z.object({
  id:      z.string().uuid('Section id must be a valid UUID'),
  type:    z.literal('contact'),
  email:   z.string().email('Enter a valid email').or(z.literal('')).default(''),
  phone:   z.string().max(30).default(''),
  address: z.string().max(500).default(''),
});

export const customSectionSchema = z.object({
  id:   z.string().uuid('Section id must be a valid UUID'),
  type: z.literal('custom'),
  html: z.string().max(50_000, 'HTML must be 50,000 characters or fewer').default(''),
});

/**
 * Discriminated union — validates any section by checking its `type` field
 * first, then applying the correct type-specific schema.
 *
 * Usage:
 *   anySectionSchema.parse({ id: '...', type: 'hero', heading: 'Hello' })
 *
 * Returns the validated section with all fields present and defaults applied.
 */
export const anySectionSchema = z.discriminatedUnion('type', [
  heroSectionSchema,
  textSectionSchema,
  gallerySectionSchema,
  contactSectionSchema,
  customSectionSchema,
]);

/**
 * Validates an array of sections.
 * Unknown section types are stripped (not rejected) to allow
 * future section types to be added without breaking existing pages.
 *
 * Usage inside pageSchema and serializeSections():
 *   sectionsArraySchema.parse(rawSections)
 */
export const sectionsArraySchema = z
  .array(z.any())
  .transform((items) => {
    if (!Array.isArray(items)) return [];
    return items
      .map((item) => {
        const result = anySectionSchema.safeParse(item);
        if (result.success) return result.data;
        // Log unknown/invalid sections in dev — strip them in production
        if (process.env.NODE_ENV !== 'production') {
          console.warn('[sectionsArraySchema] Invalid section stripped:', result.error.issues, item);
        }
        return null;
      })
      .filter(Boolean);
  });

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
    .max(100)
    .regex(slugRegex, 'Slug may only contain lowercase letters, numbers, and hyphens'),
  metaDescription: z
    .string()
    .max(160, 'Meta description must be 160 characters or fewer')
    .optional()
    .default(''),
  isPublished: z.boolean().default(false),
  /**
   * Sections use sectionsArraySchema so individual section fields are
   * validated before the page is saved. Unknown section types are stripped.
   */
  sections: sectionsArraySchema,
});

// ─── Category ─────────────────────────────────────────────────────────────────

export const categorySchema = z.object({
  name: z
    .string()
    .min(2, 'Name must be at least 2 characters')
    .max(60, 'Name must be 60 characters or fewer')
    .regex(
      /^[a-zA-Z0-9\s&'\-]+$/,
      'Name may only contain letters, numbers, spaces, &, apostrophes, and hyphens',
    ),
  description: z
    .string()
    .max(200, 'Description must be 200 characters or fewer')
    .optional()
    .default(''),
  icon:        z.string().max(10).optional().default('wrench'),
  status:      z.enum(['active', 'pending', 'disabled']).default('active'),
  submittedBy: z.string().optional().default(''),
});

// ─── Worker profile ───────────────────────────────────────────────────────────

export const workerProfileSchema = z.object({
  name:            z.string().min(2, 'Name is required').max(80),
  bio:             z.string().max(500, 'Bio must be 500 characters or fewer').default(''),
  categoryId:      z.string().min(1, 'Please select a category'),
  categoryName:    z.string().optional().default(''),
  pricePerHour:    z
    .number({ invalid_type_error: 'Enter a valid price' })
    .min(0, 'Price must be 0 or more')
    .max(10_000),
  isAvailable:     z.boolean().default(false),
  profileImageUrl: z.string().url().or(z.literal('')).optional().default(''),
  phone:           z.string().max(20).optional().default(''),
});

// ─── Booking ──────────────────────────────────────────────────────────────────

export const bookingSchema = z.object({
  workerId:    z.string().min(1, 'Worker is required'),
  categoryId:  z.string().min(1, 'Category is required'),
  description: z
    .string()
    .min(10, 'Please describe what you need (at least 10 characters)')
    .max(500, 'Description must be 500 characters or fewer'),
  scheduledAt: z.string().min(1, 'Please select a date and time'),
  address:     z.string().min(5, 'Please enter a full address'),
});

// ─── Review ───────────────────────────────────────────────────────────────────

export const reviewSchema = z.object({
  rating: z
    .number({ invalid_type_error: 'Please select a rating' })
    .int()
    .min(1, 'Rating must be at least 1 star')
    .max(5, 'Rating cannot exceed 5 stars'),
  comment: z
    .string()
    .max(500, 'Comment must be 500 characters or fewer')
    .optional()
    .default(''),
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

// ─── Settings ─────────────────────────────────────────────────────────────────

export const settingsSchema = z.object({
  siteName:     z.string().min(1, 'Site name is required').max(100),
  logoUrl:      z.string().url().or(z.literal('')).optional().default(''),
  primaryColor: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Enter a valid hex color, e.g. #3B82F6')
    .default('#3B82F6'),
  socialLinks: z
    .object({
      facebook:  z.string().url().or(z.literal('')).optional().default(''),
      twitter:   z.string().url().or(z.literal('')).optional().default(''),
      instagram: z.string().url().or(z.literal('')).optional().default(''),
    })
    .default({}),
  contactEmail: z.string().email().or(z.literal('')).optional().default(''),
  footerText:   z.string().max(500).optional().default(''),

  // ── Razorpay (Option B — Admin Panel) ──────────────────────────────────────
  razorpayKeyId:          z.string().optional().default(''),
  razorpayKeySecret:      z.string().optional().default(''),
  razorpayMerchantName:   z.string().optional().default(''),
  razorpaySupportEmail:   z.string().email().or(z.literal('')).optional().default(''),

  // ── Pricing ────────────────────────────────────────────────────────────────
  platformFeePercent: z
    .number({ invalid_type_error: 'Enter a valid number' })
    .min(0,  'Cannot be negative')
    .max(50, 'Cannot exceed 50%')
    .default(10),
  gstPercent: z
    .number({ invalid_type_error: 'Enter a valid number' })
    .min(0,  'Cannot be negative')
    .max(30, 'Cannot exceed 30%')
    .default(18),

  // ── Maintenance Mode ───────────────────────────────────────────────────────
  maintenanceMode: z.boolean().default(false),
  maintenanceMessage: z
    .string()
    .max(300, 'Message must be 300 characters or fewer')
    .optional()
    .default('We are performing scheduled maintenance. Please check back soon.'),
  estimatedReturn: z.string().optional().default(''),
});

// ─── Job Request ──────────────────────────────────────────────────────────────

export const jobRequestSchema = z.object({
  categoryId:    z.string().min(1, 'Please select a service category'),
  categoryName:  z.string().optional(),
  description:   z
    .string()
    .min(20, 'Please describe your requirement in at least 20 characters')
    .max(500),
  address:       z.string().min(10, 'Please enter a complete address'),
  preferredDate: z.string().min(1, 'Please select your preferred date'),
  budget:        z.string().optional(),
});

// ─── Quote ────────────────────────────────────────────────────────────────────

export const quoteSchema = z.object({
  basePrice: z
    .number({ invalid_type_error: 'Enter a valid price' })
    .min(1, 'Price must be at least ₹1')
    .max(500_000, 'Price cannot exceed ₹5,00,000'),
  message: z.string().max(300).optional().default(''),
});