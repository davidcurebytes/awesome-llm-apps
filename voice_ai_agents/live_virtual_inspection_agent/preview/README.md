# Live Virtual Inspection (hosted app)

Usable Next.js inspection workflow for **basement water damage**:

1. Start / open a claim session
2. Guide through a peril checklist
3. Capture **real browser camera** frames per item
4. Seal evidence (SHA-256 + timestamp + metadata)
5. Review and download an adjuster ZIP packet

This replaces the old static fixture walkthrough.

## Run locally

```bash
cd voice_ai_agents/live_virtual_inspection_agent/preview
npm install
npm run dev
```

Open http://127.0.0.1:4179/

## Optional Gemini coaching

Set `GOOGLE_API_KEY` in the Vercel project (or `.env.local`). Without it, checklist prompts still work end-to-end.

## Deploy

Vercel project: `live-virtual-inspection`  
Root directory: `voice_ai_agents/live_virtual_inspection_agent/preview`  
Framework: Next.js
