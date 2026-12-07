# Thin host (not the product)

David rejected fixture theater and the Next.js rewrite. The **product surface** is the copied working app:

[`../insurance_claim_ops_desk/`](../../insurance_claim_ops_desk/) ← copy of `insurance_claim_live_agent_team`

This `preview/` folder only points humans at that app. Vercel production for `live-virtual-inspection` should use root directory `voice_ai_agents/insurance_claim_ops_desk` (FastAPI + Fluid).

## One command (full local)

```bash
cd voice_ai_agents/insurance_claim_ops_desk && python3.12 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt && cp -n .env.example .env && python -m uvicorn live_demo.server:app --reload --host 127.0.0.1 --port 4177
```

Open http://127.0.0.1:4177/
