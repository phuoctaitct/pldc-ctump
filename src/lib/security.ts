import crypto from "crypto";
import { cookies } from "next/headers";
import type { UserRole } from "./types";

export const SESSION_COOKIE_NAME = "ctump_law_session";
export const STUDENT_EMAIL_SUFFIX = "@student.ctump.edu.vn";
export const DEFAULT_STUDENT_PASSWORD = "123456";

function getAuthSecret(): string {
  if (process.env.AUTH_SECRET && process.env.AUTH_SECRET.length >= 16) {
    return process.env.AUTH_SECRET;
  }
  // Stable deterministic fallback derived from app-specific secret
  return crypto
    .createHash("sha256")
    .update("ctump-law-basic-thuong-ton-phap-luat-vung-vang-y-duc-2026")
    .digest("hex");
}

let cachedEncryptionKey: Buffer | null = null;

/**
 * 32-byte AES-256-GCM master key derived deterministically from DATA_ENCRYPTION_KEY / AUTH_SECRET
 * so encrypted database rows decrypt reliably across Vercel serverless cold starts.
 */
function getDataEncryptionKey(): Buffer {
  if (cachedEncryptionKey) return cachedEncryptionKey;
  const seed =
    (process.env.DATA_ENCRYPTION_KEY && process.env.DATA_ENCRYPTION_KEY.length >= 16
      ? process.env.DATA_ENCRYPTION_KEY
      : getAuthSecret()) + "::ctump-aes256-gcm-v1";
  cachedEncryptionKey = crypto.createHash("sha256").update(seed).digest();
  return cachedEncryptionKey;
}

export const ENC_PREFIX = "enc:v1:";

export function isEncryptedField(value: unknown): value is string {
  return typeof value === "string" && value.startsWith(ENC_PREFIX);
}

/**
 * Authenticated AES-256-GCM encryption for sensitive database fields (PII, lessons, links, chat, Q&A).
 */
