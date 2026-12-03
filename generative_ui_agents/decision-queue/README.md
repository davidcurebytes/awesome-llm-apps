# Decision Queue

Turn inbox + calendar into a **ranked queue of decisions you owe** — with deadlines, cost-of-delay, wired next actions, and one-click draft replies. Not another chat-with-Gmail.

**Gen UI concept — decision cards as the product surface.** Extract asks from mail and calendar, score decision debt, and clear it with decisive drafts. Demo fixtures work with zero OAuth; optional live Gmail + Google Calendar uses the same refresh-token pattern as always-on agents in this repo.

## What it does

1. **Extract** decision-shaped items (approvals, RSVPs, renewals, prioritization, pricing exceptions).
2. **Rank** by deadline urgency + consequence (+ $ at risk) + stakeholder weight + aging.
3. **Queue** interactive cards with a concrete next action on every item.
4. **Draft** intent-aware replies (deterministic templates; optional OpenAI).
5. **Remember** done / snoozed / drafts in `localStorage` so a refresh doesn’t wipe your session.
6. **Live or demo** — prefer Gmail + Calendar when Google OAuth env is set; always fall back to fixtures with a clear `fallback_reason`.

## Core flows

| Flow | Behavior |
| --- | --- |
| **Open the queue** | `GET /api/queue?mode={auto\|demo\|live}` → extract → rank → debt sidebar; first open card selected |
| **Clear one decision** | Expand card → primary action / clarify / defer / snooze / mark decided → draft → copy or mark done |
| **Demo → live** | Fixtures by default; configure Google env → `/api/auth/google` → Source `live`/`auto`; failures fall back to demo |
| **Session continuity** | Filter open/all/closed; snooze until-time; reset session clears local state only |

Debt counts in the sidebar update as you mark items done or snoozed in this session.

## Demo mode (no OAuth, no API key)

```bash
cd generative_ui_agents/decision-queue
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The queue loads from `fixtures/inbox.json` and `fixtures/calendar.json` (Northstar founder snapshot, as-of 2026-05-12). Expect ≥5 ranked decisions including overdue debt.

### Offline tests

```bash
npm test
```

Production build:

```bash
npm run build
```

## Live Gmail + Google Calendar (optional)

Matches the always-on agent Gmail pattern: **client id + client secret + refresh token** in env. Read-only scopes only (`gmail.readonly` + `calendar.readonly`) — no send.

### 1. Google Cloud setup

1. Create a project in [Google Cloud Console](https://console.cloud.google.com/).
2. Enable **Gmail API** and **Google Calendar API**.
3. Configure the **OAuth consent screen** (External is fine for personal testing).
4. Create an OAuth client:
   - **Web application** is easiest with the built-in helper.
   - Authorized redirect URI: `http://localhost:3000/api/auth/google/callback`
5. Copy the client ID and client secret.

### 2. Env

```bash
cp .env.example .env.local
```

Set:

```bash
DECISION_QUEUE_GOOGLE_CLIENT_ID=...
DECISION_QUEUE_GOOGLE_CLIENT_SECRET=...
```

### 3. Get a refresh token

With `npm run dev` running, open:

[http://localhost:3000/api/auth/google](http://localhost:3000/api/auth/google)

Sign in, approve **read-only** Gmail + Calendar access. The callback page shows a refresh token **once** — paste it into `.env.local` as `DECISION_QUEUE_GOOGLE_REFRESH_TOKEN`, then restart. Do not commit the token.

### 4. Use live mode

- UI **Source** control: `auto` (live when configured), `live`, or `demo`.
- `GET /api/queue?mode=live` forces live ingest; on auth/API failure the server returns demo fixtures plus `fallback_reason`.
- `GET /api/status` reports whether live connectors and OpenAI drafts are ready.
- If live returns zero decision-shaped items, the UI says so and offers demo — never a silent empty attach.

## Optional LLM drafts

```bash
# in .env.local
OPENAI_API_KEY=...
# optional: OPENAI_MODEL=gpt-4.1-mini
```

When present, `/api/draft` tries the model first and falls back to templates. Every draft leads with an explicit Decision line + next step.

## Project structure

```
decision-queue/
├── fixtures/                      # Demo inbox + calendar snapshot
├── src/
│   ├── app/
│   │   ├── api/queue/             # Ranked queue (demo | live | auto)
│   │   ├── api/draft/             # Intent-aware draft replies
│   │   ├── api/status/            # Connector / OpenAI readiness
│   │   ├── api/auth/google/       # OAuth helper → refresh token
│   │   └── page.tsx
│   ├── components/                # Decision cards + shell
│   └── lib/
│       ├── connectors/            # Gmail + Calendar live fetch
│       ├── extract.ts / ranker.ts / draft.ts / pipeline.ts
│       └── persistence.ts         # localStorage session state
├── vercel.json                    # Next.js framework + build for Vercel
├── .env.example
└── README.md
```

## Deploy (Vercel)

- `vercel.json` sets `framework: "nextjs"`.
- `package.json` `engines.node` is `26.x` (required by the deploy team that hosts this preview).
- Local demo/dev works on Node 18+; match `26.x` for production parity with that host.
- Root directory for the Vercel project should be `generative_ui_agents/decision-queue`.

## Extending toward production (out of scope here)

- Persist queue state server-side per user (template uses browser `localStorage`).
- Add a “send draft” action behind an explicit `gmail.send` scope — never implied by read-only live mode.
- Microsoft Graph / Slack / Linear connectors can reuse the same `InboxFixture` / `CalendarFixture` shapes.
- Team / shared queues + admin.

## Requirements

- Node.js 18+ locally (Vercel host for this project: Node `26.x` via `engines`)
- npm (or pnpm / yarn / bun)
- Optional: Google Cloud OAuth client for live mode
- Optional: OpenAI API key for LLM drafts
