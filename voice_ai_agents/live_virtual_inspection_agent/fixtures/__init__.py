"""Offline fixture scenarios for Live Virtual Inspection demos and tests."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

FIXTURES_DIR = Path(__file__).resolve().parent


def list_fixtures() -> list[dict[str, str]]:
    items: list[dict[str, str]] = []
    for path in sorted(FIXTURES_DIR.glob("*/*.json")):
        data = json.loads(path.read_text())
        items.append(
            {
                "id": data["id"],
                "title": data["title"],
                "line": data.get("line", "home"),
                "peril_type": data.get("peril_type", "other"),
                "path": str(path.relative_to(FIXTURES_DIR)),
            }
        )
    return items


def load_fixture(fixture_id: str) -> dict[str, Any]:
    for path in FIXTURES_DIR.glob("*/*.json"):
        data = json.loads(path.read_text())
        if data.get("id") == fixture_id:
            return data
    raise KeyError(f"Unknown fixture: {fixture_id}")


__all__ = ["FIXTURES_DIR", "list_fixtures", "load_fixture"]
