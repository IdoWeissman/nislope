import CFB from 'cfb';
import { describe, expect, it } from 'vitest';
import { documentText, parseFile, sniff } from '../src/bookings/parse/index.js';
import { readMail } from '../src/bookings/parse/msg.js';
import {
  flightEmail,
  forwardedAirlineEmail,
  forwardedHebrewHotelEmail,
  hotelEmail,
  restaurantEmail,
} from './fixtures/emails.js';
import { makeMsg, msgFromEml } from './fixtures/makeMsg.js';
import { makePdf } from './fixtures/makePdf.js';

const sameAsEml = async (eml: Buffer, body: 'html' | 'rtf' | 'text') => {
  const msg = await msgFromEml(eml, body);
  const [fromMsg, fromEml] = await Promise.all([
    parseFile(msg, 'EMAIL', 'confirmation.msg'),
    parseFile(eml, 'EMAIL', 'confirmation.eml'),
  ]);
  expect(fromEml.length).toBeGreaterThan(0);
  expect(fromMsg).toEqual(fromEml);
};

describe('Outlook .msg emails', () => {
  it('are detected as email from their bytes, unlike other Office files', async () => {
    expect(sniff(await msgFromEml(flightEmail()))).toEqual({
      mime: 'application/vnd.ms-outlook',
      kind: 'EMAIL',
    });
    // A Word/Excel file is the same container without the message streams.
    const doc = CFB.utils.cfb_new();
    CFB.utils.cfb_add(doc, '/WordDocument', Buffer.from('not an email'));
    expect(sniff(Buffer.from(CFB.write(doc, { type: 'buffer' }) as Uint8Array))).toBeNull();
  });

  it('import like the same email as .eml when the HTML is stored as PR_HTML', async () => {
    await sameAsEml(flightEmail(), 'html');
    await sameAsEml(hotelEmail(), 'html');
    await sameAsEml(restaurantEmail(), 'html');
  });

  it('read HTML that Outlook kept only inside the RTF body', async () => {
    await sameAsEml(flightEmail(), 'rtf');
    await sameAsEml(hotelEmail(), 'rtf');
  });

  it('read plain-text bodies and calendar attachments', async () => {
    await sameAsEml(forwardedAirlineEmail(), 'text');
  });

  it('decode Hebrew text', async () => {
    await sameAsEml(forwardedHebrewHotelEmail(), 'text');
    const text = await documentText(await msgFromEml(forwardedHebrewHotelEmail()), 'EMAIL');
    expect(text).toMatch(/[֐-׿]/);
  });

  it('decode older non-Unicode messages in their code page', async () => {
    const mail = await readMail(
      makeMsg({
        ansiCodepage: 1255,
        subject: 'אישור הזמנה – מלון הים',
        senderName: 'מלון הים',
        senderEmail: 'reservations@hayam-hotel.test',
        text: 'מספר הזמנה: 4821-7730',
      }),
    );
    expect(mail.subject).toBe('אישור הזמנה – מלון הים');
    expect(mail.from?.value[0]?.name).toBe('מלון הים');
    expect(mail.text).toContain('מספר הזמנה: 4821-7730');
  });

  it('decode HTML stored in a Windows code page', async () => {
    const mail = await readMail(
      makeMsg({ subject: 'Réservation', html: '<p>Café São Bento</p>', htmlCodepage: 1252 }),
    );
    expect(mail.html).toContain('Café São Bento');
  });

  it('refuse compressed RTF whose header claims a huge size, quickly', async () => {
    const header = Buffer.alloc(16);
    header.writeUInt32LE(400_000_000, 0); // compressed size: far beyond the real 16 bytes
    header.writeUInt32LE(400_000_000, 4); // raw size
    header.writeUInt32LE(0x75465a4c, 8); // "LZFu"
    const started = Date.now();
    const mail = await readMail(makeMsg({ subject: 'Forged', text: 'hello', rawRtf: header }));
    expect(Date.now() - started).toBeLessThan(500);
    expect(mail.text).toContain('hello');
    expect(mail.html).toBeFalsy();
  });

  it('keep attached PDF tickets byte for byte', async () => {
    const pdf = makePdf(['E-ticket', 'Booking reference K7Q2ZP']);
    const mail = await readMail(
      makeMsg({
        subject: 'Your e-ticket',
        senderName: 'Example Air',
        senderEmail: 'tickets@example-air.test',
        text: 'Your ticket is attached.',
        attachments: [{ fileName: 'eticket.pdf', mimeType: 'application/pdf', content: pdf }],
      }),
    );
    expect(mail.subject).toBe('Your e-ticket');
    expect(mail.from?.value[0]).toMatchObject({
      name: 'Example Air',
      address: 'tickets@example-air.test',
    });
    expect(mail.attachments).toHaveLength(1);
    expect(mail.attachments[0]).toMatchObject({
      filename: 'eticket.pdf',
      contentType: 'application/pdf',
    });
    expect(mail.attachments[0]!.content.equals(pdf)).toBe(true);
  });

  it('return nothing (not an error) for a damaged .msg', async () => {
    const broken = (await msgFromEml(flightEmail())).subarray(0, 1500);
    expect(await parseFile(broken, 'EMAIL', 'broken.msg')).toEqual([]);
    expect(await documentText(broken, 'EMAIL')).toBeNull();
  });
});
