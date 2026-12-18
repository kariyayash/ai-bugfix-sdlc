import type { Ticket } from './types';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = (await res.json()) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request<{ ok: boolean; aiProvider: string }>('/health'),
  listTickets: () => request<{ tickets: Ticket[] }>('/tickets'),
  createTicket: (payload: { title: string; description: string; targetModule?: string }) =>
    request<{ ticket: Ticket }>('/tickets', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  runFix: (id: number) =>
    request<{ ticket: Ticket }>(`/tickets/${id}/run-fix`, {
      method: 'POST',
    }),
  approveTicket: (id: number, approvedBy: string) =>
    request<{ ticket: Ticket }>(`/tickets/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ approvedBy }),
    }),
  rejectTicket: (id: number, reason: string) =>
    request<{ ticket: Ticket }>(`/tickets/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  resetSandbox: () =>
    request<{ ok: boolean; message: string }>('/sandbox/reset', {
      method: 'POST',
    }),
};

