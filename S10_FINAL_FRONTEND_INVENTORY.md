# S10 — Final Frontend Inventory

| Surface | File Path | Stage 10 Enhancements |
|---|---|---|
| Player Profile Modal | `apps/web/src/components/squad/PlayerProfileModal.tsx` | Personality Profile summary (classification, leadership, professional attitude, known/unknown traits, tendencies, observations); Morale & Happiness breakdown (5 dimensions, active concerns, recent reasons); Playing Time & Promises; Manager Relationship & Interactions panel (Trust/Respect/Confidence, contextual buttons, cooldowns, confirmation, conversation log) |
| Squad Management | `apps/web/src/app/career/[saveId]/squad/page.tsx` | New `Dynamics` tab displaying Team Atmosphere, Squad Cohesion, Managerial Support, Leadership Stability, Squad Concerns, 6-tier Hierarchy, Social Groups, and Recent Events |
| New Career Wizard | `apps/web/src/app/career/new/page.tsx` & `apps/web/src/components/manager/ManagerForm.tsx` | Difficulty Mode selector (`Beginner`, `Standard`, `Professional`, `Expert`) with descriptions |
| Board Room | `apps/web/src/app/career/[saveId]/board/page.tsx` | Supporter Confidence progress bar and recent supporter sentiment reasons alongside Board Confidence |
| Manager Profile | `apps/web/src/app/career/[saveId]/profile/page.tsx` | Reputation Breakdown (`clubStanding`, `domesticReputation`, `continentalReputation`) and Hall of Fame & Career Totals card |
| Job Centre | `apps/web/src/app/career/[saveId]/jobs/page.tsx` | Suitability match percentage and club interest reasons badges on vacancies |
