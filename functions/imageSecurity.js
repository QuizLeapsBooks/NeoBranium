const { HttpsError } = require("firebase-functions/v2/https");
const sharp = require("sharp");

const SOLVE_DOUBT_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
sharp.concurrency(1);
sharp.cache({ memory: 64, files: 16, items: 16 });

async function parseSolveDoubtImage(imageData) {
  if (
    typeof imageData !== "string" ||
    imageData.length > Math.ceil(SOLVE_DOUBT_MAX_IMAGE_BYTES / 3) * 4 + 64
  ) {
    throw new HttpsError("invalid-argument", "Image is too large.");
  }
  const match = imageData.match(/^(?:data:(image\/(?:jpeg|png|webp));base64,)?([A-Za-z0-9+/]+={0,2})$/i);
  if (!match || match[2].length % 4 !== 0) {
    throw new HttpsError("invalid-argument", "Image must be valid JPEG, PNG, or WebP base64 data.");
  }

  const mediaType = (match[1] || "image/jpeg").toLowerCase();
  const base64 = match[2];
  const bytes = Buffer.from(base64, "base64");
  if (
    !bytes.length ||
    bytes.length > SOLVE_DOUBT_MAX_IMAGE_BYTES ||
    bytes.toString("base64") !== base64
  ) {
    throw new HttpsError("invalid-argument", "Image is empty, malformed, or too large.");
  }

  const validSignature = mediaType === "image/jpeg"
    ? bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff
    : mediaType === "image/png"
      ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      : bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  if (!validSignature) {
    throw new HttpsError("invalid-argument", "Image content does not match a supported image type.");
  }

  try {
    const metadata = await sharp(bytes, { limitInputPixels: 12_000_000, failOn: "error" }).metadata();
    const expectedFormat = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" }[mediaType];
    if (
      metadata.format !== expectedFormat ||
      !metadata.width ||
      !metadata.height ||
      metadata.width > 4096 ||
      metadata.height > 4096 ||
      metadata.width * metadata.height > 12_000_000 ||
      (metadata.pages || 1) !== 1
    ) {
      throw new Error("Image dimensions or format are unsupported.");
    }

    const pipeline = sharp(bytes, { limitInputPixels: 12_000_000, failOn: "error" })
      .rotate()
      .timeout({ seconds: 10 });
    if (mediaType === "image/jpeg") pipeline.jpeg();
    else if (mediaType === "image/png") pipeline.png();
    else pipeline.webp();
    const cleanImage = await pipeline.toBuffer();
    return { mediaType, base64: cleanImage.toString("base64") };
  } catch {
    console.warn("[Security] solveDoubt image decoder rejected an upload.");
    throw new HttpsError("invalid-argument", "Image must be a complete, decodable image within supported limits.");
  }
}

module.exports = { parseSolveDoubtImage, SOLVE_DOUBT_MAX_IMAGE_BYTES };
