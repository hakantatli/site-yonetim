# Database and Schema Reference

This document describes the PostgreSQL 16 schema, migration history, SQLC workflow, and data integrity conventions.

---

## 1. Database Stack and Tooling

- **Database Engine:** PostgreSQL 16 (Alpine container).
- **Migrations:** `goose` (reversible SQL migrations in `backend/migrations/`).
- **Query Generator:** `sqlc` (type-safe Go code generated in `backend/internal/repository/db/`).
- **Connection Pool:** `pgxpool` (`github.com/jackc/pgx/v5/pgxpool`).

---

## 2. Migration History

| No | File | Description |
|---|---|---|
| `00001` | `00001_initial_schema.sql` | 12 core tables and 2 analytical views (`debt_summary`, `monthly_cashflow`). |
| `00002` | `00002_phone_mandatory_email_optional.sql` | Made phone number mandatory and unique; made email optional. |
| `00003` | `00003_fix_empty_email_index.sql` | Added partial unique index for non-empty emails. |
| `00004` | `00004_fix_debt_summary_remaining.sql` | Updated `debt_summary` view to handle partial and overpayments accurately. |
| `00005` | `00005_add_initial_balance_to_sites.sql` | Added `initial_balance` opening balance column to `sites`. |
| `00006` | `00006_add_meter_reading_and_consumption_billing.sql` | Added `meter_types`, `consumption_periods`, and `meter_readings` tables. |
| `00007` | `00007_add_is_due_exempt_to_apartments.sql` | Added `is_due_exempt` flag to `apartments`. |
| `00008` | `00008_add_must_change_password_to_users.sql` | Added `must_change_password` first-login flag to `users`. |
| `00009` | `00009_add_expense_invoices.sql` | Added `expense_invoices` (`BYTEA`) table for expense receipts and invoices. |
| `00010` | `00010_add_site_admins.sql` | Added `site_admins (site_id, user_id)` join table for multi-site administration. |

---

## 3. Core Tables and Relationships

### 1. `sites`
- `id (UUID, PK)`
- `name (TEXT, UNIQUE)`
- `address (TEXT)`
- `apartment_limit (INT, DEFAULT 10)` — Freemium unit limit
- `initial_balance (NUMERIC(12,2), DEFAULT 0)` — Opening treasury balance
- `is_active (BOOLEAN, DEFAULT TRUE)`

### 2. `users` & `site_admins`
- `id (UUID, PK)`
- `site_id (UUID, FK -> sites, NULLable)` — Null for Owner; default/first site for Admin; home site for Resident
- `role (TEXT)` — `owner`, `admin`, `resident`
- `full_name (TEXT)`
- `phone (TEXT, UNIQUE)` — Mandatory unique login identifier
- `email (TEXT)` — Optional
- `password_hash (TEXT)` — bcrypt hash
- `must_change_password (BOOLEAN, DEFAULT FALSE)`
- `site_admins (site_id UUID, user_id UUID, created_at TIMESTAMPTZ, PK(site_id, user_id))` — Many-to-many assignment allowing one manager to operate multiple sites

### 3. `apartments`
- `id (UUID, PK)`
- `site_id (UUID, FK -> sites)`
- `block_id (UUID, FK -> blocks, NULLable)`
- `apartment_number (TEXT)`
- `owner_user_id (UUID, FK -> users, NULLable)` — Property owner
- `tenant_user_id (UUID, FK -> users, NULLable)` — Active tenant
- `is_due_exempt (BOOLEAN, DEFAULT FALSE)` — Monthly due exemption
- `is_active (BOOLEAN, DEFAULT TRUE)` — Soft-delete flag

### 4. `due_rates`
- `id (UUID, PK)`
- `site_id (UUID, FK -> sites)`
- `amount (NUMERIC(10,2))`
- `valid_from (DATE)` — Effective start date

### 5. `debts`
- `id (UUID, PK)`
- `site_id (UUID, FK -> sites)`
- `apartment_id (UUID, FK -> apartments)`
- `debtor_user_id (UUID, FK -> users)` — Assigned debtor (tenant or owner)
- `amount (NUMERIC(10,2))`
- `type (TEXT)` — `due`, `fixture`, `utility`, `other`
- `status (TEXT)` — `unpaid`, `partial`, `paid`
- `due_month (DATE)`
- `description (TEXT)`

### 6. `payments`
- `id (UUID, PK)`
- `site_id (UUID, FK -> sites)`
- `debt_id (UUID, FK -> debts)`
- `apartment_id (UUID, FK -> apartments)`
- `debtor_user_id (UUID, FK -> users)`
- `amount (NUMERIC(10,2))`
- `payment_method (TEXT)` — `cash`, `bank_transfer`, `other`
- `paid_at (TIMESTAMPTZ)`
- `notes (TEXT)` — Includes automatic underpayment (`[Eksik Ödeme...]`) and overpayment (`[Fazla Ödeme...]`) notes

### 7. `expenses` & `expense_invoices`
- `expenses`: Amount, expense date, category (`category_id`), description, receipt number.
- `expense_invoices`:
  - `id (UUID, PK)`
  - `expense_id (UUID, UNIQUE, FK -> expenses ON DELETE CASCADE)`
  - `file_name (TEXT)`, `file_type (TEXT)`, `file_size (INT)`
  - `file_data (BYTEA)` — Binary payload capped at 2 MB

### 8. `consumption_periods` & `meter_readings`
- `consumption_periods`: Period (`YYYY-MM`), main meter start/end readings, total consumption, bill amount, unit rate, common area share.
- `meter_readings`: Per-apartment start/end readings, consumption, billed charge, linked debt record (`debt_id`).

---

## 4. Analytical Views

### `debt_summary`
Computes the current settled balance for each debt record:
- `paid_amount = COALESCE(SUM(payments.amount), 0)`
- `remaining = GREATEST(0, debts.amount - paid_amount)`

### `monthly_cashflow`
Aggregates monthly total payments, total expenses, and net cash flow for the transparent treasury summary.

---

## 5. SQLC Workflow

SQL queries are authored in `backend/internal/repository/queries/*.sql`:

```bash
cd backend
sqlc generate
```

- Generated type-safe Go code is written to `backend/internal/repository/db/`.
- Never edit generated files manually; update the `.sql` query files and rerun `sqlc generate`.
