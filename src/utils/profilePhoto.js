const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');

const USE_S3 = process.env.BUCKET_ENDPOINT && process.env.BUCKET_ACCESS_KEY_ID;

let s3Client = null;

function getS3Client() {
  if (!s3Client && USE_S3) {
    s3Client = new S3Client({
      region: process.env.BUCKET_REGION || 'auto',
      endpoint: process.env.BUCKET_ENDPOINT,
      credentials: {
        accessKeyId: process.env.BUCKET_ACCESS_KEY_ID,
        secretAccessKey: process.env.BUCKET_SECRET_ACCESS_KEY,
      },
    });
  }
  return s3Client;
}

const PROFILE_PHOTO_DIR = 'uploads/profile-photos';
const PROFILE_PHOTO_PREFIX = `${PROFILE_PHOTO_DIR}/`;
const PROFILE_PHOTO_ABSOLUTE_DIR = path.join(__dirname, '..', '..', PROFILE_PHOTO_DIR);

const MIME_TO_EXTENSION = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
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

  return { buffer, extension, mimeType };
}

async function saveProfilePhotoFromBase64(dataUrl) {
  const parsed = parseBase64Image(dataUrl);
  if (!parsed) {
    const err = new Error('profilePhoto deve ser uma imagem em base64 (data URL)');
    err.status = 400;
    throw err;
  }

  const fileName = `${Date.now()}-${crypto.randomUUID()}.${parsed.extension}`;
  const relativePath = `${PROFILE_PHOTO_DIR}/${fileName}`;

  if (USE_S3) {
    // Upload to S3
    const client = getS3Client();
    const command = new PutObjectCommand({
      Bucket: process.env.BUCKET_NAME,
      Key: `profile-photos/${fileName}`,
      Body: parsed.buffer,
      ContentType: parsed.mimeType,
    });

    try {
      await client.send(command);
    } catch (err) {
      const error = new Error(`Falha ao salvar foto no S3: ${err.message}`);
      error.status = 500;
      throw error;
    }
  } else {
    // Fallback to local filesystem
    await fs.mkdir(PROFILE_PHOTO_ABSOLUTE_DIR, { recursive: true });
    const absolutePath = path.join(PROFILE_PHOTO_ABSOLUTE_DIR, fileName);
    await fs.writeFile(absolutePath, parsed.buffer);
  }

  return relativePath;
}

async function deleteLocalProfilePhoto(relativePath) {
  if (!isLocalProfilePhotoPath(relativePath)) return;

  const fileName = relativePath.slice(PROFILE_PHOTO_PREFIX.length);
  if (!fileName || fileName.includes('/') || fileName.includes('\\')) return;

  if (USE_S3) {
    // Delete from S3
    const client = getS3Client();
    const command = new DeleteObjectCommand({
      Bucket: process.env.BUCKET_NAME,
      Key: `profile-photos/${fileName}`,
    });

    try {
      await client.send(command);
    } catch (err) {
      console.error(`Falha ao deletar foto do S3: ${err.message}`);
      // Don't throw - deletion failures shouldn't break the update
    }
  } else {
    // Delete from local filesystem
    const absolutePath = path.join(PROFILE_PHOTO_ABSOLUTE_DIR, fileName);
    try {
      await fs.unlink(absolutePath);
    } catch (err) {
      if (err.code !== 'ENOENT') throw err;
    }
  }
}

module.exports = {
  saveProfilePhotoFromBase64,
  deleteLocalProfilePhoto,
  isLocalProfilePhotoPath,
  PROFILE_PHOTO_DIR,
};

