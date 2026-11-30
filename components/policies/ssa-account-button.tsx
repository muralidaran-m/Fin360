"use client"

import { useState, useTransition } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { PencilLine, Plus } from "lucide-react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { toast } from "sonner"

import { saveSsaAccountAction } from "@/app/(app)/actions"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { toISODate } from "@/lib/policy"
import type { SsaAccount } from "@/lib/types"
import { ssaAccountSchema, type SsaAccountFormValues } from "@/lib/validation"

function SsaAccountForm({
  account,
  suggestedBalance,
  onSuccess,
}: {
  account: SsaAccount | null
  suggestedBalance?: number
  onSuccess: () => void
}) {
  const [pending, startTransition] = useTransition()
  const today = toISODate(new Date())
  const form = useForm<SsaAccountFormValues>({
    resolver: zodResolver(ssaAccountSchema),
    defaultValues: {
      Balance: suggestedBalance ?? account?.Balance,
      BalanceAsOf: today,
      OpenedOn: account?.OpenedOn ?? "",
    },
  })

  function onSubmit(values: SsaAccountFormValues) {
    startTransition(async () => {
      const formData = new FormData()
      formData.set("Balance", String(values.Balance))
      formData.set("BalanceAsOf", values.BalanceAsOf)
      formData.set("OpenedOn", values.OpenedOn)
      const result = await saveSsaAccountAction(formData)
      if (result.error) {
        form.setError("root", { message: result.error })
        return
      }
      onSuccess()
    })
  }

  return (
    <Form {...form}>
      <form
        onSubmit={(e) => {
          e.stopPropagation()
          form.handleSubmit(onSubmit)(e)
        }}
        className="grid gap-4"
      >
        <div className="grid grid-cols-2 gap-3">
          <FormField
            control={form.control}
            name="Balance"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Balance (₹)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min="0"
                    placeholder="e.g. 400000"
                    autoFocus
                    {...field}
                    value={field.value ?? ""}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="BalanceAsOf"
            render={({ field }) => (
              <FormItem>
                <FormLabel>As of</FormLabel>
                <FormControl>
                  <Input type="date" max={today} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <p className="text-muted-foreground -mt-2 text-xs">
          Include every deposit up to and including this date. SSA transactions dated after it are
          added on top.
        </p>
        <FormField
          control={form.control}
          name="OpenedOn"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Account opened (optional)</FormLabel>
              <FormControl>
                <Input type="date" max={today} {...field} />
              </FormControl>
              <FormDescription>
                Used for the 15-year deposit window and 21-year maturity. An approximate date is
                fine.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />

        {form.formState.errors.root ? (
          <p className="text-destructive text-sm">{form.formState.errors.root.message}</p>
        ) : null}

        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save"}
        </Button>
      </form>
    </Form>
  )
}

export function SsaAccountButton({
  account,
  currentBalance,
}: {
  account: SsaAccount | null
  /** Pre-fills the update form with the tracked balance (opening + deposits since). */
  currentBalance?: number
}) {
  const [open, setOpen] = useState(false)
  const router = useRouter()
  const setup = account === null

  return (
    <>
      <Button variant={setup ? "default" : "outline"} size="sm" onClick={() => setOpen(true)}>
        {setup ? <Plus data-icon="inline-start" /> : <PencilLine data-icon="inline-start" />}
        {setup ? "Set up SSA account" : "Update balance"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{setup ? "Set up SSA account" : "Update SSA balance"}</DialogTitle>
            <DialogDescription>
              {setup
                ? "Enter the balance accumulated so far. Past deposits aren't needed; from here on, log each deposit as a transaction in the SSA category."
                : "Enter the balance from your passbook, e.g. after interest is credited at the end of the financial year."}
            </DialogDescription>
          </DialogHeader>
          <SsaAccountForm
            account={account}
            suggestedBalance={currentBalance}
            onSuccess={() => {
              setOpen(false)
              toast.success(setup ? "SSA account set up" : "SSA balance updated")
              router.refresh()
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
