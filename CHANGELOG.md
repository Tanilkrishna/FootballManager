# Changelog

## Version 1.0.0 — Phase 8: Club Infrastructure, Financial Management & Final Release Readiness (2026-11-29)
- **Advanced Finances:** Extended `FinancialEngine` with `OrganizationFinanceEngine` for season tickets (separated from individual matchday gate tickets), monthly sponsorship/broadcasting, facility maintenance, weekly staff payroll, debt servicing, 30/90-day cash-flow forecasting, and simulation financial sustainability policies.
- **Backroom Staff:** Added `StaffEngine` (coaching, fitness, medical, youth, performance analysis) reusing `Scout` / `ScoutingEngine`, with capacity limits, contract renewals, severance, and bounded gameplay effects.
- **Youth Academy:** Added `YouthAcademyEngine` with deterministic annual intakes, qualifying training history for home-grown eligibility, age-out handling, and identity-preserving first-team promotion.
- **Training & Development:** Added `TrainingEngine` with fixture-aware weekly schedules, individual focus plans, and direct integration with `PlayerProgressionEngine.applyTrainingXp`.
- **Facilities, Stadium & Board Governance:** Added `InfrastructureEngine` with effective stadium capacity (`base + expansions - construction penalties`), facility upgrade projects, board investment requests, and autonomous AI club operations.
- **Abandoned Knockout Resolution:** Added `KnockoutResolutionEngine` to resolve `ABANDONED` knockout fixtures via independent replay or documented simulated administrative policy without overwriting abandoned match history.
- **Web & UI:** Added `FinancesService`, `StaffService`, `TrainingService`, `AcademyService`, `InfrastructureService`, 11 API routes, 5 responsive pages, and a grouped `Club` navigation menu.
- **Release Readiness:** Verified 3-season simulation, 219-save legacy compatibility, i5-1135G7 / 8 GB RAM performance & memory targets, desktop/mobile production browser E2E, and full workspace regression.
