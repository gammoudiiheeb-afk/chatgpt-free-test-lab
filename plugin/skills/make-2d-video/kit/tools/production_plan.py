"""Native semantic production-plan compiler (v060 development, contract schema 1).

The calling director authors intent; this deterministic compiler does not perform
LLM inference, create assets, render scenes, grant approvals, or mutate projects.
"""
import argparse
import bisect
import hashlib
import json
import math
import re
import sys
from collections import defaultdict
from pathlib import Path

from production_safety import preflight, project_snapshot, timeline
from version_guard import verify_installed

ROOT = Path(__file__).resolve().parent.parent
SCHEMA_PATH = ROOT / "planning" / "production-plan.schema.json"
EPS = 1e-6
NATIVE = {"hold", "walk", "sit", "stand", "handle-prop", "open-door"}
ADVANCED = NATIVE | {"run"}
TARGET_KIND = {"sit": "seat", "handle-prop": "vessel", "open-door": "door"}
PROVENANCE = {"asr", "asr_matched", "provided", "estimated", "unknown"}


class PlanError(ValueError):
    pass


def require(condition, message):
    if not condition:
        raise PlanError(message)


def strict_json(path):
    def pairs(items):
        result = {}
        for key, value in items:
            require(key not in result, "Duplicate JSON key: " + key)
            result[key] = value
        return result

    def reject(value):
        raise PlanError("Non-finite JSON constant: " + value)

    return json.loads(Path(path).read_text(encoding="utf-8-sig"),
                      object_pairs_hook=pairs, parse_constant=reject)


def canonical(obj):
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, allow_nan=False,
                      separators=(",", ":")).encode("utf-8")


def fingerprint(obj):
    return hashlib.sha256(canonical(obj)).hexdigest()


def numeric(value):
    try:
        return type(value) in (int, float) and math.isfinite(value)
    except OverflowError:
        return False


def validate_shape(value, spec, path="$"):
    """Validate exactly the JSON Schema keywords used by our bundled schema.
    No external package or implicit coercion; unknown schema keywords fail closed.
    """
    supported = {"$schema", "title", "description", "type", "properties", "required",
                 "additionalProperties", "items", "minItems", "maxItems",
                 "minLength", "maxLength", "minimum", "enum", "const", "pattern"}
    require(set(spec) <= supported, path + ": unsupported schema keyword")
    if "const" in spec:
        require(type(value) is type(spec["const"]) and value == spec["const"],
                path + ": unexpected constant")
    if "enum" in spec:
        require(any(type(value) is type(x) and value == x for x in spec["enum"]),
                path + ": unsupported value")
    kind = spec.get("type")
    if kind:
        valid = {"object": isinstance(value, dict), "array": isinstance(value, list),
                 "string": isinstance(value, str), "number": numeric(value),
                 "integer": type(value) is int}
        require(kind in valid and valid[kind], path + ": expected " + kind)
    if kind == "object":
        properties = spec["properties"]
        require(set(spec["required"]) <= set(value), path + ": missing required fields: " +
                ", ".join(sorted(set(spec["required"]) - set(value))))
        if spec.get("additionalProperties") is False:
            require(set(value) <= set(properties), path + ": unknown fields: " +
                    ", ".join(sorted(set(value) - set(properties))))
        for key, child in value.items():
            if key in properties:
                validate_shape(child, properties[key], path + "." + key)
    if kind == "array":
        require(spec.get("minItems", 0) <= len(value) <= spec.get("maxItems", float("inf")),
                path + ": invalid array length")
        for i, child in enumerate(value):
            validate_shape(child, spec["items"], path + "[" + str(i) + "]")
    if kind == "string":
        require(spec.get("minLength", 0) <= len(value) <= spec.get("maxLength", float("inf"))
                and bool(value.strip()), path + ": empty or oversized text")
        if "pattern" in spec:
            require(re.fullmatch(spec["pattern"], value) is not None, path + ": invalid pattern")
    if "minimum" in spec:
        require(numeric(value) and value >= spec["minimum"], path + ": below minimum")


