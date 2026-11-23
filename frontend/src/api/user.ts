import { api, ApiError } from './client';
import type { Message, OpenEvent, UserApplication } from './types';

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
    throw new ApiError(0, 'network', 'cannot reach the server, check your connection and retry');
  }
  let payload: { media_url?: string; error?: { code?: string; message?: string } } | null = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok || !payload?.media_url) {
    const message = response.status === 413 ? `file is too large, the limit is ${MAX_UPLOAD_MB} mb` : payload?.error?.message;
    throw new ApiError(response.status, payload?.error?.code ?? 'unknown', message ?? 'upload failed, please try again');
  }
  return payload.media_url;
}

export const user_api = {
  open_events: () => api<{ events: OpenEvent[] }>('/events/open'),
  applications: () => api<{ applications: UserApplication[] }>('/applications'),
  apply: (input: { category_id: number; name: string; talent: string; media_url: string | null }) =>
    api<{ application: UserApplication }>('/applications', { method: 'POST', body: input }),
  withdraw: (id: number) => api<{ application: UserApplication }>(`/applications/${id}/withdraw`, { method: 'POST' }),
  messages: (id: number) => api<{ messages: Message[] }>(`/applications/${id}/messages`),
  send_message: (id: number, body: string) =>
    api<{ messages: Message[] }>(`/applications/${id}/messages`, { method: 'POST', body: { body } }),
  upload,
};
