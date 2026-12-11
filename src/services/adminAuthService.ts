import { doc, getDoc, getDocFromServer, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

export const DEFAULT_ADMIN_USERNAME = 'admin';
export const DEFAULT_ADMIN_PASSWORD = 'admin123';

interface StoredAdminAuth {
  username: string;
  usernameLower: string;
  salt: string;
  passwordHash: string;
  updatedAt: string;
}

function sha256Fallback(ascii: string): string {
  const rightRotate = (value: number, amount: number) =>
    (value >>> amount) | (value << (32 - amount));

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let result = '';

  const words: number[] = [];
  const asciiBitLength = ascii.length * 8;

  const hash: number[] = [];
  const k: number[] = [];
  let primeCounter = 0;

  const isComposite: Record<number, boolean> = {};
  for (let candidate = 2; primeCounter < 64; candidate++) {
    if (!isComposite[candidate]) {
      for (let i = 0; i < 313; i += candidate) {
        isComposite[i] = true;
      }
      hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
      k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
    }
  }

  let padded = ascii + '\x80';
  while ((padded.length % 64) - 56) padded += '\x00';
  for (let i = 0; i < padded.length; i++) {
    const j = padded.charCodeAt(i);
    if (j >> 8) continue;
    words[i >> 2] |= j << (((3 - i) % 4) * 8);
  }
  words[words.length] = (asciiBitLength / maxWord) | 0;
  words[words.length] = asciiBitLength;

  for (let j = 0; j < words.length; ) {
    const w = words.slice(j, (j += 16));
    const oldHash = hash.slice(0);

    for (let i = 0; i < 64; i++) {
      const w15 = w[i - 15];
      const w2 = w[i - 2];

      const a = hash[0];
      const e = hash[4];
      const temp1 =
        hash[7] +
        (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
        ((e & hash[5]) ^ (~e & hash[6])) +
        k[i] +
        (w[i] =
          i < 16
            ? w[i]
            : (w[i - 16] +
                (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
                w[i - 7] +
                (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) |
              0);
      const temp2 =
        (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
        ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));

      hash[7] = hash[6];
      hash[6] = hash[5];
      hash[5] = hash[4];
      hash[4] = (hash[3] + temp1) | 0;
      hash[3] = hash[2];
      hash[2] = hash[1];
      hash[1] = hash[0];
      hash[0] = (temp1 + temp2) | 0;
    }

    for (let i = 0; i < 8; i++) {
      hash[i] = (hash[i] + oldHash[i]) | 0;
    }
  }

  for (let i = 0; i < 8; i++) {
    for (let j = 3; j + 1; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }
  return result;
}

async function hashPasswordWithSalt(salt: string, password: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  const utf8Bytes = unescape(encodeURIComponent(input));
  return sha256Fallback(utf8Bytes);
}

function generateSalt(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint8Array(16);
    crypto.getRandomValues(arr);
    return Array.from(arr)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(16)}_${Math.random().toString(16).slice(2)}`;
}

async function fetchStoredAdminAuth(): Promise<StoredAdminAuth | null> {
  const ref = doc(db, 'settings', 'admin_auth');
  let snap;
  try {
    snap = await getDocFromServer(ref);
  } catch {
    snap = await getDoc(ref);
  }
  if (!snap.exists()) return null;
  const data = snap.data() as Partial<StoredAdminAuth>;
  if (!data.usernameLower || !data.passwordHash || !data.salt) {
    return null;
  }
  return {
    username: data.username || data.usernameLower,
    usernameLower: data.usernameLower,
    salt: data.salt,
    passwordHash: data.passwordHash,
    updatedAt: data.updatedAt || '',
  };
}

export async function getAdminAuthMeta(): Promise<{ username: string; isDefault: boolean }> {
  try {
    const stored = await fetchStoredAdminAuth();
    if (!stored) {
      return { username: DEFAULT_ADMIN_USERNAME, isDefault: true };
    }
    return { username: stored.username, isDefault: false };
  } catch {
    return { username: DEFAULT_ADMIN_USERNAME, isDefault: true };
  }
}

export async function verifyAdminCredentials(
  username: string,
  password: string
): Promise<{
  valid: boolean;
  canonicalUsername?: string;
  isDefault?: boolean;
  reason?: 'empty' | 'invalid' | 'error';
}> {
  const cleanUser = username.trim();
  if (!cleanUser || !password) {
    return { valid: false, reason: 'empty' };
  }

  try {
    const stored = await fetchStoredAdminAuth();
    if (!stored) {
      const ok =
        cleanUser.toLowerCase() === DEFAULT_ADMIN_USERNAME.toLowerCase() &&
        password === DEFAULT_ADMIN_PASSWORD;
      return ok
        ? { valid: true, canonicalUsername: DEFAULT_ADMIN_USERNAME, isDefault: true }
        : { valid: false, reason: 'invalid' };
    }

    if (cleanUser.toLowerCase() !== stored.usernameLower) {
      return { valid: false, reason: 'invalid' };
    }

    const computedHash = await hashPasswordWithSalt(stored.salt, password);
    if (computedHash !== stored.passwordHash) {
      return { valid: false, reason: 'invalid' };
    }

    return { valid: true, canonicalUsername: stored.username, isDefault: false };
  } catch (err) {
    console.error('Admin credential verification error:', err);
    return { valid: false, reason: 'error' };
  }
}

export async function updateAdminCredentials(params: {
  previousUsername: string;
  previousPassword: string;
  newUsername: string;
  newPassword: string;
}): Promise<{ username: string }> {
  const cleanPrevUser = params.previousUsername.trim();
  const cleanNewUser = params.newUsername.trim();

  if (!cleanPrevUser || !params.previousPassword) {
    throw new Error('আগের ইউজারনেম এবং পাসওয়ার্ড অবশ্যই দিতে হবে।');
  }
  if (cleanNewUser.length < 2 || cleanNewUser.length > 50) {
    throw new Error('নতুন ইউজারনেম ২ থেকে ৫০ অক্ষরের মধ্যে হতে হবে।');
  }
  if (params.newPassword.length < 4 || params.newPassword.length > 100) {
    throw new Error('নতুন পাসওয়ার্ড কমপক্ষে ৪ অক্ষরের হতে হবে।');
  }

  const verification = await verifyAdminCredentials(cleanPrevUser, params.previousPassword);
  if (!verification.valid) {
    if (verification.reason === 'error') {
      throw new Error('সার্ভারের সাথে সংযোগ করা যায়নি। আবার চেষ্টা করুন।');
    }
    throw new Error('আগের ইউজারনেম বা পাসওয়ার্ড সঠিক নয়!');
  }

  const salt = generateSalt();
  const passwordHash = await hashPasswordWithSalt(salt, params.newPassword);
  const payload: StoredAdminAuth = {
    username: cleanNewUser,
    usernameLower: cleanNewUser.toLowerCase(),
    salt,
    passwordHash,
    updatedAt: new Date().toISOString(),
  };

  await setDoc(doc(db, 'settings', 'admin_auth'), payload);
  return { username: cleanNewUser };
}
