import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeImageUrl,
  sanitizePlainText,
  sanitizeRichHtml,
} from '../admin/html-sanitize.ts';
import { buildCsvDocument, escapeCsvCell } from '../admin/reports.ts';
import { buildOrderPdfDocument } from '../orders/gst-invoice.ts';
import {
  orderReturnRequestSchema,
  profileUpdateSchema,
} from '../validations/auth.ts';
import { guestRegisterAfterOrderSchema } from '../validations/checkout.ts';
import {
  parsePositiveIntId,
  signSessionToken,
  verifySessionToken,
} from '../../middleware/auth.ts';

test('sanitizeRichHtml blocks slash-delimited tags, dangerous elements, CRLF hrefs, and unclosed trailing tags', () => {
  const slashImg = sanitizeRichHtml('<p>Hello</p><img/src=x onerror=alert(1)>');
  assert.ok(!slashImg.includes('onerror'));
  assert.ok(!slashImg.includes('<img'));

  const slashSvg = sanitizeRichHtml('<svg/onload=alert(1)>x</svg>');
  assert.ok(!slashSvg.includes('<svg'));
  assert.ok(!slashSvg.includes('onload'));

  const baseAndMeta = sanitizeRichHtml(
    '<base href="https://evil.example"><meta http-equiv="refresh" content="0"><link rel="stylesheet" href="https://evil.example/x.css"><template><script>alert(1)</script></template><p>Safe</p>'
  );
  assert.equal(baseAndMeta, '<p>Safe</p>');

  const trailingOpen = sanitizeRichHtml('Valid text <img src=x onerror=alert(1)');
  assert.ok(!trailingOpen.includes('<img'));
  assert.ok(trailingOpen.includes('&lt;img'));

  const crlfHref = sanitizeRichHtml('<a href="https://ranaaachar.in\r\n">Home</a>');
  assert.ok(crlfHref.includes('href="https://ranaaachar.in/"'));
  assert.ok(!crlfHref.includes('\r'));
  assert.ok(!crlfHref.includes('\n'));
});

test('sanitizeImageUrl accepts HTTPS/relative/raster-data URLs and rejects SVG, HTML, and protocol-relative URLs', () => {
  assert.equal(sanitizeImageUrl('/images/mango.jpg'), '/images/mango.jpg');
  assert.equal(sanitizeImageUrl('https://cdn.ranaaachar.in/jar.webp'), 'https://cdn.ranaaachar.in/jar.webp');
  assert.equal(
    sanitizeImageUrl('data:image/png;base64,iVBORw0KGgo=', { allowDataImage: true }),
    'data:image/png;base64,iVBORw0KGgo='
  );
  assert.equal(
    sanitizeImageUrl('data:image/png;base64,iVBORw0KGgo=', { allowDataImage: false }),
    null
  );
  assert.equal(
    sanitizeImageUrl('data:image/svg+xml;base64,PHN2Zz4=', { allowDataImage: true }),
    null
  );
  assert.equal(sanitizeImageUrl('//evil.example/a.png'), null);
  assert.equal(sanitizeImageUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeImageUrl('ftp://files.example/a.png'), null);
  assert.equal(sanitizeImageUrl('   '), null);
});

test('sanitizePlainText removes markup, null bytes, and unclosed angle brackets', () => {
  assert.equal(sanitizePlainText('Aarav\0 <script>alert(1)</script> <img'), 'Aarav alert(1) img');
});

test('escapeCsvCell and buildCsvDocument neutralize spreadsheet formula injection prefixes and null bytes', () => {
  assert.equal(escapeCsvCell('=CMD|"/C calc"!A0'), '"\'=CMD|""/C calc""!A0"');
  assert.equal(escapeCsvCell('+2+5'), "'+2+5");
  assert.equal(escapeCsvCell('-1+1'), "'-1+1");
  assert.equal(escapeCsvCell('@SUM(1,2)'), '"\'@SUM(1,2)"');
  assert.equal(escapeCsvCell('@SUM'), "'@SUM");
  assert.equal(escapeCsvCell('\t=1+1'), "'\t=1+1");
  assert.equal(escapeCsvCell('  =1+1'), "'  =1+1");
  assert.equal(escapeCsvCell('safe\0text'), 'safetext');

  const doc = buildCsvDocument(['Name', 'Note'], [['Priya', '=HYPERLINK("http://evil")']]);
  assert.ok(doc.includes('"\'=HYPERLINK(""http://evil"")"'));
});

