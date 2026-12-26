'use strict';
// Checking and storing uploaded photos. The rules match the Django site: JPEG, PNG or
// WebP with a matching extension, at most 8 MB, a still image under 24 megapixels.

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { config } = require('./config');

const MAX_BYTES = 8 * 1024 * 1024;
const MAX_PIXELS = 24_000_000;
const EXTENSIONS = { '.jpg': 'jpeg', '.jpeg': 'jpeg', '.png': 'png', '.webp': 'webp' };

class UploadError extends Error {}

function pngInfo(b) {
  if (b.length < 33 || b.readUInt32BE(0) !== 0x89504e47 || b.toString('latin1', 12, 16) !== 'IHDR') return null;
  let animated = false;
  // An animated PNG declares acTL before its image data.
  for (let at = 8; at + 8 <= b.length;) {
    const size = b.readUInt32BE(at);
    const type = b.toString('latin1', at + 4, at + 8);
    if (type === 'acTL') animated = true;
    if (type === 'IDAT' || type === 'IEND') break;
    at += 12 + size;
  }
  return { format: 'png', width: b.readUInt32BE(16), height: b.readUInt32BE(20), animated };
}

function jpegInfo(b) {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let at = 2;
  while (at + 9 < b.length) {
    if (b[at] !== 0xff) return null;
    const marker = b[at + 1];
    if (marker === 0xff) { at += 1; continue; }
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { at += 2; continue; }
    const size = b.readUInt16BE(at + 2);
    // Start-of-frame markers carry the size. C4, C8 and CC are other tables.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { format: 'jpeg', height: b.readUInt16BE(at + 5), width: b.readUInt16BE(at + 7), animated: false };
    }
    if (marker === 0xda || marker === 0xd9) return null;
    at += 2 + size;
  }
  return null;
}

function webpInfo(b) {
  if (b.length < 30 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null;
  const chunk = b.toString('latin1', 12, 16);
  if (chunk === 'VP8X') {
    return {
      format: 'webp', animated: Boolean(b[20] & 0x02),
      width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3),
    };
  }
  if (chunk === 'VP8 ') {
    if (b[23] !== 0x9d || b[24] !== 0x01 || b[25] !== 0x2a) return null;
    return { format: 'webp', animated: false, width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === 'VP8L') {
    if (b[20] !== 0x2f) return null;
    const bits = b.readUInt32LE(21);
    return { format: 'webp', animated: false, width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;
}

function imageInfo(buffer) {
  return pngInfo(buffer) || jpegInfo(buffer) || webpInfo(buffer);
}

// Check one uploaded file from multer. Returns its details or throws UploadError.
function inspect(file) {
  if (!config.mediaRoot) throw new UploadError('Photo storage is not set up yet. See the hosting guide.');
  if (file.size > MAX_BYTES) throw new UploadError('Images must be at most 8 MB.');
  const extension = path.extname(file.originalname || '').toLowerCase();
  const info = imageInfo(file.buffer);
  if (!info) throw new UploadError('The image is damaged or unreadable.');
  if (EXTENSIONS[extension] !== info.format) throw new UploadError('Use a JPEG, PNG or WebP with a matching extension.');
  if (!info.width || !info.height) throw new UploadError('The image is damaged or unreadable.');
  if (info.width * info.height > MAX_PIXELS || info.animated) throw new UploadError('Choose a still image under 24 megapixels.');
  return { ...info, extension: extension === '.jpeg' ? '.jpg' : extension };
}

// Store a checked file under a random name. Returns the path kept in the database.
async function store(file, info) {
  const name = `editorial/${crypto.randomUUID().replace(/-/g, '')}${info.extension}`;
  const target = path.join(config.mediaRoot, name);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, file.buffer, { flag: 'wx' });
  return name;
}

// Remove a stored photo that no record uses any more.
async function discard(name) {
  if (!name || !/^editorial\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(name)) return;
  await fs.rm(path.join(config.mediaRoot, name), { force: true });
}

module.exports = { inspect, store, discard, imageInfo, UploadError, MAX_BYTES };
