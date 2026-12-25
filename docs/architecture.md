# System Architecture

This document explains the overall architecture, monorepo layout, layered data flow, and security model of the Site Management Application (BinaPortal).

---

## 1. Overview and Tech Stack

The application is structured as a monorepo with two main modules:

- **Backend:** Go 1.22+ RESTful API service with minimal external dependencies (`backend/`).
  - Routing: `chi/v5`
  - Database Driver: `pgx/v5` and `pgxpool`
  - Type-Safe Queries: `sqlc`
  - Migrations: `goose/v3`
  - Scheduled Jobs: `robfig/cron/v3`
  - Structured Logging: Go standard library `slog`
- **Frontend:** React 19 and TypeScript Single Page Application (`frontend/`).
  - Build Tool: `Vite`
  - Routing: `react-router-dom` (v7)
  - Server State & Caching: `@tanstack/react-query`
  - Client State: `zustand`
  - Styling: `Tailwind CSS`
  - Icons: `lucide-react`
- **Infrastructure & Deployment:**
  - Containerization: Docker & Docker Compose
  - Reverse Proxy & SSL: Traefik (with Let's Encrypt)
  - Database: PostgreSQL 16 (Alpine)
  - Automated Backups: `docker/backup` service (daily `pg_dump` + OCI Object Storage)

---

## 2. Monorepo Structure

```
site-yonetim/
├── backend/
│   ├── cmd/
│   │   ├── server/       # HTTP API entrypoint (main.go)
│   │   └── seed/         # Demo and initial data seeder
│   ├── internal/
│   │   ├── config/       # Environment variables and configuration
│   │   ├── domain/       # Pure data models, DTOs, and error types
│   │   ├── handler/      # HTTP transport layer (REST endpoints)
│   │   ├── middleware/   # Auth, RBAC, site isolation, logging, rate limiting
│   │   ├── repository/   # Database queries and sqlc adapters
│   │   ├── scheduler/    # Automated monthly dues cron scheduler
│   │   └── service/      # Core business logic and domain validations
│   └── migrations/       # Goose SQL migration files
├── frontend/
│   ├── src/
│   │   ├── api/          # Backend REST API clients (axios)
│   │   ├── components/   # Reusable UI components and modals
│   │   ├── i18n/         # TR/EN localization store and dictionaries
│   │   ├── pages/        # Route pages (admin, resident, owner, auth)
│   │   ├── store/        # Zustand global state (auth, toast)
│   │   ├── types/        # TypeScript interfaces and types
│   │   └── utils/        # Phone, date, and formatting helpers
├── docker/
│   └── backup/           # Daily backup, rotation, and OCI upload scripts
├── docs/                 # Project technical documentation
├── docker-compose.yml    # Development Compose configuration
└── docker-compose.prod.yml # Production Compose configuration
```

---

## 3. Backend Layered Architecture

The backend follows a strict one-way dependency hierarchy:

```
[ HTTP Requests ]
       │
       ▼
[ Transport / Handler Layer ]    (internal/handler)
  - HTTP request parsing, JSON decoding, multipart form handling
  - Early validation and guard clauses
       │
       ▼
[ Service Layer ]                (internal/service)
  - Pure business logic, domain rules, financial calculations
  - Database transaction coordination
       │
       ▼
[ Data Access Layer ]            (internal/repository)
  - SQLC generated queries, pgxpool management
  - Conversion between database types (pgtype) and domain models
       │
       ▼
[ PostgreSQL Database ]
```

### Layer Boundary Rules

1. **Handlers Never Touch the Database Directly:** Handlers call only service interfaces (`service.ApartmentService`, `service.ExpenseService`, etc.).
2. **Services Are HTTP-Agnostic:** Services do not import `net/http`, `chi.Router`, or HTTP status codes; they work strictly with Go types and `internal/domain` models.
3. **Domain Layer Has Zero Internal Dependencies:** `internal/domain` depends on no other internal packages and contains only pure structs and interfaces.

---

## 4. Authentication & Multi-Tenant Isolation

### JWT Architecture

- **Access Token:** Valid for 15 minutes. Claims include `user_id`, `phone`, `role`, and `site_id`.
- **Refresh Token:** Valid for 7 days. Stored hashed with SHA-256 in the `refresh_tokens` table and revoked on logout or rotation.
- **Password Security:** Passwords are never stored in plaintext; all passwords are hashed with `bcrypt`.

### Multi-Tenant Isolation

The system defines three primary roles:

1. **Owner:** Top-level system role. Can access all sites, create sites, and assign site managers.
2. **Site Manager (Admin):** Manages apartments, residents, debts, meters, expenses, and announcements only for assigned sites (`site_id` / `site_admins`).
3. **Resident (Property Owner / Tenant):** Views debts and payments for their own unit, plus the site's transparent treasury summary and announcements.

Isolation is enforced by a two-stage middleware chain:

- **`AuthMiddleware`:** Validates `Authorization: Bearer <token>` (or `?token=<token>` query param for document previews) and attaches claims to the request context.
- **`SiteIsolationMiddleware`:** When calling `/sites/{siteID}/*`, verifies that non-`owner` users are authorized for the requested `siteID`. Unauthorized attempts are rejected early with `403 Forbidden`.

---

## 5. Frontend State and Network Architecture

- **API Client (`api/client.ts`):** Configures a shared Axios instance that attaches `Authorization: Bearer <access_token>` to outgoing requests.
- **Silent Token Refresh:** On `401 Unauthorized`, the response interceptor queues concurrent failed requests (`failedQueue`), refreshes the token via `/auth/refresh`, and replays all queued requests with the new token. If refresh fails, the session is cleared and the user is redirected to `/login`.
- **Data Synchronization (`@tanstack/react-query`):** Lists and details (apartments, debts, meters, expenses) live in React Query's cache. Mutations invalidate the corresponding query keys so the UI updates immediately.
