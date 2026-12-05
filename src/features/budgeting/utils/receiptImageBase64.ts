import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

const JPEG = 'image/jpeg';
const PNG = 'image/png';
const WEBP = 'image/webp';

export function resolveReceiptMimeType(uri: string, mimeType?: string | null): string {
  const trimmed = mimeType?.trim();
  if (trimmed && trimmed.startsWith('image/')) {
    return trimmed;
  }
  const lower = uri.split('?')[0].toLowerCase();
  if (lower.endsWith('.png')) return PNG;
  if (lower.endsWith('.webp')) return WEBP;
  return JPEG;
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Could not read the image.'));
        return;
      }
      const comma = result.indexOf(',');
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read the image.'));
    reader.readAsDataURL(blob);
  });
}

/** Reads a local or picked image URI into raw base64 (no data-URL prefix). Works in Expo Go. */
export async function readImageBase64(uri: string): Promise<string> {
  if (Platform.OS === 'web' && (uri.startsWith('blob:') || uri.startsWith('http'))) {
    const response = await fetch(uri);
    if (!response.ok) {
      throw new Error('Could not load the image for scanning.');
    }
    const blob = await response.blob();
    return blobToBase64(blob);
  }

  return FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
}