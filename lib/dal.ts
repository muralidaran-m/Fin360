import "server-only"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"

import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth"

/**
 * Server-side session check for Server Actions. proxy.ts only does an
 * optimistic redirect; this keeps mutations protected even if the proxy is
 * bypassed or its matcher misses a route.
 */
export async function requireSession(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token || !(await verifySessionToken(token))) {
    redirect("/login")
  }
}
