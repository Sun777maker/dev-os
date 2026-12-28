import { z } from 'zod';

export const idSchema = z.string().uuid();
export const contractTypeSchema = z.enum(['NDA', 'MSA']);
export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email').max(254);
export const passwordSchema = z.string().min(8, 'Use at least 8 characters').max(72, 'Use at most 72 characters');

export const loginSchema = z.object({ email: emailSchema, password: passwordSchema });
export const signupSchema = z
  .object({ email: emailSchema, password: passwordSchema, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: 'Passwords do not match' });

export const uploadUrlSchema = z.object({
  filename: z.string().trim().min(1).max(255).regex(/\.pdf$/i, 'Only PDF files are supported'),
  size_bytes: z.number().int().min(1).max(10_485_760, 'Files are limited to 10 MB'),
  contract_type: contractTypeSchema,
});
export const finalizeUploadSchema = z.object({
  contract_id: idSchema,
  upload_path: z.string().min(1).max(400),
  contract_type: contractTypeSchema,
  original_filename: z.string().trim().min(1).max(255),
});

export const customTermSchema = z.string().trim().min(2, 'Use at least 2 characters').max(60, 'Use at most 60 characters');
export const processContractSchema = z
  .object({
    custom_terms: z.array(customTermSchema).max(5, 'Up to 5 custom terms').default([]),
  })
  .refine((v) => new Set(v.custom_terms.map((t) => t.toLowerCase())).size === v.custom_terms.length, {
    path: ['custom_terms'],
    message: 'Custom terms must be unique',
  });

export const listContractsQuerySchema = z.object({
  sort: z.enum(['created_at', 'name', 'contract_type']).default('created_at'),
  order: z.enum(['asc', 'desc']).default('desc'),
});
export const updateKeyTermSchema = z.object({ value: z.string().trim().min(1, 'Value is required').max(2000) });
export const chatMessageSchema = z.object({
  message: z.string().trim().min(1, 'Type a question').max(2000, 'Questions are limited to 2,000 characters'),
});
export const feedbackSchema = z.object({
  contract_id: idSchema,
  rating: z.enum(['up', 'down']),
  comment: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((v) => (v ? v : undefined)),
});
export const exportQuerySchema = z.object({ format: z.literal('csv') });
