# S9_FINAL_KNOWN_LIMITATIONS

1. **Sequential `diagnose:test` Duration on 8 GB Windows Hosts:** Running all 37 `apps/web/test/*.test.ts` files sequentially in a single `diagnose:test` invocation takes ~35–45 minutes on 8 GB RAM (`gameplay-gaps-closure.test.ts` timed out at `420 s` under full-suite contention in `diag-2026-12-06T14-32-35-595Z`, and passed `6/6` in `75.35 s` when run immediately afterward in isolation). Individual S9.5–S9.10 suites were executed and verified directly after each stage.
2. **Python Pipeline Safety Guard:** `test_datapack_import_export` remains deselected by design in safe diagnostic runs because it writes to `SQLITE_DB_PATH`.
3. **Production Readiness Scope:** Stage 9 delivers a complete single-player desktop/mobile gameplay loop; multiplayer, authentication, and 2D/3D match rendering are intentionally deferred to post-S9.
