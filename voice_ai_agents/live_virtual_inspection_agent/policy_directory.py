"""Mock policy directory used by the live virtual inspection agent's policy lookup."""

from __future__ import annotations

import re
from datetime import datetime
from typing import Any

POLICY_RECORDS: dict[str, dict[str, Any]] = {
    "H044721": {
        "policy_number": "H0-44721",
        "policyholder_name": "Maya Singh",
        "policy_line": "Homeowners (HO-3)",
        "status": "active",
        "effective_period": "2026-01-01 to 2026-12-31",
        "deductibles": {"all_perils": 1000, "wind_hail": 2500},
        "coverages": [
            "Dwelling $620,000",
            "Personal property $310,000",
            "Water backup and sump overflow endorsement $10,000",
            "Loss of use 12 months",
        ],
        "notes": ["Sump pump and water backup endorsement is on file."],
    },
    "AUTO90210": {
        "policy_number": "AUTO-90210",
        "policyholder_name": "Jordan Lee",
        "policy_line": "Personal auto",
        "status": "active",
        "effective_period": "2026-03-15 to 2027-03-15",
        "deductibles": {"collision": 500, "comprehensive": 250},
        "coverages": [
            "Bodily injury 100/300",
            "Collision",
            "Comprehensive",
            "Medical payments $5,000",
            "Rental reimbursement $40/day up to 30 days",
        ],
        "notes": ["Two listed drivers.", "Rental reimbursement is available while the vehicle is in the shop."],
    },
    "H088310": {
        "policy_number": "H0-88310",
        "policyholder_name": "Elena Park",
        "policy_line": "Homeowners (HO-3)",
        "status": "active",
        "effective_period": "2026-01-01 to 2026-12-31",
        "deductibles": {"all_perils": 1500, "wind_hail": "2%"},
        "coverages": [
            "Dwelling $780,000",
            "Other structures $78,000",
            "Personal property $390,000",
            "Ordinance or law 10 percent",
        ],
        "notes": ["Wind/hail deductible is percentage-based.", "Roof is original asphalt shingles (2014)."],
    },
    "AUTO11111": {
        "policy_number": "AUTO-11111",
        "policyholder_name": "Chris Park",
        "policy_line": "Personal auto",
        "status": "lapsed",
        "effective_period": "2025-08-01 to 2026-08-01 (not renewed)",
        "deductibles": {"collision": 1000},
        "coverages": ["Collision", "Comprehensive"],
        "notes": [
            "Policy lapsed on 2026-08-01 for non-payment.",
            "Any loss after the lapse date needs underwriting and human review.",
        ],
    },
}


for _record in POLICY_RECORDS.values():
    _dates = re.findall(r"\d{4}-\d{2}-\d{2}", _record["effective_period"])
    _record["effective_start"], _record["effective_end"] = _dates[:2]
    # Keep deductibles JSON-serializable for packets.
    cleaned = {}
    for key, amount in _record["deductibles"].items():
        cleaned[key] = amount if isinstance(amount, (int, float)) else str(amount)
    _record["deductibles"] = cleaned


def _insured_name(inspection) -> str:
    if isinstance(inspection, dict):
        return str(inspection.get("insured_name") or inspection.get("policyholder_name") or "")
    return str(getattr(inspection, "insured_name", None) or getattr(inspection, "policyholder_name", "") or "")


def _policy_number(inspection) -> str:
    if isinstance(inspection, dict):
        return str(inspection.get("policy_number") or "")
    return str(getattr(inspection, "policy_number", "") or "")


def _date_of_loss(inspection) -> str:
    if isinstance(inspection, dict):
        return str(inspection.get("date_of_loss") or "")
    return str(getattr(inspection, "date_of_loss", "") or "")


def policy_review(inspection) -> list[str]:
    number = _policy_number(inspection).strip()
    if not number or number.lower() in {"unknown", "not specified", "unspecified", "n/a", "none", "not provided"}:
        # Missing policy is an intake-field problem, not a policy-desk finding.
        return []
    record = lookup_policy(number)
    if not record.get("found"):
        return ["Policy number needs verification"]
    issues = []
    try:
        loss = datetime.strptime(_date_of_loss(inspection), "%Y-%m-%d").date()
        start = datetime.strptime(record["effective_start"], "%Y-%m-%d").date()
        end = datetime.strptime(record["effective_end"], "%Y-%m-%d").date()
        if not start <= loss <= end:
            issues.append("Loss date falls outside the recorded policy period")
    except ValueError:
        issues.append("Confirm an exact loss date for policy review")
    if record["status"] != "active":
        issues.append("Policy status needs human review")
    normalize = lambda text: re.sub(r"[^a-z]", "", text.lower())
    if normalize(_insured_name(inspection)) != normalize(record["policyholder_name"]):
        issues.append("Insured name differs from the mock policyholder record")
    return issues


def normalize_policy_number(value: str) -> str:
    text = re.sub(r"[^A-Za-z0-9]", "", str(value or "")).upper()
    match = re.match(r"^([A-Z]+)([A-Z0-9]*)$", text)
    if match and match.group(2):
        prefix, tail = match.groups()
        tail = tail.replace("O", "0")
        if prefix.endswith("O") and (prefix[:-1] + "0" + tail) in POLICY_RECORDS:
            prefix = prefix[:-1] + "0"
        text = prefix + tail
    return text


def lookup_policy(policy_number: str) -> dict[str, Any]:
    key = normalize_policy_number(policy_number)
    if not key:
        return {
            "found": False,
            "policy_number": "",
            "message": "No policy number was provided. Ask the insured to read it from their ID card or renewal notice.",
        }
    record = POLICY_RECORDS.get(key)
    if record is None:
        return {
            "found": False,
            "policy_number": str(policy_number).strip(),
            "message": (
                "No policy matched that number. Ask the insured to confirm it digit by digit, "
                "or continue the inspection using their name and contact details."
            ),
        }
    return {"found": True, **record}


def policy_status_headline(record: dict[str, Any]) -> str:
    if not record.get("found"):
        return "Not found"
    status = str(record.get("status", "unknown")).lower()
    if status == "active":
        return "Active"
    if status == "lapsed":
        return "Lapsed - human review required"
    return status.title()


__all__ = ["POLICY_RECORDS", "lookup_policy", "normalize_policy_number", "policy_status_headline", "policy_review"]
