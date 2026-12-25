# ADR 0003: In-Place Git Synchronization on the Self-Hosted Runner

- **Date:** 2026-10-25
- **Status:** Accepted

---

## 1. Context

The GitHub Actions `self-hosted` runner runs on the same host machine as the Docker-based production deployment.

The `backup` Docker container runs nightly cron jobs that write `.sql.gz` files into `./backup/` owned by `root`. When the standard `actions/checkout@v4` action runs, it attempts to clean the working directory (`clean: true`) as the `ubuntu` user. Because `ubuntu` cannot unlink `root`-owned backup files, the pipeline fails with:
```
Error: EACCES: permission denied, unlink '/.../backup/202610110100.binaportal.sql.gz'
```

In addition, a failed `actions/checkout` run sometimes deletes `.git` while leaving files behind, causing subsequent `git clone .` attempts to fail with `destination path already exists and is not an empty directory`.

---

## 2. Decision

1. Removed `actions/checkout@v4` completely from the self-hosted deployment job.
2. Replaced it with an in-place shell step (`Update Code`) that fetches only the git diff without cleaning untracked directories:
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
3. As an extra safeguard, `docker/backup/backup.sh` applies `chmod 666 / 777` permissions to generated backup files and the `./backup` directory.

---

## 3. Consequences

### Advantages
- Eliminates file deletion and permission conflicts (`EACCES`) on the self-hosted runner.
- Keeps CI/CD runs deterministic and reliable on every push.
- Shallow fetch (`--depth=1`) finishes the code sync step in roughly 2 seconds.

### Trade-offs
- Files ignored by `.gitignore` (such as `.env` and `./backup/`) stay in the workspace; stray untracked files are not purged automatically (preserving `.env` in production is intentional).
