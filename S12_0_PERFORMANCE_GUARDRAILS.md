# FBM_GAME — S12.0 Performance Guardrails

## 1. Preserved Stage 11 Backend & Persistence Gates (Non-Negotiable)

From `S11_FINAL_BASELINE.json` (commit `96b1672`, tag `s11-final-closure-stable`, Season 30 Seed `7777`, 119 clubs):

| Metric | Stage 11 Measured | Mandatory Ceiling | Stage 12 Rule |
| --- | ---: | ---: | --- |
| Season 30 Save (ordinary / archive) | `490 ms` / `454 ms` | `<= 5,000 ms` | Do not regress |
| Season 30 Load | `6,607 ms` | `<= 8,000 ms` | Do not regress (limited headroom — `1,393 ms`) |
| Active Snapshot Size | `5.27 MiB` (`5,528,536 B`) | `<= 25 MiB` | Do not regress |
| Encoded Archive Size | `229.87 MiB` (`241,035,537 B`) | `<= 250 MiB` | Do not regress (limited headroom — `20.13 MiB`) |
| Archive Transaction Timeout | Pass | `<= 30 s` | Do not regress |
| Hard Invariant Violations | `0` | `0` | Zero tolerance |
| Fallback Matches / Synthetic Players | `0` | `0` | Zero tolerance |
| Persistence Parity | `true` | `true` | Zero tolerance |
| Protected Core DB Integrity | `ok` (`0` FK violations, `219` saves) | Unchanged SHA-256 | Zero tolerance |

**Small-world reference (`createBenchmarkWorld(1337)`, 20 clubs / 500 players)**:
- 30 daily ticks: `1,827.84 ms` (`852.56 ms` isolated)
- Season rollover: `6,099.07 ms` (`3,685.94 ms` isolated; target `<= 6,500 ms`)
- Serialization: `106.41 ms` (target `<= 150 ms`)
- Deserialization: `155.90 ms` (target `<= 200 ms`)

---

## 2. Carried-Forward Non-Blocking Observations (Stage 11 → Backlog)

1. **Physical SQLite growth**: `894.98 MiB` at Season 30 (`229.87 MiB` encoded archives + `665.11 MiB` remaining records/overhead). Do not optimize in Stage 12 unless attribution shows actual need.
2. **Intermediate checkpoint latency spikes**: Season 12 save `15.45 s` / load `27.79 s`, Season 22 load `14.34 s`. Track **median / P95 / worst-case** in future benchmarks instead of single checkpoints.
3. **Final-candidate multi-seed coverage**: Seeds `4242` and `1337` (10 seasons) were run on prior candidate `111742d`, while final `96b1672` completed Seed `7777` (30 seasons). Re-verify multi-seed on the final Stage 12 release candidate if claiming full multi-seed certification.
4. **Memory usage trend**: Peak RSS `984.21 MiB`, Peak Heap `401.27 MiB` on 8 GB desktop. Acceptable for desktop single-player; hosted multi-tenant concurrency and mobile runtime limits remain separate future work.
5. **Uninterrupted full regression run**: Captured fresh in [S12_0_ENTRY_VERIFICATION.md](file:///c:/Projects/FBM_GAME/S12_0_ENTRY_VERIFICATION.md) via `diagnose:baseline`.

---

## 3. Frontend-Specific Guardrails for Stage 12 (New)

1. **Zero full-page spinner flashes on local mutations**: After saving training/tactics/inbox/staff/academy/infrastructure actions, patch local state or revalidate silently in the background (`isRefreshing`), never replace the mounted page with a blank spinner.
2. **Paginated Career Saves list (`/`)**: With 219 existing saves in `data/fbm_core.db`, paginate/search saves client- or server-side so initial render stays fast and scannable.
3. **Unified Career Shell Fetch (`layout.tsx`)**: Hydrate `club`/`manager`/`calendar`/`unreadInboxCount` once per career session rather than refetching `/dashboard` redundantly on every page mount via `Navbar`.
4. **No heavy charting/UI bloat**: Keep bundle dependencies minimal (reuse Tailwind + `lucide-react` + lightweight SVG for attribute bars/sparklines rather than adding large charting frameworks unless justified).
5. **No unpaginated archive queries**: Any new History/Records UI calling `GET .../archives?type=fixtures|players` must enforce server pagination (`limit <= 50`).
6. **Target UX Responsiveness** (measured during Stage 12 final acceptance):
   - Route navigation shell visible: `< 300 ms` warm local server
   - Local UI filter/sort/tab switch: `< 100 ms` perceived response
   - Zero console errors, zero unhandled promise rejections, zero failed HTTP requests during standard player journey
