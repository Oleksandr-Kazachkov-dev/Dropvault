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

## 5. Final review of the build

| Question | Answer |
|---|---|
| DropVault Lite is built and verified. Approve it? | `Approve` |

## 6. Pre-submission audit

~~~~
Act as a Senior Full-Stack Engineer and perform a comprehensive pre-submission audit of the DropVault Lite repository.

Your goal is to verify that the implementation fully satisfies the official Appcharge candidate brief (`AC10_FullStack_DropVault_Lite_Candidate_Brief.pdf`).

Use only the official candidate brief as the source of requirements. Do not search for external scoring criteria, previous submissions, or internal review notes.

Do not modify any files yet. First, perform a complete audit and provide an actionable report.

## 1. Requirements compliance

Read the candidate brief, inspect the entire repository, and verify every mandatory requirement.

For each requirement, report:

- PASS, PARTIAL, FAIL, or NOT IMPLEMENTED.
- Relevant file paths and line numbers.
- Evidence that the requirement actually works.
- Identified problems.
- Recommended fixes.

Do not assume that functionality works simply because the corresponding code exists.

## 2. Offer catalog

Verify:

- Approximately 40 seeded offers across 2 games.
- Currency pack, skin, and bundle categories.
- Offer name, price, opening time, and stock.
- Search by name.
- Filtering by game and category.
- Opening date range filtering.
- Live-only filtering.
- Countdown for upcoming drops.
- Upcoming drops cannot be reserved, including through direct API requests.
- At least one drop opens during the demonstration.
- Correct handling of sold-out offers.
- Consistency between frontend availability and backend inventory.

## 3. Reservation and inventory

Perform a deep review of inventory correctness.

Verify:

- Users can reserve only 1–3 units.
- Reservation duration is configurable and defaults to 5 minutes.
- Multi-unit reservations are atomic and all-or-nothing.
- Reservations cannot be extended or renewed.
- Expired reservations release their stock.
- Available stock never becomes negative.
- Sold units plus actively reserved units never exceed total stock.
- Inventory correctness does not depend on frontend validation.
- Concurrent requests cannot cause overselling.
- Transactions and locking mechanisms are correctly implemented.
- Failed transactions do not leave inconsistent inventory.
- Expiration processing is safe to execute repeatedly.
- Reservation expiry and payment confirmation cannot produce inconsistent state.

Inspect transaction boundaries, isolation levels, database constraints, locking order, and possible race conditions.

Explicitly verify the inventory invariant:

`availableStock + activeReservedStock + soldStock === totalStock`

Adapt this invariant to the actual inventory representation used by the implementation.

Identify any execution sequence that could violate it.

## 4. Checkout and payment webhooks

Verify:

- A functioning mock payment provider exists.
- The mock payment page supports both successful and failed payments.
- The provider sends a webhook to the backend.
- Purchases are confirmed exclusively by the webhook.
- Browser redirects cannot independently confirm purchases.
- Duplicate webhooks cannot create duplicate orders.
- Concurrent duplicate webhooks are handled safely.
- Multiple success events for the same reservation cannot create multiple orders.
- Payment confirmation and order creation are atomic.
- Failed payments do not create confirmed orders.
- Late successful payments after reservation expiration are handled according to the documented policy.
- Late payments cannot consume stock already reserved or sold to another player.

Review the entire reservation and payment state machine.

Check whether the implementation remains correct under duplicate, delayed, concurrent, and out-of-order webhook events.

Distinguish mandatory requirements from additional robustness recommendations.

## 5. Authentication and authorization

Verify:

- Two seeded players can successfully log in.
- Registration is not required.
- Authentication is enforced by the backend.
- Invalid credentials are rejected.
- Users cannot access another user's purchases.
- Users cannot manipulate user IDs to access unauthorized resources.
- Reservation and checkout ownership are correctly validated.
- Passwords, tokens, and sensitive configuration are handled appropriately.

Look specifically for IDOR vulnerabilities and missing authorization checks.

## 6. Frontend review

Inspect and manually verify all implemented user flows:

- Login and logout.
- Offer browsing.
- Search and filters.
- Upcoming drop countdown.
- Quantity selection.
- Reservation creation.
- Reservation expiration countdown.
- Successful checkout.
- Failed checkout.
- My purchases.
- Display of offer, quantity, purchase time, and status.

Additionally review:

- Loading, empty, and error states.
- Disabled buttons during pending requests.
- Duplicate submissions.
- Countdown accuracy.
- Stale data.
- API error handling.
- React hook dependencies.
- Memory leaks and unnecessary re-renders.
- TypeScript correctness.
- Basic accessibility and usability.

Prioritize functional correctness over visual polish.

