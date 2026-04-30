import { z } from 'zod';

// ─── Auth ─────────────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email:    z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

// ─── Section types ────────────────────────────────────────────────────────────

const heroSchema = z.object({
  type:               z.literal('hero'),
  heading:            z.string().min(1, 'Heading is required'),
  subheading:         z.string().default(''),
  backgroundImageUrl: z.string().default(''),
  ctaText:            z.string().default(''),
  ctaLink:            z.string().default(''),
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
  title:           z.string().min(1, 'Title is required').max(200),
  slug:            z.string().min(1, 'Slug is required').max(100).regex(slugRegex, 'Slug may only contain lowercase letters, numbers, and hyphens'),
  metaDescription: z.string().max(160).optional().default(''),
  sections:        z.array(sectionSchema).default([]),
  isPublished:     z.boolean().default(false),
});

// ─── Category ──────────────────────────────────────────────────────────────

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
  icon: z
    .string()
    .max(10, 'Icon must be a single emoji or short text')
    .optional()
    .default('🔧'),
  status: z
    .enum(['active', 'pending', 'disabled'])
    .default('active'),
  submittedBy: z
    .string()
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

export const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

export const mediaRecordSchema = z.object({
  url:        z.string().min(1),
  filename:   z.string().min(1),
  mimeType:   z.string().min(1),
  sizeBytes:  z.number().int().positive(),
  uploadedBy: z.string().min(1),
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
  rating:  z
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

// ─── Settings ─────────────────────────────────────────────────────────────────

export const settingsSchema = z.object({
  siteName:     z.string().min(1, 'Site name is required').max(100),
  logoUrl:      z.string().url().or(z.literal('')).optional().default(''),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).default('#3B82F6'),
  socialLinks:  z.object({
    facebook:  z.string().url().or(z.literal('')).optional().default(''),
    twitter:   z.string().url().or(z.literal('')).optional().default(''),
    instagram: z.string().url().or(z.literal('')).optional().default(''),
  }).default({}),
  contactEmail:          z.string().email().or(z.literal('')).optional().default(''),
  footerText:            z.string().max(500).optional().default(''),
  // Razorpay (Option B — Admin Panel)
  razorpayKeyId:         z.string().optional().default(''),
  razorpayKeySecret:     z.string().optional().default(''),
  razorpayMerchantName:  z.string().optional().default(''),
  razorpaySupportEmail:  z.string().email().or(z.literal('')).optional().default(''),
});

// ─── Signup ───────────────────────────────────────────────────────────────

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

// ─── Worker profile ───────────────────────────────────────────────────────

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