import { describe, expect, it, vi } from 'vitest';
import { registerServiceWorker, requestPersistentStorage } from './pwa.ts';

describe('requestPersistentStorage', () => {
  it('calls persist() on the first run, when storage is not persistent yet', async () => {
    const storage = { persisted: vi.fn(async () => false), persist: vi.fn(async () => true) };
    await expect(requestPersistentStorage(storage)).resolves.toBe(true);
    expect(storage.persist).toHaveBeenCalledTimes(1);
  });

  it('does not call persist() again once storage is persistent', async () => {
    const storage = { persisted: vi.fn(async () => true), persist: vi.fn(async () => true) };
    await expect(requestPersistentStorage(storage)).resolves.toBe(true);
    expect(storage.persist).not.toHaveBeenCalled();
  });

  it('reports a refusal or a missing API as false', async () => {
    const refused = { persisted: async () => false, persist: async () => false };
    await expect(requestPersistentStorage(refused)).resolves.toBe(false);
    await expect(requestPersistentStorage(undefined)).resolves.toBe(false);
    const broken = {
      persisted: async (): Promise<boolean> => {
        throw new Error('no');
      },
      persist: async () => true,
    };
    await expect(requestPersistentStorage(broken)).resolves.toBe(false);
  });
});

describe('registerServiceWorker', () => {
  it('registers the given script', async () => {
    const register = vi.fn(async () => ({}) as ServiceWorkerRegistration);
    await expect(registerServiceWorker({ register }, '/sw.js')).resolves.toBe(true);
    expect(register).toHaveBeenCalledWith('/sw.js');
  });

  it('resolves to false without service workers or when registration fails', async () => {
    await expect(registerServiceWorker(undefined, '/sw.js')).resolves.toBe(false);
    const register = async (): Promise<ServiceWorkerRegistration> => {
      throw new Error('blocked');
    };
    await expect(registerServiceWorker({ register }, '/sw.js')).resolves.toBe(false);
  });
});
