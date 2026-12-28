import type { NextRequest } from 'next/server';
import { ZodError } from 'zod';
import { ApiError, errorResponse } from './api-error';
import { redactSecrets } from './redact';

export type RouteContext<P extends Record<string, string> = Record<string, string>> = { params: P };

export function handleRoute<P extends Record<string, string> = Record<string, string>>(
  handler: (req: NextRequest, ctx: RouteContext<P>) => Promise<Response>,
) {
  return async (req: NextRequest, ctx: RouteContext<P>): Promise<Response> => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof ApiError) {
        const headers = err.retryAfterSeconds ? { 'Retry-After': String(err.retryAfterSeconds) } : undefined;
        return errorResponse(err.code, err.message, err.status, headers);
      }
      if (err instanceof ZodError) {
        const issue = err.issues[0];
        const field = issue?.path.join('.');
        return errorResponse(
          'VALIDATION_ERROR',
          field ? `${field}: ${issue.message}` : issue?.message ?? 'Invalid request',
          422,
        );
      }
      console.error(`[api] ${req.method} ${req.nextUrl.pathname}:`, err instanceof Error ? redactSecrets(err.message) : 'unknown error');
      return errorResponse('INTERNAL_ERROR', 'Internal server error', 500);
    }
  };
}
