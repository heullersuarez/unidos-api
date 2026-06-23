const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');

const PROFILE_PHOTO_DIR = 'uploads/profile-photos';
const PROFILE_PHOTO_PREFIX = `${PROFILE_PHOTO_DIR}/`;
const PROFILE_PHOTO_ABSOLUTE_DIR = path.join(__dirname, '..', '..', PROFILE_PHOTO_DIR);

const MIME_TO_EXTENSION = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'jpg',
  'image/webp': 'jpg',
  'image/gif': 'jpg',
  'image/heic': 'jpg',
  'image/heif': 'jpg',
};

function isLocalProfilePhotoPath(value) {
  return typeof value === 'string' && value.startsWith(PROFILE_PHOTO_PREFIX);
}

function parseBase64Image(dataUrl) {
  if (typeof dataUrl !== 'string') return null;

  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;

  const mimeType = match[1].toLowerCase();
  const base64Data = match[2];
  const extension = MIME_TO_EXTENSION[mimeType];

  if (!extension) return null;

  let buffer;
  try {
    buffer = Buffer.from(base64Data, 'base64');
  } catch {
    return null;
  }

  if (!buffer || buffer.length === 0) {
    return null;
  }

  return { buffer, extension };
}

async function saveProfilePhotoFromBase64(dataUrl) {
  const parsed = parseBase64Image(dataUrl);
  if (!parsed) {
    const err = new Error('profilePhoto deve ser uma imagem em base64 (data URL)');
    err.status = 400;
    throw err;
  }

  await fs.mkdir(PROFILE_PHOTO_ABSOLUTE_DIR, { recursive: true });

  const compressedBuffer = await sharp(parsed.buffer)
    .resize({ width: 800, withoutEnlargement: true })
    .jpeg({ quality: 75 })
    .toBuffer();

  const fileName = `${Date.now()}-${crypto.randomUUID()}.jpg`;
  const absolutePath = path.join(PROFILE_PHOTO_ABSOLUTE_DIR, fileName);
  await fs.writeFile(absolutePath, compressedBuffer);

  return `${PROFILE_PHOTO_DIR}/${fileName}`;
}

async function deleteLocalProfilePhoto(relativePath) {
  if (!isLocalProfilePhotoPath(relativePath)) return;

  const fileName = relativePath.slice(PROFILE_PHOTO_PREFIX.length);
  if (!fileName || fileName.includes('/') || fileName.includes('\\')) return;

  const absolutePath = path.join(PROFILE_PHOTO_ABSOLUTE_DIR, fileName);
  try {
    await fs.unlink(absolutePath);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

module.exports = {
  saveProfilePhotoFromBase64,
  deleteLocalProfilePhoto,
  isLocalProfilePhotoPath,
  PROFILE_PHOTO_DIR,
};