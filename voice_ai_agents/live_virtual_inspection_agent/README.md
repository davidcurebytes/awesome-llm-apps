# Live Virtual Inspection Agent

A guided virtual inspection agent for property and auto claims. It talks, listens, and directs camera angles while filling a peril checklist, verifying frames, and assembling an adjuster-ready packet with an evidence manifest.

Built from the same live multimodal DNA as [`insurance_claim_live_agent_team`](../insurance_claim_live_agent_team/): Gemini Live + camera + continuous notebook + background tools + sealed ZIP packet. Settlement and coverage stay with a human adjuster.

## Features

* **Live guided inspection:** speak or type; the agent walks the insured through peril-specific capture prompts (“show the roof edge”, “show the water line with a scale”).
* **Peril checklists:** water, fire/smoke, wind/hail, roof, auto collision, theft/vandalism, and a generic fallback.
* **Camera evidence:** pinned frames include captions, confirmation status, and checklist item mapping.
* **Inspection notebook:** facts, policy lookup, outstanding captures, and routing.
* **Adjuster packet:** ZIP with Markdown notes, evidence manifest JSON, captured photos, and optional scene sketch.
* **Offline fixtures:** load basement water, wind/roof, or auto front-impact demos without an API key.
* **Human settlement stay:** packet never auto-pays or confirms coverage.

## Setup

Requires Python 3.12. A Google API key is needed for live voice/camera; fixture demos work without one.

```bash
cd voice_ai_agents/live_virtual_inspection_agent
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
# or: uv sync
cp .env.example .env
```

Optional live voice / camera:

```dotenv
GOOGLE_GENAI_USE_VERTEXAI=False
GOOGLE_API_KEY=your-google-api-key
```

Start the app:

```bash
python -m uvicorn live_demo.server:app --reload --host 127.0.0.1 --port 4178
```

Open [localhost:4178](http://127.0.0.1:4178/).

* **Fixture demo…:** load an offline scenario and download the packet without keys.
* **Talk / Show camera:** live guided inspection when an API key is configured.
* **Adjuster packet:** preview and download the ZIP.
* **New inspection:** clear the current session.

Session data stays in memory. Download your packet before restarting; the app does not submit it to a carrier.

## Try it without keys

1. Start the server (API key optional).
2. Open the UI and choose a fixture such as **Basement water — homeowners**.
3. Review the notebook checklist and evidence pins.
4. Download the adjuster packet ZIP (`inspection.md` + `evidence.json` + photos).

Fixture ids: `basement_water`, `wind_roof`, `front_impact` under `fixtures/`.

### Hosted inspection app (Vercel)

The Next.js app in [`preview/`](preview/) is the shareable product surface: start a basement water-damage session, capture **real browser camera** frames per checklist item, seal evidence (SHA-256 + timestamp), and download an adjuster ZIP. Fully usable without an API key; set `GOOGLE_API_KEY` for optional Gemini coaching text. The FastAPI/`live_demo` stack remains available locally for the full Gemini Live duplex experience.

## Try it live

Use this fictional basement example with the camera on when prompted:

> I'm Maya Singh, policy H0-44721. Our basement at 1842 Larimer Street flooded when the sump pump failed. Nobody is hurt. Water line is about four inches up the drywall.

The agent looks up the mock policy, asks for missing facts, then guides capture angles for water damage.

### Mock policies

| Policy | Policyholder | Type | Status |
| --- | --- | --- | --- |
| H0-44721 | Maya Singh | Homeowners | Active |
| H0-88310 | Elena Park | Homeowners | Active |
| AUTO-90210 | Jordan Lee | Auto | Active |
| AUTO-11111 | Chris Park | Auto | Lapsed |

## Configuration

Restart the server after changing `.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `VIX_GEMINI_LIVE_MODEL` | `gemini-3.8-live` | Live conversation and avatar |
| `VIX_FLASH_MODEL` | `gemini-3.8-flash` | Fact extraction and frame verification |
| `VIX_SKETCH_MODEL` | `gemini-3.1-flash-image` | Optional scene sketches |
| `VIX_VOICE` | `Kore` | Voice-only responses |
| `VIX_AVATAR_NAME` | Empty | Prebuilt avatar; empty disables it unless an image is set |
| `VIX_AVATAR_PROJECT` | Empty | Avatar Cloud project |
| `VIX_AVATAR_LOCATION` | `us-central1` | Avatar API region |
| `VIX_AVATAR_VOICE` | `Kore` | Avatar voice |
| `VIX_AVATAR_IMAGE` | Empty | Custom portrait path |

## Architecture

| Component | Responsibility |
| --- | --- |
| `agent.py` | ADK graph: normalization, peril classification, checklist, packet |
| `policies.py`, `schemas.py` | Peril checklists, capture rules, routing, packet Markdown |
| `policy_directory.py` | Mock policy records |
| `fixtures/` | Offline home/auto inspection scenarios |
| `live_demo/live_tools.py` | Live prompts and tool declarations |
| `live_demo/server.py` | Sessions, WebSocket, fixtures, downloads |
| `live_demo/app.js` | Conversation, camera, notebook, fixture picker |

Background tools: `lookup_policy`, `sync_inspection_packet`, `next_capture_prompt`, `pin_evidence_photo`, `draw_scene_sketch`.

## Tests

```bash
python -m unittest discover -s tests -p 'test_*.py'
```

Tests cover peril checklists, evidence sealing, safety routing, offline fixtures, and packet ZIP download without API keys.
