// PoliLedger - Cryptographic Hashing, TOTP 2FA & Data Protection Utilities
// Uses Web Crypto API (with pure-JS SHA-256 / HMAC-SHA1 fallbacks) for tamper-evident integrity

const K_SHA256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256BytesFallback(bytes: Uint8Array): Uint8Array {
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667,
    h1 = 0xbb67ae85,
    h2 = 0x3c6ef372,
    h3 = 0xa54ff53a,
    h4 = 0x510e527f,
    h5 = 0x9b05688c,
    h6 = 0x1f83d9ab,
    h7 = 0x5be0cd19;

  const w = new Uint32Array(64);
  const rotr = (n: number, b: number) => (n >>> b) | (n << (32 - b));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0,
      b = h1,
      c = h2,
      d = h3,
      e = h4,
      f = h5,
      g = h6,
      h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K_SHA256[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const out = new Uint8Array(32);
  const outView = new DataView(out.buffer);
  [h0, h1, h2, h3, h4, h5, h6, h7].forEach((val, idx) => outView.setUint32(idx * 4, val, false));
  return out;
}

/**
 * Computes a genuine SHA-256 hex digest from raw binary file bytes (e.g. receipt uploads).
 */
export async function sha256Bytes(bytes: Uint8Array): Promise<string> {
  let digestBytes: Uint8Array;
  if (typeof window !== "undefined" && window.crypto?.subtle) {
    const copy = new Uint8Array(bytes).buffer;
    const hashBuffer = await window.crypto.subtle.digest("SHA-256", copy);
    digestBytes = new Uint8Array(hashBuffer);
  } else {
    digestBytes = sha256BytesFallback(bytes);
  }
  return Array.from(digestBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Computes a genuine SHA-256 hex digest for any arbitrary UTF-8 string.
 */
export async function sha256(message: string): Promise<string> {
  return sha256Bytes(new TextEncoder().encode(message));
}

/**
 * Computes a binary SHA-256 Merkle root from an ordered list of 64-char hex hashes.
 */
export async function computeMerkleRoot(hashes: string[]): Promise<string> {
  const clean = hashes.filter(Boolean);
  if (clean.length === 0) {
    return sha256("POLILEDGER_EMPTY_MERKLE_ROOT");
  }

  let level = [...clean];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      next.push(await sha256(`${left}:${right}`));
    }
    level = next;
  }
  return level[0];
}

/**
 * Deterministic SHA-256 seal for a financial expense record.
 * Any modification to amount, vendor, date, category, currency, approver, or status alters this hash.
 */
export async function computeExpenseHash(expense: {
  id: string;
  amount: number;
  currency: string;
  expenseDate: string;
  vendorName?: string;
  categoryId: string;
  status: string;
  createdById?: string;
  approvedBy?: string;
}): Promise<string> {
  const canonicalPayload = [
    expense.id,
    expense.amount.toFixed(2),
    expense.currency,
    expense.expenseDate,
    expense.vendorName || "NONE",
    expense.categoryId,
    expense.status,
    expense.createdById || "SYSTEM",
    expense.approvedBy || "UNAPPROVED",
  ].join("|");

  return sha256(`POLI-EXPENSE-V1|${canonicalPayload}`);
}

/**
 * Extended SHA-256 seal (v2) binding description, linked event, receipt filename, and file digest.
 */
export async function computeExpenseHashV2(expense: {
  id: string;
  amount: number;
  currency: string;
  expenseDate: string;
  description?: string;
  vendorName?: string;
  categoryId: string;
  eventId?: string;
  status: string;
  createdById?: string;
  approvedBy?: string;
  receiptName?: string;
  receiptHash?: string;
}): Promise<string> {
  const canonicalPayload = [
    expense.id,
    expense.amount.toFixed(2),
    expense.currency,
    expense.expenseDate,
    expense.description || "",
    expense.vendorName || "NONE",
    expense.categoryId,
    expense.eventId || "GENERAL",
    expense.status,
    expense.createdById || "SYSTEM",
    expense.approvedBy || "UNAPPROVED",
    expense.receiptName || "NO_RECEIPT",
    expense.receiptHash || "NO_DIGEST",
  ].join("|");

  return sha256(`POLI-EXPENSE-V2|${canonicalPayload}`);
}

/**
 * Generates an immutable audit record hash chained to the previous record hash.
 */
export async function computeAuditEntryHash(entry: {
  id: string;
  timestamp: string;
  actorId: string;
  action: string;
  entityId: string;
  details: string;
  previousHash?: string;
}): Promise<string> {
  const canonicalPayload = [
    entry.id,
    entry.timestamp,
    entry.actorId,
    entry.action,
    entry.entityId,
    entry.details,
    entry.previousHash || "GENESIS_BLOCK",
  ].join("|");

  return sha256(`POLI-AUDIT-V1|${canonicalPayload}`);
}

// ─── RFC 6238 TOTP (HMAC-SHA1) TWO-FACTOR AUTHENTICATION ──────────────

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function generateTotpSecret(length: number = 16): string {
  const bytes = new Uint8Array(length);
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes)
    .map((b) => BASE32_ALPHABET[b % BASE32_ALPHABET.length])
    .join("");
}

