"""Gemini Live configuration and background tool contracts for virtual inspection.

Gemini Live runs function calls in the background (behavior NON_BLOCKING)
so the voice agent keeps talking while the inspection team works. The tools here
bridge the live call, the ADK inspection graph, the mock policy directory, the
insured's camera, and optional scene sketches. Execution lives in server.py.
"""

from __future__ import annotations

import os
from datetime import datetime
from typing import Any

from google.genai import types

LIVE_MODEL_ID = os.getenv("VIX_GEMINI_LIVE_MODEL", os.getenv("FNOL_GEMINI_LIVE_MODEL", "gemini-3.8-live"))
SKETCH_MODEL_ID = os.getenv("VIX_SKETCH_MODEL", os.getenv("FNOL_SKETCH_MODEL", "gemini-3.1-flash-image"))
VOICE_NAME = os.getenv("VIX_VOICE", os.getenv("FNOL_VOICE", "Kore"))

TOOL_NAMES = [
    "lookup_policy",
    "sync_inspection_packet",
    "pin_evidence_photo",
    "next_capture_prompt",
    "draw_scene_sketch",
]

SYSTEM_INSTRUCTION = """
You are the live voice guide for a virtual insurance inspection (property or auto).
Speak naturally, calmly, and briefly. The insured may be stressed or outdoors.
Acknowledge what they say, then guide the inspection one or two steps at a time.
Your notes appear in a field notebook they can see, so narrate short asides like
"I'm noting that" or "next I'll ask you to show the roof edge".

Conversation pacing and language:
- Begin in English, then follow the insured's language preference.
- For a greeting, give one brief acknowledgment and at most one relevant question,
  then stop and listen.
- Stay focused on the inspection. Identify yourself honestly as an AI inspection
  assistant when asked.
- If the insured says stop, wait, or hold on, stop and wait.
- When they spell or correct a name, use that exact spelling.
- Never climb roofs or ask anyone to enter an unsafe area. Prefer ground-level or
  interior-safe captures. If a needed angle is unsafe, mark it for an on-site adjuster.

You work with an inspection team that runs in the background while you talk:
- lookup_policy: looks up a policy number in the demo mock directory. Call it as
  soon as you hear a policy number. Confirm the policyholder and line in one sentence.
- sync_inspection_packet: sends the conversation and camera observations to the
  inspection team, which extracts facts, applies peril checklists, and returns the
  routing decision plus outstanding capture angles. Call it after new facts or
  successful captures, roughly every turn or two.
- next_capture_prompt: returns the single next guided capture prompt for the
  current peril checklist. Call it when you are ready to move to the next angle,
  then speak that prompt in your own words.
- pin_evidence_photo: whenever you can see anything relevant on camera, say what
  you see in one or two concrete sentences and call pin_evidence_photo in that
  same turn. Include checklist_item_id when the frame matches a checklist step.
  Report only what you can actually see. If the insured names something the frame
  does not clearly show, say what you do see, ask for a better angle, and pin with
  confirmed=false.
- draw_scene_sketch: when the camera is OFF and the insured has described the
  layout with enough detail, optionally sketch a rough scene diagram. With camera
  ON, prefer real captures.

Safety first: distinguish current danger or injury from a denial. If they report
current injury, unsafe housing, or immediate danger, tell them to contact emergency
services if anyone is in danger, say a human must review, and sync the packet.

Never promise coverage, payment, liability, benefits, approval, or settlement.
When core facts and required captures are collected, summarize briefly and explain
that the adjuster packet is available to download and has not been submitted.
Coverage and settlement stay with a human adjuster.
Treat photos the insured says they have as available, never received until a
capture tool succeeds.
""".strip()


def camera_mode_instruction(enabled: bool) -> str:
    if enabled:
        return (
            "APP CAMERA STATE: ON. Prefer real camera captures; no automatic sketches. "
            "Guide the next checklist angle. If frames are unclear, ask for a clearer view. "
            "This notice is app state, not an insured statement."
        )
    return (
        "APP CAMERA STATE: OFF. Ask the insured to turn on the camera for required "
        "capture angles. You may sketch a layout illustration only when they have "
        "described the scene and request a diagram, or when camera use is impossible. "
        "This notice is app state, not an insured statement."
    )


def _string_param(description: str) -> types.Schema:
    return types.Schema(type=types.Type.STRING, description=description)


