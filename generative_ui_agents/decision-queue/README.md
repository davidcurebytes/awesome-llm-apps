# Decision Queue

Turn inbox + calendar into a **ranked queue of decisions you owe** — with deadlines, cost-of-delay, wired next actions, one-click drafts, and **sendable replies**. Not another chat-with-Gmail.

**Product surface — decision cards**, not a chat thread. Demo fixtures work with zero OAuth; sign in + Connect Google for durable state, live ingest, and send.

## What it does

1. **Extract** decision-shaped items (approvals, RSVPs, renewals, prioritization, pricing exceptions).
2. **Rank** by deadline urgency + consequence (+ $ at risk) + stakeholder weight + aging.
3. **Queue** interactive cards with a concrete next action on every item.
4. **Draft** intent-aware replies (deterministic templates; optional OpenAI).
5. **Persist** done / snoozed / drafts — **server-side per user** when signed in; `localStorage` for anonymous demo.
6. **Send** drafts via Gmail when the user has connected with `gmail.send`.
7. **Live or demo** — fixtures by default; live Gmail + Calendar after Connect Google (or legacy env refresh token).

## Product vs demo

| Capability | Demo (anonymous) | Product (signed in) |
| --- | --- | --- |
| Ranked queue from fixtures | Yes | Yes (Source → demo) |
| Live Gmail + Calendar | Env refresh-token fallback only | **Connect Google** stores token per user |
| Session persistence | Browser `localStorage` | **Server DB** (+ local mirror) |
| Send reply | Copy/paste only | **Send reply** via Gmail API |
| User accounts | No | **Sign in with Google** (Auth.js) |

## Quick start (demo, zero keys)

```bash
cd generative_ui_agents/decision-queue
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Queue loads from `fixtures/` (Northstar founder snapshot, as-of 2026-05-12).

```bash
npm test
npm run build
```

## Product setup (accounts + durable store + send)

### 1. Secrets

```bash
cp .env.example .env.local
```

| Variable | Required for | Notes |
| --- | --- | --- |
| `AUTH_SECRET` | Sign-in | `openssl rand -base64 32` |
| `DECISION_QUEUE_GOOGLE_CLIENT_ID` | Sign-in + Connect | Or `AUTH_GOOGLE_ID` |
| `DECISION_QUEUE_GOOGLE_CLIENT_SECRET` | Sign-in + Connect | Or `AUTH_GOOGLE_SECRET` |
| `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN` | Hosted multi-instance | Local default: `data/decision-queue.db` |
| `OPENAI_API_KEY` | Better drafts | Optional; templates always work |
| `DECISION_QUEUE_GOOGLE_REFRESH_TOKEN` | Legacy single-tenant live | Optional if users Connect Google |

### 2. Google Cloud OAuth consent

1. Create a project in [Google Cloud Console](https://console.cloud.google.com/).
2. Enable **Gmail API** and **Google Calendar API**.
3. Configure the **OAuth consent screen** (External is fine for testing).
4. Add scopes:
   - `https://www.googleapis.com/auth/gmail.readonly`
   - `https://www.googleapis.com/auth/gmail.send`
   - `https://www.googleapis.com/auth/calendar.readonly`
   - `openid`, `email`, `profile`
5. Create an OAuth client (**Web application**) with redirect URIs:
   - `http://localhost:3000/api/auth/callback/google` — Auth.js sign-in
   - `http://localhost:3000/api/auth/google/callback` — inbox/calendar/send connect
   - Production: same paths on your deployed origin
6. Copy client ID + secret into `.env.local` (and Vercel env).

### 3. Use the product path

1. `npm run dev` → open the app.
2. **Sign in with Google** (Auth.js).
3. **Connect Gmail + Calendar** (grants read + send; stores refresh token for your user).
4. Source → `live` or `auto`. Draft → **Send reply**.

Demo mode remains available anytime (Source → `demo`), including while signed in.

### 4. Durable database

- **Local:** SQLite file at `data/decision-queue.db` (gitignored).
- **Vercel / serverless:** set Turso (`TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`). Without it, each instance’s filesystem is ephemeral — accounts still work (JWT), but queue state / stored Google tokens will not survive across deploys.

## API surface

| Route | Role |
| --- | --- |
| `GET /api/queue?mode=` | Ranked queue (demo \| live \| auto); uses per-user token when signed in |
| `POST /api/draft` | Intent-aware draft |
| `POST /api/send` | Send draft via Gmail (auth + `gmail.send` required) |
| `GET/PUT/DELETE /api/state` | Durable queue session for signed-in user |
| `GET /api/me` | Account + connector readiness |
| `GET /api/status` | OpenAI / connector / send flags |
| `/api/auth/*` | Auth.js (sign-in / sign-out) |
| `/api/auth/google` | Start inbox Connect OAuth |

## Project structure

```
decision-queue/
├── fixtures/                 # Demo inbox + calendar
├── data/                     # Local SQLite (gitignored)
├── src/
│   ├── auth.ts               # Auth.js (Google accounts)
│   ├── app/api/…             # queue, draft, send, state, me, auth
│   ├── components/           # Cards + shell + auth bar
│   └── lib/
│       ├── db.ts / user-store.ts   # libSQL persistence
│       ├── connectors/             # Gmail / Calendar / send
│       └── extract · ranker · draft · pipeline
├── .env.example
└── README.md
```

## Deploy (Vercel)

- Root directory: `generative_ui_agents/decision-queue`
- `engines.node`: `26.x` (host requirement for this preview team)
- Set `AUTH_SECRET`, Google client id/secret, and Turso URL/token for durable product behavior
- Add production redirect URIs on the Google OAuth client

## Requirements

- Node.js 18+ locally (Vercel host: Node `26.x`)
- npm
- Optional: Google OAuth client, Turso DB, OpenAI key
