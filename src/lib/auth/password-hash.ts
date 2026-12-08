import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual,
} from 'node:crypto';
import bcrypt from 'bcryptjs';

const KEY_LENGTH = 64;

function deriveKey(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scryptCallback(password, salt, KEY_LENGTH, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return `scrypt$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(password: string, storedHash: string) {
  if (storedHash.startsWith('bcrypt$')) {
    return bcrypt.compare(password, storedHash.slice('bcrypt$'.length));
  }
  const [algorithm, saltString, keyString] = storedHash.split('$');
  if (algorithm !== 'scrypt' || !saltString || !keyString) return false;
  const salt = Buffer.from(saltString, 'base64url');
  const expected = Buffer.from(keyString, 'base64url');
  if (expected.length !== KEY_LENGTH) return false;
  const actual = await deriveKey(password, salt);
  return timingSafeEqual(actual, expected);
}
