# ADR 0001: Storing Invoice and Receipt Documents in PostgreSQL (BYTEA)

- **Date:** 2026-10-25
- **Status:** Accepted

---

## 1. Context

The site management application requires managers to attach PDF or JPEG supporting documents to expense records (electricity bills, elevator maintenance receipts, cleaning invoices, etc.). The maximum file size is set to 2 MB.

Three architectural options were evaluated for storing these documents:
1. **Local File System (Local Volume):** Write files to a directory on the server disk.
2. **Direct Cloud Object Storage (S3 / OCI Object Storage):** Upload files directly from the application to an external object storage service.
3. **In-Database Binary Storage (PostgreSQL BYTEA):** Store documents atomically in the `expense_invoices` table.

---

## 2. Decision

Invoice and receipt documents are stored directly in PostgreSQL inside the `expense_invoices` table using the `BYTEA` data type:

- File size is strictly capped at **2 MB** (`CHECK (file_size > 0 AND file_size <= 2097152)`).
- Expense list queries (`ListExpensesBySite`) never fetch the `BYTEA` column; they only return metadata (`invoice_id`, `invoice_file_name`, `invoice_file_size`, `invoice_file_type`).
- Binary data is only fetched and streamed inline over HTTP when a user explicitly opens the document (`GET /admin/expenses/{id}/invoice`).

---

## 3. Consequences

### Advantages
- **Zero Extra Operational Overhead:** The existing `docker/backup` service (daily `pg_dump` + Oracle Cloud OCI Object Storage upload) automatically backs up invoices without requiring separate S3 sync jobs or filesystem backup scripts.
- **Disaster Recovery Guarantee:** Restoring a single `.sql.gz` backup restores all records and documents together. Lost files or orphaned files between disk and database cannot happen.
- **Atomic Integrity:** Deleting an expense record (`ON DELETE CASCADE`) immediately removes the linked invoice inside the same database transaction.

### Trade-offs
- Not suitable for very large files above 2 MB (though apartment management invoices and receipts are typically 100-500 KB).
- Database dump size grows over time (mitigated significantly by gzip compression).
