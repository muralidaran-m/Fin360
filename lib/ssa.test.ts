import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { buildSsaSummary, financialYear } from "@/lib/ssa"
import type { Transaction } from "@/lib/types"

const d = (iso: string) => {
  const [y, m, day] = iso.split("-").map(Number)
  return new Date(y, m - 1, day)
}

function tx(date: string, amount: number, type: Transaction["Type"] = "Expense"): Transaction {
  return {
    TxID: date + amount,
    Date: date,
    Amount: amount,
    Type: type,
    CategoryID: "ssa",
    CategoryName: "SSA",
    AddedBy: "User1",
    Note: "",
    IsRecurring: false,
    PaymentModeID: "pm",
    PaymentModeName: "Bank",
    EventID: "",
    EventName: "",
    BillDate: "",
  }
}

describe("financialYear", () => {
  it("runs April to March", () => {
    assert.deepEqual(financialYear(d("2026-11-30")), {
      start: "2026-04-01",
      end: "2027-03-31",
      label: "2026–27",
    })
    assert.equal(financialYear(d("2027-03-31")).start, "2026-04-01")
    assert.equal(financialYear(d("2027-04-01")).start, "2027-04-01")
  })
})

describe("buildSsaSummary", () => {
  const account = { Balance: 400000, BalanceAsOf: "2026-11-30", OpenedOn: "2017-01-15" }

  it("adds only deposits dated after the balance date", () => {
    const s = buildSsaSummary(
      account,
      [tx("2026-11-30", 1000), tx("2026-12-05", 5000), tx("2027-01-05", 5000)],
      d("2027-01-10")
    )
    assert.equal(s.depositedSinceBalance, 10000)
    assert.equal(s.currentBalance, 410000)
    assert.deepEqual(
      s.deposits.map((t) => t.Date),
      ["2027-01-05", "2026-12-05"]
    )
    assert.deepEqual(
      s.allDeposits.map((t) => t.Date),
      ["2027-01-05", "2026-12-05", "2026-11-30"]
    )
  })

  it("tracks the FY limit across all SSA deposits in the year", () => {
    const s = buildSsaSummary(
      account,
      [tx("2026-03-31", 9000), tx("2026-04-01", 1000), tx("2026-12-05", 140000), tx("2026-12-06", 50, "Income")],
      d("2027-01-10")
    )
    assert.equal(s.depositedThisFy, 141000)
    assert.equal(s.fyRoomLeft, 9000)
    assert.equal(s.fyMinimumDue, false)
  })

  it("derives deposit window and maturity from the opening date", () => {
    const s = buildSsaSummary(account, [], d("2026-11-30"))
    assert.equal(s.depositsEnd?.date, "2032-01-15")
    assert.equal(s.maturity?.date, "2038-01-15")
    assert.equal(s.fyMinimumDue, true)
  })

  it("omits milestones without an opening date", () => {
    const s = buildSsaSummary({ ...account, OpenedOn: "" }, [], d("2026-11-30"))
    assert.equal(s.depositsEnd, null)
    assert.equal(s.maturity, null)
  })

  it("stops asking for the minimum once the deposit window closes", () => {
    const s = buildSsaSummary(account, [], d("2033-06-01"))
    assert.equal(s.fyMinimumDue, false)
  })
})
