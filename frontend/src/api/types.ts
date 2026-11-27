export type Status = 'pending' | 'approved' | 'rejected' | 'withdrawn';

export interface EventItem {
  id: number;
  name: string;
  open_date: string | null;
  close_date: string | null;
  description: string | null;
  is_active: number;
}

export interface Category {
  id: number;
  event_id: number;
  name: string;
}

export interface StageCounts {
  pending: number;
  approved: number;
  rejected: number;
  withdrawn: number;
  total: number;
}

export interface Stage {
  id: number;
  category_id: number;
  name: string;
  quota: number;
  pass_score: number;
  position: number;
  prev_id: number | null;
  next_id: number | null;
  counts: StageCounts;
  approved: number;
  full: boolean;
}

export interface Card {
  id: number;
  user_id: number;
  name: string;
  talent: string;
  media_url: string | null;
  avatar_url: string | null;
  reason: string | null;
  status: Status;
  reject_reason: string | null;
  score: number | null;
  is_flagged: boolean;
  audition_slot: string | null;
  position: number;
}

export interface PageOf<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface AdminApplicant {
  id: number;
  user_id: number;
  category_id: number;
  stage_id: number;
  name: string;
  talent: string;
  media_url: string | null;
  reason: string | null;
  status: Status;
  reject_reason: string | null;
  is_flagged: number;
  score: number | null;
  audition_slot: string | null;
  created_at: string;
  email: string;
  avatar_url: string | null;
  phone: string | null;
  birthdate: string | null;
  gender: string | null;
  category_name: string;
  event_name: string;
  stage_name: string;
}

export interface Note {
  id: number;
  applicant_id: number;
  admin_id: number;
  admin_email: string;
  body: string;
  created_at: string;
}

export interface Message {
  id: number;
  applicant_id: number;
  sender_id: number;
  sender_role: string;
  body: string;
  created_at: string;
}

export interface AuditRow {
  id: number;
  actor_id: number | null;
  actor_email: string | null;
  action: string;
  applicant_id: number | null;
  from_stage_id: number | null;
  to_stage_id: number | null;
  created_at: string;
}

export interface ApplicantDetail {
  applicant: AdminApplicant;
  notes: Note[];
  messages: Message[];
  history: AuditRow[];
}

export interface StageProgress {
  stage_id: number;
  stage_name: string;
  category_id: number;
  category_name: string;
  position: number;
  quota: number;
  pass_score: number;
  counts: StageCounts;
  approved: number;
  full: boolean;
  progress_pct: number;
}

export interface Overview {
  totals: StageCounts;
  by_category: Array<{
    category_id: number;
    category_name: string;
    event_id: number;
    counts: StageCounts;
  }>;
  by_stage: StageProgress[];
}

export interface LinkIssue {
  code: string;
  node_id: number | null;
  detail: string;
}

export interface ListReport {
  kind: 'stage' | 'applicant';
  scope_id: number;
  node_count: number;
  ok: boolean;
  issues: LinkIssue[];
}

export interface LinkReport {
  ok: boolean;
  checked_at: string;
  issue_count: number;
  lists: ListReport[];
}

export interface UserRow {
  id: number;
  email: string;
  role: 'admin' | 'user';
  full_name: string | null;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  type: string;
  body: string;
  read: number;
  created_at: string;
}

export interface ApplicantQuery {
  event_id?: number;
  category_id?: number;
  stage_id?: number;
  status?: Status | '';
  flagged?: boolean | '';
  q?: string;
  sort?: string;
  dir?: 'asc' | 'desc';
  page?: number;
  page_size?: number;
}

export interface UserApplication {
  id: number;
  category_id: number;
  category_name: string;
  event_name: string;
  stage_id: number;
  stage_name: string;
  name: string;
  talent: string;
  media_url: string | null;
  reason: string | null;
  status: Status;
  reject_reason: string | null;
  score: number | null;
  audition_slot: string | null;
  created_at: string;
}

export type EventStatus = 'open' | 'upcoming' | 'ended';

export interface OpenEvent {
  id: number;
  name: string;
  open_date: string | null;
  close_date: string | null;
  description: string | null;
  status: EventStatus;
  categories: Category[];
}

export interface Profile {
  id: number;
  email: string;
  role: 'admin' | 'user';
  full_name: string | null;
  phone: string | null;
  birthdate: string | null;
  gender: string | null;
  avatar_url: string | null;
  age: number | null;
  created_at: string;
}
