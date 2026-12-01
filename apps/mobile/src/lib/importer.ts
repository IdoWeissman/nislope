import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import { API_URL } from './config';
import { logRequestError } from './errors';
import { loadToken } from './session';
import { MAX_UPLOAD_BYTES, type UploadResult } from './shared';

/** A file picked on the phone: a document, a photo or a camera shot. */
export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
  size?: number | null;
  /** The web preview's File (pickers hand one over there; phones only have a uri). */
  file?: Blob;
}

/**
 * POST /api/trips/:tripId/attachments with the phone's session token. The server stores the file
 * privately and returns any bookings it read from it (the web's uploadBookingFile, with a bearer
 * token instead of the cookie). In development every failure is logged to the Expo terminal as
 * `[nislope] Upload … failed · API <url>`, like a failed GraphQL request.
 */
export async function uploadBookingFile(tripId: string, f: PickedFile): Promise<UploadResult> {
  if (f.size && f.size > MAX_UPLOAD_BYTES) throw new Error('Files can be up to 15 MB.');
  const body = new FormData();
  // The web preview hands over a File. On a phone the file is read from its uri: Expo's fetch only
  // sends Blob-like parts, so the old React Native `{ uri, name, type }` part fails there with
  // "Unsupported FormDataPart implementation". expo-file-system's File is one (it has bytes()).
  if (Platform.OS === 'web' && f.file) body.append('file', f.file, f.name);
  else body.append('file', new File(f.uri) as unknown as Blob, f.name);
  const token = await loadToken();
  const what = `Upload ${f.name} (${f.mimeType}${f.size ? `, ${f.size} bytes` : ''}, ${f.uri.split(':')[0]}:)`;
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/trips/${tripId}/attachments`, {
      method: 'POST',
      body,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  } catch (err) {
    logRequestError(what, err);
    throw new Error("Couldn't reach Nislope. Check your connection and try again.", {
      cause: err,
    });
  }
  const json = (await res.json().catch(() => ({}))) as Partial<UploadResult> & { error?: string };
  if (!res.ok) {
    logRequestError(what, new Error(`HTTP ${res.status}: ${json.error ?? 'no message'}`));
    throw new Error(json.error ?? 'Upload failed. Please try again.');
  }
  return json as UploadResult;
}
