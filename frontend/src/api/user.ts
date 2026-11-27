import { title_case } from '../lib/format';
import { api, ApiError } from './client';
import type { Message, OpenEvent, Profile, UserApplication } from './types';

export const MAX_UPLOAD_MB = 10;
export const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'];

async function upload(file: File): Promise<string> {
  let response: Response;
  try {
    response = await fetch('/api/uploads', {
      method: 'POST',
      headers: { 'Content-Type': file.type },
      body: file,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, 'network', 'Cannot Reach the Server, Check Your Connection and Retry');
  }
  let payload: { media_url?: string; error?: { code?: string; message?: string } } | null = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok || !payload?.media_url) {
    const message = response.status === 413 ? `File Is Too Large, the Limit Is ${MAX_UPLOAD_MB} MB` : payload?.error?.message;
    throw new ApiError(response.status, payload?.error?.code ?? 'unknown', title_case(message ?? 'Upload Failed, Please Try Again'));
  }
  return payload.media_url;
}

export const user_api = {
  open_events: () => api<{ events: OpenEvent[] }>('/events/open'),
  profile: () => api<{ profile: Profile }>('/profile').then((r) => r.profile),
  save_profile: (input: {
    email: string;
    full_name: string | null;
    phone: string | null;
    birthdate: string | null;
    gender: string | null;
  }) =>
    api<{ profile: Profile }>('/profile', { method: 'PUT', body: input }).then((r) => r.profile),
  set_avatar: (avatar_url: string | null) =>
    api<{ profile: Profile }>('/profile/avatar', { method: 'PUT', body: { avatar_url } }).then((r) => r.profile),
  change_password: (current_password: string, new_password: string) =>
    api<{ ok: boolean }>('/profile/password', { method: 'PUT', body: { current_password, new_password } }),
  applications: () => api<{ applications: UserApplication[] }>('/applications'),
  apply: (input: { category_id: number; name: string; talent: string; reason: string; media_url: string | null }) =>
    api<{ application: UserApplication }>('/applications', { method: 'POST', body: input }),
  withdraw: (id: number) => api<{ application: UserApplication }>(`/applications/${id}/withdraw`, { method: 'POST' }),
  messages: (id: number) => api<{ messages: Message[] }>(`/applications/${id}/messages`),
  send_message: (id: number, body: string) =>
    api<{ messages: Message[] }>(`/applications/${id}/messages`, { method: 'POST', body: { body } }),
  upload,
};
