import { addMonths, countdown, parseIsoDate, toISODate, type Countdown } from "@/lib/policy"
import type { SsaAccount, Transaction } from "@/lib/types"

// Sukanya Samriddhi Yojana rules: deposits of ₹250–₹1.5 lakh per financial year
// for 15 years from opening; the account matures 21 years from opening.
export const SSA_MIN_PER_FY = 250
export const SSA_MAX_PER_FY = 150000
export const SSA_DEPOSIT_YEARS = 15
export const SSA_MATURITY_YEARS = 21

/** Indian financial year (Apr–Mar) containing `date`, as its start/end dates and a "2026–27" label. */
export function financialYear(date: Date): { start: string; end: string; label: string } {
  const startYear = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1
  return {
    start: `${startYear}-04-01`,
    end: `${startYear + 1}-03-31`,
    label: `${startYear}–${String(startYear + 1).slice(2)}`,
  }
}

export type SsaSummary = {
  account: SsaAccount
  /** Every SSA deposit, newest first, including ones already counted in the balance. */
  allDeposits: Transaction[]
  /** Deposits after the balance date, newest first. */
  deposits: Transaction[]
  depositedSinceBalance: number
  currentBalance: number
  fy: ReturnType<typeof financialYear>
  depositedThisFy: number
  fyRoomLeft: number
  /** True while the FY minimum is still unmet and deposits are still allowed. */
  fyMinimumDue: boolean
  depositsEnd: { date: string; countdown: Countdown } | null
  maturity: { date: string; countdown: Countdown } | null
}

export function buildSsaSummary(
  account: SsaAccount,
  ssaTransactions: Transaction[],
  today: Date
): SsaSummary {
  const allDeposits = ssaTransactions
    .filter((t) => t.Type === "Expense")
    .sort((a, b) => b.Date.localeCompare(a.Date))
  const deposits = allDeposits.filter((t) => t.Date > account.BalanceAsOf)
  const depositedSinceBalance = deposits.reduce((s, t) => s + t.Amount, 0)

  const fy = financialYear(today)
  const depositedThisFy = ssaTransactions
    .filter((t) => t.Type === "Expense" && t.Date >= fy.start && t.Date <= fy.end)
    .reduce((s, t) => s + t.Amount, 0)

  const opened = account.OpenedOn ? parseIsoDate(account.OpenedOn) : null
  const milestone = (years: number) => {
    if (!opened) return null
    const date = toISODate(addMonths(opened, years * 12))
    return { date, countdown: countdown(today, date) }
  }
  const depositsEnd = milestone(SSA_DEPOSIT_YEARS)
  const depositsOpen = !depositsEnd || !depositsEnd.countdown.past

  return {
    account,
    allDeposits,
    deposits,
    depositedSinceBalance,
    currentBalance: account.Balance + depositedSinceBalance,
    fy,
    depositedThisFy,
    fyRoomLeft: Math.max(0, SSA_MAX_PER_FY - depositedThisFy),
    fyMinimumDue: depositsOpen && depositedThisFy < SSA_MIN_PER_FY,
    depositsEnd,
    maturity: milestone(SSA_MATURITY_YEARS),
  }
}