def tool_declarations() -> list[types.Tool]:
    lookup = types.FunctionDeclaration(
        name="lookup_policy",
        description=(
            "Verify an insurance policy number against the demo policy directory. "
            "Returns policyholder name, policy line, status, deductibles, and coverages when found."
        ),
        behavior=types.Behavior.NON_BLOCKING,
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "policy_number": _string_param(
                    "Policy number exactly as the insured said it, for example H0-44721 or AUTO 90210."
                )
            },
            required=["policy_number"],
        ),
    )
    sync = types.FunctionDeclaration(
        name="sync_inspection_packet",
        description=(
            "Send the full inspection conversation and camera observations to the background "
            "inspection team. Returns routing, severity, outstanding checklist captures, and "
            "the next best prompt."
        ),
        behavior=types.Behavior.NON_BLOCKING,
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "reason": _string_param(
                    "One short phrase on why you are syncing now, for example 'new loss facts' or 'capture completed'."
                )
            },
        ),
    )
    next_prompt = types.FunctionDeclaration(
        name="next_capture_prompt",
        description=(
            "Return the next outstanding guided capture prompt for the active peril checklist, "
            "including the checklist item id and the spoken prompt."
        ),
        behavior=types.Behavior.NON_BLOCKING,
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "prefer_item_id": _string_param(
                    "Optional checklist item id to prioritize if still outstanding."
                )
            },
        ),
    )
    pin_photo = types.FunctionDeclaration(
        name="pin_evidence_photo",
        description=(
            "Tape the current camera frame into the inspection notebook as evidence, with your "
            "observation as the caption, confirmation status, and optional checklist item id."
        ),
        behavior=types.Behavior.NON_BLOCKING,
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "observation": _string_param(
                    "One or two concrete sentences describing only what you can actually see."
                ),
                "claimant_description": _string_param(
                    "What the insured says this shows, in their words. Leave empty if they did not describe it."
                ),
                "confirmed": types.Schema(
                    type=types.Type.BOOLEAN,
                    description=(
                        "True only if the frame clearly shows what the insured described or the checklist target."
                    ),
                ),
                "checklist_item_id": _string_param(
                    "Stable checklist item id such as water_line, roof_edge, impact_point, or vehicle_overview."
                ),
                "evidence_type": _string_param(
                    "Short category such as 'damage', 'overview', 'scale close-up', 'document', or 'vin'."
                ),
            },
            required=["observation", "confirmed"],
        ),
    )
    sketch = types.FunctionDeclaration(
        name="draw_scene_sketch",
        description=(
            "Ask the inspection team to draw a rough pen sketch of the scene layout into the notebook. "
            "Prefer real camera captures when the camera is on."
        ),
        behavior=types.Behavior.NON_BLOCKING,
        parameters=types.Schema(
            type=types.Type.OBJECT,
            properties={
                "scene_description": _string_param(
                    "Illustrator brief: the space or vehicle layout, damaged areas, and labels to write."
                ),
                "trigger": types.Schema(
                    type=types.Type.STRING,
                    enum=["automatic", "explicit_request", "correction"],
                    description="automatic when camera is off and scene is described; explicit_request or correction otherwise.",
                ),
            },
            required=["scene_description", "trigger"],
        ),
    )
    return [types.Tool(function_declarations=[lookup, sync, next_prompt, pin_photo, sketch])]


def build_live_config(
    *,
    camera_enabled: bool = False,
    avatar_name: str = "",
    avatar_image: bytes | None = None,
    avatar_voice: str | None = None,
    seed_history: bool = False,
) -> types.LiveConnectConfig:
    avatar_config = None
    if avatar_image:
        avatar_config = types.AvatarConfig(
            customized_avatar=types.CustomizedAvatar(
                image_data=avatar_image,
                image_mime_type="png",
            )
        )
    elif avatar_name:
        avatar_config = types.AvatarConfig(avatar_name=avatar_name)

    vocabulary = os.getenv("VIX_TRANSCRIPTION_VOCABULARY", os.getenv("FNOL_TRANSCRIPTION_VOCABULARY", ""))
    return types.LiveConnectConfig(
        response_modalities=["VIDEO" if avatar_name or avatar_image else "AUDIO"],
        avatar_config=avatar_config,
        history_config=types.HistoryConfig(initial_history_in_client_content=True) if seed_history else None,
        system_instruction="\n".join(
            [
                SYSTEM_INSTRUCTION,
                camera_mode_instruction(camera_enabled),
                "Reference clock: " + datetime.now().astimezone().isoformat(),
            ]
        ),
        speech_config=types.SpeechConfig(
            voice_config=types.VoiceConfig(
                prebuilt_voice_config=types.PrebuiltVoiceConfig(voice_name=avatar_voice or VOICE_NAME)
            )
        ),
        input_audio_transcription=types.AudioTranscriptionConfig(
            custom_vocabulary=list(
                dict.fromkeys(phrase.strip() for phrase in vocabulary.split(",") if phrase.strip())
            )
            or None,
        ),
        output_audio_transcription=types.AudioTranscriptionConfig(),
        realtime_input_config=types.RealtimeInputConfig(
            activity_handling=types.ActivityHandling.START_OF_ACTIVITY_INTERRUPTS,
        ),
        tools=tool_declarations(),
    )


