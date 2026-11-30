import { createHmac, randomBytes, timingSafeEqual } from "node:crypto"

/**
 * RFC 6238 TOTP (HMAC-SHA1, 30s step, 6 digits) — the variant every
 * authenticator app (Google Authenticator, Authy, 1Password, ...) supports.
 */

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
export const TOTP_STEP_SECONDS = 30
export const TOTP_DIGITS = 6

export function base32Encode(buf: Uint8Array): string {
  let bits = 0
  let value = 0
  let out = ""
  for (const byte of buf) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      out += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) out += BASE32_ALPHABET[(value << (5 - bits)) & 31]
  return out
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]/g, "")
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const char of clean) {
    const idx = BASE32_ALPHABET.indexOf(char)
    if (idx === -1) throw new Error("Invalid base32 character in TOTP secret")
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(out)
}

export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20))
}

export function timeStep(nowMs: number = Date.now()): number {
  return Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS)
}

export function hotp(key: Uint8Array, counter: number, digits = TOTP_DIGITS): string {
  const msg = Buffer.alloc(8)
  msg.writeBigUInt64BE(BigInt(counter))
  const hmac = createHmac("sha1", key).update(msg).digest()
  const offset = hmac[hmac.length - 1] & 0x0f
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    (hmac[offset + 1] << 16) |
    (hmac[offset + 2] << 8) |
    hmac[offset + 3]
  return String(binary % 10 ** digits).padStart(digits, "0")
}

/**
 * Returns the time step the code matched (allowing ±`window` steps of clock
 * drift), or null. Callers should reject steps <= the last accepted one to
 * stop a code from being replayed.
 */
export function verifyTotp(
  code: string,
  secretBase32: string,
  nowMs: number = Date.now(),
  window = 1
): number | null {
  const normalized = code.replace(/\s/g, "")
  if (!/^\d{6}$/.test(normalized)) return null
  const key = base32Decode(secretBase32)
  const current = timeStep(nowMs)
  const given = Buffer.from(normalized)
  let matched: number | null = null
  // Check every candidate (no early exit) so timing doesn't reveal which matched.
  for (let step = current - window; step <= current + window; step++) {
    const expected = Buffer.from(hotp(key, step))
    if (timingSafeEqual(expected, given) && matched === null) matched = step
  }
  return matched
}

export function totpUri(secretBase32: string, account: string, issuer: string): string {
  const label = encodeURIComponent(`${issuer}:${account}`)
  const params = new URLSearchParams({
    secret: secretBase32,
    issuer,
    algorithm: "SHA1",
    digits: String(TOTP_DIGITS),
    period: String(TOTP_STEP_SECONDS),
  })
  return `otpauth://totp/${label}?${params.toString()}`
}
