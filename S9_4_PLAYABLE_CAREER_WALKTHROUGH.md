# S9.4 — Playable Career Walkthrough

**Test Runner:** Automated Playwright E2E walkthrough (`scratch/s9_4_browser_e2e.mjs`)  
**Evidence File:** `scratch/s9_4_e2e_results.json`  
**Isolated Database:** `file:C:/Projects/FBM_GAME/data/fbm_test_s9_4_e2e.db`  
**Server URL:** `http://127.0.0.1:3096`  
**Career Save:** `saveId=career_1796543835246_r7c0mp`, `club=Arsenal FC`, `fixId=fix_GB1_r1_m2`  

---

## Step-by-Step Verification (`10/10 PASS`)

| Step | Check | Result | Observed Detail |
| --- | --- | --- | --- |
| 0 | Isolated Test DB | PASS | `file:C:/Projects/FBM_GAME/data/fbm_test_s9_4_e2e.db` |
| 1 | Next.js Server | PASS | `http://127.0.0.1:3096` |
| 2 | Create Career | PASS | `saveId=career_1796543835246_r7c0mp`, `club=Arsenal FC` |
| 3 | Squad Roster & Morale Column | PASS | `hasMoraleCol=true` |
| 4 | Squad Depth View | PASS | Rendered 12 tactical positions |
| 5 | Contract Renewal Negotiation | PASS | `player=Leandro Trossard`, `newEndDate=2028-06-30` |
| 6 | Incoming Loan & Loans Tab | PASS | `loanedIn=Erling Haaland` |
| 7 | Competition Registration | PASS | `registered=17` |
| 8 | Mobile Responsive Check (`390x844`) | PASS | `noHorizontalOverflow=true` |
| 9 | Match & Post-Match (`0` console 404s) | PASS | `consoleErrors=0` |

**Browser Console Errors:** `0` (`consoleErrors: []`)  
**Desktop Viewport:** `1440×900`  
**Mobile Viewport:** `390×844` (`noHorizontalOverflow=true`)
