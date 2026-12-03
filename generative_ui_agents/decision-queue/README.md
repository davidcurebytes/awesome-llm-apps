# Decision Queue

Turn inbox + calendar into a **ranked queue of decisions you owe** — with deadline/consequence scores and one-click draft replies. Not another chat-with-Gmail.

**Gen UI concept — decision cards as the product surface.** The agent (and heuristic pipeline) extract asks from mail and calendar, score them, and render an interactive queue. You expand a card, hit one-click draft, and leave with a sendable reply — the UI *is* the workflow.

## What it does

1. **Extract** decision-shaped items from sample inbox + calendar fixtures (approvals, RSVPs, renewals, prioritization asks).
2. **Rank** by deadline urgency + consequence + stakeholder weight.
3. **Queue** interactive cards you can open, snooze, or mark decided.
4. **Draft** decisive / clarify / defer replies (deterministic templates in demo mode; optional OpenAI when a key is set).

## Demo mode (no OAuth, no API key)

```bash
cd generative_ui_agents/decision-queue
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The queue loads from `fixtures/inbox.json` and `fixtures/calendar.json`.

### Offline tests

```bash
npm test
```

## Optional LLM drafts

```bash
cp .env.example .env
# set OPENAI_API_KEY=...
# optional: OPENAI_MODEL=gpt-4.1-mini
npm run dev
```

When `OPENAI_API_KEY` is present, `/api/draft` tries the model first and falls back to templates on failure.

## Project structure

```
decision-queue/
├── fixtures/                 # Sample inbox + calendar (demo connectors)
├── src/
│   ├── app/
│   │   ├── api/queue/        # Build ranked queue
│   │   ├── api/draft/        # One-click draft replies
│   │   ├── page.tsx          # Interactive queue UI
│   │   └── globals.css
│   ├── components/           # Decision cards + shell
│   └── lib/                  # extract → rank → draft → pipeline
├── .env.example
├── package.json
└── README.md
```

## Extending toward production

- Swap fixture loaders for Gmail / Google Calendar (or Microsoft Graph) connectors; keep `buildQueue()` as the boundary.
- Persist queue state (done / snoozed) per user.
- Add a “send draft” action behind explicit OAuth send scope — never implied by read-only demo mode.

## Requirements

- Node.js 18+
- npm (or pnpm / yarn / bun)
