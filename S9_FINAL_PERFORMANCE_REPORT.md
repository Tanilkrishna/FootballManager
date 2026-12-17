# S9_FINAL_PERFORMANCE_REPORT

Measured on Windows 11 (Intel i5-1135G7, 8 GB RAM):
- `@fbm/engine` configured suite (`199` tests): `20.60 s`
- `@fbm/engine` tactical + S8 release gate (`9` tests): `2.67 s`
- `apps/web/test/s9-4-squad-management.test.ts` (`5` tests): `34.66 s`
- `apps/web/test/s9-5-inbox.test.ts` (`5` tests): `174.59 s`
- `apps/web/test/s9-6-dashboard-navigation.test.ts` (`4` tests): `60.52 s`
- `apps/web/test/s9-7-tactics-preparation.test.ts` (`4` tests): `73.74 s`
- `apps/web/test/s9-9-club-development.test.ts` (`5` tests): `3.37 s`
- `apps/web/test/s9-10-release-gate.test.ts` (`5` tests, full-season rollover): `65.75 s`
- `apps/web/test/gameplay-gaps-closure.test.ts` (`6` tests isolated): `75.35 s`
