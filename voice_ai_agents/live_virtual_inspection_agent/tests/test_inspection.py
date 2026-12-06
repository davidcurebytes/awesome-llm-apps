"""Deterministic regressions for Live Virtual Inspection. No live API keys required."""

from __future__ import annotations

import asyncio
import io
import json
import sys
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import policies as p
from agent import blank_inspection, build_fixture_workflow, build_initial_workflow_state
from fixtures import list_fixtures, load_fixture
from live_demo import server as s
from policy_directory import lookup_policy
from schemas import InspectionNarrative
from fastapi.testclient import TestClient


def inspection(**updates):
    data = blank_inspection()
    data.update(
        insured_name="Maya Singh",
        policy_number="H0-44721",
        contact_method="415-555-0134",
        date_of_loss="2026-03-18",
        inspection_address="1842 Larimer Street, Denver, CO",
        property_line="homeowners",
        peril_type="water_damage",
        loss_description="Basement flooded after sump pump failure.",
        severity_notes="Four-inch water line on drywall.",
        estimated_loss_usd=18000,
        raw_narrative_summary="Basement water loss after sump failure.",
        safety_facts=[
            {"category": "injury", "status": "absent", "description": "Nobody is hurt"},
            {"category": "electrical", "status": "absent", "description": "No electrical hazard"},
        ],
    )
    data.update(updates)
    return data


def workflow(insp, peril="water_damage", received=None):
    classification = {
        "peril_type": peril,
        "severity": "medium",
        "severity_rationale": "Test fixture",
        "property_line": "homeowners",
        "loss_drivers": [],
        "inspector_needs": [],
    }
    return build_fixture_workflow(insp, classification=classification, received_evidence=received)


def route(w):
    return w["safety_gate"]["final_routing_decision"]


class DomainTests(unittest.TestCase):
    def test_blank_initial_packet_requires_human_settlement(self):
        state = build_initial_workflow_state()
        self.assertTrue(state["inspection_packet"]["human_settlement_required"])
        self.assertEqual(route(state), "incomplete_capture")

    def test_water_checklist_has_guided_prompts(self):
        w = workflow(inspection())
        items = w["inspection_checklist"]["items"]
        self.assertGreaterEqual(len(items), 4)
        self.assertTrue(any("water line" in item["prompt"].lower() for item in items))
        self.assertEqual(route(w), "incomplete_capture")

    def test_model_cannot_mint_received_evidence(self):
        prepared = p.prepare_inspection(
            inspection(evidence_records=[{"checklist_item_id": "water_line", "status": "received", "evidence_ids": ["fake"]}])
        )
        self.assertEqual(prepared["evidence_records"][0]["status"], "available")
        self.assertEqual(prepared["evidence_records"][0]["evidence_ids"], [])

    def test_server_captures_satisfy_checklist(self):
        received = [{"id": "cap1", "checklist_item_ids": ["water_source"]}]
        w = workflow(inspection(), received=received)
        captured = [item for item in w["inspection_checklist"]["items"] if item["already_captured"]]
        self.assertEqual([item["item_id"] for item in captured], ["water_source"])

    def test_complete_water_checklist_ready_for_adjuster(self):
        ids = ["water_source", "water_line", "damaged_flooring", "affected_rooms", "mitigation"]
        received = [{"id": f"cap-{item}", "checklist_item_ids": [item]} for item in ids]
        self.assertEqual(route(workflow(inspection(), received=received)), "ready_for_adjuster")

    def test_safety_present_escalates(self):
        w = workflow(
            inspection(
                safety_facts=[{"category": "injury", "status": "present", "description": "Claimant injured"}]
            )
        )
        self.assertEqual(route(w), "safety_escalation")

    def test_safety_negations_do_not_escalate(self):
        for text in ["No one is hurt.", "There is no mold and no electrical hazard."]:
            with self.subTest(text=text):
                self.assertNotEqual(
                    route(workflow(inspection(loss_description=text, safety_facts=[]))),
                    "safety_escalation",
                )

    def test_auto_checklist(self):
        w = workflow(
            inspection(
                insured_name="Jordan Lee",
                policy_number="AUTO-90210",
                peril_type="auto_collision",
                property_line="auto",
                inspection_address="Portland, OR",
            ),
            peril="auto_collision",
        )
        labels = [item["label"].lower() for item in w["inspection_checklist"]["items"]]
        self.assertTrue(any("impact" in label for label in labels))

    def test_invalid_dates_block(self):
        for value in ["banana", "2099-01-01"]:
            with self.subTest(value=value):
                self.assertEqual(
                    p.validate_required_inspection_fields(inspection(date_of_loss=value))["intake_status"],
                    "missing_info",
                )

    def test_invalid_loss_amounts_rejected(self):
        for value in [-5, float("nan"), float("inf")]:
            with self.subTest(value=value), self.assertRaises(ValueError):
                InspectionNarrative.model_validate(inspection(estimated_loss_usd=value))

    def test_policy_review_routes(self):
        self.assertEqual(route(workflow(inspection(policy_number="NOT-FOUND"))), "needs_human_review")
        self.assertEqual(
            route(workflow(inspection(policy_number="AUTO-11111", insured_name="Chris Park"))),
            "needs_human_review",
        )

    def test_packet_markdown_mentions_human_settlement(self):
        markdown = workflow(inspection())["inspection_packet"]["markdown"]
        self.assertIn("Human settlement required", markdown)
        self.assertIn("Guided Capture Checklist", markdown)

    def test_handoff_summary_avoids_double_period(self):
        handoff = workflow(inspection())["inspection_packet"]["adjuster_handoff_summary"]
        self.assertNotIn("..", handoff)
        self.assertIn("Summary:", handoff)


