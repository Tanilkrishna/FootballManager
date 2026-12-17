# Post-S10 Enhancement Backlog

1. **Stage 11 Scope**: Multiplayer / online leagues, authentication, custom club creation, 2D/3D match visualization, and live transfer synchronization.
2. **Ad-Hoc Promise Dialogs**: Allow managers to proactively initiate playing-time or contract promises directly from `PlayerProfileModal`.
3. **ESLint Non-Interactive Configuration**: Configure `eslint` in `apps/web` so `pnpm diagnose:quick` passes `lint` cleanly without interactive prompts.
4. **Rivalry-Weighted Supporter Confidence**: Enhance `BoardEngine.updateSupporterConfidence` with explicit derby/rivalry fixture multipliers once verified rivalry metadata is populated.
5. **AI Squad Rotation & Promise Awareness**: Deepen `AIManager` rotation heuristics to factor AI player promises and `aiRotationQuality` difficulty modifiers.