function base32ToBytes(base32: string): Uint8Array {
  const cleaned = base32.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (let i = 0; i < cleaned.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(output);
}

function sha1Fallback(bytes: Uint8Array): Uint8Array {
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x67452301,
    h1 = 0xefcdab89,
    h2 = 0x98badcfe,
    h3 = 0x10325476,
    h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);
  const rotl = (n: number, b: number) => ((n << b) | (n >>> (32 - b))) >>> 0;

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(offset + i * 4, false);
    for (let i = 16; i < 80; i++) w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);

    let a = h0,
      b = h1,
      c = h2,
      d = h3,
      e = h4;
    for (let i = 0; i < 80; i++) {
      let f = 0,
        k = 0;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (rotl(a, 5) + f + e + k + w[i]) >>> 0;
      e = d;
      d = c;
      c = rotl(b, 30);
      b = a;
      a = temp;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  [h0, h1, h2, h3, h4].forEach((val, idx) => outView.setUint32(idx * 4, val, false));
  return out;
}

async function hmacSha1(keyBytes: Uint8Array, message: Uint8Array): Promise<Uint8Array> {
  if (typeof window !== "undefined" && window.crypto?.subtle) {
    const keyCopy = new Uint8Array(keyBytes).buffer;
    const msgCopy = new Uint8Array(message).buffer;
    const cryptoKey = await window.crypto.subtle.importKey(
      "raw",
      keyCopy,
      { name: "HMAC", hash: "SHA-1" },
      false,
      ["sign"]
    );
    const sig = await window.crypto.subtle.sign("HMAC", cryptoKey, msgCopy);
    return new Uint8Array(sig);
  }

  const blockSize = 64;
  const k = keyBytes.length > blockSize ? sha1Fallback(keyBytes) : keyBytes;
  const oPad = new Uint8Array(blockSize + 20);
  const iPad = new Uint8Array(blockSize + message.length);
  oPad.fill(0x5c, 0, blockSize);
  iPad.fill(0x36, 0, blockSize);
  for (let i = 0; i < k.length; i++) {
    oPad[i] ^= k[i];
    iPad[i] ^= k[i];
  }
  iPad.set(message, blockSize);
  oPad.set(sha1Fallback(iPad), blockSize);
  return sha1Fallback(oPad);
}

/** Computes a 6-digit RFC 6238 TOTP code for a Base32 secret at the given timestamp (ms). */
export async function computeTotpCode(secret: string, timestampMs: number = Date.now()): Promise<string> {
  const keyBytes = base32ToBytes(secret);
  const counter = Math.floor(timestampMs / 1000 / 30);
  const counterBytes = new Uint8Array(8);
  const view = new DataView(counterBytes.buffer);
  view.setUint32(0, Math.floor(counter / 0x100000000), false);
  view.setUint32(4, counter >>> 0, false);

  const hmac = await hmacSha1(keyBytes, counterBytes);
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

/** Verifies a 6-digit TOTP code allowing +/- 1 time step (30s) for clock skew. */
export async function verifyTotpCode(secret: string, code: string): Promise<boolean> {
  const trimmed = code.trim();
  if (!/^\d{6}$/.test(trimmed)) return false;
  const now = Date.now();
  for (const stepOffset of [-30_000, 0, 30_000]) {
    const candidate = await computeTotpCode(secret, now + stepOffset);
    if (candidate === trimmed) return true;
  }
  return false;
}

// ─── PII MASKING & REDACTION ──────────────────────────────────────────

/**
 * PII Masking utility for public disclosure and auditor reports.
 */
export function maskSensitiveData(
  value: string,
  type: "PHONE" | "ID" | "ACCOUNT" | "VENDOR" | "IP"
): string {
  if (!value) return "";

  switch (type) {
    case "PHONE":
      if (value.length > 7) {
        return value.slice(0, 5) + " ••• ••• " + value.slice(-3);
      }
      return "•••-•••-" + value.slice(-2);

    case "ID":
      return value.length > 4 ? "••••" + value.slice(-4) : "••••";

    case "ACCOUNT":
      return value.length > 4 ? "••••••••" + value.slice(-4) : "••••";

    case "IP": {
      const ipMatch = value.match(/^(\d{1,3}\.\d{1,3})\.\d{1,3}\.\d{1,3}(.*)$/);
      if (ipMatch) return `${ipMatch[1]}.•••.•••${ipMatch[2]}`;
      return value;
    }

    case "VENDOR":
      return value;

    default:
      return value;
  }
}

/** Redacts Kenyan/international phone numbers, emails, IDs/KRA PINs, and bank references in free text. */
export function redactSensitiveText(text: string): string {
  if (!text) return "";
  return text
    .replace(/\b[A-Z]\d{9}[A-Z]\b/g, "[TAX-PIN REDACTED]")
    .replace(/\b[\w.%+-]+@[\w.-]+\.[A-Za-z]{2,}\b/g, "[EMAIL REDACTED]")
    .replace(/(?:\+?\d{1,3}[\s-]?)?(?:07|01|7\d|1\d)\d[\s-]?\d{3}[\s-]?\d{3,4}\b/g, "[PHONE REDACTED]")
    .replace(/\b(?:ACC|A\/C|ACCT|MPESA|PAYBILL|TILL)[#:\s-]*[A-Z0-9]{4,}\b/gi, "[ACCOUNT REDACTED]");
}
