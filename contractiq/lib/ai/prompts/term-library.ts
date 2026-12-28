import type { ContractType } from '@/types/domain';

export interface TermDefinition {
  name: string;
  description: string;
}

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
export const normaliseTermName = (s: string) =>
  s.trim().toLowerCase().replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
