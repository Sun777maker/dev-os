# 03: Authentication & Session

**Purpose:** Email and password signup (with a "check your email" state), login, logout, the email-confirmation callback, protected routes and the server-side auth guard.
**Depends on:** 01, 02
**PRD refs:** US-001, FR-01. HLD §5.1–5.2; LLD F1.

---

## 1. Files

| Path | Action | Kind |
|---|---|---|
| `lib/supabase/middleware.ts` | **Modify**: add the `next` param to the login redirect (§5) | server |
| `lib/security/authGuard.ts` | Create | server |
| `app/(auth)/layout.tsx` | Create | server |
| `app/(auth)/login/page.tsx` | **Replace** placeholder | server |
| `app/(auth)/signup/page.tsx` | **Replace** placeholder | server |
| `components/auth/LoginForm.tsx` | Create | client |
| `components/auth/SignupForm.tsx` | Create | client |
| `components/auth/CheckEmailState.tsx` | Create | client |
| `app/api/auth/login/route.ts` | Create | route |
| `app/api/auth/logout/route.ts` | Create | route |
| `app/auth/callback/route.ts` | Create | route |

## 2. `lib/security/authGuard.ts`

```ts
import 'server-only';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { ApiError } from '@/lib/utils/api-error';

export async function requireAuth(): Promise<{ supabase: SupabaseClient; user: User }> {
  const supabase = createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new ApiError('UNAUTHORIZED', 'Please sign in.', 401);
  return { supabase, user: data.user };
}

/** For server components and pages: returns null instead of throwing. */
export async function getCurrentUser(): Promise<User | null> {
  const { data } = await createClient().auth.getUser();
  return data.user ?? null;
}
```

Always use `getUser()`, which validates with Supabase, never `getSession()`.

## 3. API routes

### `POST /api/auth/login`
| Item | Value |
|---|---|
| Auth | None (public) |
| Rate limit | `rateLimitByIp(ip, 'login')`, 10 per 60 s (spec 04) |
| Body | `loginSchema` `{ email, password }` |
| Logic | `createClient().auth.signInWithPassword({ email, password })` |
| 200 | `{ user: { id, email } }`; the server client sets session cookies |
| Errors | `422 VALIDATION_ERROR`; `401 INVALID_CREDENTIALS` when `error.code === 'invalid_credentials'` or the message matches `/invalid login credentials/i`; `403 EMAIL_NOT_CONFIRMED` when `error.code === 'email_not_confirmed'` or `/email not confirmed/i`; `429 RATE_LIMITED`; any other error is `500 INTERNAL_ERROR` |

### `POST /api/auth/logout`
- Calls `createClient().auth.getUser()`. If there is a user, calls `signOut()`. Always returns `200 { success: true }` (idempotent). No body.

### `GET /auth/callback?code=…&next=…`
```ts
export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code');
  const next = safeNext(req.nextUrl.searchParams.get('next'));
  if (code) {
    const { error } = await createClient().auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, req.nextUrl.origin));
  }
  return NextResponse.redirect(new URL('/login?error=auth_callback', req.nextUrl.origin));
}
```

## 4. Pages and components

### `app/(auth)/layout.tsx`
`<main className="grid min-h-dvh place-items-center bg-surface-page px-4 py-12">`, then a logo link to `/` above `{children}` in `w-full max-w-sm`.

### `/login` (`page.tsx`, server)
- Reads `searchParams.next` and `searchParams.error`.
- Renders `<Card className="p-8">` containing `<h1 className="text-h5">Sign in to ContractIQ</h1>` and `<LoginForm next={safeNext(next)} initialError={error === 'auth_callback' ? CALLBACK_MSG : undefined} />`.
- `CALLBACK_MSG` = "That link has expired or was opened in a different browser. If you confirmed your email, sign in below."

