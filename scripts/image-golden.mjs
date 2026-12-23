// Compares an exported WhatsApp image with its recorded golden, byte for byte.
// With SKIP_IMAGE_GOLDENS=1 (a machine with other fonts, such as GitHub's) only the
// format and the size in pixels are compared.
import { readFileSync } from 'node:fs';

function imageSize(bytes) {
  if (bytes.subarray(1, 4).toString() === 'PNG') return `png ${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return 'not an image';
  for (let at = 2; at < bytes.length; at += 2 + bytes.readUInt16BE(at + 2)) {
    if (bytes[at] !== 0xff) break;
    if ([0xc0, 0xc1, 0xc2].includes(bytes[at + 1])) return `jpeg ${bytes.readUInt16BE(at + 7)}x${bytes.readUInt16BE(at + 5)}`;
  }
  return 'unreadable jpeg';
}

export const IMAGES_COMPARED = process.env.SKIP_IMAGE_GOLDENS !== '1';
export function matchesGolden(bytes, goldenFile) {
  const golden = readFileSync(goldenFile);
  return IMAGES_COMPARED ? bytes.equals(golden) : /\d/.test(imageSize(golden)) && imageSize(bytes) === imageSize(golden);
}