test('buildOrderPdfDocument cleans control characters and newlines without crashing', () => {
  const doc = buildOrderPdfDocument({
    orderNumber: 'RA-2026-000999\r\n',
    invoiceNumber: 'INV-2026-0001\x00',
    invoiceGeneratedAt: new Date(),
    createdAt: new Date(),
    customerName: 'Aarav\n\rSharma',
    customerEmail: 'aarav@example.com',
    customerPhone: '9829044112',
    shippingAddress: {
      fullName: 'Aarav\x07',
      phone: '9829044112',
      line1: '12 Johari\nBazaar',
      line2: 'Near\rHawa Mahal',
      city: 'Jaipur',
      state: 'Rajasthan',
      pincode: '302001',
    },
    paymentMethod: 'cod',
    paymentStatus: 'cod_pending',
    shippingMethod: 'standard',
    subtotal: 499,
    discountAmount: 50,
    taxableValue: 400,
    gstAmount: 49,
    cgstAmount: 24.5,
    sgstAmount: 24.5,
    igstAmount: 0,
    isIntraState: true,
    gstInclusive: true,
    shippingFee: 0,
    codFee: 40,
    totalAmount: 489,
    couponCode: 'RANA10\r\n',
    giftMessage: 'Happy\nDiwali\x1f!',
    orderNotes: 'Ring\tbell',
    items: [
      {
        productName: 'Khatta Meetha\r\nMango Pickle',
        variantLabel: '500g',
        sku: 'MNG-500',
        hsnCode: '20019000',
        gstRate: 12,
        quantity: 1,
        unitPrice: 499,
        totalPrice: 499,
      },
    ],
  });
  const pdfOutput = doc.output('arraybuffer');
  assert.ok(pdfOutput.byteLength > 500);
});

test('guestRegisterAfterOrderSchema enforces strong password policy', () => {
  const weak = guestRegisterAfterOrderSchema.safeParse({
    password: 'password123',
    guestToken: 'tok_1234567890',
  });
  assert.equal(weak.success, false);

  const strong = guestRegisterAfterOrderSchema.safeParse({
    password: 'RanaAachar@2026',
    guestToken: 'tok_1234567890',
  });
  assert.equal(strong.success, true);
});

test('orderReturnRequestSchema rejects SVG data URIs and protocol-relative URLs while allowing raster photos', () => {
  const svgPhoto = orderReturnRequestSchema.safeParse({
    reason: 'damaged_jar',
    details: 'Glass jar cracked during transit packaging check.',
    photos: ['data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+'],
  });
  assert.equal(svgPhoto.success, false);

  const protoRel = orderReturnRequestSchema.safeParse({
    reason: 'damaged_jar',
    details: 'Glass jar cracked during transit packaging check.',
    photos: ['//evil.example/leak.png'],
  });
  assert.equal(protoRel.success, false);

  const validJpg = orderReturnRequestSchema.safeParse({
    reason: 'damaged_jar',
    details: 'Glass jar cracked during transit packaging check.',
    photos: ['data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=='],
  });
  assert.equal(validJpg.success, true);

  const badAvatar = profileUpdateSchema.safeParse({
    name: 'Priya Sharma',
    avatarUrl: '//evil.example/avatar.png',
  });
  assert.equal(badAvatar.success, false);
});

test('signSessionToken includes tokenVersion claim and parsePositiveIntId rejects malformed numeric IDs', () => {
  const token = signSessionToken(42, 'priya@ranaaachar.in', 7);
  const verified = verifySessionToken(token);
  assert.ok(verified);
  assert.equal(verified.sub, 42);
  assert.equal(verified.email, 'priya@ranaaachar.in');
  assert.equal(verified.tv, 7);

  const parts = token.split('.');
  assert.equal(verifySessionToken(`${parts[0]}.${parts[1]}.tampered`), null);

  assert.equal(parsePositiveIntId('123'), 123);
  assert.equal(parsePositiveIntId('0'), null);
  assert.equal(parsePositiveIntId('-5'), null);
  assert.equal(parsePositiveIntId('12.5'), null);
  assert.equal(parsePositiveIntId('12abc'), null);
  assert.equal(parsePositiveIntId('abc'), null);
  assert.equal(parsePositiveIntId('9007199254740993'), null);
});
