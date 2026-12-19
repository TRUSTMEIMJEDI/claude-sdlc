---
name: sdlc-frame-guide
description: Method and output format for the SDLC frame stage (turning research into a problem statement, scope and numbered acceptance criteria with the user). Use only when an sdlc- command invokes it.
---

# Frame stage

Goal: agree with the user on *what* gets built and how we'll know it works, before any
planning. The frame is the contract that plan, reviews and tests check against.

## Conversation

- Start from `01-research.md`: its open questions and suggested scope.
- Ask one question at a time, in the user's terms, most consequential first. Say what
  the answer changes. When a question has nameable options, give them with a
  recommendation. Don't ask what research or the code already answers.
- Number the questions and show what is left, so the user can see the end:
  `Q3 · 4 more queued — <question>`. Recount after every answer; an answer can open
  questions (`+2 opened by that answer.`) or close them (`−1 no longer needed.`). With
  none left, write `last known question` instead of the count.
- End each question with your recommended answer, worded so that "yes" accepts it.
- When the user says "you decide", decide and record it under Decisions as your call.
- If the user asks to wrap up early, stop asking: list the open questions with the
  default you would take for each, and draft with those once they confirm.
- Stop asking when every open question is answered or decided; then draft.

## Acceptance criteria

Numbered `AC-1`, `AC-2`, … Each is observable and testable: a user action or input and
the visible result ("Given a feeding logged at 23:50, when the day changes, the Home
summary counts it under the previous day"). Include empty/error states the feature
will meet. No implementation details (no class names). Typically 3–10.

## Output: `02-frame.md`

```
# Frame: <title>
Date: YYYY-MM-DD · Feature: <slug> · Research: 01-research.md

## Problem
## Users & why
## Goals
## Non-goals
## Acceptance criteria
- AC-1: …
## Scope boundaries
<what is in, what is explicitly out, what is deferred>
## Decisions
- <question> → <answer> (user | my call: reason)
```

Short and plain: one screen where possible. Later stages reference ACs by ID, so never
renumber an approved AC; on re-frame, append new ones and mark removed ones
`(dropped)`.
