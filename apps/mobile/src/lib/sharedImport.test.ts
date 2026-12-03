import { describe, expect, it } from 'vitest';
import { fromShareIntent, putSharedImport, takeSharedImport } from './sharedImport';

describe('fromShareIntent', () => {
  it('turns shared files into picked files, keeping their names and types', () => {
    const r = fromShareIntent({
      files: [
        {
          path: '/data/cache/ticket.pdf',
          fileName: 'ticket.pdf',
          mimeType: 'application/pdf',
          size: 2407,
        },
        { path: 'file:///data/cache/x', fileName: null, mimeType: null, size: null },
      ],
      text: null,
    });
    expect(r.files).toEqual([
      {
        uri: 'file:///data/cache/ticket.pdf',
        name: 'ticket.pdf',
        mimeType: 'application/pdf',
        size: 2407,
      },
      {
        uri: 'file:///data/cache/x',
        name: 'shared-2',
        mimeType: 'application/octet-stream',
        size: null,
      },
    ]);
    expect(r.text).toBeNull();
  });

  it('takes the shared text, or the link when there is no text', () => {
    expect(fromShareIntent({ text: '  Your booking QA7731  ', files: null }).text).toBe(
      'Your booking QA7731',
    );
    expect(fromShareIntent({ text: '', webUrl: 'https://example.com/b/1' }).text).toBe(
      'https://example.com/b/1',
    );
  });
});

describe('shared import hand-off', () => {
  it('is taken once', () => {
    putSharedImport({ files: [], text: 'hello' });
    expect(takeSharedImport()?.text).toBe('hello');
    expect(takeSharedImport()).toBeNull();
  });
});
