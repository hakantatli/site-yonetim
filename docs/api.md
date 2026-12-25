# REST API Contract and Routes

This document describes the HTTP REST API contract, authorization model, and endpoint catalog for the Site Management Application.

---

## 1. Conventions

- **Base URL:** `/api/v1`
- **Content-Type:** `application/json` for standard requests; `multipart/form-data` for expense and meter requests that include uploaded files.
- **Authentication:**
  - Header: `Authorization: Bearer <access_token>`
  - File download / new-tab preview (PDF/JPEG/PNG/WEBP): query parameter `?token=<access_token>`
- **Standard Error Format:**
  ```json
  {
    "error": "Descriptive error message"
  }
  ```
- **HTTP Status Codes:**
  - `200 OK` / `201 Created`: Request succeeded.
  - `400 Bad Request`: Missing/invalid parameters or validation failure.
  - `401 Unauthorized`: Token missing, invalid, or expired.
  - `403 Forbidden`: Insufficient role permissions or cross-site access attempt.
  - `404 Not Found`: Requested record does not exist.
  - `500 Internal Server Error`: Unexpected server error.

---

## 2. Authentication Routes (`/api/v1/auth`)

| Method | Route | Access | Description |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Self-service registration for a new Site Manager (`admin`) and their first site (`apartment_limit = 10`). |
| `POST` | `/auth/login` | Public | Authenticates with phone (or email) and password. Returns access and refresh tokens. |
| `POST` | `/auth/refresh` | Public | Issues a new access token using a valid refresh token. |
| `POST` | `/auth/logout` | Public | Revokes the refresh token and ends the session. |
| `POST` | `/auth/change-password` | Protected | Allows the authenticated user to change their own password. |

---

## 3. Owner Routes (`/api/v1/owner`)

Accessible only to users with the `owner` role:

| Method | Route | Description |
|---|---|---|
| `GET` | `/owner/sites` | Lists all sites, apartment counts, and limit statuses. |
| `POST` | `/owner/sites` | Creates a new site (default limit: 10 apartments). |
| `GET` | `/owner/sites/{id}` | Returns details for the selected site. |
| `PATCH` | `/owner/sites/{id}` | Updates site name, address, or apartment limit. |
| `POST` | `/owner/sites/{id}/admin` | Assigns/adds a Site Manager to the selected site. |

---

## 4. Admin Routes (`/api/v1/admin` or `/api/v1/sites/{siteID}/admin`)

Accessible to users with the `admin` or `owner` role:

### Multi-Site Management
- `GET /admin/sites`: Lists all sites assigned to the manager via `site_admins` (returns all sites for `owner`).
- `POST /admin/sites`: Creates a new site linked to the manager's account (default free limit `apartment_limit = 10` and default expense categories).

### Apartments and Residents
- `GET /admin/apartments`: Lists active apartments and their residents.
- `POST /admin/apartments`: Creates a new apartment (enforces the 10-apartment limit).
- `GET /admin/apartments/{id}`: Returns apartment details and resident history.
- `PATCH /admin/apartments/{id}`: Updates apartment fields (`is_due_exempt`, door number, etc.).
- `DELETE /admin/apartments/{id}`: Soft-deletes the apartment (`is_active = false`).
- `POST /admin/apartments/{id}/tenant`: Assigns a new tenant with prior-debt handling (`leave`, `transfer`, `delete`).
- `DELETE /admin/apartments/{id}/tenant`: Removes the active tenant.
- `GET /admin/apartments/blocks`: Lists block names defined in the site.

### Dues and Debts
- `GET /admin/dues/rates`: Lists the current due rate and historical changes.
- `POST /admin/dues/rates`: Sets a new due rate with effective date selection.
- `POST /admin/dues/trigger-accrual`: Manually triggers monthly dues accrual for the current month.
- `GET /admin/debts`: Lists site debts (filters: apartment, resident, status, type).
- `POST /admin/debts/manual`: Creates a manual debt record for a single apartment.
- `POST /admin/debts/bulk`: Creates bulk debts across all active apartments (fixture or maintenance).

### Payments
- `GET /admin/payments`: Lists recorded payments for the site.
- `POST /admin/payments`: Records a manual payment (partial/overpayment notes handled automatically).
- `GET /admin/payments/stats`: Returns payment totals.
- `DELETE /admin/payments/{id}`: Cancels/deletes a payment record.

### Expenses and Invoices
- `GET /admin/expense-categories`: Lists expense categories.
- `POST /admin/expense-categories`: Creates a new expense category.
- `PATCH /admin/expense-categories/{id}`: Updates a category name.
- `DELETE /admin/expense-categories/{id}`: Deletes a category (deactivates if linked expenses exist).
- `GET /admin/expenses`: Lists expenses with filters (`category_id`, date range).
- `POST /admin/expenses`: Creates a new expense (`multipart/form-data` with optional PDF/image invoice upload).
- `GET /admin/expenses/{id}/invoice`: Streams the expense invoice document inline.
- `DELETE /admin/expenses/{id}`: Deletes an expense and its attached invoice.

### Meter Reading & Consumption Distribution
- `GET /admin/meters/types`: Lists meter types (Water, Electricity, Natural Gas).
- `POST /admin/meters/types`: Defines a new meter type.
- `GET /admin/meters/periods`: Lists past utility billing distribution periods.
- `POST /admin/meters/periods`: Creates a new period, records main/apartment readings, and distributes debts automatically.
- `GET /admin/meters/periods/{id}`: Returns period details (apartment readings, charges, previous debts).
- `DELETE /admin/meters/periods/{id}`: Deletes a billing period and its generated debt records.

### Transparent Treasury & Announcements
- `GET /admin/treasury`: Returns total income, total expenses, opening balance, and net cash balance.
- `PATCH /admin/treasury/initial-balance`: Updates the site's opening balance.
- `GET /admin/announcements`: Lists site announcements.
- `POST /admin/announcements`: Publishes a new announcement.
- `PATCH /admin/announcements/{id}`: Updates an announcement.
- `DELETE /admin/announcements/{id}`: Deletes an announcement.

---

## 5. Resident Routes (`/api/v1/resident`)

Accessible to `resident`, `admin`, and `owner` roles:

| Method | Route | Description |
|---|---|---|
| `GET` | `/resident/dashboard` | Returns balance, recent debts, and payment summary for the resident's apartment. |
| `GET` | `/resident/debts` | Lists debts belonging to the resident's apartment. |
| `GET` | `/resident/payments` | Lists past payments made by the resident. |
| `GET` | `/resident/treasury` | Returns the site's transparent income, expense, and net balance summary. |
| `GET` | `/resident/announcements` | Lists active announcements for the site. |
| `GET` | `/resident/meters/periods` | Lists past utility distribution periods. |
| `GET` | `/resident/meters/periods/{id}` | Shows the resident's own unit consumption, unit rate, and building common area share. |
