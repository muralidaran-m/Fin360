import { Info } from "lucide-react"

import { formatRupees } from "@/components/policies/chart-tooltip"
import { SsaAccountButton } from "@/components/policies/ssa-account-button"
import { SsaDepositList } from "@/components/policies/ssa-deposit-list"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { formatCountdown } from "@/lib/policy"
import { SSA_MAX_PER_FY, SSA_MIN_PER_FY, type SsaSummary } from "@/lib/ssa"

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="font-semibold">{value}</span>
      {hint ? <span className="text-muted-foreground text-xs">{hint}</span> : null}
    </div>
  )
}

function FyLimitBar({ summary }: { summary: SsaSummary }) {
  const pct = Math.min(100, (summary.depositedThisFy / SSA_MAX_PER_FY) * 100)
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
        <span>
          FY {summary.fy.label}:{" "}
          <span className="font-semibold">{formatRupees(summary.depositedThisFy)}</span>
          <span className="text-muted-foreground"> of {formatRupees(SSA_MAX_PER_FY)} limit</span>
        </span>
        <span className="text-muted-foreground text-xs">
          {summary.fyRoomLeft > 0 ? `${formatRupees(summary.fyRoomLeft)} room left` : "Limit reached"}
        </span>
      </div>
      <div
        className="bg-muted h-2 overflow-hidden rounded-full"
        role="progressbar"
        aria-label={`Deposited this financial year`}
        aria-valuemin={0}
        aria-valuemax={SSA_MAX_PER_FY}
        aria-valuenow={summary.depositedThisFy}
      >
        <div className="h-full rounded-full bg-[#db2777]" style={{ width: `${pct}%` }} />
      </div>
      {summary.fyMinimumDue ? (
        <span className="text-muted-foreground text-xs">
          Deposit at least {formatRupees(SSA_MIN_PER_FY)} by {formatDate(summary.fy.end)} to keep
          the account active.
        </span>
      ) : null}
    </div>
  )
}

export function SsaCard({ summary }: { summary: SsaSummary | null }) {
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <CardTitle>Sukanya Samriddhi (SSA)</CardTitle>
          <CardDescription>India Post · savings account</CardDescription>
        </div>
        <div className="flex gap-1.5">
          <Badge variant="outline">Savings</Badge>
          {summary?.maturity ? (
            <Badge variant="secondary">
              {summary.depositsEnd && !summary.depositsEnd.countdown.past
                ? "Depositing"
                : summary.maturity.countdown.past
                  ? "Matured"
                  : "Earning interest"}
            </Badge>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        {summary === null ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-muted-foreground text-sm">
              Track this account from today: enter the balance so far, then log each deposit as a
              transaction in the <span className="text-foreground font-medium">SSA</span> category
              (created for you, type Savings).
            </p>
            <SsaAccountButton account={null} />
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
              <Stat
                label="Balance"
                value={formatRupees(summary.currentBalance)}
                hint={
                  summary.depositedSinceBalance > 0
                    ? `${formatRupees(summary.account.Balance)} on ${formatDate(summary.account.BalanceAsOf)} + ${formatRupees(summary.depositedSinceBalance)} since`
                    : `as of ${formatDate(summary.account.BalanceAsOf)}`
                }
              />
              <Stat
                label="Deposited since"
                value={formatRupees(summary.depositedSinceBalance)}
                hint={`${summary.deposits.length} deposit${summary.deposits.length === 1 ? "" : "s"}`}
              />
              {summary.depositsEnd ? (
                <Stat
                  label="Deposits allowed until"
                  value={formatCountdown(summary.depositsEnd.countdown)}
                  hint={formatDate(summary.depositsEnd.date)}
                />
              ) : null}
              {summary.maturity ? (
                <Stat
                  label="Maturity"
                  value={formatCountdown(summary.maturity.countdown)}
                  hint={formatDate(summary.maturity.date)}
                />
              ) : null}
            </div>

            <FyLimitBar summary={summary} />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground flex items-start gap-1.5 text-xs">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Interest isn&apos;t added automatically. Update the balance from your passbook when
                interest is credited.
              </span>
              <SsaAccountButton account={summary.account} currentBalance={summary.currentBalance} />
            </div>

            <SsaDepositList
              deposits={summary.allDeposits}
              balanceAsOf={summary.account.BalanceAsOf}
            />
          </>
        )}
      </CardContent>
    </Card>
  )
}
