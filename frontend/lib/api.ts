/** Base URL for API. In browser, defaults to same origin + /api unless an explicit API URL is provided. */
export function getApiBaseUrl(): string {
  // In Next.js, NEXT_PUBLIC_* values are inlined at build time.
  // In production, protect against accidentally shipping localhost API URLs.
  const envUrl = (process.env.NEXT_PUBLIC_API_URL || '').trim();
  if (typeof window !== 'undefined') {
    if (!envUrl) return `${window.location.origin}/api`;
    if (envUrl.startsWith('/')) return `${window.location.origin}${envUrl.replace(/\/$/, '')}`;
    if (
      process.env.NODE_ENV === 'production' &&
      /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(envUrl)
    ) {
      return `${window.location.origin}/api`;
    }
    return envUrl.replace(/\/$/, '');
  }
  if (envUrl) return envUrl.replace(/\/$/, '');
  return 'http://localhost:4000';
}

/** Full URL for an uploaded question image (path like /uploads/questions/xxx.png). */
export const getImageUrl = (path: string | null | undefined): string | null => {
  if (!path || !path.trim()) return null;
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl().replace(/\/$/, '')}${normalized}`;
};

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

const pathPrefix = (p: string) => (p.startsWith('/') ? p : `/${p}`);

export async function api<T>(
  path: string,
  options: { method?: Method; body?: unknown; headers?: Record<string, string> } = {}
): Promise<{ success: boolean; message?: string } & T> {
  const { method = 'GET', body, headers = {} } = options;
  const res = await fetch(`${getApiBaseUrl()}${pathPrefix(path)}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...headers,
    },
    credentials: 'include',
    ...(body != null ? { body: JSON.stringify(body) } : {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || res.statusText || 'Request failed');
  }
  return data as { success: boolean; message?: string } & T;
}

/** Upload a file (PDF/Word) to an endpoint. Do not set Content-Type; browser sets multipart/form-data. */
export async function apiUpload<T>(
  path: string,
  file: File,
  fieldName = 'file'
): Promise<{ success: boolean; message?: string } & T> {
  const form = new FormData();
  form.append(fieldName, file);
  const res = await fetch(`${getApiBaseUrl()}${pathPrefix(path)}`, {
    method: 'POST',
    headers: {},
    credentials: 'include',
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || res.statusText || 'Upload failed');
  return data as { success: boolean; message?: string } & T;
}
