import { describe, expect, it, vi } from 'vitest';
import { entryToRow } from '../domain/sessionLog';
import { postSessionRow, readSupabaseConfig } from './supabase';

const CONFIG = { url: 'https://p.supabase.co', key: 'sb_publishable_x' };
const ROW = entryToRow(
  {
    id: 'a',
    kind: 'break',
    start: 0,
    end: 300_000,
    pausedMs: 0,
    projectId: null,
    projectName: '',
    projectColor: '',
    intent: '',
    source: 'timer',
    createdAt: 0,
    updatedAt: 0,
  },
  'continued',
  300,
  '2026-12-21',
);

const answer = (status: number): typeof fetch => vi.fn(async () => new Response(null, { status }));

describe('readSupabaseConfig', () => {
  it('is null when either variable is missing or empty', () => {
    expect(readSupabaseConfig({})).toBeNull();
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'https://x' })).toBeNull();
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: 'k' })).toBeNull();
  });
  it('trims the trailing slash', () => {
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'https://x.co/', VITE_SUPABASE_ANON_KEY: 'k' })).toEqual({
      url: 'https://x.co',
      key: 'k',
    });
  });
});

describe('postSessionRow', () => {
  it('sends a plain POST with Prefer: return=minimal and no on_conflict', async () => {
    const fetchFn = answer(201);
    expect(await postSessionRow(CONFIG, ROW, fetchFn)).toBe(true);
    const [url, init] = vi.mocked(fetchFn).mock.calls[0];
    expect(url).toBe('https://p.supabase.co/rest/v1/focus_sessions');
    expect(String(url)).not.toContain('on_conflict');
    expect(init?.method).toBe('POST');
    expect((init?.headers as Record<string, string>).Prefer).toBe('return=minimal');
    expect(JSON.parse(String(init?.body))).toEqual(ROW);
  });

  it('treats 201 and 409 as saved', async () => {
    expect(await postSessionRow(CONFIG, ROW, answer(201))).toBe(true);
    expect(await postSessionRow(CONFIG, ROW, answer(409))).toBe(true);
  });

  it('keeps the record on other HTTP errors and network failures', async () => {
    for (const status of [400, 401, 403, 500, 503]) {
      expect(await postSessionRow(CONFIG, ROW, answer(status))).toBe(false);
    }
    const failing = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    expect(await postSessionRow(CONFIG, ROW, failing)).toBe(false);
  });
});
