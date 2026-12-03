import CFB from 'cfb';
import iconv from 'iconv-lite';
import { simpleParser } from 'mailparser';

export interface MsgInput {
  subject?: string;
  senderName?: string;
  senderEmail?: string;
  text?: string;
  /** PR_HTML, as bytes in `htmlCodepage` (default UTF-8, 65001). */
  html?: string;
  htmlCodepage?: number;
  /**
   * Write the text properties the way older non-Unicode Outlook does: as bytes (PT_STRING8) in
   * this Windows code page, which PR_MESSAGE_CODEPAGE names (e.g. 1255 for Hebrew).
   */
  ansiCodepage?: number;
  /** HTML kept only inside the RTF body, the way Outlook often stores received HTML mail. */
  rtfHtml?: string;
  /** PR_RTF_COMPRESSED exactly as given (for damaged or forged headers). */
  rawRtf?: Buffer;
  attachments?: { fileName: string; mimeType: string; content: Buffer }[];
}

const utf16 = (s: string) => Buffer.from(s, 'utf16le');
/** Property stream name: `__substg1.0_` + 4-hex tag + 4-hex type (001E 8-bit string, 001F Unicode string, 0102 binary). */
const prop = (tag: string, type: '001E' | '001F' | '0102') => `__substg1.0_${tag}${type}`;

/** A fixed-size property entry (PT_LONG) for the `__properties_version1.0` stream. */
function longProp(tag: number, value: number): Buffer {
  const b = Buffer.alloc(16);
  b.writeUInt32LE((tag << 16) | 0x0003, 0); // tag + PT_LONG
  b.writeUInt32LE(0x6, 4); // readable | writable
  b.writeUInt32LE(value, 8);
  return b;
}

/** RTF that wraps HTML the way Outlook does (\fromhtml1 + \*\htmltag groups). */
function encapsulatedRtf(html: string): string {
  const esc = (s: string) =>
    [...s]
      .map((c) => {
        const code = c.codePointAt(0)!;
        if (c === '\\' || c === '{' || c === '}') return `\\${c}`;
        if (c === '\n') return '\\par\r\n'; // RTF ignores raw line breaks
        if (c === '\r') return '';
        if (code > 127) return `\\u${code > 32767 ? code - 65536 : code}?`;
        return c;
      })
      .join('');
  return `{\\rtf1\\ansi\\ansicpg1252\\fromhtml1 \\deff0{\\fonttbl{\\f0\\fswiss Arial;}}{\\*\\htmltag1 ${esc(html)}}}`;
}

/** PR_RTF_COMPRESSED in its "uncompressed" form (MELA): a 16-byte header, then the RTF. */
function rtfCompressed(rtf: string): Buffer {
  const body = Buffer.from(rtf, 'latin1');
  const header = Buffer.alloc(16);
  header.writeUInt32LE(body.length + 12, 0); // compressed size (excluding this field)
  header.writeUInt32LE(body.length, 4); // raw size
  header.writeUInt32LE(0x414c454d, 8); // "MELA"
  header.writeUInt32LE(0, 12); // CRC (0 for MELA)
  return Buffer.concat([header, body]);
}

/** Builds a minimal Outlook `.msg` (Compound File) with invented data (test fixture). */
export function makeMsg(m: MsgInput): Buffer {
  const cfb = CFB.utils.cfb_new();
  const add = (path: string, content: Buffer) => CFB.utils.cfb_add(cfb, `/${path}`, content);

  const htmlCp = m.htmlCodepage ?? 65001;
  const fixed = [longProp(0x3fde, htmlCp)]; // PR_INTERNET_CPID
  if (m.ansiCodepage) fixed.push(longProp(0x3ffd, m.ansiCodepage)); // PR_MESSAGE_CODEPAGE
  // Top-level property stream: 32-byte header, then fixed-size properties.
  add('__properties_version1.0', Buffer.concat([Buffer.alloc(32), ...fixed]));
  const str = (tag: string, value: string) =>
    m.ansiCodepage
      ? add(prop(tag, '001E'), iconv.encode(value, `cp${m.ansiCodepage}`))
      : add(prop(tag, '001F'), utf16(value));
  str('001A', 'IPM.Note');
  if (m.subject !== undefined) str('0037', m.subject);
  if (m.senderName) str('0C1A', m.senderName);
  if (m.senderEmail) {
    str('0C1F', m.senderEmail);
    str('5D01', m.senderEmail);
  }
  if (m.text !== undefined) str('1000', m.text);
  if (m.html !== undefined)
    add(prop('1013', '0102'), iconv.encode(m.html, htmlCp === 65001 ? 'utf8' : `cp${htmlCp}`));
  if (m.rtfHtml !== undefined) add(prop('1009', '0102'), rtfCompressed(encapsulatedRtf(m.rtfHtml)));

  if (m.rawRtf) add(prop('1009', '0102'), m.rawRtf);

  (m.attachments ?? []).forEach((a, i) => {
    const dir = `__attach_version1.0_#${i.toString(16).toUpperCase().padStart(8, '0')}`;
    add(`${dir}/__properties_version1.0`, Buffer.concat([Buffer.alloc(8), longProp(0x3705, 1)]));
    add(`${dir}/${prop('3707', '001F')}`, utf16(a.fileName));
    add(`${dir}/${prop('3704', '001F')}`, utf16(a.fileName.slice(0, 12)));
    add(`${dir}/${prop('370E', '001F')}`, utf16(a.mimeType));
    add(`${dir}/${prop('3701', '0102')}`, a.content);
  });
  return Buffer.from(CFB.write(cfb, { type: 'buffer' }) as Uint8Array);
}

/**
 * The same message as an `.eml` fixture, saved by Outlook as `.msg`. `body` picks how Outlook
 * stored the HTML: as PR_HTML, only inside the RTF body, or not at all (plain text only).
 */
export async function msgFromEml(
  eml: Buffer,
  body: 'html' | 'rtf' | 'text' = 'html',
): Promise<Buffer> {
  const mail = await simpleParser(eml);
  const html = typeof mail.html === 'string' ? mail.html : undefined;
  const sender = mail.from?.value[0];
  return makeMsg({
    subject: mail.subject,
    senderName: sender?.name,
    senderEmail: sender?.address,
    text: mail.text,
    html: body === 'html' ? html : undefined,
    rtfHtml: body === 'rtf' ? html : undefined,
    attachments: mail.attachments.map((a) => ({
      fileName: a.filename ?? 'attachment',
      mimeType: a.contentType,
      content: a.content,
    })),
  });
}