def index_by_id(rows, label):
    result = {}
    for row in rows:
        require(row["id"] not in result, label + ": duplicate ID " + row["id"])
        result[row["id"]] = row
    return result


def validate_span(cue, duration, label):
    require(cue["end"] > cue["start"] and cue["end"] <= duration + EPS,
            label + ": interval must have positive duration and stay within shot")


def caption_contrast(color):
    """Contrast against the actual opaque #11131a caption backing."""
    def luminance(value):
        rgb = [int(value[i:i+2], 16)/255 for i in (1, 3, 5)]
        c = [x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in rgb]
        return .2126*c[0]+.7152*c[1]+.0722*c[2]
    return (luminance(color)+.05)/(luminance("#11131a")+.05)


def compile_plan(cfg, story, words_document, proposal, source_hashes, voice_seconds=None):
    """Compile a versioned plan without changing any source. All shot times are
    inherited from story/shots.json and all word timings from timeline/words.json.
    """
    validate_shape(proposal, strict_json(SCHEMA_PATH))
    require(isinstance(cfg, dict) and isinstance(story, dict)
            and isinstance(words_document, dict), "Invalid source objects")
    technical = timeline(cfg, story)
    duration = technical["duration"]
    if voice_seconds is not None:
        require(numeric(voice_seconds) and 0 < voice_seconds <= duration + 1/48000,
                "Original narration exceeds storyboard duration")
    require(isinstance(source_hashes, dict), "Expected source fingerprints")
    for key, value in source_hashes.items():
        require(isinstance(key, str) and isinstance(value, str)
                and re.fullmatch(r"[0-9a-f]{64}", value), "Invalid source fingerprint")
    require(type(cfg.get("captions", False)) is bool, "captions must be boolean")
    caption_enabled = cfg.get("captions", False)
    words = words_document.get("words")
    require(isinstance(words, list) and bool(words), "No timed narration words")
    warnings = []
    starts = [shot["start"] for shot in story["shots"]]
    assigned = [[] for _ in starts]
    normalized_words = []
    prev_start, prev_end = -1, -1
    uncertain, overlap, cross_cut = [], [], []
    for i, word in enumerate(words):
        require(isinstance(word, dict) and isinstance(word.get("word"), str)
                and bool(word["word"].strip()), "Invalid timed word " + str(i))
        a, b = word.get("start"), word.get("end")
        require(numeric(a) and numeric(b) and 0 <= a <= b <= duration + EPS
                and a < duration and a >= prev_start, "Invalid word timing " + str(i))
        origin = word.get("timing", "unknown")
        require(isinstance(origin, str) and origin in PROVENANCE,
                "Unsupported timing provenance at word " + str(i))
        if origin in ("estimated", "unknown") or a == b:
            uncertain.append(i)
        if a < prev_end:
            overlap.append(i)
        shot_index = bisect.bisect_right(starts, a) - 1
        assigned[shot_index].append(i)
        if b > story["shots"][shot_index]["end"] + EPS:
            cross_cut.append(i)
        normalized_words.append({"index": i, "word": word["word"], "start": a,
                                 "end": b, "timing": origin})
        prev_start, prev_end = a, max(prev_end, b)
    for code, indices in (("TIMING_UNCERTAIN", uncertain), ("TIMING_OVERLAP", overlap),
                          ("WORD_CROSSES_CUT", cross_cut)):
        if indices:
            warnings.append({"code": code, "words": indices})
    cast = index_by_id(proposal["cast"], "cast")
    sets = index_by_id(proposal["sets"], "sets")
    props = {key: index_by_id(row["props"], key + ".props") for key, row in sets.items()}
    declared = index_by_id(proposal["shots"], "shots")
    require(list(declared) == [s["id"] for s in story["shots"]],
            "Proposal shot IDs/order must exactly match storyboard")
    rows = []
    from audio_sync_contract import validate_audio_intent
    validate_audio_intent(proposal)
    safe_zone = [0.06, 0.08, 0.94, 0.24] if cfg.get("aspect", "16:9") == "9:16" else [0.06, 0.72, 0.94, 0.94]
    for pos, shot in enumerate(story["shots"]):
        sid, start, end = shot["id"], shot["start"], shot["end"]
        p = declared[sid]
        span = end - start
        label = sid + ": "
        require(p["set"] in sets, label + "unknown set")
        require(shot.get("set") is None or shot["set"] == p["set"],
                label + "proposal set conflicts with storyboard")
        shot_props = props[p["set"]]
        actors = p["cast"]
        require(len(actors) == len(set(actors)) and all(a in cast for a in actors),
                label + "unknown or duplicate cast")
        require(not set(actors).intersection(shot_props)
                and "environment" not in actors and "environment" not in shot_props,
                label + "ambiguous or reserved target ID")
        targets = set(actors) | set(shot_props) | {"environment"}
        require(p["camera"]["target"] in targets, label + "unknown camera target")
        adaptive = p["camera"].get("adaptive")
        if adaptive is not None:
            selected = [p["camera"]["target"], *adaptive["secondary_targets"]]
            require(len(set(selected)) == len(selected) and set(selected) <= targets,
                    label + "invalid adaptive camera targets")
            require(adaptive["mode"] != "two" or len(selected) >= 2,
                    label + "two camera requires two targets")
            require(adaptive["mode"] != "insert" or len(selected) == 1,
                    label + "insert camera requires exactly one target")
            anchor = adaptive["anchor"]
            ax = anchor["x"] - adaptive["facing"] * adaptive["look_room"]
            top = safe_zone[3] if caption_enabled and cfg.get("aspect", "16:9") == "9:16" else .06
            bottom = 1 - safe_zone[1] if caption_enabled and cfg.get("aspect", "16:9") != "9:16" else .06
            require(0 <= adaptive["look_room"] <= .25 and .06 < ax < .94
                    and top < anchor["y"] < 1 - bottom and 0 < anchor["x"] < 1,
                    label + "adaptive composition anchor outside safe frame")
            require(isinstance(shot.get("camera"), dict) and shot["camera"].get("version") == 2,
                    label + "adaptive camera requires storyboard Camera V2")
            if adaptive["join"] == "match":
                prev = proposal["shots"][pos - 1] if pos else None
                previous = prev["camera"].get("adaptive") if prev else None
                require(previous is not None and prev["set"] == p["set"]
                        and bool(set(selected) & set([prev["camera"]["target"], *previous["secondary_targets"]])),
                        label + "match requires previous adaptive shot in same set with shared target")
        route = p["route"]["kind"]
        require(route != "blocked", label + "blocked route: " + p["route"]["reason"])
        if route == "native-director":
            require(isinstance(shot.get("camera"), dict) and shot["camera"].get("version") == 2,
                    label + "native director requires storyboard Camera V2")
            require(len(actors) == 1 and 0.25 <= span <= 90 and len(p["actions"]) <= 100,
                    label + "native director requires one actor, 0.25-90s and at most 100 beats")
        acting = p.get("acting")
        if acting is not None:
            require(route == "native-director", label + "Acting V2 requires native-director route")
            if acting["initial_pose"] == "seated":
                require(acting.get("seat") in shot_props and shot_props[acting["seat"]]["kind"] == "seat",
                        label + "seated start requires declared seat")
            else:
                require("seat" not in acting, label + "standing start cannot specify seat")
        tracks = defaultdict(list)
        for action in p["actions"]:
            require(action["actor"] in actors, label + "unknown acting subject")
            validate_span(action, span, label + "action")
            if "target" in action:
                require(action["target"] in targets, label + "unknown action target")
            if route == "native-director":
                kind = action["kind"]
                require(kind in (ADVANCED if acting else NATIVE), label + "unsupported native action: " + kind)
                require("hand" not in action or (acting and kind in ("handle-prop", "open-door")),
                        label + "hand selection requires Acting V2 contact")
                require(action["end"] - action["start"] >= 0.15 - EPS,
                        label + "native beat shorter than 0.15s")
                if kind in TARGET_KIND:
                    target = shot_props.get(action.get("target"))
                    allowed = ("vessel", "bag") if acting and kind == "handle-prop" else (TARGET_KIND[kind],)
                    require(target is not None and target["kind"] in allowed,
                            label + kind + " requires " + " or ".join(allowed) + " target")
            tracks[action["actor"]].append(action)
        for actor in actors:
            cursor = 0.0
            seated = bool(acting and acting["initial_pose"] == "seated")
            opened = set()
            require(bool(tracks[actor]), label + "missing action track for " + actor)
            for action in tracks[actor]:
                require(abs(action["start"] - cursor) <= EPS,
                        label + "action gap/overlap for " + actor)
                cursor = action["end"]
                if route == "native-director":
                    kind = action["kind"]
                    if kind == "sit":
                        require(not seated, label + "sit while already seated")
                        seated = True
                    elif kind == "stand":
                        require(seated, label + "stand without prior sit")
                        seated = False
                    elif kind in ("walk", "run", "open-door"):
                        require(not seated, label + kind + " while seated")
                        if kind == "open-door":
                            require(action["target"] not in opened, label + "door already opened")
                            opened.add(action["target"])
            require(abs(cursor - span) <= EPS, label + "action track does not cover shot")
        # Native feasibility of geometric reach, depth and contact is checked by the
        # existing engine compiler at implementation, not by this semantic planner.
        warnings.append({"code": "CUSTOM_IMPLEMENTATION_REQUIRED" if route == "custom-native"
                         else "NATIVE_GEOMETRY_VALIDATION_REQUIRED", "shot": sid})
        for kind in ("vfx", "sound"):
            for cue in p[kind]:
                validate_span(cue, span, label + kind)
        seen = []
        caption_track = []
        typography = p.get("typography")
        if typography:
            require(caption_enabled and shot.get("captions") is not False,
                    label + "kinetic typography requires enabled captions")
            require(adaptive is not None and isinstance(shot.get("camera"), dict)
                    and shot["camera"].get("version") == 2,
                    label + "kinetic typography requires adaptive Camera V2")
            protected = set([p["camera"]["target"], *adaptive["secondary_targets"]])
            require(set(actors) <= protected, label + "protect every declared cast member")
            require(all(a.get("target") in protected for a in p["actions"]
                        if a["kind"] in ("sit", "handle-prop", "open-door")),
                    label + "protect contact targets in adaptive camera")
            transition = shot.get("in") or {"type": "cut"}
            require(isinstance(transition, dict) and transition.get("type", "cut") == "cut",
                    label + "kinetic typography requires cut scene transitions")
            require(caption_contrast(typography["active_color"]) >= 4.5,
                    label + "active color contrast below 4.5:1")
            require(not set(assigned[pos]) & set(cross_cut),
                    label + "kinetic word crosses shot boundary; adjust the cut")
        require(caption_enabled or not p["captions"], label + "captions disabled in config")
        for cue in p["captions"]:
            refs = cue["words"]
            require(all(b == a + 1 for a, b in zip(refs, refs[1:]))
                    and set(refs) <= set(assigned[pos]),
                    label + "caption references must be contiguous assigned words")
            require(len(cue["emphasis"]) == len(set(cue["emphasis"]))
                    and set(cue["emphasis"]) <= set(refs),
                    label + "invalid emphasis references")
            seen.extend(refs)
            selected = [normalized_words[i] for i in refs]
            require("word_colors" not in cue or typography is not None,
                    label + "word colors require kinetic typography")
            if typography:
                require(len(refs) <= 8, label + "split kinetic cues to at most eight words")
                require(all(w["end"] > w["start"] and not any(c in w["word"] for c in "\r\n\t")
                            for w in selected), label + "kinetic words need positive timing and single-line tokens")
                require(not caption_track or selected[0]["start"] >= caption_track[-1]["end"],
                        label + "kinetic cues overlap; regroup timed words")
                palette = cue.get("word_colors", [])
                indices = [x["word"] for x in palette]
                require(len(indices) == len(set(indices)) and set(indices) <= set(cue["emphasis"]),
                        label + "word colors must refer to unique emphasized words")
                require(all(caption_contrast(c) >= 4.5 for c in [cue["color"], *[x["color"] for x in palette]]),
                        label + "caption color contrast below 4.5:1")
            caption_track.append({**cue, "text": " ".join(w["word"] for w in selected),
                                  "start": selected[0]["start"],
                                  "end": max(w["end"] for w in selected),
                                  "timing": [w["timing"] for w in selected]})
        if caption_enabled:
            require(seen == assigned[pos], label + "caption coverage/order does not match narration")
        rows.append({**p, "start": start, "end": end, "duration": span,
                     "narration": {"word_indices": assigned[pos],
                                   "text": " ".join(normalized_words[i]["word"] for i in assigned[pos])},
                     "captions": caption_track, "previous_shot": story["shots"][pos-1]["id"] if pos else None,
                     "next_shot": story["shots"][pos+1]["id"] if pos+1 < len(starts) else None})
    binding = [{"id": s["id"], "start": s["start"], "end": s["end"], "line": s.get("line")}
               for s in story["shots"]]
    return {"schema": 1, "status": "INTENT_VALIDATED_NOT_RENDER_READY", "format": {
                "aspect": cfg.get("aspect", "16:9"), "fps": technical["fps"],
                "width": technical["width"], "height": technical["height"],
                "duration": duration, "frames": technical["frames"], "caption_safe_zone": safe_zone,
                "captions": caption_enabled},
            "inputs": {"files": dict(sorted(source_hashes.items())),
                       "storyboard_sha256": fingerprint(binding),
                       "timeline_sha256": fingerprint(words_document),
                       "proposal_sha256": fingerprint(proposal), "voice_seconds": voice_seconds},
            "narrative": proposal["narrative"], "cast": proposal["cast"], "sets": proposal["sets"],
            "words": normalized_words, "shots": rows, "warnings": warnings,
            "requires": ["managed storyboard approval", "stage-specific implementation",
                         "native geometry/asset validation", "visual and audio review"]}


