# 27. State Machines Reference

## 1. Interactive Match Phase (`MatchPhaseEngine`)

```mermaid
stateDiagram-v2
    [*] --> PRE_MATCH
    PRE_MATCH --> FIRST_HALF
    FIRST_HALF --> HALF_TIME
    HALF_TIME --> SECOND_HALF
    SECOND_HALF --> COMPLETED
    SECOND_HALF --> FULL_TIME_PENDING_EXTRA_TIME
    FULL_TIME_PENDING_EXTRA_TIME --> EXTRA_TIME_FIRST_HALF
    EXTRA_TIME_FIRST_HALF --> EXTRA_TIME_HALF_TIME
    EXTRA_TIME_HALF_TIME --> EXTRA_TIME_SECOND_HALF
    EXTRA_TIME_SECOND_HALF --> COMPLETED
    EXTRA_TIME_SECOND_HALF --> PENALTY_SHOOTOUT
    PENALTY_SHOOTOUT --> COMPLETED
    FIRST_HALF --> ABANDONED: "< 7 active players"
    SECOND_HALF --> ABANDONED: "< 7 active players"
```
Invalid transitions throw `InvalidPhaseTransitionError`.

## 2. Post-Match Processing (`post_match_processing`)

```mermaid
stateDiagram-v2
    [*] --> ACQUIRED: "acquirePostMatchLock()"
    ACQUIRED --> PROCESSING: "startPostMatchProcessing()"
    PROCESSING --> COMPLETED: "commitPostMatchProcessing() [TX]"
    ACQUIRED --> FAILED: "failPostMatchProcessing()"
    PROCESSING --> FAILED: "failPostMatchProcessing()"
    FAILED --> ACQUIRED: "acquirePostMatchLock() [reclaim]"
    ACQUIRED --> ACQUIRED: "lease expired -> reclaim (fencing_version+1)"
    PROCESSING --> ACQUIRED: "lease expired -> reclaim (fencing_version+1)"
```

## 3. Transfer Negotiation (`NegotiationEngine`)

```mermaid
stateDiagram-v2
    [*] --> OFFER_SUBMITTED
    OFFER_SUBMITTED --> PENDING_RESPONSE: "Human seller"
    OFFER_SUBMITTED --> TERMS_AGREED: ">=90% asking or free agent"
    OFFER_SUBMITTED --> COUNTER_OFFER: "50-89% asking"
    OFFER_SUBMITTED --> REJECTED: "<50% asking"
    PENDING_RESPONSE --> TERMS_AGREED
    PENDING_RESPONSE --> COUNTER_OFFER
    PENDING_RESPONSE --> REJECTED
    COUNTER_OFFER --> TERMS_AGREED
    COUNTER_OFFER --> REJECTED
    TERMS_AGREED --> COMPLETED: "finalizeTransfer()"
```

## 4. Manager Employment (`careerState.humanManager`)

```mermaid
stateDiagram-v2
    [*] --> EMPLOYED: "createCareer()"
    EMPLOYED --> UNEMPLOYED: "Resign / Dismissed / Contract Expired"
    UNEMPLOYED --> EMPLOYED: "Accept Job Offer (switchHumanClub)"
    EMPLOYED --> RETIRED: "retireHumanManager()"
    UNEMPLOYED --> RETIRED: "retireHumanManager()"
```
