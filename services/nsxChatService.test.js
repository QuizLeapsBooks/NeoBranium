import assert from 'node:assert/strict';
import test from 'node:test';
import zlib from 'node:zlib';
import {
  buildNsxSystemInstruction,
  extractDocumentText,
  extractTextFromDocxBuffer,
  planResponseStrategy
} from './nsxChatService.js';

function createMinimalDocxBuffer(xmlText) {
  const fileName = Buffer.from('word/document.xml', 'utf8');
  const uncompressed = Buffer.from(xmlText, 'utf8');
  const compressed = zlib.deflateRawSync(uncompressed);

  // Local file header (30 bytes + fileName)
  const lfh = Buffer.alloc(30 + fileName.length);
  lfh.writeUInt32LE(0x04034b50, 0);
  lfh.writeUInt16LE(20, 4);
  lfh.writeUInt16LE(0, 6);
  lfh.writeUInt16LE(8, 8); // deflate
  lfh.writeUInt32LE(compressed.length, 18);
  lfh.writeUInt32LE(uncompressed.length, 22);
  lfh.writeUInt16LE(fileName.length, 26);
  lfh.writeUInt16LE(0, 28);
  fileName.copy(lfh, 30);

  const cdOffset = lfh.length + compressed.length;

  // Central directory header (46 bytes + fileName)
  const cdh = Buffer.alloc(46 + fileName.length);
  cdh.writeUInt32LE(0x02014b50, 0);
  cdh.writeUInt16LE(20, 4);
  cdh.writeUInt16LE(20, 6);
  cdh.writeUInt16LE(8, 10);
  cdh.writeUInt32LE(compressed.length, 20);
  cdh.writeUInt32LE(uncompressed.length, 24);
  cdh.writeUInt16LE(fileName.length, 28);
  cdh.writeUInt32LE(0, 42); // localHeaderOffset
  fileName.copy(cdh, 46);

  // EOCD (22 bytes)
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(cdh.length, 12);
  eocd.writeUInt32LE(cdOffset, 16);

  return Buffer.concat([lfh, compressed, cdh, eocd]);
}

test('buildNsxSystemInstruction preserves legacy non-LaTeX mode and enables richVisuals mode', () => {
  const legacy = buildNsxSystemInstruction({ richVisuals: false });
  assert.ok(legacy.includes('Do NOT use LaTeX markup'));
  assert.ok(legacy.includes('NeoMind'));
  assert.ok(legacy.includes('NeoBranium'));
  assert.ok(legacy.includes('Shubham Singh'));
  assert.ok(legacy.includes('Never claim to be ChatGPT'));

  const rich = buildNsxSystemInstruction({ richVisuals: true, queryType: 'math' });
  assert.ok(rich.includes('KaTeX-compatible LaTeX'));
  assert.ok(rich.includes('```chart'));
  assert.ok(rich.includes('```mindmap'));
  assert.ok(rich.includes('```mermaid'));

  const paper = buildNsxSystemInstruction({ task: 'paper_generation' });
  assert.ok(paper.includes('exam paper setter'));
});

test('extractDocumentText handles plain text, CSV, and truncation', async () => {
  const csvContent = 'Year,Population\n2020,1380\n2021,1393\n';
  const res = await extractDocumentText({
    base64: Buffer.from(csvContent, 'utf8').toString('base64'),
    fileName: 'data.csv',
    mimeType: 'text/csv'
  });
  assert.equal(res.fileType, 'csv');
  assert.equal(res.truncated, false);
  assert.ok(res.text.includes('2020,1380'));

  const longText = 'A'.repeat(30_000);
  const longRes = await extractDocumentText({
    base64: Buffer.from(longText, 'utf8').toString('base64'),
    fileName: 'notes.txt',
    mimeType: 'text/plain'
  });
  assert.equal(longRes.truncated, true);
  assert.equal(longRes.text.length, 24_000);
});

