export type ContractType = 'NDA' | 'MSA';
export type DetectedType = ContractType | 'OTHER';
export type ContractStatus = 'uploaded' | 'processing' | 'completed' | 'error';
export type Plan = 'trial' | 'starter' | 'growth' | 'pro';

export interface ContractListItem {
  id: string;
  name: string;
  contract_type: ContractType;
  status: ContractStatus;
  page_count: number;
  created_at: string;
  updated_at: string;
  processed_at: string | null;
}
export interface ContractDetail extends ContractListItem {
  original_filename: string;
  detected_type: DetectedType | null;
  error_message: string | null;
  word_count: number;
  file_size_bytes: number;
  has_file: boolean;
}
export interface KeyTerm {
  id: string;
  term_name: string;
  value: string | null;
  original_value: string | null;
  page_number: number | null;
  confidence_score: number;
  source_sentence: string | null;
  is_custom: boolean;
  is_edited: boolean;
  edited_at: string | null;
  sort_order: number;
}
export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  cited_pages: number[];
  created_at: string;
}
export interface Feedback {
  id: string;
  rating: 'up' | 'down';
  comment: string | null;
  updated_at: string;
}
export interface DashboardStats {
  total: number;
  by_type: Record<ContractType, number>;
  by_status: Record<ContractStatus, number>;
}
