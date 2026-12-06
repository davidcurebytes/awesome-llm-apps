# Fixture preview (Vercel)

Static hosted preview of Live Virtual Inspection fixtures. No API key and no uvicorn required.

```bash
cd voice_ai_agents/live_virtual_inspection_agent/preview
python3 -m http.server 4179 --bind 127.0.0.1
```

Open http://127.0.0.1:4179/

Regenerate fixture packets after policy/checklist changes:

```bash
cd voice_ai_agents/live_virtual_inspection_agent
python3 - <<'PY'
from pathlib import Path
import json, sys
sys.path.insert(0, '.')
from fixtures import list_fixtures, load_fixture
from agent import build_fixture_workflow
out = Path('preview/data'); out.mkdir(parents=True, exist_ok=True)
catalog = []
for item in list_fixtures():
    fixture = load_fixture(item['id'])
    received = [{'id': s['id'], 'checklist_item_ids': s.get('checklist_item_ids', [])} for s in fixture.get('sample_evidence', [])]
    workflow = build_fixture_workflow(fixture['inspection'], classification=fixture.get('classification'), received_evidence=received)
    packet = workflow['inspection_packet']; checklist = workflow['inspection_checklist']
    payload = {
        'id': fixture['id'], 'title': fixture['title'], 'line': fixture.get('line'), 'peril_type': fixture.get('peril_type'),
        'dialogue': fixture.get('dialogue', []), 'inspection': fixture['inspection'],
        'classification': fixture.get('classification'), 'sample_evidence': fixture.get('sample_evidence', []),
        'checklist': checklist,
        'packet': {k: packet[k] for k in ['markdown','routing_decision','severity','adjuster_handoff_summary','next_capture_prompt','human_settlement_required','missing_information']},
        'progress': round(100 * (
            sum(1 for k in ['insured_name','policy_number','contact_method','date_of_loss','inspection_address','loss_description'] if fixture['inspection'].get(k) and str(fixture['inspection'].get(k)).lower() not in {'','not specified'})
            + sum(1 for i in checklist['items'] if i.get('already_captured'))
        ) / max(1, 6 + len(checklist['items']))),
    }
    (out / f"{fixture['id']}.json").write_text(json.dumps(payload, indent=2))
    catalog.append({k: payload[k] for k in ['id','title','line','peril_type','progress']})
(out / 'catalog.json').write_text(json.dumps({'fixtures': catalog}, indent=2))
print('updated', len(catalog), 'fixtures')
PY
```

Live voice/camera remains under `../live_demo/` with local uvicorn.
