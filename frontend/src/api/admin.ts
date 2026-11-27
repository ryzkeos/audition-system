import { api } from './client';
import type {
  AdminApplicant,
  ApplicantDetail,
  ApplicantQuery,
  AuditRow,
  Card,
  Category,
  EventItem,
  LinkReport,
  Message,
  NotificationItem,
  Note,
  Overview,
  PageOf,
  Stage,
  Status,
  UserRow,
} from './types';

function qs(params: object): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const admin_api = {
  events: () => api<{ events: EventItem[] }>('/admin/events').then((r) => r.events),
  create_event: (body: { name: string; open_date: string | null; close_date: string | null; description: string | null }) =>
    api<{ event: EventItem }>('/admin/events', { method: 'POST', body }),
  update_event: (
    id: number,
    body: { name?: string; open_date?: string | null; close_date?: string | null; description?: string | null },
  ) =>
    api<{ event: EventItem }>(`/admin/events/${id}`, { method: 'PATCH', body }),
  set_event_open: (id: number, open: boolean) =>
    api<{ event: EventItem }>(`/admin/events/${id}/${open ? 'open' : 'close'}`, { method: 'POST' }),

  categories: (event_id?: number) =>
    api<{ categories: Category[] }>(`/admin/categories${qs({ event_id })}`).then((r) => r.categories),
  create_category: (event_id: number, name: string) =>
    api<{ category: Category }>(`/admin/events/${event_id}/categories`, { method: 'POST', body: { name } }),
  rename_category: (id: number, name: string) =>
    api<{ category: Category }>(`/admin/categories/${id}`, { method: 'PATCH', body: { name } }),

  board: (category_id: number) =>
    api<{ stages: Stage[] }>(`/admin/categories/${category_id}/board`).then((r) => r.stages),
  create_stage: (category_id: number, body: { name: string; quota: number; pass_score: number }) =>
    api<{ stages: Stage[] }>(`/admin/categories/${category_id}/stages`, { method: 'POST', body }),
  update_stage: (id: number, body: { name?: string; quota?: number; pass_score?: number }) =>
    api<{ stages: Stage[] }>(`/admin/stages/${id}`, { method: 'PATCH', body }),
  delete_stage: (id: number) => api<{ stages: Stage[] }>(`/admin/stages/${id}`, { method: 'DELETE' }),
  reorder_stage: (id: number, position: number) =>
    api<{ stages: Stage[] }>(`/admin/stages/${id}/reorder`, { method: 'POST', body: { position } }),
  stage_cards: (id: number, params: { status?: Status | ''; q?: string; page?: number; page_size?: number }) =>
    api<PageOf<Card>>(`/admin/stages/${id}/applicants${qs(params)}`),

  applicants: (query: ApplicantQuery) => api<PageOf<AdminApplicant>>(`/admin/applicants${qs(query)}`),
  applicant: (id: number) => api<ApplicantDetail>(`/admin/applicants/${id}`),
  approve: (id: number) => api<{ applicant: AdminApplicant }>(`/admin/applicants/${id}/approve`, { method: 'POST' }),
  reject: (id: number, reason: string) =>
    api<{ applicant: AdminApplicant }>(`/admin/applicants/${id}/reject`, { method: 'POST', body: { reason } }),
  call_back: (id: number) => api<{ applicant: AdminApplicant }>(`/admin/applicants/${id}/callback`, { method: 'POST' }),
  score: (id: number, score: number) =>
    api<{ applicant: AdminApplicant }>(`/admin/applicants/${id}/score`, {
      method: 'POST',
      body: { score },
    }),
  advance: (id: number) => api<{ applicant: AdminApplicant }>(`/admin/applicants/${id}/advance`, { method: 'POST' }),
  flag: (id: number, flagged: boolean) =>
    api<{ applicant: AdminApplicant }>(`/admin/applicants/${id}/flag`, { method: 'POST', body: { flagged } }),
  slot: (id: number, slot: string | null) =>
    api<{ applicant: AdminApplicant }>(`/admin/applicants/${id}/slot`, { method: 'POST', body: { slot } }),
  move: (id: number, stage_id: number) =>
    api<{ applicant: AdminApplicant }>(`/admin/applicants/${id}/move`, { method: 'POST', body: { stage_id } }),
  reorder: (id: number, position: number) =>
    api<{ applicant: AdminApplicant }>(`/admin/applicants/${id}/reorder`, { method: 'POST', body: { position } }),
  add_note: (id: number, body: string) =>
    api<{ notes: Note[] }>(`/admin/applicants/${id}/notes`, { method: 'POST', body: { body } }),
  send_message: (id: number, body: string) =>
    api<{ messages: Message[] }>(`/admin/applicants/${id}/messages`, { method: 'POST', body: { body } }),
  bulk: (body: {
    ids: number[];
    action: 'approve' | 'reject' | 'move' | 'flag';
    reason?: string;
    target_stage_id?: number;
    flagged?: boolean;
  }) => api<{ processed: number }>('/admin/applicants/bulk', { method: 'POST', body }),

  overview: () => api<{ overview: Overview }>('/admin/overview').then((r) => r.overview),
  audit: (params: { action?: string; applicant_id?: number; page?: number; page_size?: number }) =>
    api<PageOf<AuditRow>>(`/admin/audit${qs(params)}`),
  link_check: () => api<{ report: LinkReport }>('/admin/link-check').then((r) => r.report),
  users: () => api<{ users: UserRow[] }>('/admin/users').then((r) => r.users),
  promote: (id: number) => api<{ user: UserRow }>(`/admin/users/${id}/promote`, { method: 'POST' }),

  notifications: (params: { unread?: boolean; page?: number; page_size?: number }) =>
    api<PageOf<NotificationItem> & { unread: number }>(`/notifications${qs(params)}`),
  read_notification: (id: number) => api<{ ok: boolean }>(`/notifications/${id}/read`, { method: 'POST' }),
  read_all_notifications: () => api<{ updated: number }>('/notifications/read-all', { method: 'POST' }),

  applicants_csv_url: (query: ApplicantQuery) => `/api/admin/export/applicants.csv${qs(query)}`,
  overview_csv_url: () => '/api/admin/export/overview.csv',
};
