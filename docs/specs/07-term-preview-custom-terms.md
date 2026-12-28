# 07: Key-Term Preview & Custom Terms

**Purpose:** Show the standard terms that will be extracted for the chosen contract type, and let the user add up to 5 custom terms before processing.
**Depends on:** 06
**PRD refs:** US-005, FR-05 (max 5, §5 constraint), §4 term libraries. LLD F5.

---

## 1. Files

| Path | Kind |
|---|---|
| `lib/ai/prompts/term-library.ts` | shared, pure (client-safe, imported by UI and AI) |
| `components/contracts/TermPreviewCard.tsx` | client |
| `components/contracts/CustomTermInput.tsx` | client |
| `components/contracts/NewContractWizard.tsx` | extend: `preview` step |

## 2. Term library (`lib/ai/prompts/term-library.ts`)

```ts
import type { ContractType } from '@/types/domain';
export interface TermDefinition { name: string; description: string }

export const TERM_LIBRARY: Record<ContractType, TermDefinition[]> = {
  NDA: [
    { name: 'Parties', description: 'Full legal names of the disclosing and receiving parties' },
    { name: 'Effective Date', description: 'Date the agreement takes effect' },
    { name: 'Confidentiality Obligations', description: 'What the receiving party must do or not do with confidential information' },
    { name: 'Permitted Disclosures', description: 'Exceptions allowing disclosure (e.g. legal requirement, advisors, public information)' },
    { name: 'Term & Duration', description: 'How long the agreement and the confidentiality obligations last' },
    { name: 'Governing Law', description: 'Jurisdiction whose law governs the agreement' },
    { name: 'Jurisdiction', description: 'Courts or venue for disputes' },
    { name: 'IP Ownership', description: 'Who owns intellectual property or information exchanged' },
    { name: 'Non-Solicitation', description: 'Restrictions on soliciting employees or customers' },
    { name: 'Breach & Remedy', description: 'Consequences and remedies for breach (e.g. injunctive relief, damages)' },
  ],
  MSA: [
    { name: 'Parties', description: 'Full legal names of the client and the service provider' },
    { name: 'Service Scope', description: 'Services to be provided, or how they are defined (e.g. via SOWs)' },
    { name: 'Payment Terms', description: 'Fees and when payment is due (e.g. Net 30)' },
    { name: 'Invoice Schedule', description: 'When and how invoices are issued' },
    { name: 'Late Payment Penalty', description: 'Interest or fees on late payments' },
    { name: 'Liability Cap', description: 'Maximum aggregate liability and exclusions' },
    { name: 'Indemnification', description: 'Who indemnifies whom and for what' },
    { name: 'IP Ownership', description: 'Ownership of deliverables and pre-existing IP' },
    { name: 'Termination Clause', description: 'How and when either party may terminate' },
    { name: 'Governing Law', description: 'Jurisdiction whose law governs the agreement' },
    { name: 'Dispute Resolution', description: 'Arbitration, mediation or litigation process' },
    { name: 'Notice Period', description: 'Notice required for termination or other formal notices' },
  ],
};

export const standardTermNames = (t: ContractType) => TERM_LIBRARY[t].map((d) => d.name);
export const normaliseTermName = (s: string) => s.trim().toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
```

## 3. Behaviour

1. As soon as `contractType` is chosen (step **upload**), `TermPreviewCard` renders in read-only mode below the dropzone, labelled "We'll extract these terms". This satisfies FR-03's "preview card".
2. In step **preview** (after a successful upload), the card becomes editable:
   - "+ Add Key Term" (`Button` ghost, `Plus` icon) reveals `CustomTermInput`.
   - Each added term appears as a chip with an `accent` "Custom" badge and an × button (`aria-label="Remove {term}"`).
   - Counter: "{n} standard + {m} custom" (`text-body-sm text-content-secondary`).
3. Validation in `CustomTermInput` (on Enter or Add) uses `customTermSchema.safeParse`:

   | Input | Message |
   |---|---|
   | Fewer than 2 or more than 60 characters | "Use 2–60 characters" |
   | Duplicate of an existing custom term (`normaliseTermName`) | "Already added" |
   | Duplicate of a standard term name | "Already included" |
   | A 6th term | Add button disabled; hint "Up to 5 custom terms" |

   The error shows as `text-body-sm text-danger` and the input keeps its text.
4. Wizard footer (step **preview**):
   - Primary `Button` "Process Contract" calls `run(customTerms)` (spec 08).
   - Secondary "Replace file" resets to step **upload**. It keeps `contractType` and `customTerms`; the abandoned contract stays `uploaded` and can be deleted from the dashboard.
5. Changing the contract type is only possible in step **upload**. Custom terms persist across a type change; the standard list swaps.

Custom terms are held only in wizard state until processing. The process route persists them to `custom_key_terms` (spec 08 §3 step 5), so there is no separate API.

## 4. Component specs

| Component | Props | Notes |
|---|---|---|
| `TermPreviewCard` | `contractType: ContractType; customTerms: string[]; editable: boolean; onAdd(term: string): void; onRemove(term: string): void` | `Card p-6`; title `text-body-lg` "Key terms"; standard chips are `rounded-badge bg-surface-subtle px-2 py-1 text-body-sm text-content-primary` with `title={description}`; chip list `flex flex-wrap gap-2` |
| `CustomTermInput` | `existing: string[]; standard: string[]; disabled: boolean; onAdd(term: string): void` | `Input` with label "Custom term", placeholder "e.g. Auto-renewal", plus an Add `Button` secondary sm; Enter submits; Esc closes |

## 5. Edge cases

- **Whitespace-only input** fails `trim().min(2)`.
- **"Term and Duration" vs the standard "Term & Duration"** normalises to the same name and is rejected as "Already included".
- **Unicode terms** (for example "Cláusula de no competencia") are allowed if 2–60 characters.
- **A resumed contract** (`?resume=`) starts with an empty custom list.

## 6. Acceptance criteria

- [ ] NDA shows 10 standard terms and MSA shows 12, exactly as listed.
- [ ] Up to 5 custom terms can be added; the 6th is blocked; duplicates are blocked case-insensitively.
- [ ] Custom terms appear in results with a "Custom" badge (verified in spec 09).
- [ ] The card is fully keyboard operable (add, remove).