class FixtureTests(unittest.TestCase):
    def test_fixtures_are_listed(self):
        ids = {item["id"] for item in list_fixtures()}
        self.assertEqual(ids, {"basement_water", "wind_roof", "front_impact"})

    def test_fixture_workflows_build_offline(self):
        for item in list_fixtures():
            with self.subTest(item=item["id"]):
                fixture = load_fixture(item["id"])
                received = [
                    {"id": sample["id"], "checklist_item_ids": sample.get("checklist_item_ids", [])}
                    for sample in fixture.get("sample_evidence", [])
                ]
                w = build_fixture_workflow(
                    fixture["inspection"],
                    classification=fixture.get("classification"),
                    received_evidence=received,
                )
                self.assertIn("inspection_packet", w)
                self.assertTrue(w["inspection_packet"]["human_settlement_required"])
                self.assertGreater(len(w["inspection_checklist"]["items"]), 0)


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(s.app)
        s.sessions.clear()
        self.headers = {"Origin": "http://127.0.0.1:4178"}

    def test_health_lists_fixtures_without_api_key(self):
        with patch.object(s, "_has_api_key", return_value=False):
            response = self.client.get("/api/health", headers=self.headers)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertFalse(body["has_api_key"])
        self.assertIn("basement_water", body["fixtures"])

    def test_fixture_load_and_packet_download_without_api_key(self):
        with patch.object(s, "_has_api_key", return_value=False):
            created = self.client.post("/api/sessions", headers=self.headers)
            self.assertEqual(created.status_code, 200)
            session_id = created.json()["session_id"]
            loaded = self.client.post(
                f"/api/sessions/{session_id}/fixtures",
                headers=self.headers,
                json={"fixture_id": "basement_water", "include_sample_evidence": True},
            )
            self.assertEqual(loaded.status_code, 200)
            state = loaded.json()["state"]
            self.assertEqual(state["fixture_id"], "basement_water")
            self.assertGreater(state["progress"], 0)
            self.assertTrue(any(item.get("already_captured") for item in state["checklist"]))
            packet = self.client.get(f"/api/sessions/{session_id}/packet", headers=self.headers)
            self.assertEqual(packet.status_code, 200)
            self.assertEqual(packet.headers["content-type"], "application/zip")
            with zipfile.ZipFile(io.BytesIO(packet.content)) as archive:
                names = set(archive.namelist())
                self.assertIn("inspection.md", names)
                self.assertIn("evidence.json", names)
                markdown = archive.read("inspection.md").decode()
                self.assertIn("Human settlement", markdown)
                manifest = json.loads(archive.read("evidence.json"))
                self.assertGreaterEqual(len(manifest), 1)

    def test_dialogue_retains_insured_turns(self):
        session = s.IntakeSession("test")
        s.append_turn(session, "Agent", "Can you show the water line?", "q1")
        s.append_turn(session, "Insured", "Yes, here it is.", "a1")
        text = s._claimant_text(session)
        self.assertIn("[q1] Agent: Can you show the water line?", text)
        self.assertIn("[a1] Insured: Yes, here it is.", text)

    def test_next_capture_prompt_helper(self):
        session = s.IntakeSession("prompt")
        session.last_workflow = workflow(inspection())
        result = s._next_capture_from_session(session)
        self.assertFalse(result["complete"])
        self.assertIn("prompt", result)


class AsyncTests(unittest.IsolatedAsyncioTestCase):
    async def test_policy_lookup_tool_headline(self):
        from live_demo.live_tools import tool_headline

        result = lookup_policy("H0-44721")
        headline = tool_headline("lookup_policy", {"policy_number": "H0-44721"}, result)
        self.assertIn("Maya Singh", headline)


if __name__ == "__main__":
    unittest.main()
