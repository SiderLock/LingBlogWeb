const ADMIN_TOKEN_KEY = 'stringtrace-admin-token';

function safeRead(storage: Storage | undefined): string | null {
  try {
    return storage?.getItem(ADMIN_TOKEN_KEY) ?? null;
  } catch {
    return null;
  }
}

function safeWrite(storage: Storage | undefined, token: string) {
  try {
    storage?.setItem(ADMIN_TOKEN_KEY, token);
  } catch {
    // Storage can be unavailable in hardened browser contexts.
  }
}

function safeRemove(storage: Storage | undefined) {
  try {
    storage?.removeItem(ADMIN_TOKEN_KEY);
  } catch {
    // Storage can be unavailable in hardened browser contexts.
  }
}

export function getAdminToken(): string | null {
  return safeRead(window.sessionStorage) ?? safeRead(window.localStorage);
}

export function setAdminToken(token: string) {
  safeWrite(window.sessionStorage, token);
  safeRemove(window.localStorage);
}

export function clearAdminToken() {
  safeRemove(window.sessionStorage);
  safeRemove(window.localStorage);
}
