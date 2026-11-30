# 2026-11-30 — Quiz XP error catalog

- Author: Codex
- Scope: Learning quizzes HTTP error catalog

## Spec and plan

- Spec: [LRN-009 Quiz 1.7](../../../specs/02-learning/quizzes/spec.md), Approved.
- Plan: [Quiz implementation plan](../../../specs/02-learning/quizzes/plan.md).
- Tasks: [Quiz tasks](../../../specs/02-learning/quizzes/tasks.md), T070–T074 remain open for broader XP verification.
- Spec status at start: Approved.

## Questions clarified

| Question                                                       | Conclusion                                                                                                                                       | Source                                                                                               |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| How should XP guard failures appear in the Quiz error catalog? | Keep their existing `INVALID`/400 status and map each invariant to its own stable code and Vietnamese message. The XP award rules do not change. | `QuizError` / `requireValue` in `domain/models.ts`; LRN-009 FR-027 and existing catalog conventions. |

## What was done

The Quiz HTTP error catalog now recognizes both XP award guard messages: a non-passing attempt
cannot earn XP, and an attempt that already has XP cannot receive it again. Each maps to a dedicated
stable error code and a Vietnamese message while preserving the existing 400 status. The catalog
test checks both mappings directly and still scans every literal `QuizError` thrown in the quizzes
module, so future unmapped messages fail the same regression test.

## Why these choices

The domain already throws these conditions through `requireValue` as `INVALID`. The fix leaves that
domain behavior and the finish workflow intact, adding only the HTTP translation expected by the
catalog. Dedicated codes make these XP cases identifiable without changing the approved award rule
or returning the generic invalid-request descriptor.

## How the feature works

This is error-catalog maintenance, not a new product workflow:

1. `FinishQuizAttemptUseCase` loads and locks the learner's attempt inside the Quiz transaction.
2. A newly finished passing attempt with no earlier pass calls `QuizAttempt.awardXp()`.
3. The domain guards that only a passed attempt can be awarded and that the attempt has no prior award.
4. If either guard fails, the existing `QuizError` reaches `QuizExceptionFilter`, which calls
   `describeQuizException` and now returns the specific code, Vietnamese message, and 400 status.
5. Valid finish requests continue to save and return the attempt summary as before.

## Configuration

No configuration change.

## Verification

- `pnpm test --runTestsByPath apps/learning-service/src/modules/quizzes/presentation/http/quiz-errors.spec.ts` — passed, 13 tests.
- `pnpm lint` — passed.
- `pnpm typecheck` — passed.
- `pnpm test` — passed, 186 suites passed, 32 skipped; rerun outside the sandbox because HTTP/e2e suites need to bind `127.0.0.1`.
- `pnpm build` — passed for all services.
- `pnpm exec prettier --check` on changed TypeScript and documentation files — passed.
- `git diff --check` — passed.
- Not verified: PostgreSQL migration and the broader XP acceptance scenarios tracked by T070–T074.

## Remaining

- Not done: XP rollout, concurrency, retry, leaderboard-period and migration acceptance checks in T070–T074.
- Risks: The catalog fix does not establish database migration or end-to-end XP behavior; those tasks remain open.
