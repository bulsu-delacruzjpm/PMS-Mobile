// Small API helper used by the app to call the backend.
// Placed under app/_lib so the router ignores it.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Resolution order:
// 1) NEXT_PUBLIC_BACKEND_URL (hosted backend) - if present, use it
// 2) NEXT_PUBLIC_API_URL (local/dev override)
// 3) fallback to a common LAN dev IP for local testing
// The values may be provided as bare host:port or include an /api suffix; normalize them.
function normalizeBase(v?: string) {
  if (!v) return undefined;
  let s = String(v).trim();
  if (!/^https?:\/\//i.test(s)) {
    s = 'http://' + s;
  }
  // strip any trailing /api or /api/
  s = s.replace(/\/api\/?$/i, '');
  // remove trailing slashes
  s = s.replace(/\/+$/,'');
  return s;
}

const HOSTED = normalizeBase(process.env?.NEXT_PUBLIC_BACKEND_URL as string | undefined);
const CONFIGURED = normalizeBase(process.env?.NEXT_PUBLIC_API_URL as string | undefined);
const ENV_BASE = HOSTED || CONFIGURED || 'http://192.168.1.238:8000';

// Map localhost to emulator-friendly host when running on Android emulators
let API_BASE = ENV_BASE;
try {
  if (Platform.OS === 'android') {
    API_BASE = ENV_BASE.replace('localhost', '10.0.2.2').replace('127.0.0.1', '10.0.2.2');
  }
} catch (e) {
  API_BASE = ENV_BASE;
}

// Export the resolved API base so the app can use it for non-json calls (FormData, file uploads)
export { API_BASE };

// Debug: show the resolved API base at runtime so Metro/Expo logs reveal what the app will contact
try {
  // eslint-disable-next-line no-console
  console.log('[app/_lib/api] API_BASE =>', API_BASE);
} catch (e) {
  // ignore
}

// Dev-time connectivity probe: try to fetch the API base and if it fails on Android
// retry using the emulator loopback (10.0.2.2). This helps pick the correct host
// when Expo doesn't inject .env values the way we expect.
// Wrapped in proper error handling to prevent JavaScript runtime crashes
async function probeApiBase() {
  try {
    const url = API_BASE.replace(/\/+$/, '/');
    // eslint-disable-next-line no-console
    console.log('[app/_lib/api] probing API base ->', url);
    const res = await fetch(url, { method: 'GET' });
    // eslint-disable-next-line no-console
    console.log('[app/_lib/api] probe result:', res.status, res.headers?.get?.('content-type'));
    return;
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[app/_lib/api] probe failed for', API_BASE, err && (err as any).message);
  }

  // If probe failed and we are on Android, try the emulator loopback address
  try {
    // eslint-disable-next-line no-undef
    if (Platform.OS === 'android') {
      const alt = API_BASE.replace(/https?:\/\/[^\/]+/, 'http://10.0.2.2');
      // eslint-disable-next-line no-console
      console.log('[app/_lib/api] retrying with emulator loopback ->', alt);
      const r2 = await fetch(alt, { method: 'GET' });
      // eslint-disable-next-line no-console
      console.log('[app/_lib/api] emulator probe result:', r2.status);
      // If successful, update API_BASE for the rest of the app runtime
      if (r2 && r2.ok) {
        // eslint-disable-next-line no-console
        console.log('[app/_lib/api] switching API_BASE to', alt);
        // mutate exported value (best-effort) by writing to the module-level variable
        // @ts-ignore
        API_BASE = alt.replace(/\/+$/, '');
      }
    }
  } catch (err2) {
    // eslint-disable-next-line no-console
    console.warn('[app/_lib/api] emulator probe failed', err2 && (err2 as any).message);
  }
}

