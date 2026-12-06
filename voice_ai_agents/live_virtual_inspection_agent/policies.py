"""Deterministic peril checklists, capture rules, routing, and packet builders."""

from __future__ import annotations

import re
from datetime import date, datetime
from typing import Any

try:
    from .policy_directory import policy_review
    from .schemas import (
        CaptureDecision,
        CapturePrompt,
        EvidenceManifest,
        EvidenceManifestItem,
        EvidenceRuleFinding,
        FieldValidation,
        InspectionChecklist,
        InspectionClassification,
        InspectionNarrative,
        InspectionPacket,
        SafetyGate,
        SafetySignal,
    )
except ImportError:
    from policy_directory import policy_review
    from schemas import (
        CaptureDecision,
        CapturePrompt,
        EvidenceManifest,
        EvidenceManifestItem,
        EvidenceRuleFinding,
        FieldValidation,
        InspectionChecklist,
        InspectionClassification,
        InspectionNarrative,
        InspectionPacket,
        SafetyGate,
        SafetySignal,
    )


# Guided capture playbooks by peril. item_id is stable for evidence mapping.
PERIL_CHECKLISTS: dict[str, list[dict[str, str]]] = {
    "water_damage": [
        {
            "item_id": "water_source",
            "label": "Water source / entry point",
            "prompt": "Show the water source or entry point as clearly as you can—pipe, sump, window, or door.",
            "reason": "Documents origin of water for cause-of-loss review.",
        },
        {
            "item_id": "water_line",
            "label": "Water line on walls/floors",
            "prompt": "Show the highest water line on a wall or cabinet, with a measuring tape, ruler, or known object for scale.",
            "reason": "Establishes inundation height for severity.",
        },
        {
            "item_id": "damaged_flooring",
            "label": "Damaged flooring / carpet",
            "prompt": "Pan slowly across the wet or damaged flooring, then get a close-up of one clearly damaged area.",
            "reason": "Supports contents and flooring repair scope.",
        },
        {
            "item_id": "affected_rooms",
            "label": "Room overview",
            "prompt": "Stand in a doorway and slowly pan the full affected room so the layout is visible.",
            "reason": "Gives adjuster spatial context for the loss.",
        },
        {
            "item_id": "mitigation",
            "label": "Mitigation already done",
            "prompt": "Show any fans, dehumidifiers, pulled carpet, or other mitigation already in place.",
            "reason": "Documents steps taken to prevent further damage.",
        },
    ],
    "fire_smoke": [
        {
            "item_id": "fire_origin",
            "label": "Apparent origin area",
            "prompt": "Show the area where the fire or heat damage appears to have started, from a safe distance.",
            "reason": "Supports origin and cause investigation.",
        },
        {
            "item_id": "smoke_damage",
            "label": "Smoke staining",
            "prompt": "Show smoke staining on ceilings, walls, or HVAC vents with a close-up of the darkest area.",
            "reason": "Documents smoke migration beyond char.",
        },
        {
            "item_id": "structural_damage",
            "label": "Structural / char damage",
            "prompt": "Show any charred framing, melted materials, or compromised structure—do not enter unsafe areas.",
            "reason": "Supports severity and habitability review.",
        },
        {
            "item_id": "contents",
            "label": "Damaged contents sample",
            "prompt": "Show a representative sample of damaged personal property without moving unsafe debris.",
            "reason": "Supports contents inventory follow-up.",
        },
    ],
    "wind_hail": [
        {
            "item_id": "roof_overview",
            "label": "Roof overview (ground)",
            "prompt": "From the ground, show the full roof face or slope that was exposed to wind or hail.",
            "reason": "Overall roof condition for exterior review.",
        },
        {
            "item_id": "roof_edge",
            "label": "Roof edge / soffit",
            "prompt": "Show the roof edge, drip edge, and any lifted shingles or damaged soffit/fascia.",
            "reason": "Common wind failure points.",
        },
        {
            "item_id": "hail_impacts",
            "label": "Hail impact marks",
            "prompt": "Get a close-up of hail impact marks on soft metal (gutters, vents, AC fins) with a coin for scale.",
            "reason": "Corroborates hail diameter and direction.",
        },
        {
            "item_id": "exterior_walls",
            "label": "Exterior cladding",
            "prompt": "Pan the exterior walls facing the storm, noting dents, cracks, or missing siding.",
            "reason": "Documents collateral exterior damage.",
        },
    ],
    "roof_damage": [
        {
            "item_id": "roof_face",
            "label": "Damaged roof face",
            "prompt": "From a safe ground position, show the damaged roof face end to end.",
            "reason": "Establishes which slopes are involved.",
        },
        {
            "item_id": "missing_shingles",
            "label": "Missing or lifted shingles",
            "prompt": "Zoom to any missing, creased, or lifted shingles. Do not climb onto the roof.",
            "reason": "Supports repair vs replace discussion.",
        },
        {
            "item_id": "interior_stain",
            "label": "Interior water stain",
            "prompt": "Show any interior ceiling or attic stains that may relate to the roof opening.",
            "reason": "Links exterior opening to interior damage.",
        },
        {
            "item_id": "gutters_vents",
            "label": "Gutters and vents",
            "prompt": "Show gutters, downspouts, and roof vents for dents or separation.",
            "reason": "Common companion damage on roof claims.",
        },
    ],
    "auto_collision": [
        {
            "item_id": "vehicle_overview",
            "label": "Full vehicle overview",
            "prompt": "Walk around the vehicle and capture all four sides, including the license plate.",
            "reason": "Identifies the vehicle and overall damage pattern.",
        },
        {
            "item_id": "impact_point",
            "label": "Primary impact point",
            "prompt": "Get a clear close-up of the primary impact area, then step back for context.",
            "reason": "Documents point of impact for liability and estimate.",
        },
        {
            "item_id": "vin_odometer",
            "label": "VIN and odometer",
            "prompt": "Show the VIN plate (dash or door jamb) and the current odometer reading if accessible.",
            "reason": "Confirms vehicle identity for the file.",
        },
        {
            "item_id": "scene_or_other_vehicle",
            "label": "Scene or other vehicle",
            "prompt": "If safe, show the scene layout or the other vehicle's damage and plate.",
            "reason": "Supports liability and scene reconstruction.",
        },
        {
            "item_id": "airbags_interior",
            "label": "Interior / airbags",
            "prompt": "Show the cabin interior, especially deployed airbags or damaged seats.",
            "reason": "Flags injury potential and total-loss indicators.",
        },
    ],
    "theft_vandalism": [
        {
            "item_id": "entry_point",
            "label": "Forced entry point",
            "prompt": "Show the door, window, or lock that was forced or damaged.",
            "reason": "Documents method of entry.",
        },
        {
            "item_id": "missing_area",
            "label": "Area where items were taken",
            "prompt": "Show the area where stolen or vandalized items were located, including empty mounts or cut cables.",
            "reason": "Supports inventory and causation.",
        },
        {
            "item_id": "serial_or_receipt",
            "label": "Ownership proof on camera",
            "prompt": "If available, show receipts, serial numbers, or packaging for high-value items.",
            "reason": "Supports ownership and valuation.",
        },
        {
            "item_id": "police_report_ref",
            "label": "Police report reference",
            "prompt": "Show the police report number or incident card on camera if you have it.",
            "reason": "Most theft claims require a filed report.",
        },
    ],
    "other": [
        {
            "item_id": "overview",
            "label": "Loss overview",
            "prompt": "Stand back and slowly pan the damaged area so the full context is visible.",
            "reason": "Gives adjuster overall context.",
        },
        {
            "item_id": "close_up",
            "label": "Damage close-up",
            "prompt": "Move closer and show the most significant damage with a common object for scale.",
            "reason": "Documents severity of the primary damage.",
        },
        {
            "item_id": "adjacent_areas",
            "label": "Adjacent undamaged area",
            "prompt": "Show an adjacent undamaged area for comparison.",
            "reason": "Helps separate pre-existing from new damage.",
        },
    ],
}

