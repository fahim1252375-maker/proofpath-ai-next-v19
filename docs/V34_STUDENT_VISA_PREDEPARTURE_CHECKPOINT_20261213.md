# V34 Student Visa & Pre-departure Checkpoint — 2026-12-13

## Implemented locally

- Added a Stage 16 guided visa and pre-departure planner inside the existing Student-owned Pathfinder workflow.
- Added six optional prompts: finding current official immigration guidance, recording official application steps that apply, checking possible institution documents, checking whether an appointment/identity step applies, reviewing official financial evidence guidance, and organizing verified arrival/departure questions.
- Prompts are general task starters. They do not identify a visa class, state requirements, supply amounts or dates, assert eligibility, mark tasks complete, or send notifications. Students can attach their own HTTPS source and dates through existing private task editing.
- Prompt tasks use the existing account-owned Pathfinder task/event/calendar interfaces and duplicate buttons disable after a prompt is saved.

## Local verification

- Student browser smoke: 7 check groups passed, including a second authenticated Student being denied access to another account’s task history.
- Six tasks persisted at `pathfinder.stage.16` as `not_started`, with no due date and no source evidence until the student adds it.
- Refresh/revisit retained the task list and prevented repeat create actions.
- Tagged Axe scan: 0 violations. No horizontal overflow at 360, 390, 768, 1024, 1280, or 1440 px. No browser runtime errors. Synthetic users and tasks cleaned up with zero residuals.
- Evidence: `artifacts/v34/browser-visa-predeparture-20261213-e/`.
- Full suite after implementation: 61 files and 243 tests passed. Production build passed with the existing 742.28 kB `three.module` chunk advisory.

## Limits and release boundary

- No jurisdiction-specific visa, health, travel, arrival, or financial requirement was added. Students must use the current authority and institution sources that apply to them.
- No email, SMS, push, background task, calendar sync, application submission, or visa-decision integration was activated.
- No shared Neon, Render, or production service was modified. No commit or push was made.
