// PWA setup (spec §14.4, §17.1): service worker registration and persistent storage.

type ServiceWorkerRegistrar = Pick<ServiceWorkerContainer, 'register'>;
type PersistentStorage = Pick<StorageManager, 'persisted' | 'persist'>;

/**
 * Registers the service worker at `url`. Resolves to false when service workers are not
 * available or registration fails; the app still works online in that case.
 */
export async function registerServiceWorker(
  container: ServiceWorkerRegistrar | undefined,
  url: string,
): Promise<boolean> {
  if (!container) return false;
  try {
    await container.register(url);
    return true;
  } catch {
    return false;
  }
}

/**
 * Asks the browser not to evict the app's data (spec §14.4). Calls `persist()` only while
 * storage is not persistent yet, i.e. on the first run and until the browser grants it.
 * Resolves to whether storage is persistent.
 */
export async function requestPersistentStorage(
  storage: PersistentStorage | undefined,
): Promise<boolean> {
  if (!storage) return false;
  try {
    if (await storage.persisted()) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}
