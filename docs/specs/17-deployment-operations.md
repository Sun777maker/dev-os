# 17: Deployment & Operations

**Purpose:** Deploy the app to Netlify from GitHub, configure environment and Supabase Auth URLs, enable the scheduled maintenance function and set up monitoring. Executed only when the user explicitly requests deployment (CLAUDE.md Stage 6).
**Depends on:** All feature specs, plus Stage 5 security
**PRD refs:** §3 (hosting, Uptime Robot → Slack, cost alert at 80%), §6 architecture, §11 launch criteria.

---

## 1. Files

| Path | Content |
|---|---|
| `netlify.toml` (**repo root**, the only file outside `contractiq/`) | See below |
| `contractiq/netlify/functions/daily-maintenance.mts` | Spec 13 |

```toml
[build]
  base = "contractiq"
  command = "npm run build"
  publish = ".next"
```

Netlify detects Next.js and applies its Next.js runtime automatically; no plugin entry is needed.

## 2. Environment variables (Netlify → Site configuration → Environment variables)

| Variable | Scope | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Builds + Functions | Public |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Builds + Functions | Public |
| `SUPABASE_SERVICE_ROLE_KEY` | Functions | Secret; never `NEXT_PUBLIC_` |
| `OPENAI_API_KEY` | Functions | Secret |
| `MAX_CHAT_HISTORY` | Functions | `100` |

Values are entered by the user or through the Netlify connector. They are never pasted into chat or committed.

## 3. Pre-deploy checklist (from `contractiq/`)

1. `npm install`, `npx tsc --noEmit`, `npm run lint` and `npm run build` all pass.
2. `npm run dev` starts; `/` returns 200, `/login` returns 200 and `/dashboard` redirects to `/login`.
3. `git status` shows no `.env.local`. A grep for `sk-` or `service_role` in tracked files finds nothing.
4. `docs/specs/supabase-schema.sql` has been applied to the production Supabase project.

## 4. Supabase Auth configuration (production)

Under Authentication → URL Configuration:
- **Site URL:** `https://<site>.netlify.app`, or the custom domain.
- **Redirect URLs:** add `https://<site>.netlify.app/auth/callback` and keep `http://localhost:3000/auth/callback`.
- Optional: enable custom SMTP to avoid the default sender's email rate limits during beta.

## 5. Runtime limits to verify after the first deploy

| Item | Check | Mitigation if exceeded |
|---|---|---|
| Function duration for `/process` and `/chat` | The Netlify function log shows `processing_ms`; the PRD P95 target is ≤ 30 s | The OpenAI timeout is 25 s per attempt. If the site's synchronous-function limit is lower than the observed duration, raise it in Netlify (plan dependent), or reduce `maxRetries` to 1 in `lib/ai/provider.ts` |
| Request body size | Upload uses direct-to-Storage (spec 06); route bodies stay under 1 KB | — |
| Scheduled function | Netlify → Functions → `daily-maintenance` shows `@daily` | Scheduled functions run only on the production deploy |

## 6. Monitoring and alerts

| Signal | Tool | Threshold |
|---|---|---|
| Uptime | Uptime Robot HTTP monitor on `https://<site>/api/health`, 5-minute interval, alerts to the team Slack webhook | 2 consecutive failures |
| OpenAI spend | OpenAI dashboard → Usage limits: monthly budget with an email alert at 80% (PRD §3) | 80% of budget |
| Errors | Netlify function logs filtered on `[api]`, `[ai]`, `[db]` and `[storage]` prefixes | Any `INTERNAL_ERROR` spike |
| Quality | Weekly SQL in Supabase: correction rate `select count(*) filter (where is_edited)::float / count(*) from key_terms where created_at > now() - interval '7 days';` and feedback ratio from `user_feedback` | Correction rate > 12%; thumbs-down > 30% |
| Orphaned uploads | Monthly check in Storage for folders without a `contracts` row | Manual cleanup |

## 7. Post-deploy verification

1. Sign up on production; the confirmation email link lands on `/dashboard`.
2. Upload a 5–10 page text PDF and process it. Terms appear in ≤ 30 s; page chips navigate.
3. Ask one in-document and one out-of-document question; the latter replies "I cannot find this in the document."
4. Export CSV, then delete the contract; the storage object is gone.
5. Response headers include the five security headers.

## 8. Acceptance criteria

- [ ] The production URL serves the app; all five checks in §7 pass.
- [ ] The user has been told which Supabase Site URL and Redirect URLs to set.
- [ ] No secret appears in the repo, the build logs or client bundles (search `.next/static` for `sk-` and `service_role`).
