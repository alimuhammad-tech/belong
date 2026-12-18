import { z } from 'zod';

export type ProductStatus = 'draft' | 'published' | 'archived';
export type MediaType = 'image' | 'video';

export const slugSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must be lowercase alphanumeric with hyphens');

export const skuSchema = z
  .string()
  .trim()
  .min(2)
  .max(64)
  .regex(/^[A-Z0-9_-]+$/, 'SKU must be uppercase alphanumeric, underscore, or hyphen');

const boundedSpecificationsSchema = z
  .record(z.string().trim().min(1).max(64), z.string().trim().max(500))
  .refine((obj) => Object.keys(obj).length <= 30, 'Too many specification entries');

const boundedAttributesSchema = z
  .record(
    z.string().trim().min(1).max(64),
    z.union([z.string().trim().max(200), z.number(), z.boolean()]),
  )
  .refine((obj) => Object.keys(obj).length <= 20, 'Too many attribute entries');

export const variantInputSchema = z
  .object({
    sku: skuSchema,
    title: z.string().trim().min(1).max(120),
    pricePaise: z.number().int().min(0).max(100_000_000),
    mrpPaise: z.number().int().min(0).max(100_000_000).nullable().optional(),
    attributes: boundedAttributesSchema.optional(),
  })
  .refine((v) => v.mrpPaise == null || v.mrpPaise >= v.pricePaise, {
    message: 'mrpPaise must be greater than or equal to pricePaise',
    path: ['mrpPaise'],
  });

export const mediaInputSchema = z.object({
  objectKey: z.string().trim().min(1).max(300),
  altText: z.string().trim().min(1).max(200),
  mediaType: z.enum(['image', 'video']).default('image'),
  sortOrder: z.number().int().min(0).max(1000).default(0),
});

export const createProductSchema = z.object({
  slug: slugSchema,
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(4000),
  status: z.enum(['draft', 'published', 'archived']).default('draft'),
  specifications: boundedSpecificationsSchema.optional(),
  collectionSlugs: z.array(slugSchema).max(20).optional().default([]),
  variants: z.array(variantInputSchema).min(1).max(50),
  media: z.array(mediaInputSchema).max(20).optional().default([]),
});

export const updateProductSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().min(1).max(4000).optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
  specifications: boundedSpecificationsSchema.optional(),
  collectionSlugs: z.array(slugSchema).max(20).optional(),
  variantUpdates: z
    .array(
      z
        .object({
          id: z.uuid(),
          title: z.string().trim().min(1).max(120).optional(),
          pricePaise: z.number().int().min(0).max(100_000_000).optional(),
          mrpPaise: z.number().int().min(0).max(100_000_000).nullable().optional(),
          attributes: boundedAttributesSchema.optional(),
        })
        .refine(
          (v) => v.mrpPaise == null || v.pricePaise === undefined || v.mrpPaise >= v.pricePaise,
          {
            message: 'mrpPaise must be greater than or equal to pricePaise',
            path: ['mrpPaise'],
          },
        ),
    )
    .max(50)
    .optional(),
  newVariants: z.array(variantInputSchema).max(50).optional(),
  media: z.array(mediaInputSchema).max(20).optional(),
});

export const listProductsQuerySchema = z.object({
  collection: slugSchema.optional(),
  q: z.string().trim().min(1).max(100).optional(),
  status: z.enum(['draft', 'published', 'archived']).optional(),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ListProductsQuery = z.infer<typeof listProductsQuerySchema>;

export interface VariantDto {
  id: string;
  sku: string;
  title: string;
  pricePaise: number;
  mrpPaise: number | null;
  attributes: Record<string, string | number | boolean> | null;
}

export interface MediaDto {
  id: string;
  objectKey: string;
  altText: string;
  mediaType: MediaType;
  sortOrder: number;
}

export interface CollectionDto {
  id: string;
  slug: string;
  title: string;
  description: string | null;
}

export interface ProductDto {
  id: string;
  slug: string;
  title: string;
  description: string;
  status: ProductStatus;
  specifications: Record<string, string> | null;
  collections: CollectionDto[];
  variants: VariantDto[];
  media: MediaDto[];
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedProductsDto {
  items: ProductDto[];
  nextCursor: string | null;
}

/**
 * Formats integer paise into Indian Rupee display string.
 */
export function formatInrFromPaise(paise: number): string {
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}
