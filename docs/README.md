# BinaPortal (Site Management Application) — Documentation Index

This directory contains the architecture, technical reference, operational, and business logic documentation for the Site Management Application (**BinaPortal**). The documentation is organized according to the **Diátaxis Framework** and **ADR (Architecture Decision Records)** standards.

---

## Documentation Map

### 1. Explanation & Architecture
- [architecture.md](architecture.md): Monorepo structure, Go backend layers, React frontend organization, JWT authentication flow, and multi-tenant site isolation.
- [business-logic.md](business-logic.md): Due calculation rules, admin due exemption (`is_due_exempt`), meter reading and consumption distribution formulas, partial/overpayment handling, tenant changes, and transparent treasury opening balance logic.

### 2. Technical Reference
- [database.md](database.md): PostgreSQL 16 schema, core tables, `debt_summary` and `monthly_cashflow` views, Goose migrations, and the SQLC workflow.
- [api.md](api.md): REST API routes (`/auth`, `/owner`, `/admin`, `/resident`), role-based authorization matrix, request/response formats, and error codes.

### 3. How-To & Operations
- [operations.md](operations.md): Docker Compose production architecture, Traefik HTTPS, CI/CD self-hosted runner setup, zero-downtime deployment order, and disaster recovery / backup & restore runbook.

### 4. Tutorial & Getting Started
- [development.md](development.md): Setting up the local development environment in 5 minutes, starting PostgreSQL, seeding demo data, demo login accounts, and test commands.

### 5. Architecture Decision Records (ADRs)
- [adr/0001-invoice-storage-in-db.md](adr/0001-invoice-storage-in-db.md): Decision to store invoice and receipt documents in PostgreSQL (`BYTEA`) instead of local disk.
- [adr/0002-meter-distribution-rounding.md](adr/0002-meter-distribution-rounding.md): Rounding apartment shares in meter consumption distribution to whole integers and absorbing rounding differences into the common area cost.
- [adr/0003-in-place-runner-deployment.md](adr/0003-in-place-runner-deployment.md): Decision to use in-place git synchronization on the self-hosted runner to prevent permission conflicts.
