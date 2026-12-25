# Business Logic and Financial Rules

This document details the core business logic, debt accrual rules, utility meter distribution formulas, and financial policies of the Site Management Application.

---

## 1. Apartment and Resident Management

### Block and Apartment Definitions
- Multi-block layouts are supported flexibly (for example, "Block A", "Block B", or empty/single block for standalone buildings).
- Each apartment is identified by `Block Name (Optional)` and `Door Number`.
- Each apartment can independently link a **Property Owner** and an optional active **Tenant**. Only one active tenant may exist per apartment at any time.

### Soft Deletion and Audit Preservation
- Apartments are never physically deleted from the database; they are marked inactive (`is_active = false`).
- Historical dues accruals, meter readings, payment receipts, and financial audit trails remain intact.

### Tenant Turnover and Debt Handling
When removing a tenant or assigning a new one, the manager chooses one of three actions for the outgoing tenant's unpaid debts:
1. **Leave:** Unpaid debts stay assigned to the former tenant (for follow-up or later collection).
2. **Transfer to Owner:** All unpaid balances are reassigned to the property owner (`debts.debtor_user_id` is updated and noted in history).
3. **Delete:** Unpaid debts are permanently removed.

---

## 2. Dues and Debt Accrual

### Fixed Dues and Rate History
- Dues are configured as a fixed amount per site.
- Every rate update inserts a new row in `due_rates` with a `valid_from` effective date.
- Historical accruals are never retroactively altered; each period keeps the rate that was active for that month.
- Managers select when a new rate takes effect:
  - *Effective This Month:* Applies starting from the first day of the current month.
  - *Effective Next Month:* Applies starting from the first day of the following month.

### Automated Monthly Accrual (Cron Scheduler)
- On the 1st of every month at midnight, the cron scheduler (`robfig/cron`) runs automatically.
- It accrues that month's due (`type = 'due'`) for all active, non-exempt apartments.

### Due Exemption (`is_due_exempt`)
- Supports exempting manager or caretaker apartments from monthly dues.
- Apartments marked `is_due_exempt = true` are skipped during both automated cron runs and manual monthly accrual triggers.

### Debtor Assignment Rules
1. **Routine Monthly Dues:**
   - If the apartment has an active tenant, the debt is assigned to the **Tenant**.
   - If the apartment is vacant (no active tenant), the debt is assigned to the **Owner**.
2. **Fixtures and Capital Expenses (`type = 'fixture'`):**
   - Regardless of occupancy, capital investments (elevator renewal, facade insulation, major repairs) are always assigned directly to the **Owner**.

---

## 3. Payments, Partial Payments, and Overpayments

- **Manual Recording:** There is no credit card or virtual POS integration. Payments are recorded manually by the manager after verifying cash or bank transfers.
- **Partial Payment:**
  - When a resident pays less than the debt amount, the remaining balance is calculated dynamically via the `debt_summary` view (`remaining = total_amount - paid_amount`).
  - The debt status transitions to `partial`.
  - The payment note automatically appends `[Eksik Ödeme: ₺X.XX]` (underpayment tag emitted by the backend).
- **Overpayment:**
  - When a resident pays more than the debt amount (rounding or accidental extra transfer), the remaining balance becomes `0` and the debt status transitions to `paid`.
  - The extra amount is automatically appended to the payment note as `[Fazla Ödeme: ₺X.XX]` (overpayment tag emitted by the backend).

---

## 4. Meter Reading and Consumption Distribution

For centrally billed utilities shared via apartment submeters (Water, Electricity, Natural Gas, etc.), distribution works as follows:

### 1. Main Bill and Main Meter Entry
- The manager enters the total bill amount for the billing period (`YYYY-MM`) along with the main meter's previous and current readings.
- `Total Bill Consumption = Main Meter Current Reading - Main Meter Previous Reading`
- `Unit Price = Bill Amount / Total Bill Consumption`

### 2. Apartment Submeters
- Previous and current readings are recorded for each apartment (the prior period's final reading pre-fills the next period's starting reading).
- `Apartment Consumption = Current Reading - Previous Reading`
- `Raw Apartment Charge = Apartment Consumption * Unit Price`

### 3. Common Area Consumption (Management Expense)
- `Common Area Consumption = Total Bill Consumption - Sum of All Apartment Consumptions`
- The common area share is a building management expense; it is never added to individual apartments' utility debts.

### 4. Integer Rounding and Exact Reconciliation
- To avoid fractional balances for residents, individual apartment charges are rounded to the nearest integer:
  $$\text{Apartment Charge} = \text{round}(\text{Apartment Consumption} \times \text{Unit Price})$$
- The sum of all rounded apartment charges plus the common area amount must equal the main bill exactly. Any rounding difference is absorbed into the common area share:
  $$\text{Common Area Amount} = \text{Bill Amount} - \sum \text{Apartment Charges}$$

### 5. Total Debt in Distribution Table
The **Total Debt** column shown per apartment in the meter distribution view is:
$$\text{Total Debt} = \text{Current Period Charge} + \text{Unpaid Prior Debt for the Same Meter Type}$$
This lets managers inspect both the newly billed amount and any carried-over balance in one row.

---

## 5. Expenses and Invoice Documents

- **Categories:** Expenses are organized by category (Electricity/Water, Cleaning, Elevator Maintenance, Staff/Caretaker, Fixture/Repair, General Expenses). Managers can add, rename, or delete categories per site.
- **Invoice / Receipt Uploads:**
  - Managers may optionally attach an invoice or receipt when creating an expense.
  - Maximum file size: **2 MB**.
  - Allowed formats: **PDF** (`application/pdf`), **JPEG** (`image/jpeg`), **PNG** (`image/png`), **WEBP** (`image/webp`).
  - Security: Both file extension and leading magic bytes are validated server-side.
  - Storage: Binary payloads are stored atomically in `expense_invoices` in PostgreSQL. List queries omit binary columns; payloads are streamed only when previewed.

---

## 6. Transparent Treasury and Opening Balance

- All site income (payments) and expenses are transparently visible to both managers and residents.
- **Opening Balance (`initial_balance`):** Managers can enter and update the site's pre-existing cash/bank balance when onboarding.
- **Net Cash Balance:**
  $$\text{Net Cash Balance} = \text{Opening Balance} + \text{Total Collected Payments} - \text{Total Expenses}$$

---

## 7. Pricing, Self-Service Registration & Freemium Model

- **Self-Service Registration & Multi-Site:** External managers can register their own account and first site via `/register`, then add additional sites from `/admin`.
- Limits apply per site:
  - **Free Tier:** Up to **10 apartments** per site completely free (`apartment_limit = 10`).
  - **Paid Tier:** Sites above 10 apartments are billed per additional unit.
- **Enforcement at Limit:** Once a site reaches 10 active apartments, both the UI and API block adding new apartments until the Owner raises `apartment_limit`.
