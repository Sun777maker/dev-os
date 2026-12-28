import type { NextRequest } from 'next/server';
import type { ZodType, ZodTypeDef } from 'zod';
import { ApiError } from './api-error';
import { idSchema } from './validation';

export async function parseJson<T>(req: Request, schema: ZodType<T, ZodTypeDef, unknown>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new ApiError('VALIDATION_ERROR', 'Request body must be valid JSON', 422);
  }
  return schema.parse(body);
}

export function parseQuery<T>(req: NextRequest, schema: ZodType<T, ZodTypeDef, unknown>): T {
  return schema.parse(Object.fromEntries(req.nextUrl.searchParams));
}

export function parseId(id: string): string {
  const result = idSchema.safeParse(id);
  if (!result.success) throw new ApiError('NOT_FOUND', 'Not found', 404);
  return result.data;
}
