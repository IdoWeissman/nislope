import { decompressRTF } from '@kenjiuno/decompressrtf';
import msgreader, { type FieldsData } from '@kenjiuno/msgreader';
import iconv from 'iconv-lite';
import { simpleParser, type ParsedMail } from 'mailparser';
import MailComposer from 'nodemailer/lib/mail-composer/index.js';
import { deEncapsulateSync } from 'rtf-stream-parser';

// A CommonJS package: under Node's ESM loader its default export arrives one level down, while
// bundlers (Vitest) hand over the class itself.
const MsgReader = (msgreader.default ?? msgreader) as typeof msgreader.default;

/** Outlook's `.msg` is a Compound File (OLE) container, not a MIME message. */
const OLE_MAGIC = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
/** Every message has these streams (properties, message class); Word and Excel files don't. */
const MSG_MARKERS = ['__properties_version1.0', '__substg1.0_001A'].map((s) =>
  Buffer.from(s, 'utf16le'),
);

export const MSG_MIME = 'application/vnd.ms-outlook';

/** True when the bytes are an Outlook message saved as `.msg`. */
export function isMsg(buf: Buffer): boolean {
  return buf.subarray(0, 8).equals(OLE_MAGIC) && MSG_MARKERS.every((m) => buf.includes(m));
}

/** Windows code page ids whose iconv name isn't `cp<id>`. */
const CODEPAGE_ALIASES: Record<number, string> = {
  65001: 'utf8',
  1200: 'utf16le',
  20127: 'ascii',
  28591: 'latin1',
  54936: 'gb18030',
};

/** The iconv name of a Windows code page, or null when it's unknown (or already Unicode). */
function codepageName(codepage: number | undefined): string | null {
  if (!codepage) return null;
  const name = CODEPAGE_ALIASES[codepage] ?? `cp${codepage}`;
  return iconv.encodingExists(name) ? name : null;
}

/** Text in a Windows code page (Outlook stores PR_HTML as bytes in the message's code page). */
function decodeCodepage(bytes: Uint8Array, codepage: number | undefined): string {
  return iconv.decode(Buffer.from(bytes), codepageName(codepage) ?? 'utf8');
}

/**
 * Compressed RTF is only unpacked when its header is honest and small: the decompressor trusts
 * the sizes in the header, so a forged one would make it allocate gigabytes.
 */
const MAX_RTF_BYTES = 2 * 1024 * 1024;
function safeRtf(c: Uint8Array): Buffer | null {
  if (c.length < 16 || c.length > MAX_RTF_BYTES) return null;
  const view = new DataView(c.buffer, c.byteOffset, c.byteLength);
  const compressedSize = view.getUint32(0, true); // excludes this 4-byte field
  const rawSize = view.getUint32(4, true);
  if (compressedSize + 4 !== c.length || rawSize > 8 * MAX_RTF_BYTES) return null;
  return Buffer.from(decompressRTF(c as unknown as number[]));
}

/**
 * The HTML body. Outlook keeps it as PR_HTML, or only inside the compressed RTF body as
 * "encapsulated HTML" (\fromhtml1), which we unwrap back to the original HTML.
 */
function htmlBody(fields: FieldsData): string | undefined {
  if (fields.bodyHtml) return fields.bodyHtml;
  if (fields.html?.length) return decodeCodepage(fields.html, fields.internetCodepage);
  if (!fields.compressedRtf?.length) return undefined;
  try {
    const rtf = safeRtf(fields.compressedRtf);
    if (!rtf) return undefined;
    const out = deEncapsulateSync(rtf, {
      mode: 'html',
      decode: (buf, enc) => iconv.decode(buf, enc),
    });
    return typeof out.text === 'string' ? out.text : out.text.toString('utf8');
  } catch {
    return undefined; // Plain RTF (no encapsulated HTML): the plain-text body is used instead.
  }
}

/**
 * Rebuilds an Outlook `.msg` as a MIME email, so it goes through exactly the same reading as an
 * `.eml`: subject, sender, date, plain and HTML body, and file attachments (PDF tickets, .ics).
 */
export async function msgToEml(buf: Buffer): Promise<Buffer> {
  const bytes = new Uint8Array(buf).buffer;
  let reader = new MsgReader(bytes);
  let fields = reader.getFileData();
  if (fields.error || fields.dataType !== 'msg') throw new Error(fields.error ?? 'Not a message');
  // Older non-Unicode .msg files keep their text in the message's code page (cp1255 Hebrew…);
  // read them again with it, or the subject and body come out as latin1 noise.
  const ansi = fields.messageCodepage === 1200 ? null : codepageName(fields.messageCodepage);
  if (ansi && ansi !== 'utf8') {
    reader = new MsgReader(bytes);
    reader.parserConfig = { ansiEncoding: ansi };
    fields = reader.getFileData();
  }

  const attachments = (fields.attachments ?? [])
    .filter((a) => !a.innerMsgContent) // A message attached to the message isn't read today.
    .flatMap((a) => {
      try {
        const { fileName, content } = reader.getAttachment(a);
        return [
          {
            filename: a.fileName ?? fileName,
            content: Buffer.from(content),
            contentType: a.attachMimeTag,
            cid: a.pidContentId,
          },
        ];
      } catch {
        return [];
      }
    });
  const date = fields.messageDeliveryTime ?? fields.clientSubmitTime;
  // Exchange senders carry an X.500 path ("/O=EXCHANGELABS/…") as their address; prefer SMTP.
  const address = [fields.senderSmtpAddress, fields.senderEmail].find((a) => a?.includes('@'));
  const mail = new MailComposer({
    subject: fields.subject ?? '',
    from: address ? { name: fields.senderName ?? '', address } : undefined,
    date: date ? new Date(date) : undefined,
    text: fields.body,
    html: htmlBody(fields),
    attachments,
  });
  return mail.compile().build();
}

/** Parses an email from `.eml` or Outlook `.msg` bytes. */
export async function readMail(buf: Buffer): Promise<ParsedMail> {
  return simpleParser(isMsg(buf) ? await msgToEml(buf) : buf);
}
