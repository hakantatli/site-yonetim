# Operations, Deployment, and Disaster Recovery Runbook

This document covers production deployment, Docker Compose topology, Traefik HTTPS routing, CI/CD execution, and database backup/restore procedures.

---

## 1. Container Architecture

The application uses two Docker Compose overlays:

- **Development (`docker-compose.yml`):**
  - `postgres`: PostgreSQL 16 exposed on local port `5432`.
  - `backend`: Hot-reloading Go container powered by `air`.
  - `frontend`: Vite dev server with HMR.
  - `pgadmin`: Local database administration UI (`localhost:5050`).
- **Production (`docker-compose.prod.yml`):**
  - `postgres`: PostgreSQL 16 bound strictly to the internal network.
  - `backend`: Minimal Alpine image running a static `CGO_ENABLED=0` Go binary.
  - `frontend`: Nginx Alpine serving the compiled static SPA bundle.
  - `backup`: Alpine `postgresql16-client` container running scheduled cron backups.
  - `traefik_webgateway`: Reverse proxy terminating public 80/443 HTTPS traffic.

---

## 2. Zero-Downtime Deployment

Never run `docker compose down` during production deployments, as it causes avoidable downtime.

### Deployment Sequence
1. Build updated images in the background while existing containers continue serving traffic:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml build
   ```
2. Recreate changed containers in place:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --remove-orphans
   ```

---

## 3. GitHub Actions CI/CD Pipeline

Deployments run on a `self-hosted` runner:

### In-Place Git Synchronization
Using `actions/checkout@v4` on the self-hosted runner attempts to delete `root`-owned backup files (`backup/*.sql.gz`) as the `ubuntu` user, triggering `EACCES: permission denied, unlink`. Instead, the pipeline uses an in-place reset pattern:

```bash
if [ ! -d .git ]; then
  git init
  git remote add origin "https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
else
  git remote set-url origin "https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}.git"
fi
git fetch --depth=1 origin main
git reset --hard origin/main
```

### Quality Gates
Code is deployed only after passing all three stages:
1. **Frontend Tests & Build:** `oxlint`, `vitest`, and `vite build`.
2. **Backend Tests:** `go vet` and `go test -race`.
3. **Deploy to Server:** In-place git sync, pre-deployment database backup, and Docker Compose rollout.

---

## 4. Database Backup and Recovery Runbook

### Automated Cron Backups
- The `docker/backup` service runs every night at `01:00` (`TZ=Europe/Istanbul`).
- It executes `pg_dump` with `--clean --if-exists --no-owner --no-privileges`, compresses output as `.sql.gz`, and writes to `./backup`.
- **Retention:** Keeps the 15 most recent local backups (`MAX_BACKUPS=15`); older archives are pruned automatically.
- **Off-Site Upload (Oracle Cloud OCI):** When `OCI_BACKUP_PAR_URL` is configured, each backup is also uploaded to Oracle Cloud Object Storage Standard Bucket.

### Manual Backup
Take an immediate backup before risky maintenance:
```bash
docker compose -f docker-compose.prod.yml exec backup /backup.sh
```

### Pre-Deployment Backup
Always snapshot the database before rolling out a new release or migration:
```bash
docker compose -f docker-compose.prod.yml exec backup /backup.sh
```

### One-Command Restore
Restore from any `.sql.gz` archive:
```bash
docker compose -f docker-compose.prod.yml exec backup /restore.sh /backup/YYYYMMDDHHMM.binaportal.sql.gz
```
The script closes active connections, clears the database, and restores the selected archive.

---

## 5. Monitoring and Operational Rules

- Prefer inspecting deployment status and logs through the **GitHub CLI (`gh`)** rather than SSHing directly into the production host:
  ```bash
  gh run list --limit 5
  gh run watch <run-id>
  gh run view <run-id> --log-failed
  ```
- **Strict Rule:** Changes may be committed locally, but never run `git push` without explicit user approval.