BLOCKING_FIELD_QUESTIONS = {
    "insured_name": "What is your full name as it appears on the policy?",
    "policy_number": "What is the policy number, if you have it available?",
    "contact_method": "What is the best phone number or email for the adjuster to reach you?",
    "date_of_loss": "When did the loss happen?",
    "inspection_address": "What is the address or location we are inspecting?",
    "loss_description": "Can you briefly describe what happened?",
}

CHECKLIST_ITEM_IDS = {
    item["item_id"]
    for items in PERIL_CHECKLISTS.values()
    for item in items
}


def _as_model(model_type, value):
    if isinstance(value, model_type):
        return value
    if value is None:
        return model_type()
    if isinstance(value, str):
        return model_type.model_validate_json(value)
    return model_type.model_validate(value)


def _blank(value: Any) -> bool:
    text = str(value or "").strip().lower()
    return text in {"", "unknown", "not specified", "unspecified", "n/a", "none", "not provided"}


def _dedupe(items: list[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for item in items:
        normalized = item.strip()
        key = normalized.lower()
        if normalized and key not in seen:
            seen.add(key)
            result.append(normalized)
    return result


def _without_negated_safety_mentions(text: str) -> str:
    clauses = re.split(r"[.;!?]|\bbut\b|\bhowever\b", str(text), flags=re.I)
    result = []
    for clause in clauses:
        for part in re.split(r"\band\b", clause, flags=re.I):
            part = re.sub(r"\bno (?:safe )?place to (?:live|stay)\b", "unsafe housing", part, flags=re.I)
            part = re.sub(r"\bnot safe\b", "unsafe", part, flags=re.I)
            if re.search(r"\b(no|not|none|nobody|neither|without|denies|denied|ruled out)\b", part, re.I):
                continue
            result.append(part)
    return ". ".join(result)


def _has_positive_safety_language(text: str) -> bool:
    return bool(
        re.search(
            r"\b(injur\w*|hurt|pain|fractur\w*|bleeding|hospital|urgent care|ambulance|unsafe|electrical|sewage|mold|hazard\w*|danger|no place to live)\b",
            _without_negated_safety_mentions(text),
            re.I,
        )
    )


def _positive_safety_concerns(inspection: InspectionNarrative) -> list[str]:
    if inspection.safety_facts:
        return [f.description for f in inspection.safety_facts if f.status in {"present", "uncertain"}]
    values = [*inspection.injuries_or_safety_concerns, inspection.loss_description, inspection.raw_narrative_summary]
    return [text for text in values if _has_positive_safety_language(text)]


def _checklist_record(item_id: str, inspection: InspectionNarrative):
    records = [r for r in inspection.evidence_records if r.checklist_item_id == item_id]
    received = [r for r in records if r.status == "received" and r.evidence_ids]
    return received[-1] if received else records[-1] if records else None


def _item_captured(item_id: str, inspection: InspectionNarrative) -> bool:
    record = _checklist_record(item_id, inspection)
    return bool(record and record.status == "received" and record.evidence_ids)


def prepare_inspection(inspection_value, received_evidence=()):
    """Only the server capture registry can mint received evidence, never an LLM."""
    inspection = _as_model(InspectionNarrative, inspection_value)
    records = []
    for record in inspection.evidence_records:
        data = record.model_dump()
        data["evidence_ids"] = []
        if data["status"] == "received":
            data["status"] = "available"
        records.append(data)
    for evidence in received_evidence:
        for item_id in evidence.get("checklist_item_ids", evidence.get("document_types", [])):
            if item_id in CHECKLIST_ITEM_IDS:
                records.append(
                    {
                        "checklist_item_id": item_id,
                        "status": "received",
                        "evidence_ids": [evidence["id"]],
                    }
                )
    return inspection.model_copy(update={"evidence_records": []}).model_dump() | {"evidence_records": records}


def _parse_date(value: str) -> datetime | None:
    text = str(value or "").strip()
    if not text:
        return None
    cleaned = re.sub(r"(\d+)(st|nd|rd|th)", r"\1", text, flags=re.IGNORECASE)
    formats = [
        "%Y-%m-%d",
        "%m/%d/%Y",
        "%m-%d-%Y",
        "%B %d, %Y",
        "%b %d, %Y",
        "%B %d %Y",
        "%b %d %Y",
    ]
    for fmt in formats:
        try:
            return datetime.strptime(cleaned, fmt)
        except ValueError:
            continue
    return None


def validate_required_inspection_fields(inspection_value: Any) -> dict[str, Any]:
    inspection = _as_model(InspectionNarrative, inspection_value)
    missing: list[str] = []
    warnings: list[str] = []

    required_fields = {
        "insured_name": inspection.insured_name,
        "policy_number": inspection.policy_number,
        "contact_method": inspection.contact_method,
        "date_of_loss": inspection.date_of_loss,
        "inspection_address": inspection.inspection_address,
        "loss_description": inspection.loss_description,
    }
    for field_name, value in required_fields.items():
        if _blank(value):
            missing.append(field_name)

    if not _blank(inspection.date_of_loss):
        parsed = _parse_date(inspection.date_of_loss)
        if parsed is None:
            missing.append("Confirm a valid calendar date for date of loss")
        elif parsed.date() > date.today():
            missing.append("Confirm the future date for date of loss")

    if inspection.estimated_loss_usd is None:
        warnings.append("Estimated loss amount was not supplied.")

    missing.extend(inspection.missing_or_uncertain_facts)
    missing = _dedupe(missing)

    validation = FieldValidation(
        intake_status="missing_info" if missing else "valid",
        missing_fields=missing,
        warnings=_dedupe(warnings),
        ready_for_checklist=not missing,
    )
    return validation.model_dump(exclude_none=True)


def generate_inspection_checklist(
    inspection_value: Any,
    classification_value: Any,
) -> dict[str, Any]:
    inspection = _as_model(InspectionNarrative, inspection_value)
    classification = _as_model(InspectionClassification, classification_value)
    peril = classification.peril_type if classification.peril_type in PERIL_CHECKLISTS else "other"
    items: list[CapturePrompt] = []
    for spec in PERIL_CHECKLISTS[peril]:
        captured = _item_captured(spec["item_id"], inspection)
        record = _checklist_record(spec["item_id"], inspection)
        status = "confirmed" if captured else (record.status if record and record.status in {"pending", "captured", "confirmed", "skipped"} else "pending")
        if captured:
            status = "confirmed"
        elif record and record.status == "available":
            status = "captured"
        items.append(
            CapturePrompt(
                item_id=spec["item_id"],
                label=spec["label"],
                prompt=spec["prompt"],
                reason=spec["reason"],
                priority="required",
                status=status,  # type: ignore[arg-type]
                already_captured=captured,
                evidence_ids=(record.evidence_ids if captured and record else []),
            )
        )

    next_item = next((item for item in items if not item.already_captured), None)
    checklist = InspectionChecklist(
        peril_type=peril,  # type: ignore[arg-type]
        items=items,
        next_prompt=next_item.prompt if next_item else "All required capture angles for this peril are on file.",
        inspector_tip=(
            "Keep the camera steady, add light when possible, and include a scale object for close-ups. "
            "Do not climb roofs or enter unsafe areas."
        ),
    )
    return checklist.model_dump(exclude_none=True)


def apply_capture_and_routing_rules(
    inspection_value: Any,
    validation_value: Any,
    classification_value: Any,
    checklist_value: Any,
) -> dict[str, Any]:
    inspection = _as_model(InspectionNarrative, inspection_value)
    validation = _as_model(FieldValidation, validation_value)
    classification = _as_model(InspectionClassification, classification_value)
    checklist = _as_model(InspectionChecklist, checklist_value)

    findings: list[EvidenceRuleFinding] = []
    notes: list[str] = [
        "This inspection packet is assistive only. Settlement and coverage decisions stay with a licensed adjuster.",
        f"Peril checklist applied: {classification.peril_type.replace('_', ' ')}.",
    ]
    outstanding = [item.label for item in checklist.items if not item.already_captured]

    def add(rule_id: str, severity: str, message: str, required_action: str, checklist_item_id: str | None = None) -> None:
        findings.append(
            EvidenceRuleFinding(
                rule_id=rule_id,
                severity=severity,  # type: ignore[arg-type]
                message=message,
                required_action=required_action,  # type: ignore[arg-type]
                checklist_item_id=checklist_item_id,
            )
        )

    if validation.missing_fields:
        add("INTAKE-001", "medium", "Required inspection facts are missing before the packet can be complete.", "collect_info")

    for item in checklist.items:
        if not item.already_captured:
            add(
                "CAP-001",
                "medium",
                f"Outstanding capture: {item.label}. {item.reason}",
                "capture_angle",
                item.item_id,
            )

    if inspection.estimated_loss_usd is not None and inspection.estimated_loss_usd >= 25000:
        add("LOSS-001", "high", "Estimated loss is high enough to require prompt human adjuster review.", "adjuster_review")

    if _positive_safety_concerns(inspection):
        add("SAFE-001", "urgent", "A present or uncertain safety concern needs immediate human review.", "safety_escalation")

    review = policy_review(inspection)
    for issue in review:
        add("POLICY-001", "high", issue, "adjuster_review")

    if any(f.required_action == "safety_escalation" for f in findings):
        route = "safety_escalation"
    elif review:
        route = "needs_human_review"
    elif validation.missing_fields or outstanding:
        route = "incomplete_capture"
    else:
        route = "ready_for_adjuster"

    decision = CaptureDecision(
        routing_decision=route,  # type: ignore[arg-type]
        provisional_notes=_dedupe(notes),
        outstanding_captures=outstanding,
        findings=findings,
        audit_trail=[
            "Validated minimum inspection facts.",
            f"Classified peril as {classification.peril_type} with {classification.severity} severity.",
            "Applied deterministic capture checklist and safety routing gates.",
            f"Initial route selected: {route}.",
        ],
    )
    return decision.model_dump(exclude_none=True)


def safety_and_review_gate(
    inspection_value: Any,
    validation_value: Any,
    classification_value: Any,
    capture_decision_value: Any,
) -> dict[str, Any]:
    inspection = _as_model(InspectionNarrative, inspection_value)
    validation = _as_model(FieldValidation, validation_value)
    classification = _as_model(InspectionClassification, classification_value)
    capture_decision = _as_model(CaptureDecision, capture_decision_value)

    signals: list[SafetySignal] = []

    def signal(signal_id: str, severity: str, message: str, *, route_to_emergency: bool = False, route_to_human: bool = False) -> None:
        signals.append(
            SafetySignal(
                signal_id=signal_id,
                severity=severity,  # type: ignore[arg-type]
                message=message,
                route_to_emergency=route_to_emergency,
                route_to_human=route_to_human,
            )
        )

    if capture_decision.routing_decision == "safety_escalation" or any(
        f.required_action == "safety_escalation" for f in capture_decision.findings
    ):
        signal(
            "SAFETY-001",
            "urgent",
            "Safety, injury, or habitability issue requires immediate human review.",
            route_to_emergency=True,
        )

    if classification.severity in {"high", "urgent"} and capture_decision.outstanding_captures:
        signal(
            "SEV-001",
            "high",
            "High-severity inspection still has outstanding capture angles.",
            route_to_human=True,
        )

    if any(item in validation.missing_fields for item in ["date_of_loss", "inspection_address", "loss_description"]):
        signal("INTAKE-002", "medium", "Core loss facts are missing, so routing should remain follow-up oriented.")

    if any(s.route_to_emergency for s in signals):
        final_route = "safety_escalation"
    elif any(s.route_to_human for s in signals) and capture_decision.routing_decision == "ready_for_adjuster":
        final_route = "needs_human_review"
    else:
        final_route = capture_decision.routing_decision

    gate = SafetyGate(
        final_routing_decision=final_route,  # type: ignore[arg-type]
        signals=signals,
        audit_trail=capture_decision.audit_trail
        + [
            "Applied deterministic safety and high-severity review gates.",
            f"Final route selected: {final_route}.",
            "Human settlement required: coverage and payment stay with a licensed adjuster.",
        ],
    )
    return gate.model_dump(exclude_none=True)


def build_evidence_manifest(evidence_photos: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    photos = evidence_photos or []
    items = [
        EvidenceManifestItem(
            evidence_id=photo.get("id", ""),
            checklist_item_id=(photo.get("checklist_item_ids") or [""])[0],
            label=photo.get("label") or photo.get("evidence_type") or "camera capture",
            caption=photo.get("caption", ""),
            confirmed=bool(photo.get("confirmed")),
            captured_at=photo.get("captured_at", ""),
            evidence_type=photo.get("evidence_type", "camera capture"),
        )
        for photo in photos
    ]
    confirmed = sum(1 for item in items if item.confirmed)
    manifest = EvidenceManifest(
        items=items,
        confirmed_count=confirmed,
        unconfirmed_count=len(items) - confirmed,
    )
    return manifest.model_dump(exclude_none=True)


def _next_capture_prompt(route: str, missing: list[str], checklist: InspectionChecklist) -> str:
    if route == "safety_escalation":
        return (
            "This inspection mentions injury, safety, or habitability concerns. "
            "A human representative should review immediately. If anyone is in danger, contact local emergency services first."
        )
    if route == "needs_human_review":
        return "Policy or severity details need human review. Confirm the policy number, insured name, and loss date while we finish captures."

    for field_name in missing:
        if field_name in BLOCKING_FIELD_QUESTIONS:
            return BLOCKING_FIELD_QUESTIONS[field_name]

    if missing:
        return f"Can you clarify this missing detail so the adjuster can use the inspection packet: {missing[0]}?"

    outstanding = next((item for item in checklist.items if not item.already_captured), None)
    if outstanding:
        return outstanding.prompt

    return (
        "The guided capture checklist for this peril is complete. Download the adjuster packet when you are ready. "
        "This packet has not been submitted and does not approve payment or coverage."
    )


def build_inspection_packet(
    inspection_value: Any,
    validation_value: Any,
    classification_value: Any,
    checklist_value: Any,
    capture_decision_value: Any,
    safety_gate_value: Any,
) -> dict[str, Any]:
    inspection = _as_model(InspectionNarrative, inspection_value)
    validation = _as_model(FieldValidation, validation_value)
    classification = _as_model(InspectionClassification, classification_value)
    checklist = _as_model(InspectionChecklist, checklist_value)
    capture_decision = _as_model(CaptureDecision, capture_decision_value)
    safety_gate = _as_model(SafetyGate, safety_gate_value)

    missing = _dedupe(validation.missing_fields)
    route = safety_gate.final_routing_decision
    route_label = route.replace("_", " ").title()

    checklist_lines = []
    for item in checklist.items:
        mark = "x" if item.already_captured else " "
        checklist_lines.append(
            f"- [{mark}] **{item.label}** (`{item.item_id}`) — {item.reason}\n  - Prompt: {item.prompt}"
        )
    if not checklist_lines:
        checklist_lines.append("- No capture angles identified for this peril.")

    missing_lines = [f"- {field}" for field in missing] or ["- No required inspection fields are missing."]
    note_lines = [f"- {note}" for note in capture_decision.provisional_notes]
    signal_lines = [
        f"- `{signal.signal_id}` [{signal.severity}] {signal.message}" for signal in safety_gate.signals
    ] or ["- No deterministic safety signal was triggered."]
    finding_lines = [
        f"- `{finding.rule_id}` [{finding.severity}] {finding.message}" for finding in capture_decision.findings
    ] or ["- No deterministic capture findings were generated."]

    summary = (inspection.raw_narrative_summary or inspection.loss_description or "").strip().rstrip(".")
    handoff = (
        f"{inspection.insured_name or 'Unknown insured'} — "
        f"{classification.peril_type.replace('_', ' ')} inspection at "
        f"{inspection.inspection_address or 'an unknown location'} "
        f"on {inspection.date_of_loss or 'an unknown date'}. "
        f"Summary: {summary or 'not specified'}. "
        f"Estimated loss: {inspection.estimated_loss_usd if inspection.estimated_loss_usd is not None else 'not supplied'}."
    )
    next_prompt = _next_capture_prompt(route, missing, checklist)
    audit_lines = [f"{idx}. {entry}" for idx, entry in enumerate(safety_gate.audit_trail, start=1)]

    markdown = f"""# Live Virtual Inspection Packet

**Peril:** {classification.peril_type.replace("_", " ").title()}  
**Inspection status:** {validation.intake_status.replace("_", " ").title()}  
**Severity:** {classification.severity.title()}  
**Routing decision:** {route_label}  
**Human settlement required:** Yes — this packet does not approve coverage or payment.

## Missing Information
{chr(10).join(missing_lines)}

## Guided Capture Checklist
{chr(10).join(checklist_lines)}

## Inspection Notes
{chr(10).join(note_lines)}

## Adjuster Handoff Summary
{handoff}

## Next Capture Prompt
{next_prompt}

## Deterministic Findings
{chr(10).join(finding_lines)}

## Safety Signals
{chr(10).join(signal_lines)}

## Audit Trail
{chr(10).join(audit_lines)}

---
Educational demo only. Not a coverage determination, settlement offer, or carrier submission.
"""

    packet = InspectionPacket(
        peril_type=classification.peril_type,
        intake_status=validation.intake_status,
        severity=classification.severity,
        routing_decision=route,
        missing_information=missing,
        capture_checklist=checklist.items,
        inspection_notes=capture_decision.provisional_notes,
        adjuster_handoff_summary=handoff,
        next_capture_prompt=next_prompt,
        audit_trail=safety_gate.audit_trail,
        human_settlement_required=True,
        markdown=markdown,
    )
    return packet.model_dump(exclude_none=True)
