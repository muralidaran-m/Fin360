# Fin360

Private household finance tracker backed by Google Sheets. See [docs/plan.md](docs/plan.md) for the full product spec.

## Setup

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and fill in:
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_PRIVATE_KEY`, `GOOGLE_SHEET_ID` — from a Google Cloud service account shared on the target spreadsheet
   - `JWT_SECRET` — random string for signing session cookies (`openssl rand -base64 32`)
   - `APP_PASSWORD_HASH`, `TOTP_SECRET`, `TOTP_RECOVERY_CODES` — generate with `npm run auth:setup` (see [docs/auth.md](docs/auth.md))
3. Create the required sheet tabs/headers (`Categories`, `Transactions`, `Sandbox_Plans`) if they don't exist yet:
   ```bash
   npm run init-sheets
   ```
4. Run the dev server:
   ```bash
   npm run dev
   ```

## Stack

Next.js 16 (App Router) · React 19 · Tailwind CSS · shadcn/ui · react-hook-form + zod · Google Sheets API via `google-spreadsheet`.

## Authentication

Sign-in is a shared household PassKey followed by a 6-digit code from an authenticator app (TOTP). Nothing depends on an external auth service.

- **Setup:** `npm run auth:setup` asks for a new PassKey, prints a QR code for the authenticator apps and 8 one-time recovery codes, and prints the env values to copy into `.env.local` and Vercel. Every family member scans the same QR code. Use `-- --password`, `-- --totp` or `-- --recovery` to regenerate just one part.
- **Flow:** the PassKey step sets a 5-minute `fin360_mfa` cookie; the code step (or a recovery code) then issues the 30-day `fin360_session` JWT. If `TOTP_SECRET` is empty, the code step is skipped.
- **Lockout:** 5 failed attempts (PassKey or code) from one IP within 15 minutes locks that IP out for 15 minutes. Counters, the last accepted TOTP step (so a code can't be reused) and spent recovery codes live in the `Auth_State` sheet tab, which is created automatically.
- **Checks:** `proxy.ts` redirects unauthenticated page requests, and every Server Action also calls `requireSession()` from `lib/dal.ts`.
- **Sign out everywhere:** bump `SESSION_VERSION` and redeploy.
- **Lost phone:** sign in with a recovery code, then run `npm run auth:setup -- --totp --recovery` and redeploy.

Full guide, including env vars, time limits and step-by-step tasks: [docs/auth.md](docs/auth.md).
