import "server-only"

import { createHash } from "node:crypto"

import type { GoogleSpreadsheetRow } from "google-spreadsheet"

import { ensureSheet } from "@/lib/sheets"
import { SHEET_NAMES } from "@/lib/types"

/**
 * Small key/value store in the Auth_State tab for state that must be shared
 * across serverless instances: failed-login counters, the last accepted TOTP
 * step (replay protection) and spent recovery codes. Never cached.
 */

export const MAX_FAILED_ATTEMPTS = 5
export const FAILURE_WINDOW_MS = 15 * 60 * 1000
export const LOCKOUT_MS = 15 * 60 * 1000

const LAST_TOTP_STEP_KEY = "totp:last_step"
const USED_RECOVERY_KEY = "recovery:used"

type FailureRecord = { count: number; windowStart: number; lockedUntil: number }

async function loadRows(): Promise<GoogleSpreadsheetRow[]> {
  const sheet = await ensureSheet(SHEET_NAMES.AuthState)
  return sheet.getRows()
}

function findRow(rows: GoogleSpreadsheetRow[], key: string) {
  return rows.find((r) => r.get("Key") === key)
}

async function writeValue(
  rows: GoogleSpreadsheetRow[],
  key: string,
  value: string
): Promise<void> {
  const UpdatedAt = new Date().toISOString()
  const row = findRow(rows, key)
  if (row) {
    row.set("Value", value)
    row.set("UpdatedAt", UpdatedAt)
    await row.save()
    return
  }
  const sheet = await ensureSheet(SHEET_NAMES.AuthState)
  await sheet.addRow({ Key: key, Value: value, UpdatedAt })
}

/** Hashed so raw IPs aren't written to the spreadsheet. */
function failureKey(clientId: string): string {
  return `fail:${createHash("sha256").update(clientId).digest("hex").slice(0, 16)}`
}

function parseFailure(raw: string | undefined): FailureRecord {
  try {
    const parsed = JSON.parse(raw ?? "") as Partial<FailureRecord>
    return {
      count: Number(parsed.count) || 0,
      windowStart: Number(parsed.windowStart) || 0,
      lockedUntil: Number(parsed.lockedUntil) || 0,
    }
  } catch {
    return { count: 0, windowStart: 0, lockedUntil: 0 }
  }
}

/** Epoch ms until which this client is locked out, or null if it may try. */
export async function getLockedUntil(clientId: string, now = Date.now()) {
  const rows = await loadRows()
  const record = parseFailure(findRow(rows, failureKey(clientId))?.get("Value"))
  return record.lockedUntil > now ? record.lockedUntil : null
}

/** Records a failed attempt; returns the lockout end if this one tripped it. */
export async function recordFailure(clientId: string, now = Date.now()) {
  const rows = await loadRows()
  const key = failureKey(clientId)
  const record = parseFailure(findRow(rows, key)?.get("Value"))

  if (now - record.windowStart > FAILURE_WINDOW_MS) {
    record.count = 0
    record.windowStart = now
  }
  record.count += 1

  let lockedUntil: number | null = null
  if (record.count >= MAX_FAILED_ATTEMPTS) {
    lockedUntil = now + LOCKOUT_MS
    record.lockedUntil = lockedUntil
    record.count = 0
    record.windowStart = now
  }
  await writeValue(rows, key, JSON.stringify(record))
  return lockedUntil
}

export async function clearFailures(clientId: string): Promise<void> {
  const rows = await loadRows()
  const row = findRow(rows, failureKey(clientId))
  if (row) await row.delete()
}

/** Accepts a TOTP step only if it's newer than the last one used, so codes can't be replayed. */
export async function consumeTotpStep(step: number): Promise<boolean> {
  const rows = await loadRows()
  const last = Number(findRow(rows, LAST_TOTP_STEP_KEY)?.get("Value")) || 0
  if (step <= last) return false
  await writeValue(rows, LAST_TOTP_STEP_KEY, String(step))
  return true
}

/** Marks a recovery code (by hash) as spent; false if it was already used. */
export async function consumeRecoveryCode(hash: string): Promise<boolean> {
  const rows = await loadRows()
  const used = (findRow(rows, USED_RECOVERY_KEY)?.get("Value") ?? "")
    .split(",")
    .filter(Boolean)
  if (used.includes(hash)) return false
  await writeValue(rows, USED_RECOVERY_KEY, [...used, hash].join(","))
  return true
}