### `LoginForm` (client)
| Aspect | Spec |
|---|---|
| State | `email`, `password`, `fieldErrors: Partial<Record<'email'\|'password', string>>`, `status: 'idle'\|'submitting'\|'error'`, `error?: string` |
| Submit | `loginSchema.safeParse`; on failure sets `fieldErrors`. Otherwise `apiFetch('/api/auth/login', { method: 'POST', body: JSON.stringify({email,password}) })`, then `router.replace(next)` and `router.refresh()` |
| Errors | The API error code shows an `Alert` (tone danger) above the form via `friendlyMessage(code)`. The password field is cleared on `INVALID_CREDENTIALS` |
| UI | `Input` Email (`type=email`, `autoComplete="email"`) and Password (`type=password`, `autoComplete="current-password"`); `Button` primary full width "Sign in" with `loading` while submitting; footer `text-body-sm text-content-secondary`: "New to ContractIQ? Create an account" linking to `/signup` |
| Loading | The button is disabled while submitting (no double submit) |

### `/signup` (`page.tsx`, server) and `SignupForm` (client)
| Aspect | Spec |
|---|---|
| Fields | Email, Password (hint "At least 8 characters"), Confirm password; `signupSchema` |
| Submit | `createClient()` (browser) `.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard` } })` |
| Results | `data.session` present: `router.replace('/dashboard')` then `router.refresh()`. `data.user` with `identities?.length === 0` (existing account, confirmation on): show `CheckEmailState`, which uses neutral wording. `data.user` without session: `CheckEmailState`. `error` matching `/already registered/i`: Alert "An account with this email already exists. Sign in instead." with a link to `/login`. Any other error: Alert with the generic message |
| UI | Same card pattern as login; heading "Create your account"; disclaimer line `text-body-sm text-content-secondary`: "By creating an account you agree that ContractIQ is not legal advice." |

### `CheckEmailState` (client), props `{ email: string }`
- Shows a lucide `MailCheck` icon (`text-brand`, 24px), the title "Check your email" and the body "If {email} is new to ContractIQ, we've sent a confirmation link. Open it on this device to finish signing up."
- **Resend email** (`Button` secondary): `auth.resend({ type: 'signup', email, options: { emailRedirectTo } })`. After a click the button is disabled for 60 s with the countdown "Resend in 42s"; on success it shows a toast "Email sent".
- A link "Back to sign in" goes to `/login`.

## 5. Middleware change (`lib/supabase/middleware.ts`)

In **both** redirect-to-login branches (with or without env vars), replace `new URL('/login', request.url)` with:

```ts
const loginUrl = new URL('/login', request.url);
loginUrl.searchParams.set('next', pathname + request.nextUrl.search);
return NextResponse.redirect(loginUrl);
```

Everything else stays as scaffolded:
- Protected prefixes: `/dashboard`, `/contracts`, `/chat`, `/settings`, `/profile`.
- An authenticated user on `/login` or `/signup` is redirected to `/dashboard`.
- API routes are not redirected; they return 401 through `requireAuth`.

## 6. Session handling

- Sessions live in HTTP-only cookies managed by `@supabase/ssr`; the middleware refreshes them on every request.
- The client never calls `signOut()` directly. `UserMenu` (spec 05) calls `POST /api/auth/logout`, then `router.replace('/login')` and `router.refresh()`.
- A 401 from any API route is handled by `apiFetch`, which redirects to `/login?next=…`.

## 7. Edge cases

| Case | Behaviour |
|---|---|
| Double submit | Button disabled while submitting |
| Expired or used confirmation link | `/login?error=auth_callback` banner |
| Confirmation opened in another browser (missing PKCE verifier) | Same banner; the email is already confirmed, so sign-in works |
| `next=//evil.com` or `next=https://…` | `safeNext` falls back to `/dashboard` |
| Unconfirmed email login | `403 EMAIL_NOT_CONFIRMED` with the friendly message and a link "Resend confirmation" to `/signup` |
| Env vars missing locally | Middleware redirects protected routes to login; the login API returns `500 CONFIG_ERROR` |
| 11th login attempt in a minute from one IP | `429` with `Retry-After` |

## 8. Acceptance criteria

- [ ] Sign up with "Confirm email" on shows the "Check your email" state; the link signs in and lands on `/dashboard` within 10 s (PRD US-001).
- [ ] Sign up with "Confirm email" off lands directly on `/dashboard`.
- [ ] Wrong password shows "Email or password is incorrect." and no session is created.
- [ ] Visiting `/dashboard` signed out redirects to `/login?next=%2Fdashboard`; after login the user returns there.
- [ ] Sign out clears cookies; going back to `/dashboard` redirects to login.
- [ ] Every API route except login, logout, callback and health returns `401 UNAUTHORIZED` without a session.
