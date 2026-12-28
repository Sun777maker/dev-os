# 16: Landing Page

**Purpose:** The public marketing page at `/`. It explains the value proposition and routes visitors to sign up or sign in.
**Depends on:** 01, 03
**PRD refs:** Flow 1, step 1 ("Sign In" and "Get Started Free"), §2 value proposition, §9 disclaimer. LLD F2.

---

## 1. Files

| Path | Kind |
|---|---|
| `app/page.tsx` | server, **replaces** the scaffold placeholder |
| `components/landing/LandingHeader.tsx` | server |
| `components/landing/Hero.tsx` | server |
| `components/landing/ValueProps.tsx` | server |
| `components/landing/HowItWorks.tsx` | server |
| `components/landing/Footer.tsx` | server |
| `components/landing/ProductPreview.tsx` | server (a static, illustrative mock built from UI primitives, no screenshot asset) |

## 2. Content and layout

`app/page.tsx` calls `getCurrentUser()` (no redirect) and passes `signedIn` down. The page uses `bg-surface-page`. Sections stack with `gap-24`; content is `mx-auto max-w-6xl px-6 md:px-28`, using design.md's 112px desktop padding for presentation pages.

| Section | Content |
|---|---|
| `LandingHeader` (`h-16`, sticky, `bg-surface-card/90 border-b border-line`) | `Logo` on the left. On the right: signed out, "Sign In" (ghost, to `/login`) and "Get Started Free" (primary, to `/signup`); signed in, "Go to dashboard" (primary, to `/dashboard`) |
| `Hero` (`py-24`, 2 columns at `lg`) | H1 `text-h1` "Understand any NDA or MSA in minutes". Sub-copy `text-body-lg text-content-secondary`: "Upload a contract and get every key term with page references, confidence scores and the exact source sentence — then ask follow-up questions grounded in the document." CTAs as in the header. Note `text-body-sm text-content-secondary`: "Free trial includes 5 contract analyses". Right column: `ProductPreview` |
| `ProductPreview` | A `Card` mock with three static `KeyTermRow`-like lines labelled "Example": Governing Law "State of Delaware" p. 3, 95% (success); Liability Cap "12 months of fees" p. 6, 88%; Non-Solicitation "Not found in document", 12% ⚠️. `aria-label="Example of extracted key terms"`; marked as an illustration with the caption "Illustrative example" |
| `ValueProps` (4-up grid) | `FileSearch` "Page-level references": click any term to jump to its page. `Gauge` "Confidence on every term": low-confidence items are flagged for review. `ListPlus` "Your own terms": add up to 5 custom terms per contract. `MessagesSquare` "Grounded chat": answers cite pages and never guess |
| `HowItWorks` (3 numbered steps) | 1 "Upload your PDF" (NDA or MSA, up to 20 pages) · 2 "Review key terms" (verify flagged items in the side-by-side viewer) · 3 "Ask follow-up questions" (with page citations) |
| `Footer` (`border-t border-line py-10 text-body-sm text-content-secondary`) | "ContractIQ is an AI-assisted review tool, not legal advice. Always verify critical terms with a qualified lawyer." · "Powered by OpenAI GPT-4o" · `© {new Date().getFullYear()} ContractIQ` |

`metadata`: title "ContractIQ — AI key-term extraction for NDAs and MSAs"; a description to match.

## 3. States

- **Static page:** no loading or error states. The only dynamic part is the `signedIn` CTA swap; an auth lookup failure is treated as signed out.
- **Empty:** not applicable.

## 4. Edge cases

- **Narrow widths:** at 320px the page renders without horizontal scroll; the hero stacks; CTAs go full width below `sm`.
- **Honesty:** there are no pricing claims, testimonials or invented metrics (design-system data-honesty rule). The preview is labelled illustrative.

## 5. Acceptance criteria

- [ ] `/` renders for anonymous users with working "Sign In" and "Get Started Free" links.
- [ ] Signed-in users see "Go to dashboard".
- [ ] Lighthouse accessibility score ≥ 95; heading order H1 → H2 → H3.
