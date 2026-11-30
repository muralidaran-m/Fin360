import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto"
import { promisify } from "node:util"

import { SignJWT, jwtVerify } from "jose"

import { base32Encode } from "@/lib/totp"

// Imported by proxy.ts, so keep this module free of Sheets / data-layer code.

export const SESSION_COOKIE = "fin360_session"
export const MFA_PENDING_COOKIE = "fin360_mfa"
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30
export const MFA_PENDING_MAX_AGE_SECONDS = 60 * 5

type TokenType = "session" | "mfa_pending"

function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET
  if (!secret) {
    throw new Error("Missing required environment variable: JWT_SECRET")
  }
  return new TextEncoder().encode(secret)
}

/**
 * Bump SESSION_VERSION (and redeploy) to sign out every device at once.
 * Tokens carry the version they were issued under and are rejected on mismatch.
 */
function sessionVersion(): string {
  return process.env.SESSION_VERSION || "1"
}

async function signToken(typ: TokenType, maxAgeSeconds: number): Promise<string> {
  return new SignJWT({ typ, sv: sessionVersion() })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${maxAgeSeconds}s`)
    .sign(getSecret())
}

async function verifyToken(token: string, typ: TokenType): Promise<boolean> {
  try {
    const { payload } = await jwtVerify(token, getSecret(), { algorithms: ["HS256"] })
    return payload.typ === typ && payload.sv === sessionVersion()
  } catch {
    return false
  }
}

export const createSessionToken = () => signToken("session", SESSION_MAX_AGE_SECONDS)
export const verifySessionToken = (token: string) => verifyToken(token, "session")

/** Short-lived proof that the passphrase step passed; only good for the TOTP step. */
export const createMfaPendingToken = () =>
  signToken("mfa_pending", MFA_PENDING_MAX_AGE_SECONDS)
export const verifyMfaPendingToken = (token: string) => verifyToken(token, "mfa_pending")

// ---------------------------------------------------------------------------
// Passphrase

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number }
) => Promise<Buffer>

const SCRYPT_PARAMS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
const SCRYPT_KEYLEN = 32

/** Produces the value for APP_PASSWORD_HASH: `scrypt:<salt b64>:<hash b64>` (no `$`, which .env expansion would mangle). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const hash = await scryptAsync(password, salt, SCRYPT_KEYLEN, SCRYPT_PARAMS)
  return `scrypt:${salt.toString("base64")}:${hash.toString("base64")}`
}

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest()
}

/**
 * Checks against APP_PASSWORD_HASH when set; otherwise falls back to the
 * legacy plaintext APP_PASSWORD. Both comparisons are constant-time.
 */
export async function verifyPassword(password: string): Promise<boolean> {
  const stored = process.env.APP_PASSWORD_HASH
  if (stored) {
    const [scheme, saltB64, hashB64] = stored.split(":")
    if (scheme !== "scrypt" || !saltB64 || !hashB64) {
      throw new Error("APP_PASSWORD_HASH is malformed; regenerate it with npm run auth:setup")
    }
    const expected = Buffer.from(hashB64, "base64")
    const actual = await scryptAsync(
      password,
      Buffer.from(saltB64, "base64"),
      expected.length,
      SCRYPT_PARAMS
    )
    return timingSafeEqual(actual, expected)
  }

  const appPassword = process.env.APP_PASSWORD
  if (!appPassword) {
    throw new Error("Missing required environment variable: APP_PASSWORD_HASH (or APP_PASSWORD)")
  }
  return timingSafeEqual(sha256(password), sha256(appPassword))
}

// ---------------------------------------------------------------------------
// Second factor config

export function getTotpSecret(): string | null {
  return process.env.TOTP_SECRET?.trim() || null
}

/** Recovery codes look like `ABCD-EFGH-JKLM`; compared case/dash-insensitively. */
export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[^A-Z2-7]/g, "")
}

export function looksLikeRecoveryCode(code: string): boolean {
  return normalizeRecoveryCode(code).length === 12
}

export function hashRecoveryCode(code: string): string {
  return sha256(normalizeRecoveryCode(code)).toString("hex")
}

export function generateRecoveryCode(): string {
  const raw = base32Encode(randomBytes(8)).slice(0, 12)
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`
}

/** Hashes from TOTP_RECOVERY_CODES (comma-separated sha256 hex). */
export function getRecoveryCodeHashes(): string[] {
  return (process.env.TOTP_RECOVERY_CODES ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
}
