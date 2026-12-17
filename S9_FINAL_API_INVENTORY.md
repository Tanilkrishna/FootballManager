# S9_FINAL_API_INVENTORY

All routes under `apps/web/src/app/api/`:
- `GET/POST /api/careers`, `GET/DELETE /api/careers/[saveId]`, `POST /api/careers/[saveId]/advance-day`
- `GET /api/careers/[saveId]/dashboard`
- `GET /api/careers/[saveId]/inbox`, `POST /api/careers/[saveId]/inbox/[messageId]/read`, `POST /api/careers/[saveId]/inbox/[messageId]/action`
- `GET /api/careers/[saveId]/squad`, `GET /api/careers/[saveId]/players/[playerId]`, `GET /api/careers/[saveId]/players/[playerId]/contract`, `POST /api/careers/[saveId]/players/[playerId]/contract/renew`
- `GET/PUT /api/careers/[saveId]/registration`
- `GET/PUT /api/careers/[saveId]/tactics`, `PUT /api/careers/[saveId]/lineup`
- `GET /api/careers/[saveId]/scouting`, `POST /api/careers/[saveId]/scouting/assign`, `GET/POST /api/careers/[saveId]/scouting/shortlist`
- `GET /api/careers/[saveId]/transfers`, `POST /api/careers/[saveId]/transfers/offers`, `POST /api/careers/[saveId]/transfers/offers/[offerId]/respond`, `POST /api/careers/[saveId]/transfers/contracts`, `POST /api/careers/[saveId]/transfers/finalize`, `POST /api/careers/[saveId]/transfers/loans/[loanId]/recall`
- `GET /api/careers/[saveId]/matchday/next`, `GET /api/careers/[saveId]/matchday/[fixtureId]/availability`, `GET /api/careers/[saveId]/matchday/[fixtureId]/opponent-report`, `GET/PUT /api/careers/[saveId]/matchday/[fixtureId]/preparation`, `POST /api/careers/[saveId]/matchday/[fixtureId]/validate`, `POST /api/careers/[saveId]/matchday/[fixtureId]/ready`
- `GET/POST /api/careers/[saveId]/matches/[fixtureId]/session` (`advance`, `continue`, `skip-halftime`, `tactics`, `substitute`, `complete`), `POST .../simulate`, `GET .../post-match`, `POST .../post-match`
- `GET/POST /api/careers/[saveId]/board`, `.../training`, `.../staff`, `.../infrastructure`, `.../academy`, `.../jobs`, `.../finances`, `.../manager`
