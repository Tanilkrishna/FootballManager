# FBM_GAME — S9.3 Playable Career Walkthrough

**Date:** 2026-12-06  
**Environment:** Isolated SQLite DB (`data/fbm_test_s9_3_e2e.db`), Next.js production server (`http://127.0.0.1:3097`), Headless Microsoft Edge  
**Career:** `Alex Mercer` | `Paris FC` (`10004`, Ligue 1) | Save ID `career_1796541865509_zv54tc`

---

## Walkthrough Execution

1. **Create Career & Advance to Match 1 (`fix_FR1_r1_m3`, Home):** Prepared valid starting XI and 7 substitutes.
2. **Interactive Match (`1440×900`):** Started interactive session, advanced 20 minutes, executed live substitution, completed match (`1-0`).
3. **Full-Time Consequences UI & API:** `Post-Match Consequences` card rendered `Attendance: 33,858`, `Gate Receipts: +€498,647`, `Morale Updates: 66 Players`, and expanded `View Details` table.
4. **Mobile Layout (`390×844`):** Verified full-time view & consequences render with `noHorizontalOverflow=true`.
5. **Finances & Calendar Advance:** `/finances` recorded `1` `MATCHDAY_INCOME` transaction (`gate_fix_FR1_r1_m3`, `€498,647`); advancing calendar day preserved `gateTxCount=1` (zero duplicates).
6. **Instant Simulation Parity (Match 2 `fix_FR1_r2_m4`):** Simulated instantly, verified `Post-Match Consequences` (`moralePlayers=96`, `gateProcessed=true`).