test('extractDocumentText extracts text from valid DOCX archive', async () => {
  const xml = '<w:document><w:body><w:p><w:r><w:t>Hello NeoBranium</w:t></w:r></w:p><w:p><w:r><w:t>Ohm&apos;s Law: V = IR</w:t></w:r></w:p></w:body></w:document>';
  const docxBuf = createMinimalDocxBuffer(xml);
  const extracted = extractTextFromDocxBuffer(docxBuf);
  assert.ok(extracted.includes('Hello NeoBranium'));
  assert.ok(extracted.includes("Ohm's Law: V = IR"));

  const res = await extractDocumentText({
    base64: docxBuf.toString('base64'),
    fileName: 'chapter.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
  assert.equal(res.fileType, 'docx');
  assert.ok(res.text.includes('Hello NeoBranium'));
});

test('extractDocumentText rejects invalid PDF, invalid DOCX, and unsupported types', async () => {
  await assert.rejects(
    () => extractDocumentText({ base64: Buffer.from('not-a-pdf').toString('base64'), fileName: 'fake.pdf', mimeType: 'application/pdf' }),
    /Invalid PDF/
  );
  await assert.rejects(
    () => extractDocumentText({ base64: Buffer.from('not-a-zip').toString('base64'), fileName: 'fake.docx' }),
    /Invalid DOCX/
  );
  await assert.rejects(
    () => extractDocumentText({ base64: Buffer.from('abc').toString('base64'), fileName: 'archive.exe', mimeType: 'application/octet-stream' }),
    /Unsupported document format/
  );
});


test('planResponseStrategy keeps simple questions concise and selects appropriate components for complex ones', () => {
  const simpleMath = planResponseStrategy('What is 2 + 2?', 'math');
  assert.equal(simpleMath.mode, 'concise_text');
  assert.equal(simpleMath.suggestedComponents.length, 0);

  const simpleDef = planResponseStrategy('Define democracy', 'general');
  assert.equal(simpleDef.mode, 'concise_text');
  assert.equal(simpleDef.suggestedComponents.length, 0);

  const plotPlan = planResponseStrategy('Plot y = x^2 - 4x + 3', 'math');
  assert.equal(plotPlan.mode, 'interactive');
  assert.ok(plotPlan.suggestedComponents.includes('chart(function with params)'));

  const ohmPlan = planResponseStrategy("Explain Ohm's law with voltage and resistance", 'science');
  assert.ok(ohmPlan.suggestedComponents.includes('simulation(ohms_law)'));

  const bioPlan = planResponseStrategy('Explain the structure of a plant cell', 'science');
  assert.ok(bioPlan.suggestedComponents.includes('diagram'));

  const historyPlan = planResponseStrategy('Explain World War I events timeline', 'general');
  assert.ok(historyPlan.suggestedComponents.includes('timeline'));

  const comparePlan = planResponseStrategy('Compare metals and non-metals', 'science');
  assert.ok(comparePlan.suggestedComponents.includes('compare'));

  const richWithPlan = buildNsxSystemInstruction({ richVisuals: true, queryType: 'math', responsePlan: plotPlan });
  assert.ok(richWithPlan.includes('RESPONSE PLANNING GUIDANCE'));
  assert.ok(richWithPlan.includes('```simulation'));
  assert.ok(richWithPlan.includes('```quiz'));
});


test('planResponseStrategy selects chem-lab for educational chemical reaction queries', () => {
  const znPlan = planResponseStrategy('Explain the reaction between zinc and dilute hydrochloric acid.', 'science');
  assert.ok(znPlan.suggestedComponents.includes('chem-lab'));

  const neutPlan = planResponseStrategy('Explain neutralization of HCl and NaOH', 'science');
  assert.ok(neutPlan.suggestedComponents.includes('chem-lab'));

  const rich = buildNsxSystemInstruction({ richVisuals: true, queryType: 'science', responsePlan: znPlan });
  assert.ok(rich.includes('```chem-lab'));
  assert.ok(rich.includes('zn_hcl'));
});
