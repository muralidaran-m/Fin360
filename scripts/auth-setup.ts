/**
 * Generates auth env values. Run with: npm run auth:setup [-- --password] [-- --totp] [-- --recovery]
 * With no flags it does all three. Nothing is written to disk; copy the
 * printed values into .env.local and the Vercel project's environment.
 */
import { createInterface } from "node:readline"
import { Writable } from "node:stream"

import QRCode from "qrcode"

import { generateRecoveryCode, hashPassword, hashRecoveryCode } from "@/lib/auth"
import { generateTotpSecret, totpUri } from "@/lib/totp"

const ISSUER = "NammaLedger"
const RECOVERY_CODE_COUNT = 8

function promptHidden(question: string): Promise<string> {
  let muted = false
  const output = new Writable({
    write(chunk, _enc, cb) {
      if (!muted) process.stdout.write(chunk)
      cb()
    },
  })
  const rl = createInterface({ input: process.stdin, output, terminal: true })
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close()
      process.stdout.write("\n")
      resolve(answer)
    })
    muted = true
  })
}

async function setupPassword(env: string[]) {
  const first = await promptHidden("New household PassKey: ")
  if (first.length < 12) {
    throw new Error("Use at least 12 characters (a few random words works well).")
  }
  const second = await promptHidden("Repeat PassKey: ")
  if (first !== second) throw new Error("PassKeys don't match.")
  env.push(`APP_PASSWORD_HASH=${await hashPassword(first)}`)
}

async function setupTotp(env: string[]) {
  const secret = generateTotpSecret()
  const uri = totpUri(secret, "Household", ISSUER)
  console.log("\nScan this QR code with each family member's authenticator app:\n")
  console.log(await QRCode.toString(uri, { type: "terminal", small: true }))
  console.log(`Or enter this setup key manually: ${secret.match(/.{1,4}/g)!.join(" ")}\n`)
  env.push(`TOTP_SECRET=${secret}`)
}

function setupRecovery(env: string[]) {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, generateRecoveryCode)
  console.log("Recovery codes (each works once; store them somewhere safe and offline):\n")
  for (const code of codes) console.log(`  ${code}`)
  console.log()
  env.push(`TOTP_RECOVERY_CODES=${codes.map(hashRecoveryCode).join(",")}`)
}

async function main() {
  const flags = new Set(process.argv.slice(2))
  const all = !flags.has("--password") && !flags.has("--totp") && !flags.has("--recovery")
  const env: string[] = []

  if (all || flags.has("--password")) await setupPassword(env)
  if (all || flags.has("--totp")) await setupTotp(env)
  if (all || flags.has("--recovery")) setupRecovery(env)

  console.log("Add these to .env.local and Vercel (Project → Settings → Environment Variables):\n")
  for (const line of env) console.log(line)
  if (all || flags.has("--password")) {
    console.log("\nOnce APP_PASSWORD_HASH is set, remove APP_PASSWORD.")
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err)
  process.exit(1)
})