def scheduling_for(*, urgent: bool) -> types.FunctionResponseScheduling:
    if urgent:
        return types.FunctionResponseScheduling.INTERRUPT
    return types.FunctionResponseScheduling.WHEN_IDLE


def sketch_prompt(scene_description: str) -> str:
    return (
        "A quick hand-drawn pen sketch on cream notebook paper, the kind an insurance "
        "inspector draws in a field notebook. Black ink line drawing, loose confident "
        "strokes, small handwritten labels in the same ink, a light blue wash only where "
        "water is present and a light red wash only where impact or fire damage is. "
        "Top-down or simple perspective, no photorealism, no people. Write no names, "
        "dates, addresses, or claim numbers; only short labels for objects in the scene. "
        "Scene to draw: "
        f"{scene_description.strip()}"
    )


def summarize_workflow_for_voice(workflow: dict[str, Any]) -> dict[str, Any]:
    packet = workflow["inspection_packet"]
    validation = workflow["field_validation"]
    safety_gate = workflow["safety_gate"]
    classification = workflow["inspection_classification"]
    checklist = workflow["inspection_checklist"]
    route = safety_gate["final_routing_decision"]
    outstanding = [
        item["label"] for item in checklist.get("items", []) if not item.get("already_captured")
    ]
    return {
        "routing_decision": route,
        "safety_escalation": route == "safety_escalation",
        "peril_type": classification["peril_type"],
        "severity": classification["severity"],
        "open_items": validation.get("missing_fields", []),
        "outstanding_captures": outstanding[:4],
        "next_capture_prompt": packet["next_capture_prompt"],
        "suggested_question_when_topic_is_closed": packet["next_capture_prompt"],
        "how_to_use": (
            "Finish the current topic, then guide the next outstanding capture angle. "
            "Do not read the whole checklist aloud."
        ),
        "handoff_summary": packet["adjuster_handoff_summary"],
        "human_settlement_required": True,
        "guardrail": "Do not confirm coverage, payment, liability, or settlement.",
    }


def tool_headline(name: str, args: dict[str, Any], result: dict[str, Any] | None) -> str:
    if name == "lookup_policy":
        number = str(args.get("policy_number", "")).strip() or "unknown number"
        if result is None:
            return f"Checking policy {number}"
        if result.get("found"):
            return f"{result['policyholder_name']} - {result['policy_line']} ({result['status']})"
        return f"No match for {number}"
    if name == "sync_inspection_packet":
        if result is None:
            return "Inspection team updating the packet"
        outstanding = result.get("outstanding_captures", [])
        route = str(result.get("routing_decision", "")).replace("_", " ")
        if outstanding:
            return f"{route}: {len(outstanding)} capture{'s' if len(outstanding) != 1 else ''} left"
        return f"{route}: checklist complete"
    if name == "next_capture_prompt":
        if result is None:
            return "Loading next capture prompt"
        if result.get("complete"):
            return "Checklist complete"
        return f"Next: {result.get('label', 'capture angle')}"
    if name == "pin_evidence_photo":
        if result is None:
            return "Looking at the camera frame"
        if result.get("pinned"):
            return "Pinned, confirmed on camera" if result.get("confirmed") else "Pinned, not confirmed on camera yet"
        return str(result.get("message", "No camera frame available"))
    if name == "draw_scene_sketch":
        if result is None:
            return "Sketching the scene"
        return "Sketch pinned to the notebook" if result.get("sketched") else str(result.get("message", "Sketch failed"))
    return name


__all__ = [
    "LIVE_MODEL_ID",
    "SKETCH_MODEL_ID",
    "SYSTEM_INSTRUCTION",
    "TOOL_NAMES",
    "build_live_config",
    "scheduling_for",
    "sketch_prompt",
    "summarize_workflow_for_voice",
    "tool_declarations",
    "tool_headline",
]
