# BlueAI frontend

React 19 app for BlueAI, an AI assessment and marking platform for UK schools and trusts (teacher, student and school-admin views). Create React App with CRACO, Tailwind, shadcn/ui (Radix), React Router v7. Talks to the FastAPI backend (`BlueAI-edu/blueai-backend`).

## Layout

- `src/pages/`: route-level pages · `src/components/`: shared and feature components (`components/ui` is shadcn)
- Scripts: `npm start`, `npm run build`, `npm test` (craco)

## Notes

- This repository is currently **public**: never commit keys, internal URLs with tokens, or anything about real schools or pupils.
- Contact addresses use `@blueai.education` (support@, hello@, privacy@).

## Rules for everyone, people and AI

- **No pupil data in git or in prompts to AI tools.** No real names, scripts, photos, marks or exports from production. Test with anonymised or synthetic data only (`test-fixtures/`, `scripts/sim_org`).
- **No secrets in git.** Keys live in DigitalOcean / GitHub secrets. `example.env` holds placeholders only.
- **No real exam-board past papers in git** (copyright). Use BlueAI-written or synthetic questions.
- **Nothing reaches `main` without a human-approved pull request.** AI may comment and open PRs; it never merges or pushes to `main`. `main` auto-deploys to production, which schools use.
- **Teachers stay in control.** AI marks and feedback are drafts until a teacher reviews and releases them; do not add paths that release AI output to students automatically.
- Write UK English in anything users see.

## Reviewing a PR

Prioritise, in order: data protection and access control (one school must never see another's data; students only their own), marking correctness, then reliability (long OCR/marking jobs, timeouts), then style. Flag any new place where personal data is logged or sent to an external service.