## 7. Backend architecture and code quality

Review:

- Separation of responsibilities.
- Module boundaries.
- Controllers, services, and repositories.
- Business logic placement.
- Dependency injection.
- DTO validation.
- Error handling and HTTP status codes.
- Database schema and migrations.
- Foreign keys, unique constraints, and relevant indexes.
- Transaction management.
- Configuration management.
- TypeScript type safety.
- Dead code and unused dependencies.
- Unnecessary abstractions and overengineering.

Identify issues that could make the project difficult to explain or modify during the 45-minute live interview.

Avoid recommending large architectural rewrites unless they are necessary for correctness.

## 8. Mandatory automated tests

Run the existing test suite and inspect the actual test implementations.

### Test A: No oversell

Verify that:

- The test creates its own players.
- There are 200 different players.
- The offer contains exactly 20 units.
- All 200 reservation attempts are executed concurrently.
- Each attempt requests one unit.
- Exactly 20 reservations succeed.
- The remaining 180 attempts are rejected because stock is unavailable, rather than because of unrelated infrastructure or validation errors.
- Database state remains consistent.
- The test exercises the actual reservation implementation.

Ensure the test is not accidentally sequential or using mocks that hide concurrency problems.

### Test B: Expiration and duplicate webhook

Verify that:

- A controlled clock is used.
- No real five-minute waiting period is required.
- An unpaid reservation expires.
- Expired units become available again.
- A valid payment webhook is delivered twice.
- Exactly one order is created.
- The result is deterministic across repeated executions.

Run the mandatory tests multiple times to identify flaky behavior.

### Additional edge cases

Check existing coverage and recommend missing tests for:

- Reservation before opening time.
- Invalid reservation quantities.
- Insufficient stock for a multi-unit reservation.
- Concurrent multi-unit reservations.
- Multiple expiration workers.
- Payment confirmation at the expiration boundary.
- Late successful payment.
- Concurrent duplicate webhooks.
- Failed payment.
- Unauthorized purchase access.
- Repeated checkout attempts.

Do not silently treat these additional tests as mandatory candidate requirements.

## 9. Project startup and infrastructure

Follow the README instructions in a clean, isolated environment where possible.

Verify:

- The application can be started in three commands or fewer.
- Dependencies install successfully.
- Environment variables are documented.
- Database migrations execute correctly.
- Seed data is created successfully.
- Frontend, backend, and mock provider start.
- Frontend and backend communicate correctly.
- Test credentials work.
- Production builds succeed.
- Type checking and linting pass where configured.
- Tests can be executed using documented commands.

Do not reset or destroy existing user data. Use a disposable test database or isolated environment.

Report any commands that fail, including their actual error output.

## 10. Documentation and AI workflow

Verify all mandatory deliverables exist and are accurate:

### README.md

- Project description.
- Startup instructions in three commands or fewer.
- Test credentials.
- Test execution instructions.
- Explicit description of omitted functionality.

### DECISIONS.md

Verify that it documents:

1. Inventory and concurrency.
2. Reservation expiration.
3. Webhook idempotency and late payment handling.

Each decision must explain:

- Alternatives considered.
- Selected approach.
- Accepted trade-offs.

Also verify:

- AI workflow description.
- How Claude was configured.
- A genuine example of a Claude mistake and how it was discovered and corrected.
- Architectural explanations match the actual implementation.

### CLAUDE.md

Verify that it contains relevant project instructions, architectural constraints, and development rules.

### AI_LOG.md

Verify that it contains the actual main prompts given to Claude, verbatim and in chronological order, or that authentic exported Claude Code sessions are provided.

Never fabricate prompts, historical AI mistakes, test results, or development history.

If evidence is missing, report it honestly.

## 11. Git repository review

Verify:

- The repository contains a genuine incremental commit history.
- The project was not submitted as one artificially constructed final commit.
- Required files are tracked.
- No credentials, API keys, personal information, or secrets are committed.
- `.gitignore` is appropriate.
- Generated artifacts and dependencies are excluded where appropriate.
- The repository is ready for public submission.

Check repository visibility if accessible. Otherwise, explicitly report that it could not be verified.

Do not rewrite, squash, backdate, or fabricate commits.

## 12. Live interview readiness

Identify the most important parts of this implementation that I must understand and be able to explain without assistance.

Prepare:

- 15 architecture and technical questions based on the actual repository.
- Suggested answers grounded in the actual implementation.
- Explanations of concurrency guarantees.
- Explanations of transaction boundaries.
- Reservation and payment state transitions.
- Trade-offs and limitations.
- Five realistic live coding modifications based on the implemented system.

These must be practice questions derived from the repository and official brief, not external interview or scoring materials.

