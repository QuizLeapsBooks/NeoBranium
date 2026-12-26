const test = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const { parseSolveDoubtImage } = require("./imageSecurity");

async function createPng(width = 20, height = 12) {
  return sharp({
    create: { width, height, channels: 3, background: { r: 12, g: 34, b: 56 } }
  }).png().toBuffer();
}

test("solveDoubt accepts a genuine image and sends a decoded re-encode", async () => {
  const image = await createPng();
  const parsed = await parseSolveDoubtImage(`data:image/png;base64,${image.toString("base64")}`);
  const metadata = await sharp(Buffer.from(parsed.base64, "base64")).metadata();

  assert.equal(parsed.mediaType, "image/png");
  assert.equal(metadata.format, "png");
  assert.equal(metadata.width, 20);
  assert.equal(metadata.height, 12);
});

test("solveDoubt rejects spoofed, malformed, truncated, and mislabeled images", async () => {
  const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  await assert.rejects(parseSolveDoubtImage(Buffer.from("<svg/>").toString("base64")), /supported image type/);
  await assert.rejects(
    parseSolveDoubtImage(`data:image/png;base64,${pngSignature.toString("base64")}`),
    /complete, decodable/
  );
  await assert.rejects(parseSolveDoubtImage(`data:image/jpeg;base64,${(await createPng()).toString("base64")}`), /supported image type/);
});

test("solveDoubt enforces image byte and dimension limits", async () => {
  const oversized = Buffer.alloc(5 * 1024 * 1024 + 1).toString("base64");
  await assert.rejects(parseSolveDoubtImage(oversized), /too large/);

  const wide = await createPng(4097, 1);
  await assert.rejects(parseSolveDoubtImage(`data:image/png;base64,${wide.toString("base64")}`), /supported limits/);
});
