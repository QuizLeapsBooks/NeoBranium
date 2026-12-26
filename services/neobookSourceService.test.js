import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decodePdfBase64,
  extractPdfText
} from './neobookSourceService.js';
import { NEOBOOK_CONFIG } from './neobookConfig.js';

function createPdf(pageCount = 1, text = 'Safe source text') {
  const fontId = pageCount + 3;
  const contentId = pageCount + 4;
  const stream = `BT /F1 12 Tf 10 100 Td (${text}) Tj ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${Array.from({ length: pageCount }, (_, index) => `${index + 3} 0 R`).join(' ')}] /Count ${pageCount} >>`,
    ...Array.from({ length: pageCount }, (_, index) =>
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    ),
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [];
  objects.forEach((object, index) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xrefOffset = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf);
}

test('PDF base64 decoder requires canonical base64 and enforces the byte limit', () => {
  const pdf = createPdf();
  assert.deepEqual(decodePdfBase64(`data:application/pdf;base64,${pdf.toString('base64')}`), pdf);
  assert.throws(() => decodePdfBase64('%%%'), { status: 400 });
  assert.throws(
    () => decodePdfBase64(Buffer.alloc(NEOBOOK_CONFIG.MAX_SOURCE_SIZE_BYTES + 1).toString('base64')),
    { status: 413 }
  );
});

test('PDF extraction validates structure and returns text from valid documents', async () => {
  const parsed = await extractPdfText(createPdf());
  assert.match(parsed.text, /Safe source text/);
  assert.equal(parsed.pages.length, 1);
  assert.equal(parsed.pages[0].pageNum, 1);

  await assert.rejects(extractPdfText(createPdf().subarray(0, -8)), { status: 400 });
  await assert.rejects(extractPdfText(Buffer.from('%PDF-1.4\n%%EOF\n')), { status: 422 });
});

test('PDF extraction rejects documents over the configured page limit before text extraction', async () => {
  await assert.rejects(extractPdfText(createPdf(NEOBOOK_CONFIG.MAX_PDF_PAGE_COUNT + 1)), { status: 413 });
});
