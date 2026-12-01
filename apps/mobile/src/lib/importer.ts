import { API_URL } from './config';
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
 * token instead of the cookie).
 */
export async function uploadBookingFile(tripId: string, f: PickedFile): Promise<UploadResult> {
  if (f.size && f.size > MAX_UPLOAD_BYTES) throw new Error('Files can be up to 15 MB.');
  const body = new FormData();
  if (f.file) body.append('file', f.file, f.name);
  // React Native's FormData sends a file from its uri.
  else body.append('file', { uri: f.uri, name: f.name, type: f.mimeType } as unknown as Blob);
  const token = await loadToken();
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/trips/${tripId}/attachments`, {
      method: 'POST',
      body,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  } catch {
    throw new Error("Couldn't reach Nislope. Check your connection and try again.");
  }
  const json = (await res.json().catch(() => ({}))) as Partial<UploadResult> & { error?: string };
  if (!res.ok) throw new Error(json.error ?? 'Upload failed. Please try again.');
  return json as UploadResult;
}
