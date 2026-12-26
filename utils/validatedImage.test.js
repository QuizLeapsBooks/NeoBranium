import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { InvalidImageError, sanitizeImageBuffer } from './validatedImage.js';

const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

test('decodes and re-encodes a genuine image while discarding metadata', async () => {
  const source = await sharp({
    create: {
      width: 16,
      height: 12,
      channels: 3,
      background: { r: 12, g: 34, b: 56 }
    }
  }).jpeg().withMetadata({ orientation: 6 }).toBuffer();

  const sanitized = await sanitizeImageBuffer(source, 'image/jpeg', allowedTypes);
  const metadata = await sharp(sanitized.buffer).metadata();

  assert.equal(sanitized.mimeType, 'image/jpeg');
  assert.equal(sanitized.width, 12);
  assert.equal(sanitized.height, 16);
  assert.equal(metadata.orientation, undefined);
  assert.notDeepEqual(sanitized.buffer, source);
});

test('rejects spoofed, truncated, and malformed image payloads', async () => {
  const pngSignatureOnly = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  await assert.rejects(
    sanitizeImageBuffer(pngSignatureOnly, 'image/png', allowedTypes),
    InvalidImageError
  );
  await assert.rejects(
    sanitizeImageBuffer(Buffer.from('not an image'), 'image/png', allowedTypes),
    InvalidImageError
  );
  await assert.rejects(
    sanitizeImageBuffer(pngSignatureOnly, 'image/jpeg', allowedTypes),
    InvalidImageError
  );
});

test('rejects excessive dimensions before image re-encoding', async () => {
  const oversizedImage = await sharp({
    create: {
      width: 5_001,
      height: 5_001,
      channels: 3,
      background: { r: 0, g: 0, b: 0 }
    }
  }).png().toBuffer();

  await assert.rejects(
    sanitizeImageBuffer(oversizedImage, 'image/png', allowedTypes),
    InvalidImageError
  );
});
