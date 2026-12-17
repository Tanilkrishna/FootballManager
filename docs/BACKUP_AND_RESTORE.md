# FBM_GAME Version 1.0 — Backup & Restore Guide

## 1. Protected Core Database
- `data/fbm_core.db` is the frozen baseline dataset (`219` saves, `1,349,169,152` bytes, SHA-256 `23117384FD8F688D12A3E5B4EC25CDF7C9F7E2144DF30AA6E4AB6BDEDCBEE73B`).
- Never run tests or ad-hoc writes directly against `data/fbm_core.db`.

## 2. Backing Up Runtime Careers
1. Stop the running `@fbm/web` server cleanly so no SQLite write transactions are in flight.
2. Copy your writable runtime database (e.g., `data/fbm_runtime.db`) to a timestamped backup location:
   ```powershell
   Copy-Item data\fbm_runtime.db "backups\fbm_runtime_$(Get-Date -Format 'yyyyMMdd_HHmmss').db"
   ```
3. Verify SQLite integrity on the backup:
   ```powershell
   node -e "const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync('backups/your_backup.db', { readOnly: true }); console.log(db.prepare('PRAGMA integrity_check').all());"
   ```

## 3. Restoring from Backup
1. Stop the `@fbm/web` server.
2. Replace `data/fbm_runtime.db` with your verified backup file and restart the server.
