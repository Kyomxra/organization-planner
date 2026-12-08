import { Platform } from 'react-native';
import { supabase } from '../../../lib/supabase';

/** Custom scheme registered in app.json. The staging APK opens this URL. */
export const NATIVE_AUTH_REDIRECT = 'orbit://';

/**
 * Where Supabase should send the user after they tap an email link.
 * Web stays on the page that started sign-up. The installed app uses its own scheme.
 */
export function getAuthRedirectUrl(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return NATIVE_AUTH_REDIRECT;
}

function paramsFromAuthUrl(url: string): URLSearchParams {
  const hashIndex = url.indexOf('#');
  const queryIndex = url.indexOf('?');
  const hash = hashIndex >= 0 ? url.slice(hashIndex + 1) : '';
  const queryEnd = hashIndex > queryIndex ? hashIndex : undefined;
  const query = queryIndex >= 0 ? url.slice(queryIndex + 1, queryEnd) : '';
  const hashParams = new URLSearchParams(hash);
  if (hashParams.get('access_token') || hashParams.get('error_description') || hashParams.get('code')) {
    return hashParams;
  }
  return new URLSearchParams(query);
}

/**
 * Completes email confirmation when the staging app is opened from the email link.
 * Returns an error message, or null when there is nothing to do or the session was saved.
 */
export async function adoptAuthRedirect(url: string | null): Promise<string | null> {
  if (!url || Platform.OS === 'web' || !url.startsWith('orbit:')) return null;

  const params = paramsFromAuthUrl(url);
  const errorDescription = params.get('error_description');
  if (errorDescription) return errorDescription.replace(/\+/g, ' ');

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    return error?.message ?? null;
  }

  const code = params.get('code');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return error?.message ?? null;
  }

  return null;
}
