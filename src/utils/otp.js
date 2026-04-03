const crypto = require('crypto');

const otpStore = new Map();

function generateOTP(key, ttlMs = 5 * 60 * 1000) {
  const code = crypto.randomInt(100000, 999999).toString();
  otpStore.set(key, { code, expiresAt: Date.now() + ttlMs });
  return code;
}

function verifyOTP(key, code) {
  const entry = otpStore.get(key);
  if (!entry) return false;
  if (Date.now() > entry.expiresAt) {
    otpStore.delete(key);
    return false;
  }
  if (entry.code !== code) return false;
  otpStore.delete(key);
  return true;
}

function clearOTP(key) {
  otpStore.delete(key);
}

module.exports = { generateOTP, verifyOTP, clearOTP };
