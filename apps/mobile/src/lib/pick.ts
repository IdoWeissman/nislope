import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { messagesFor } from '../../../web/src/lib/i18n/messages';
import type { PickedFile } from './importer';

/** What the importer reads; the server checks the real type again. */
const DOCUMENT_TYPES = [
  'application/pdf',
  'message/rfc822',
  // Outlook emails saved as .msg.
  'application/vnd.ms-outlook',
  'image/png',
  'image/jpeg',
  // Some phones label saved .eml and .msg files as plain bytes.
  'application/octet-stream',
];

/** PDFs, emails (.eml, Outlook .msg) and screenshots from the phone's files. Empty when cancelled. */
export async function pickDocuments(): Promise<PickedFile[]> {
  const res = await DocumentPicker.getDocumentAsync({
    type: DOCUMENT_TYPES,
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (res.canceled) return [];
  return res.assets.map((a) => ({
    uri: a.uri,
    name: a.name,
    mimeType: a.mimeType ?? 'application/octet-stream',
    size: a.size ?? null,
    file: a.file,
  }));
}

const fromImage = (a: ImagePicker.ImagePickerAsset, i: number): PickedFile => ({
  uri: a.uri,
  name: a.fileName ?? `photo-${Date.now()}-${i + 1}.jpg`,
  mimeType: a.mimeType ?? 'image/jpeg',
  size: a.fileSize ?? null,
  file: a.file,
});

/** Photos and screenshots from the gallery. Empty when cancelled. */
export async function pickPhotos(): Promise<PickedFile[]> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    // Re-encoded as JPEG, which the importer reads (HEIC and WebP it doesn't).
    quality: 0.85,
  });
  return res.canceled ? [] : res.assets.map(fromImage);
}

/** A photo of a ticket or printout, taken now. Asks for the camera the first time. */
export async function takePhoto(): Promise<PickedFile[]> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (!permission.granted) {
    throw new Error(messagesFor().common.cameraNeeded);
  }
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85 });
  return res.canceled ? [] : res.assets.map(fromImage);
}
