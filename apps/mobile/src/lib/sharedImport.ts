import type { PickedFile } from './importer';

/** What another app shared to Nislope: files to read, or text (an email body, a link). */
export interface SharedImport {
  files: PickedFile[];
  text: string | null;
}

/**
 * Hand-off from the share screen to Add booking: the share screen puts what was shared here once
 * a trip is chosen, and Add booking takes it (once) when it opens. Kept in memory only.
 */
let pending: SharedImport | null = null;

export function putSharedImport(item: SharedImport): void {
  pending = item;
}

export function takeSharedImport(): SharedImport | null {
  const item = pending;
  pending = null;
  return item;
}

/** The share intent's files and text as the importer's types. */
export function fromShareIntent(intent: {
  files?:
    | { path: string; fileName?: string | null; mimeType?: string | null; size?: number | null }[]
    | null;
  text?: string | null;
  webUrl?: string | null;
}): SharedImport {
  const files = (intent.files ?? []).map((f, i) => ({
    uri: f.path.startsWith('file:') || f.path.startsWith('content:') ? f.path : `file://${f.path}`,
    name: f.fileName || `shared-${i + 1}`,
    mimeType: f.mimeType || 'application/octet-stream',
    size: f.size ?? null,
  }));
  const text = intent.text?.trim() || intent.webUrl?.trim() || null;
  return { files, text };
}