## 13. Final audit report

Return the results using the following structure:

### Executive summary

- Overall submission readiness.
- Mandatory requirements passed / total.
- Blocking issues.
- Actual build and test results.
- Remaining risks.
- Final verdict: READY or NOT READY.

### Requirements matrix

| Requirement | Status | Evidence | Issue | Recommended fix |

### Issues by severity

- P0: Submission blockers, inventory corruption, overselling, incorrect payments, or mandatory functionality that does not work.
- P1: Significant correctness, security, or reliability problems.
- P2: Maintainability and user experience improvements.
- P3: Optional enhancements.

For each issue, provide:

- File and line number.
- Root cause.
- Reproduction steps.
- Expected versus actual behavior.
- Recommended solution.
- Estimated implementation effort.

### Test execution results

Include actual commands, exit codes, test counts, and failures.

### Missing deliverables

List anything missing or inconsistent with the official brief.

### Prioritized remediation plan

Provide the smallest practical set of changes required to make the submission reliable and compliant.

Separate mandatory fixes from optional improvements.

### Final submission checklist

Provide a checklist of everything that must be verified before sending the public GitHub repository.

## Important rules

- Be critical and evidence-driven.
- Do not give a PASS without supporting evidence.
- Do not claim that a test passed unless you actually executed it.
- Distinguish verified facts from assumptions.
- Report anything you could not verify.
- Do not prioritize UI polish over inventory correctness.
- Do not introduce unnecessary complexity.
- Respect the original 2–4 hour implementation scope.
- Do not use external scoring criteria.
- Do not modify files, create commits, push changes, or rewrite history during this audit.

Start by reading the official candidate brief, CLAUDE.md, README.md, DECISIONS.md, AI_LOG.md, package configuration, database schema, and Git history. Then inspect the implementation and execute the relevant verification commands.

Perform the actual audit now. Do not just describe how you would perform it.
~~~~

## 7. Fixing what the audit found

~~~~
ASk me and fix found issues
~~~~

| Question | Answer |
|---|---|
| Which audit findings should I fix? | `All fixable (Recommended)` |
| What should DECISIONS.md say about how a Claude mistake was caught? | `Add the audit one (Recommended)` |
| Add a sentence about your global Claude Code rules? | `Yes, add it` |
| Paste the GitHub repository URL if it exists | `Not created yet` |

## 8. Adversarial review

~~~~
Запусти адверсіальне ревʼю
~~~~

## 9. Fixing the adversarial review

~~~~
Пофікси
~~~~

## 10. Reading the brief again

~~~~
перечитай той документ і скажи як мені пущити і поажи мені проект
~~~~

## 11. Moving the work to a branch

~~~~
перенеми все в мою бренчу
~~~~

| Question | Answer |
|---|---|
| Which branch should the project move to? | `Нова гілка dropvault (Recommended)` |

## 12. Checking the requirements

~~~~
/Users/oleksandrkazackov/Documents/Downloads/AC10_FullStack_DropVault_Lite_Candidate_Brief.pdf check requirements
~~~~

## 13. Starting the project

~~~~
Стартани і покажи мені все
~~~~

## 14. The site address

~~~~
Дай сайт
~~~~

## 15. Design, button outlines and dark/light mode

~~~~
Make design better add outline for buttons and dark/light mode
~~~~

## 16. Where sign-up is (sent while Claude was working)

~~~~
And where is sign up
~~~~

## 17. Admin page and the GitHub description

~~~~
Where is admin and all description for github
~~~~

## 18. Merging into the branch

~~~~
merge all in my branch
~~~~

## 19. README

~~~~
Add readme
~~~~

## 20. The fast-forward merge failed (the whole message was pasted terminal output)

~~~~
oleksandrkazackov@MacBook-Pro-Oleksandr Project 1 %  git rebase
Current branch main is up to date.
oleksandrkazackov@MacBook-Pro-Oleksandr Project 1 %  git -C "/Users/oleksandrkazackov/Desktop/Pet projects/Project 1/Project 1" merge --ff-only worktree-dropvault-build
hint: Diverging branches can't be fast-forwarded, you need to either:
hint:
hint:   git merge --no-ff
hint:
hint: or:
hint:
hint:   git rebase
hint:
hint: Disable this message with "git config set advice.diverging false"
fatal: Not possible to fast-forward, aborting.
~~~~

## 21. Why the log, CLAUDE.md and README were not on GitHub (sent twice: first with the keyboard in the wrong layout)

~~~~
Чому AI log та claude md не оновились в пшерги і немає куфвьу
~~~~

~~~~
Чому AI log та claude md не оновились в github і немає readme
~~~~