def compile_project(project, proposal_path):
    return compile_project_data(project, strict_json(proposal_path))


def compile_project_data(project, proposal):
    require(verify_installed(ROOT)["status"] == "PASS", "Version Guard failed")
    root = Path(project).resolve()
    cfg = strict_json(root / "config.json")
    story = strict_json(root / "story/shots.json")
    words = strict_json(root / "timeline/words.json")
    require(isinstance(cfg, dict) and isinstance(cfg.get("voiceover"), str)
            and cfg["voiceover"].startswith("input/"), "Original voice in input/ is required")
    result = preflight(root)
    sources = result["sources"]
    require(result["voice"] is not None, "Original narration required")
    required = [cfg["voiceover"], "timeline/words.json"]
    if cfg.get("script") is not None:
        require(isinstance(cfg["script"], str) and cfg["script"].startswith("input/"),
                "Script must reside in input/")
        required.append(cfg["script"])
    require(all(p in sources for p in required), "Missing authoritative source file")
    # Detect concurrent edits between parsing, preflight and compilation.
    require(cfg == strict_json(root / "config.json") and story == strict_json(root / "story/shots.json")
            and words == strict_json(root / "timeline/words.json"), "Inputs changed during preflight")
    plan = compile_plan(cfg, story, words, proposal, {p: sources[p] for p in required},
                        result["voice"]["seconds"])
    require(sources == project_snapshot(root), "Project sources changed during compilation")
    return plan


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["compile", "validate"])
    parser.add_argument("--project", required=True)
    parser.add_argument("--proposal", required=True)
    args = parser.parse_args(argv)
    try:
        plan = compile_project(args.project, args.proposal)
        if args.command == "validate":
            plan = {"status": plan["status"], "shots": len(plan["shots"]),
                    "format": plan["format"], "warnings": plan["warnings"]}
        print(json.dumps(plan, ensure_ascii=False, sort_keys=True, indent=2, allow_nan=False))
        return 0
    except (OSError, ValueError, TypeError, KeyError, RuntimeError, OverflowError) as exc:
        print("Production Planner BLOCKED: " + str(exc), file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
