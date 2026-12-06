"""Structured data contracts for guided virtual inspection."""

from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field


PerilType = Literal[
    "water_damage",
    "fire_smoke",
    "wind_hail",
    "roof_damage",
    "auto_collision",
    "theft_vandalism",
    "other",
]

PropertyLine = Literal["homeowners", "renters", "auto", "commercial_property", "unknown"]
Severity = Literal["low", "medium", "high", "urgent"]
InspectionStatus = Literal["valid", "missing_info"]
RoutingDecision = Literal[
    "ready_for_adjuster",
    "incomplete_capture",
    "needs_human_review",
    "safety_escalation",
]
CaptureStatus = Literal["pending", "captured", "confirmed", "skipped"]


class EvidenceRecord(BaseModel):
    checklist_item_id: str = Field(description="Stable id from the peril checklist.")
    status: Literal["unknown", "missing", "planned", "available", "received"] = "unknown"
    source_turn_ids: list[str] = Field(default_factory=list)
    evidence_ids: list[str] = Field(default_factory=list)


class SafetyFact(BaseModel):
    category: str = Field(description="injury, electrical, unsafe_housing, sewage, mold, or other immediate hazard")
    status: Literal["present", "absent", "uncertain"]
    description: str
    source_turn_ids: list[str] = Field(default_factory=list)


class FactSource(BaseModel):
    field: str
    source_turn_ids: list[str] = Field(default_factory=list)


class InspectionNarrative(BaseModel):
    """Normalized facts extracted from a live virtual inspection session."""

    insured_name: str = Field(description="Name of the insured or property contact.")
    policy_number: str = Field(description="Policy number if supplied.")
    claim_number: str = Field(default="not specified", description="Existing claim number if supplied.")
    contact_method: str = Field(description="Best available phone, email, or mailing contact.")
    date_of_loss: str = Field(description="Exact loss date in YYYY-MM-DD format, or not specified.")
    inspection_address: str = Field(description="Property address or vehicle location for the inspection.")
    property_line: PropertyLine = "unknown"
    peril_type: PerilType = "other"
    loss_description: str = Field(description="Plain-language description of what happened.")
    severity_notes: str = Field(default="not specified", description="Visible severity observations.")
    estimated_loss_usd: Optional[float] = Field(
        default=None,
        ge=0,
        allow_inf_nan=False,
        description="Estimated financial loss in USD when supplied.",
    )
    injuries_or_safety_concerns: list[str] = Field(default_factory=list)
    parties_involved: list[str] = Field(default_factory=list)
    capture_notes: list[str] = Field(default_factory=list)
    missing_or_uncertain_facts: list[str] = Field(default_factory=list)
    raw_narrative_summary: str = Field(description="Short factual summary of the inspection so far.")
    assumptions: list[str] = Field(default_factory=list)
    evidence_records: list[EvidenceRecord] = Field(default_factory=list)
    safety_facts: list[SafetyFact] = Field(default_factory=list)
    fact_sources: list[FactSource] = Field(default_factory=list)


class FieldValidation(BaseModel):
    """Deterministic validation of minimum inspection facts."""

    intake_status: InspectionStatus
    missing_fields: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    ready_for_checklist: bool


class InspectionClassification(BaseModel):
    """LLM classification of peril, severity, and property line."""

    peril_type: PerilType
    severity: Severity
    severity_rationale: str
    property_line: PropertyLine
    loss_drivers: list[str] = Field(default_factory=list)
    inspector_needs: list[str] = Field(default_factory=list)


class CapturePrompt(BaseModel):
    """One guided camera capture step for the peril checklist."""

    item_id: str
    label: str
    prompt: str
    reason: str
    priority: Literal["required", "recommended", "conditional"] = "required"
    status: CaptureStatus = "pending"
    already_captured: bool = False
    evidence_ids: list[str] = Field(default_factory=list)


class InspectionChecklist(BaseModel):
    """Peril-specific guided capture checklist."""

    peril_type: PerilType
    items: list[CapturePrompt] = Field(default_factory=list)
    next_prompt: str
    inspector_tip: str


class EvidenceRuleFinding(BaseModel):
    rule_id: str
    severity: Severity
    message: str
    required_action: Literal[
        "collect_info",
        "capture_angle",
        "adjuster_review",
        "safety_escalation",
    ]
    checklist_item_id: Optional[str] = None


class CaptureDecision(BaseModel):
    """Deterministic routing after checklist and safety gates."""

    routing_decision: RoutingDecision
    provisional_notes: list[str] = Field(default_factory=list)
    outstanding_captures: list[str] = Field(default_factory=list)
    findings: list[EvidenceRuleFinding] = Field(default_factory=list)
    audit_trail: list[str] = Field(default_factory=list)


class SafetySignal(BaseModel):
    signal_id: str
    severity: Severity
    message: str
    route_to_emergency: bool = False
    route_to_human: bool = False


class SafetyGate(BaseModel):
    final_routing_decision: RoutingDecision
    signals: list[SafetySignal] = Field(default_factory=list)
    audit_trail: list[str] = Field(default_factory=list)


class EvidenceManifestItem(BaseModel):
    evidence_id: str
    checklist_item_id: str = ""
    label: str
    caption: str
    confirmed: bool = False
    captured_at: str = ""
    evidence_type: str = "camera capture"


class EvidenceManifest(BaseModel):
    items: list[EvidenceManifestItem] = Field(default_factory=list)
    confirmed_count: int = 0
    unconfirmed_count: int = 0


class InspectionPacket(BaseModel):
    """Final adjuster-ready inspection packet."""

    peril_type: PerilType
    intake_status: InspectionStatus
    severity: Severity
    routing_decision: RoutingDecision
    missing_information: list[str] = Field(default_factory=list)
    capture_checklist: list[CapturePrompt] = Field(default_factory=list)
    inspection_notes: list[str] = Field(default_factory=list)
    adjuster_handoff_summary: str
    next_capture_prompt: str
    audit_trail: list[str] = Field(default_factory=list)
    human_settlement_required: bool = True
    markdown: str
