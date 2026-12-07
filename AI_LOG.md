# AI log

The prompts given to Claude Code, word for word and in order. Where Claude asked a
multiple-choice question, the question is shortened and the chosen answer is quoted
exactly.

## 1. Task

```
/spec /Users/oleksandrkazackov/Documents/Downloads/AC10_FullStack_DropVault_Lite_Candidate_Brief.pdf
```

## 2. Answers to Claude's planning questions

| Question | Answer |
|---|---|
| Which database for offers, reservations and orders? | `PostgreSQL in Docker (Recommended)` |
| How many of the optional extras to include? | `Above + admin page + QR` |
| How should commits happen? | `Claude commits per task (Recommended)` |
| Which backend HTTP framework? | `Nest js` |

## 3. Answers to Claude's design questions

| Question | Answer |
|---|---|
| How to stop oversell and expire holds? | `Counter + conditional UPDATE (Recommended)` |
| A `succeeded` webhook arrives after expiry and resale. What happens? | `Never re-take stock; refund (Recommended)` |
| Which data-access layer for the NestJS API? | `Prisma + raw SQL for the hot paths` |
| How should reviewers start the system? | `Full docker compose (Recommended)` |

## 4. Plan approval

| Question | Answer |
|---|---|
| Approve the 12-task plan? | `Yes, proceed with implementation` |
