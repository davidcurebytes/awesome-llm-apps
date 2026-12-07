# Insurance Claim Ops Desk

Product surface for insurance claims ops: **the working Insurance Claim Live Agent Team**, copied into this folder so we ship proven software instead of another thin demo shell.

See [`SOURCE.md`](SOURCE.md) for attribution. Original path: [`../insurance_claim_live_agent_team/`](../insurance_claim_live_agent_team/).

An insurance claim agent that can talk, listen, see damage through your camera, and draw incident sketches while the conversation continues. Built with Gemini Live, with an optional live avatar for synchronized voice and video.

The agent records details in a field notebook, checks mock policy records, and asks for missing information. A background agent team applies intake rules and prepares a downloadable claim packet with notes, captured evidence, and illustrations for human review.

![Notebook and evidence example from the original voice and camera interface](assets/insurance-claim-live-agent-team-notebook.png)

## Features

* **Live conversation:** speak or type, with live transcripts.
* **Optional avatar:** synchronized voice and video, with Kira and Kore as the example pairing.
* **Camera evidence:** captured frames include captions and verification status.
* **Incident sketches:** illustrations based on the claimant's description, updated after corrections.
* **Claim notebook:** extracted facts, missing information, policy checks, and routing.
* **Packet download:** ZIP with Markdown notes, an evidence manifest, captured photos, and sketches.

## One command (full local)

Requires Python 3.12 and a Google API key with access to the configured models.

```bash
cd voice_ai_agents/insurance_claim_ops_desk && python3.12 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt && cp -n .env.example .env && python -m uvicorn live_demo.server:app --reload --host 127.0.0.1 --port 4177
```

Open [http://127.0.0.1:4177/](http://127.0.0.1:4177/). Set `GOOGLE_API_KEY` in `.env` first (`GOOGLE_GENAI_USE_VERTEXAI=False`).

* **Talk:** start the voice conversation.
* **Show camera:** share the damage with the agent.
* **Text box:** send a typed turn through the same live session.
* **Adjuster packet:** preview and download the packet.
* **New intake:** clear the current intake.

Intake data is stored in memory. Download your packet before restarting; the app does not submit it to an insurer.

## Hosted path (Vercel Fluid + FastAPI)

This copy deploys as a FastAPI app with Fluid compute so HTTP + WebSockets can run on Vercel. Set:

| Variable | Purpose |
| --- | --- |
| `GOOGLE_API_KEY` | Required for live voice / camera / sketches |
| `GOOGLE_GENAI_USE_VERTEXAI` | `False` for AI Studio keys |
| `FNOL_ALLOW_REMOTE` | Optional; set `1` if not on Vercel (Vercel sets `VERCEL` automatically) |

Without an API key the UI still loads and creates sessions, but Talk/camera need Gemini.

## Try a claim

Use this fictional example with the camera off:

> I'm Maya Singh, policy H0-44721. Our basement flooded when the sump pump failed.
>
> Nobody is hurt. Water entered by the stairs and spread across the carpet toward the boxes.

### Mock policies

| Policy | Policyholder | Type | Status |
| --- | --- | --- | --- |
| H0-44721 | Maya Singh | Homeowners | Active |
| AUTO-90210 | Jordan Lee | Auto | Active |
| RNT-3008 | Priya Shah | Renters | Active |
| TRV-7711 | Alex Chen | Travel | Active |
| MED-5520 | Sam Rivera | Medical reimbursement | Active |
| AUTO-11111 | Chris Park | Auto | Lapsed |

## Tests

```bash
python -m unittest discover -s tests -p 'test_*.py'
node tests/client-regressions.cjs
node tests/avatar-player.cjs
```

## Architecture

Same as the original claim live agent: `agent.py` ADK graph, `live_demo/server.py` WebSocket transport, `live_demo/app.js` notebook UI. `app.py` is the ASGI entrypoint for Vercel.
