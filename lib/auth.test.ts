import assert from "node:assert/strict"
import { test } from "node:test"

import {
  createMfaPendingToken,
  createSessionToken,
  generateRecoveryCode,
  hashPassword,
  hashRecoveryCode,
  looksLikeRecoveryCode,
  verifyMfaPendingToken,
  verifyPassword,
  verifySessionToken,
} from "./auth"
import { base32Decode, base32Encode, hotp, timeStep, verifyTotp } from "./totp"

// RFC 6238 appendix B, SHA1 seed "12345678901234567890" (6-digit truncation).
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"))

test("TOTP matches RFC 6238 test vectors", () => {
  const key = base32Decode(RFC_SECRET)
  assert.equal(hotp(key, timeStep(59_000)), "287082")
  assert.equal(hotp(key, timeStep(1_111_111_109_000)), "081804")
  assert.equal(hotp(key, timeStep(2_000_000_000_000)), "279037")
})

test("verifyTotp accepts ±1 step of drift and returns the matched step", () => {
  const now = 1_111_111_109_000
  const key = base32Decode(RFC_SECRET)
  const step = timeStep(now)
  assert.equal(verifyTotp(hotp(key, step), RFC_SECRET, now), step)
  assert.equal(verifyTotp(hotp(key, step - 1), RFC_SECRET, now), step - 1)
  assert.equal(verifyTotp(hotp(key, step + 1), RFC_SECRET, now), step + 1)
  assert.equal(verifyTotp(hotp(key, step - 2), RFC_SECRET, now), null)
  assert.equal(verifyTotp("12345", RFC_SECRET, now), null)
  assert.equal(verifyTotp("abcdef", RFC_SECRET, now), null)
})

test("base32 round-trips", () => {
  const buf = Buffer.from([0, 1, 2, 250, 251, 252, 253, 254, 255, 9])
  assert.deepEqual(base32Decode(base32Encode(buf)), buf)
})

test("password hash verifies and rejects", async () => {
  process.env.APP_PASSWORD_HASH = await hashPassword("correct horse battery")
  assert.equal(await verifyPassword("correct horse battery"), true)
  assert.equal(await verifyPassword("wrong"), false)
  delete process.env.APP_PASSWORD_HASH
})

test("legacy APP_PASSWORD fallback still works", async () => {
  process.env.APP_PASSWORD = "legacy-pass"
  assert.equal(await verifyPassword("legacy-pass"), true)
  assert.equal(await verifyPassword("legacy-pas"), false)
  delete process.env.APP_PASSWORD
})

test("session and MFA-pending tokens are not interchangeable", async () => {
  process.env.JWT_SECRET = "test-secret-test-secret-test-secret"
  const session = await createSessionToken()
  const pending = await createMfaPendingToken()
  assert.equal(await verifySessionToken(session), true)
  assert.equal(await verifySessionToken(pending), false)
  assert.equal(await verifyMfaPendingToken(pending), true)
  assert.equal(await verifyMfaPendingToken(session), false)
})

test("bumping SESSION_VERSION invalidates existing sessions", async () => {
  process.env.JWT_SECRET = "test-secret-test-secret-test-secret"
  const token = await createSessionToken()
  process.env.SESSION_VERSION = "2"
  assert.equal(await verifySessionToken(token), false)
  delete process.env.SESSION_VERSION
  assert.equal(await verifySessionToken(token), true)
})

test("recovery codes normalize before hashing", () => {
  const code = generateRecoveryCode()
  assert.match(code, /^[A-Z2-7]{4}-[A-Z2-7]{4}-[A-Z2-7]{4}$/)
  assert.equal(looksLikeRecoveryCode(code), true)
  assert.equal(looksLikeRecoveryCode("123456"), false)
  assert.equal(hashRecoveryCode(code.toLowerCase().replace(/-/g, " ")), hashRecoveryCode(code))
})
