import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

import type { LibraryData } from './libraryData';

// Accounts live in the data on this phone. Passwords and recovery words are never stored, only salted hashes.
// They separate the people sharing this phone; they do not encrypt the data itself.

const ITERATIONS = 5000; // pure JavaScript hashing: enough to slow guessing without a long wait on older phones

const hash = async (secret: string, salt: string) =>
  bytesToHex(await pbkdf2Async(sha256, secret, salt, { c: ITERATIONS, dkLen: 32 }));

const newSalt = () => Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const recovery = (value: unknown) => text(value).trim().toLowerCase();

/** Replaces the secrets in a sign-in, sign-up or reset request with their hashes (hashing takes a moment). */
export async function hashSecrets(data: LibraryData, path: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { password, newPassword, recoveryWord, ...rest } = body;
  const email = text(body.email).trim().toLowerCase();
  const salt = path.endsWith('/register') ? newSalt() : (data.users.find((u) => u.email.toLowerCase() === email)?.salt ?? newSalt());
  const secret = text(password) || text(newPassword);
  return {
    ...rest,
    salt,
    passwordLength: secret.length,
    passwordHash: await hash(secret, salt),
    recoveryHash: recovery(recoveryWord) ? await hash(recovery(recoveryWord), salt) : null,
  };
}
