"use client"

import { useActionState } from "react"

import { login, type LoginState } from "@/app/login/actions"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

const initialState: LoginState = { step: "password" }

export default function LoginPage() {
  const [state, formAction, pending] = useActionState(login, initialState)
  const isCodeStep = state.step === "code"

  return (
    <div className="bg-sidebar flex min-h-svh items-center justify-center p-4">
      <Card className="w-full max-w-sm">
        <CardHeader className="flex flex-col items-center gap-3 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element -- fixed-size local asset, no optimization needed */}
          <img
            src="/logo.png"
            alt="NammaLedger"
            width={88}
            height={88}
            className="rounded-2xl"
          />
          <h1 className="text-2xl font-bold tracking-tight">
            <span className="text-primary">Namma</span>Ledger
          </h1>
          <p className="text-muted-foreground text-sm">
            {isCodeStep
              ? "Enter the 6-digit code from your authenticator app"
              : "Sign in with your household PassKey"}
          </p>
        </CardHeader>
        <CardContent>
          <form action={formAction} className="grid gap-4">
            {isCodeStep ? (
              <div key="code" className="grid gap-2">
                <input type="hidden" name="stage" value="code" />
                <Label htmlFor="code">Authentication code</Label>
                <Input
                  id="code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                  required
                  maxLength={14}
                  placeholder="123456"
                />
                <p className="text-muted-foreground text-xs">
                  Lost your phone? Enter one of your recovery codes instead.
                </p>
              </div>
            ) : (
              <div key="password" className="grid gap-2">
                <input type="hidden" name="stage" value="password" />
                <Label htmlFor="passkey">PassKey</Label>
                <Input
                  id="passkey"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  autoFocus
                  required
                />
              </div>
            )}
            {state.error ? (
              <p role="alert" className="text-destructive text-sm">
                {state.error}
              </p>
            ) : null}
            <Button type="submit" disabled={pending} className="w-full">
              {pending ? (isCodeStep ? "Verifying..." : "Signing in...") : isCodeStep ? "Verify" : "Sign in"}
            </Button>
          </form>
          {isCodeStep ? (
            <form action={formAction} className="mt-2">
              <input type="hidden" name="stage" value="cancel" />
              <Button type="submit" variant="ghost" disabled={pending} className="w-full">
                Back
              </Button>
            </form>
          ) : null}
        </CardContent>
      </Card>
    </div>
  )
}
