# 15. Financial Engine (`transfer/financial-engine.ts` & `club/organization-finance-engine.ts`)

## 1. Core Transfer & Club Finances (`FinancialEngine`)
- **Initial Club Budgets:** `balance = rep^2 * 1500`, `transferBudget = balance * 0.45`, `wageBudget = max(committed * 1.1, rep * 3000)`.
- **Transfer Accounting:** Seller reinvests `80%` of permanent fees (`70%` of loan fees) into `transferBudgetEur`.
- **Installments & Prize Money:** `scheduleInstallments` / `processDueInstallments`; `awardPrizeMoney` allocates `40%` to `transferBudgetEur`.
- **Relegation Impact:** `-35%` `weeklyWageBudgetEur`, `-60%` `transferBudgetEur`.
- **Solvency Check:** `balance < -10,000,000 EUR` → `INSOLVENT`.

## 2. Organizational Finance Engine (`OrganizationFinanceEngine`)
- **Matchday Attendance & Gate Receipts (`calculateMatchdayAttendance`, `processMatchdayGateReceipts`):**
  - Ticket price elasticity centered around `€40`, `90%` season-ticket holder show-up, `5%` away allocation, `2%` complimentary tickets.
  - Gate receipts are processed only for `COMPLETED` fixtures and are idempotent per fixture.
- **Periodic Flows:**
  - **Weekly (`processWeeklyStaffAndDebt`):** Deducts staff payroll and debt service per `weekBucket`.
  - **Seasonal (`processSeasonTicketSales`):** Season-idempotent season ticket revenue separated from matchday gate receipts.
  - **Monthly (`processMonthlyRevenues`, `processMonthlyMaintenance`):** Sponsorship (`rep^2 * 2200 * tierMult`), broadcasting (`rep^2 * 3600 * tierMult`), and maintenance (`capacity * 2.5 + facilityScore * 350`).
- **Forecasting & Policy (`generateCashFlowForecast`, `assessFinancialPolicy`):** Pure 30-day and 90-day cash-flow projections; flags `BUDGET_FREEZE` when wage-to-revenue ratio exceeds `0.95` (recommended max `0.75`).