// Execute probe with proper error handling to prevent runtime crashes
Promise.resolve().then(async () => {
  try {
    await probeApiBase();
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('[app/_lib/api] critical error in API probe:', error);
    // Don't let this crash the app - just log and continue
  }
}).catch((error) => {
  // eslint-disable-next-line no-console
  console.error('[app/_lib/api] unhandled error in API probe wrapper:', error);
});

export async function apiFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  try {
    const base = API_BASE.replace(/\/+$/, '');
    const suffix = path.replace(/^\/+/, '');
    const url = `${base}/${suffix}`;

    // Always ask for JSON responses from the API so Laravel's `expectsJson()` returns true
    const headersObj: Record<string,string> = { 'Content-Type': 'application/json', 'Accept': 'application/json', ...(options.headers as Record<string,string> || {}) };
    
    try {
      const token = await AsyncStorage.getItem('auth_token');
      if (token) headersObj['Authorization'] = `Bearer ${token}`;
    } catch (e) {
      console.warn('Failed to get auth token:', e);
    }

    const headers = new Headers(headersObj);

    const res = await fetch(url, { ...options, headers });

    let text = '';
    try {
      text = await res.text();
    } catch (e) {
      console.error('Failed to read response text:', e);
      throw new Error('Failed to read server response');
    }

    const contentType = res.headers.get('content-type') || '';
    let body: any = text;

    if (contentType.includes('application/json')) {
      try {
        body = JSON.parse(text || '{}');
      } catch (e) {
        console.error('Failed to parse JSON response:', e);
        throw new Error('Invalid JSON response from server');
      }
    }

    if (!res.ok) {
      const error = { status: res.status, body };
      throw error;
    }

    return body as T;
  } catch (error) {
    // Enhanced error logging for debugging
    console.error('apiFetch error for path:', path, error);
    
    // Re-throw the error but ensure it has a proper message
    if (error && typeof error === 'object' && 'status' in error) {
      throw error; // Already formatted error
    } else {
      throw new Error(`Network request failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
}

/**
 * Extract a canonical role name from a variety of profile API response shapes.
 * The backend sometimes returns role as `role`, `user.role`, `user.role.name`,
 * `role_name`, or inside `userDetail`. This helper centralizes that logic.
 */
export function getRoleFromProfile(profile: any): string | null {
  if (!profile) return null;

  // Normalize common API wrappers where the user object is returned under `data`
  const p = profile?.data ?? profile;

  const candidates = [
    p?.role,
    p?.role_name,
    p?.user?.role,
    p?.user?.role?.name,
    p?.user?.role_name,
    p?.userDetail?.role,
    p?.role?.name,
    p?.user?.role?.name,
  ];

  for (const c of candidates) {
    if (!c) continue;
    if (typeof c === 'string') return c;
    if (typeof c === 'object' && c.name) return c.name;
  }

  return null;
}

/**
 * Returns true if the profile's role matches the provided role name (case-insensitive)
 * or role id (number or numeric-string). Handles multiple shapes the backend may return.
 * Example usage: isRole(profile, 'Guard') or isRole(profile, 7)
 */
export function isRole(profile: any, roleToMatch: string | number): boolean {
  if (!profile) return false;

  // Check name-first
  const roleName = getRoleFromProfile(profile);
  if (roleName && typeof roleToMatch === 'string' && roleName.toLowerCase() === roleToMatch.toLowerCase()) return true;

  // Check numeric ids in common fields
  const p = profile?.data ?? profile;
  const candidateIds = [
    p?.roles_id,
    p?.role_id,
    p?.user?.roles_id,
    p?.user?.role_id,
    p?.user?.role?.id,
    p?.role?.id,
    p?.user?.id,
  ].filter(v => v !== undefined && v !== null);

  if (typeof roleToMatch === 'number' || (typeof roleToMatch === 'string' && /^[0-9]+$/.test(String(roleToMatch)))) {
    const matchNum = Number(roleToMatch);
    for (const c of candidateIds) {
      if (Number(c) === matchNum) return true;
    }
  }

  return false;
}