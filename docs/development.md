# Local Development Guide

This guide walks through setting up the project locally in about 5 minutes, along with demo accounts and test commands.

---

## 1. Prerequisites

- **Go:** 1.22 or newer
- **Node.js:** 20 or newer (npm 10+)
- **Docker & Docker Compose:** For running PostgreSQL locally
- *(Optional)* `sqlc` (`go install github.com/sqlc-dev/sqlc/cmd/sqlc@latest`)
- *(Optional)* `goose` (`go install github.com/pressly/goose/v3/cmd/goose@latest`)

---

## 2. Step-by-Step Setup

### Step 1: Prepare Environment Variables
Copy `.env.example` to `.env` at the repository root:
```bash
cp .env.example .env
```

### Step 2: Start PostgreSQL
Start only the PostgreSQL container in the background:
```bash
docker compose up -d postgres
```
The database listens on `localhost:5432` with `site_user` / `site_pass` / `site_yonetim`.

### Step 3: Seed Demo Data
The backend runs Goose migrations automatically on startup. To load the demo site and sample billing history:
```bash
cd backend
go run ./cmd/seed
```
This seeds the 10-unit "Çınar Park Sitesi" demo site, manager and resident accounts, historical dues, and a sample electricity distribution period.

### Step 4: Run the Backend API
```bash
cd backend
go run ./cmd/server
```
The API listens at `http://localhost:8080/api/v1`.

### Step 5: Run the Frontend App
In a new terminal window:
```bash
cd frontend
npm install
npm run dev
```
The frontend SPA opens at `http://localhost:5173`.

---

## 3. Demo Login Accounts

You can use the one-click demo buttons on the login screen or sign in manually with:

| Role | User | Phone Number | Password |
|---|---|---|---|
| **System Owner** | Hakan Tatlı | `0500 000 00 00` | `AdminPassword123!` |
| **Site Manager (Admin)** | Çınar Park Yöneticisi | `0555 123 45 67` | `Demo1234!` |
| **Resident (Tenant)** | Can Arslan (Block A, Unit 2) | `0542 301 00 01` | `Demo1234!` |

---

## 4. Testing and Quality Commands

Run these checks to verify changes before committing:

### Backend Checks
```bash
cd backend
# Run all unit and service tests with the race detector
go test -v -race ./...

# Run static analysis
go vet ./...
```

### Frontend Checks and Build
```bash
cd frontend

# Unit tests (vitest)
npm test -- --run

# Linter (oxlint)
npx oxlint

# TypeScript type-check and production build
npm run build
```
