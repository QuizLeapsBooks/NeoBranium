import sharp from 'sharp';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 25_000_000;
export const MAX_IMAGE_DIMENSION = 8_000;
export const MAX_IMAGE_PAGES = 50;

const MIME_TYPES_BY_FORMAT = new Map([
  ['jpeg', 'image/jpeg'],
  ['png', 'image/png'],
  ['webp', 'image/webp'],
  ['gif', 'image/gif']
]);

sharp.concurrency(1);
sharp.cache({ memory: 64, files: 0, items: 16 });

export class InvalidImageError extends Error {
  constructor(message = 'The image is malformed or exceeds supported processing limits.', status = 400) {
    super(message);
    this.name = 'InvalidImageError';
    this.status = status;
  }
}

function invalidImage(message) {
  return new InvalidImageError(message);
}

export async function sanitizeImageBuffer(buffer, expectedMimeType, allowedMimeTypes) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw invalidImage('Image file size must be no greater than 5 MiB.');
  }
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw invalidImage('Image file size must be no greater than 5 MiB.', 413);
  }

  const decoderOptions = {
    animated: true,
    failOn: 'warning',
    limitInputPixels: MAX_IMAGE_PIXELS,
    sequentialRead: true
  };

  let metadata;
  try {
    metadata = await sharp(buffer, decoderOptions).timeout({ seconds: 10 }).metadata();
  } catch {
    throw invalidImage();
  }

  const mimeType = MIME_TYPES_BY_FORMAT.get(metadata.format);
  const allowedTypes = new Set(allowedMimeTypes);
  if (!mimeType || mimeType !== expectedMimeType || !allowedTypes.has(mimeType)) {
    throw invalidImage('Image content does not match an allowed image format.');
  }

  const width = metadata.width || 0;
  const pageHeight = metadata.pageHeight || metadata.height || 0;
  const pages = metadata.pages || 1;
  if (
    width < 1 ||
    pageHeight < 1 ||
    width > MAX_IMAGE_DIMENSION ||
    pageHeight > MAX_IMAGE_DIMENSION ||
    pages > MAX_IMAGE_PAGES ||
    width * pageHeight * pages > MAX_IMAGE_PIXELS
  ) {
    throw invalidImage('Image dimensions exceed supported processing limits.', 413);
  }

  let output;
  try {
    output = await sharp(buffer, decoderOptions)
      .timeout({ seconds: 10 })
      .rotate()
      .toFormat(metadata.format)
      .toBuffer({ resolveWithObject: true });
  } catch {
    throw invalidImage();
  }

  if (
    output.data.length === 0 ||
    output.data.length > MAX_IMAGE_BYTES ||
    output.info.width < 1 ||
    output.info.height < 1 ||
    output.info.width > MAX_IMAGE_DIMENSION ||
    output.info.height > MAX_IMAGE_DIMENSION
  ) {
    throw invalidImage('Processed image exceeds supported size or dimension limits.', 413);
  }

  return {
    buffer: output.data,
    mimeType,
    width: output.info.width,
    height: output.info.height,
    sizeBytes: output.data.length
  };
}
