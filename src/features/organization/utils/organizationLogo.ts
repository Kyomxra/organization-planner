import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../../../lib/supabase';
import { showMessage } from '../../auth/utils/feedback';

export const ORGANIZATION_LOGO_BUCKET = 'organization-logos';

const LOGO_URL_TTL_SECONDS = 60 * 60;

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

export interface PickedOrganizationLogo {
  uri: string;
  mimeType: string;
  fileName: string;
  file?: Blob;
}

function extensionFor(mimeType: string, fileName?: string | null): string {
  const fromName = fileName?.split('.').pop()?.toLowerCase();
  if (fromName === 'jpeg' || fromName === 'jpg') return 'jpg';
  if (fromName === 'png' || fromName === 'webp' || fromName === 'gif') {
    return fromName;
  }
  if (mimeType.includes('png')) return 'png';
  if (mimeType.includes('webp')) return 'webp';
  if (mimeType.includes('gif')) return 'gif';
  return 'jpg';
}

function contentTypeFor(mimeType: string): string {
  return mimeType === 'image/jpg' ? 'image/jpeg' : mimeType;
}

export async function pickOrganizationLogo(): Promise<PickedOrganizationLogo | null> {
  if (Platform.OS !== 'web') {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showMessage(
        'Photo permission needed',
        'Allow photo library access to choose a logo.',
      );
      return null;
    }
  }

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.85,
  });

  if (result.canceled || !result.assets[0]?.uri) return null;

  const asset = result.assets[0];
  const mimeType = contentTypeFor(asset.mimeType || asset.file?.type || 'image/jpeg');

  if (!ALLOWED_MIME_TYPES.has(mimeType) && mimeType !== 'image/jpeg') {
    showMessage(
      'Unsupported image',
      'Choose a JPG, PNG, WEBP, or GIF logo.',
    );
    return null;
  }

  const extension = extensionFor(mimeType, asset.fileName);
  return {
    uri: asset.uri,
    mimeType,
    fileName: asset.fileName || `logo.${extension}`,
    file: asset.file,
  };
}

async function readLogoBody(logo: PickedOrganizationLogo): Promise<Blob | ArrayBuffer> {
  if (logo.file && logo.file.size > 0) return logo.file;

  if (Platform.OS === 'web') {
    const response = await fetch(logo.uri);
    if (!response.ok) {
      throw new Error('Could not read the selected logo.');
    }
    const blob = await response.blob();
    if (!blob.size) throw new Error('The selected logo is empty.');
    return blob;
  }

  const base64 = await FileSystem.readAsStringAsync(logo.uri, { encoding: 'base64' });
  if (!base64) throw new Error('The selected logo is empty.');

  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
}

export async function uploadOrganizationLogo(
  organizationId: string,
  logo: PickedOrganizationLogo,
): Promise<string> {
  const extension = extensionFor(logo.mimeType, logo.fileName);
  const filePath = `${organizationId}/logo.${extension}`;
  const body = await readLogoBody(logo);

  const { error: uploadError } = await supabase.storage
    .from(ORGANIZATION_LOGO_BUCKET)
    .upload(filePath, body, {
      contentType: contentTypeFor(logo.mimeType),
      upsert: true,
    });

  if (uploadError) throw uploadError;

  return filePath;
}

export async function organizationLogoUrl(logoPath: string | null): Promise<string | null> {
  if (!logoPath) return null;

  const { data, error } = await supabase.storage
    .from(ORGANIZATION_LOGO_BUCKET)
    .createSignedUrl(logoPath, LOGO_URL_TTL_SECONDS);

  if (error) return null;
  return data?.signedUrl ?? null;
}
