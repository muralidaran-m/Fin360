"use client"

import { useState } from "react"

import { formatRupees } from "@/components/policies/chart-tooltip"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { Transaction } from "@/lib/types"

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

export function SsaDepositList({
  deposits,
  balanceAsOf,
}: {
  /** All SSA deposits, newest first. */
  deposits: Transaction[]
  balanceAsOf: string
}) {
  const [open, setOpen] = useState(false)
  const total = deposits.reduce((s, t) => s + t.Amount, 0)

  return (
    <div className="flex flex-col gap-2">
      {/* Link sits beside the heading, clear of the floating + button at bottom right. */}
      <div className="flex flex-wrap items-baseline gap-3">
        <h3 className="font-medium">Transactions</h3>
        {deposits.length > 0 ? (
          <Button
            variant="link"
            size="sm"
            className="h-auto p-0"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
          >
            {open ? "Hide list" : `Show list (${deposits.length})`}
          </Button>
        ) : null}
      </div>
      {deposits.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No SSA transactions yet. Add one with the + button and pick the SSA category.
        </p>
      ) : open ? (
        <>
          <ul className="divide-y text-sm">
            {deposits.map((t) => (
              <li key={t.TxID} className="flex items-center justify-between gap-3 py-2">
                <div className="flex min-w-0 flex-col">
                  <span className="flex flex-wrap items-center gap-1.5">
                    {formatDate(t.Date)}
                    {t.Date <= balanceAsOf ? (
                      <Badge variant="outline" className="text-[10px]">
                        In balance
                      </Badge>
                    ) : null}
                  </span>
                  <span className="text-muted-foreground truncate text-xs">
                    {[t.PaymentModeName, t.Note].filter(Boolean).join(" · ")}
                  </span>
                </div>
                <span className="font-semibold tabular-nums">{formatRupees(t.Amount)}</span>
              </li>
            ))}
          </ul>
          <span className="text-muted-foreground text-xs">
            {formatRupees(total)} across {deposits.length} transaction
            {deposits.length === 1 ? "" : "s"}. &ldquo;In balance&rdquo; ones are on or before{" "}
            {formatDate(balanceAsOf)} and already part of the balance.
          </span>
        </>
      ) : null}
    </div>
  )
}
