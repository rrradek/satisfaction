import type { SessionRow } from '../domain/sessionLog';

export interface SupabaseConfig {
  url: string;
  key: string;
}

/** Address and public key from the build variables; `null` switches the log off (spec §24.1). */
export function readSupabaseConfig(env: {
  VITE_SUPABASE_URL?: unknown;
  VITE_SUPABASE_ANON_KEY?: unknown;
}): SupabaseConfig | null {
  const url = typeof env.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : '';
  const key = typeof env.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';
  if (url === '' || key === '') return null;
  return { url: url.replace(/\/+$/, ''), key };
}

/**
 * Appends one row with a plain POST (spec §24.2). Resolves `true` for HTTP 201 and for HTTP 409
 * (duplicate `client_id`: the row is already stored); `false` for every other answer or a network error.
 */
export async function postSessionRow(
  config: SupabaseConfig,
  row: SessionRow,
  fetchFn: typeof fetch = (input, init) => fetch(input, init),
): Promise<boolean> {
  try {
    const response = await fetchFn(`${config.url}/rest/v1/focus_sessions`, {
      method: 'POST',
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        'Content-Type': 'application/json',
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(row),
    });
    return response.status === 201 || response.status === 409;
  } catch {
    return false;
  }
}
