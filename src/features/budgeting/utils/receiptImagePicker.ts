import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { showMessage } from '../../auth/utils/feedback';

export type ReceiptImageSource = 'camera' | 'library';

export interface PickedReceiptImage {
  uri: string;
  mimeType?: string | null;
}

export class ReceiptScanUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ReceiptScanUnavailableError';
  }
}

export async function pickReceiptImage(source: ReceiptImageSource): Promise<PickedReceiptImage | null> {
  if (source === 'camera' && Platform.OS === 'web') {
    throw new ReceiptScanUnavailableError('Use gallery to choose a receipt image on web.');
  }

  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      showMessage('Camera permission needed', 'Allow camera access to capture a receipt.');
      return null;
    }
  } else {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      showMessage('Photo permission needed', 'Allow photo library access to choose a receipt image.');
      return null;
    }
  }

  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    quality: 0.85,
    allowsEditing: false,
  };

  const result = source === 'camera'
    ? await ImagePicker.launchCameraAsync(options)
    : await ImagePicker.launchImageLibraryAsync(options);

  if (result.canceled || !result.assets[0]?.uri) {
    return null;
  }

  const asset = result.assets[0];
  return {
    uri: asset.uri,
    mimeType: asset.mimeType ?? asset.type ?? null,
  };
}