export function encryptField(plaintext: string | null | undefined): string {
  if (plaintext === null || plaintext === undefined) return "";
  const str = String(plaintext);
  if (!str) return "";
  if (str.startsWith(ENC_PREFIX)) return str;
  const key = getDataEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(str, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypt AES-256-GCM field; transparently returns legacy plaintext if not yet migrated.
 */
export function decryptField(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (!str.startsWith(ENC_PREFIX)) return str;
  try {
    const body = str.slice(ENC_PREFIX.length);
    const [ivHex, tagHex, dataHex] = body.split(":");
    if (!ivHex || !tagHex || !dataHex) return str;
    const key = getDataEncryptionKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(dataHex, "hex")),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch {
    return "";
  }
}

export function encryptJson<T>(data: T): { __enc: string } {
  return { __enc: encryptField(JSON.stringify(data)) };
}

export function decryptJson<T>(raw: unknown, fallback: T): T {
  try {
    if (raw && typeof raw === "object" && !Array.isArray(raw) && "__enc" in (raw as Record<string, unknown>)) {
      const encStr = (raw as Record<string, unknown>).__enc;
      if (typeof encStr === "string") {
        const plain = decryptField(encStr);
        return plain ? (JSON.parse(plain) as T) : fallback;
      }
    }
    if (typeof raw === "string") {
      const plain = raw.startsWith(ENC_PREFIX) ? decryptField(raw) : raw;
      return plain ? (JSON.parse(plain) as T) : fallback;
    }
    if (raw !== undefined && raw !== null) {
      return raw as T;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

/**
 * Mask student code for other students (e.g. 2453110058 -> 2453***058) to prevent PII scraping.
 */
export function maskStudentCode(code: string): string {
  const s = String(code || "").trim();
  if (s.length <= 4) return "****";
  return `${s.slice(0, 4)}***${s.slice(-3)}`;
}

/**
 * Constant-time dummy scrypt hash check to prevent timing-based email enumeration attacks.
 */
export function dummyVerifyPassword(plainPassword: string): void {
  try {
    crypto.scryptSync(plainPassword || "dummy", "00112233445566778899aabbccddeeff", 64, {
      N: 16384,
      r: 8,
      p: 1,
    });
  } catch {
    // ignore
  }
}

/**
 * Cryptographic password hashing using Node.js native scrypt with unique 16-byte random salt.
 * Output format: scrypt$<saltHex>$<derivedKeyHex>
 */
export function hashPassword(plainPassword: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(plainPassword, salt, 64, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

/**
 * Timing-safe password verification to prevent timing side-channel attacks.
 */
export function verifyPassword(plainPassword: string, storedHash: string): boolean {
  try {
    const parts = storedHash.split("$");
    if (parts.length !== 3 || parts[0] !== "scrypt") {
      return false;
    }
    const [, salt, keyHex] = parts;
    const expectedBuffer = Buffer.from(keyHex, "hex");
    const actualBuffer = crypto.scryptSync(plainPassword, salt, 64, {
      N: 16384,
      r: 8,
      p: 1,
    });
    if (expectedBuffer.length !== actualBuffer.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
  } catch {
    return false;
  }
}

export interface SessionPayload {
  userId: string;
  email: string;
  role: UserRole;
  mustChangePassword: boolean;
  exp: number;
  iat: number;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf.toString("base64url");
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, "base64url").toString("utf8");
}

/**
 * Create an HMAC-SHA256 signed JWT token.
 */
export function signSessionToken(
  payload: Omit<SessionPayload, "exp" | "iat">,
  ttlSeconds = 60 * 60 * 24
): string {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: SessionPayload = {
    ...payload,
    iat: now,
    exp: now + ttlSeconds,
  };
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const data = `${header}.${body}`;
  const signature = crypto
    .createHmac("sha256", getAuthSecret())
    .update(data)
    .digest("base64url");
  return `${data}.${signature}`;
}

/**
 * Verify and decode JWT token with timing-safe signature check.
 */
export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", getAuthSecret())
      .update(`${header}.${body}`)
      .digest("base64url");

    const sigBuf = Buffer.from(sig);
    const expectedBuf = Buffer.from(expectedSig);
    if (
      sigBuf.length !== expectedBuf.length ||
      !crypto.timingSafeEqual(sigBuf, expectedBuf)
    ) {
      return null;
    }

    const decoded = JSON.parse(base64UrlDecode(body)) as SessionPayload;
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    if (!decoded.userId || !decoded.email || !decoded.role) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export async function getSessionFromCookies(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function buildSessionCookieOptions(maxAgeSeconds = 60 * 60 * 24) {
  return {
    name: SESSION_COOKIE_NAME,
    httpOnly: true,
    sameSite: "strict" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: maxAgeSeconds,
  };
}

export function isValidStudentEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return /^[a-z0-9._%+-]+@student\.ctump\.edu\.vn$/i.test(normalized);
}

export function isValidLecturerEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return /^[a-z0-9._%+-]+@ctump\.edu\.vn$/i.test(normalized);
}

export function validateNewPassword(password: string): string | null {
  if (!password || password.length < 8) {
    return "Mật khẩu mới phải có ít nhất 8 ký tự.";
  }
  if (password === DEFAULT_STUDENT_PASSWORD) {
    return "Mật khẩu mới không được trùng với mật khẩu mặc định (123456).";
  }
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    return "Mật khẩu mới cần bao gồm cả chữ cái và chữ số để đảm bảo an toàn.";
  }
  return null;
}

/**
 * Extract 11-character YouTube video ID from common YouTube link formats.
 */
export function extractYouTubeId(rawUrl: string): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtu.be") {
      const id = url.pathname.split("/").filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      const v = url.searchParams.get("v");
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const segments = url.pathname.split("/").filter(Boolean);
      if (
        segments.length >= 2 &&
        ["embed", "shorts", "live", "v"].includes(segments[0])
      ) {
        const id = segments[1];
        return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Simple in-memory rate limiter for login attempts (anti brute-force).
 */
const loginRateMap = new Map<string, { count: number; resetAt: number }>();

export function checkLoginRateLimit(key: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const windowMs = 5 * 60 * 1000;
  const maxAttempts = 12;
  const entry = loginRateMap.get(key);
  if (!entry || entry.resetAt <= now) {
    loginRateMap.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  if (entry.count >= maxAttempts) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000),
    };
  }
  entry.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function resetLoginRateLimit(key: string) {
  loginRateMap.delete(key);
}

export function sanitizeCsvCell(value: string | number | null | undefined): string {
  const str = String(value ?? "");
  // Prevent CSV formula injection in Excel / Google Sheets
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function sealLecture(bytes:Buffer,context:string){
 const iv=crypto.randomBytes(12)
 const cipher=crypto.createCipheriv('aes-256-gcm',getDataEncryptionKey(),iv)
 cipher.setAAD(Buffer.from(context))
 const data=Buffer.concat([cipher.update(bytes),cipher.final()])
 return Buffer.concat([iv,cipher.getAuthTag(),data])
}
export function readLecture(bytes:Buffer,context:string){
 const decipher=crypto.createDecipheriv('aes-256-gcm',getDataEncryptionKey(),bytes.subarray(0,12))
 decipher.setAAD(Buffer.from(context))
 decipher.setAuthTag(bytes.subarray(12,28))
 return Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()])
}