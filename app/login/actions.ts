"use server"

import { cookies, headers } from "next/headers"
import { redirect } from "next/navigation"

import {
  createMfaPendingToken,
  createSessionToken,
  getRecoveryCodeHashes,
  getTotpSecret,
  hashRecoveryCode,
  looksLikeRecoveryCode,
  MFA_PENDING_COOKIE,
  MFA_PENDING_MAX_AGE_SECONDS,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SECONDS,
  verifyMfaPendingToken,
  verifyPassword,
} from "@/lib/auth"
import {
  clearFailures,
  consumeRecoveryCode,
  consumeTotpStep,
  getLockedUntil,
  recordFailure,
} from "@/lib/auth-state"
import { verifyTotp } from "@/lib/totp"

export type LoginStep = "password" | "code"
export type LoginState = { step: LoginStep; error?: string }

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
}

/** Vercel sets x-forwarded-for to the real client IP; the first entry is the client. */
async function getClientId(): Promise<string> {
  const h = await headers()
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown"
}

function lockedMessage(lockedUntil: number): string {
  const minutes = Math.max(1, Math.ceil((lockedUntil - Date.now()) / 60000))
  return `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`
}

async function failAttempt(
  clientId: string,
  step: LoginStep,
  error: string
): Promise<LoginState> {
  const lockedUntil = await recordFailure(clientId)
  if (lockedUntil) {
    ;(await cookies()).delete(MFA_PENDING_COOKIE)
    return { step: "password", error: lockedMessage(lockedUntil) }
  }
  return { step, error }
}

async function completeSignIn(clientId: string): Promise<never> {
  await clearFailures(clientId)
  const cookieStore = await cookies()
  cookieStore.delete(MFA_PENDING_COOKIE)
  cookieStore.set(SESSION_COOKIE, await createSessionToken(), {
    ...cookieOptions,
    maxAge: SESSION_MAX_AGE_SECONDS,
  })
  redirect("/")
}

async function checkPassword(clientId: string, formData: FormData): Promise<LoginState> {
  const password = String(formData.get("password") ?? "")
  if (!(await verifyPassword(password))) {
    return failAttempt(clientId, "password", "Incorrect PassKey")
  }

  if (!getTotpSecret()) {
    return completeSignIn(clientId)
  }

  ;(await cookies()).set(MFA_PENDING_COOKIE, await createMfaPendingToken(), {
    ...cookieOptions,
    maxAge: MFA_PENDING_MAX_AGE_SECONDS,
  })
  return { step: "code" }
}

async function checkCode(clientId: string, formData: FormData): Promise<LoginState> {
  const secret = getTotpSecret()
  const pending = (await cookies()).get(MFA_PENDING_COOKIE)?.value
  if (!secret || !pending || !(await verifyMfaPendingToken(pending))) {
    return { step: "password", error: "Sign-in timed out. Enter your PassKey again." }
  }

  const code = String(formData.get("code") ?? "").trim()

  if (looksLikeRecoveryCode(code)) {
    const hash = hashRecoveryCode(code)
    const ok = getRecoveryCodeHashes().includes(hash) && (await consumeRecoveryCode(hash))
    if (!ok) return failAttempt(clientId, "code", "Invalid or already-used recovery code")
    return completeSignIn(clientId)
  }

  const step = verifyTotp(code, secret)
  if (step === null) {
    return failAttempt(clientId, "code", "Incorrect code")
  }
  if (!(await consumeTotpStep(step))) {
    return failAttempt(clientId, "code", "That code was already used. Wait for the next one.")
  }
  return completeSignIn(clientId)
}

export async function login(_prevState: LoginState, formData: FormData): Promise<LoginState> {
  if (formData.get("stage") === "cancel") {
    ;(await cookies()).delete(MFA_PENDING_COOKIE)
    return { step: "password" }
  }

  const stage: LoginStep = formData.get("stage") === "code" ? "code" : "password"
  const clientId = await getClientId()

  const lockedUntil = await getLockedUntil(clientId)
  if (lockedUntil) {
    return { step: stage, error: lockedMessage(lockedUntil) }
  }

  return stage === "code" ? checkCode(clientId, formData) : checkPassword(clientId, formData)
}

export async function logout(): Promise<void> {
  const cookieStore = await cookies()
  cookieStore.delete(SESSION_COOKIE)
  cookieStore.delete(MFA_PENDING_COOKIE)
  redirect("/login")
}
