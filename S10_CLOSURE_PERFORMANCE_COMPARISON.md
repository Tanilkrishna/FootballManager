# S10 Closure — Performance & Memory Comparison (Stage 9 vs Stage 10)

Both runs executed on identical hardware using the same 20-club / 500-player / 380-match workload (`createBenchmarkWorld(1337)`: 30 daily ticks via `advanceDay({ simulateHumanMatches: true })`, 1 full season rollover via `advanceSeason()`, and full JSON `serializeWorld()` + `InMemoryStorageAdapter` `loadWorld()`).

| Metric | Stage 9 (`s9-gameplay-stable`, `7c979bc`) | Stage 10 (`stage-10` closure) | Delta | Assessment |
|---|---|---|---|---|
| 30 Daily Ticks (`daily30Ms`) | `1,606.36 ms` | `1,626.20 ms` | `+19.84 ms` (`+1.2%`) | Negligible overhead |
| Season Rollover (`seasonRolloverMs`) | `6,495.10 ms` | `9,451.31 ms` | `+2,956.21 ms` (`+45.5%`) | Expected from personality/morale/promises/reputation/board/achievement ticks |
| World Serialization (`serializeMs`) | `80.92 ms` | `361.26 ms` | `+280.34 ms` | Well within `< 2,000 ms` budget |
| World Deserialization (`loadMs`) | `160.83 ms` | `392.33 ms` | `+231.50 ms` | Well within `< 2,000 ms` budget |
| Save Payload Size (`saveSizeKb`) | `6,929.9 KB` | `8,443.6 KB` | `+1,513.7 KB` (`+21.8%`) | Proportional to persisted S10 personality/dynamics/morale/legacy state |
| Node Heap Used (`heapMb`) | `65.8 MB` | `63.0 MB` | `-2.8 MB` | No memory bloat |
