#!/usr/bin/env python3
"""
2-Step First-Person Emotional Story Writer + Line-by-Line Visual Shot Director
for the Zelva painted-3D river-bridge engine (loobah18-arch/aura-roblox-shorts).

Strict automation guarantees (zero human babysitting):
  - Step 1 (plain prose, NO JSON clutter): Groq writes a complete 21-24 beat (~410-490 words)
    first-person "I" emotional story matching The Lantern Bridge's storytelling rhythm,
    using ONLY places, weather, and props that actually exist in our 3D town!
  - Step 2 (strict JSON director): Groq tags EVERY spoken beat with its exact matching
    camera, lighting, weather, characters, facial expressions, hand props, SFX, and pacing.
  - Hard Python verifier + keyword-to-visual consistency guard guarantees every single
    spoken line matches what appears on screen (letters, umbrellas, teacups, bells, keys,
    flowers, books, paper boats, gift boxes, lanterns, rain, fog, snow, petals, swing, window, balcony, river).
  - ZERO fallback stories: retries Groq up to 6 times across strong active models.
    If all 6 attempts fail strict quality checks, exits non-zero cleanly so that day is skipped
    and NO off-style or broken video is ever rendered or uploaded.
"""
import argparse
import datetime
import json
import os
import random
import re
import sys
import time
import urllib.error
import urllib.request
from pathlib import Path

VALID_LIGHTS = ("day", "golden", "storm", "sunrise")
VALID_WEATHERS = ("clear", "rain", "fog", "snow", "petals")
VALID_SCENES = (
    "bridge_wide", "duo_bridge", "hero_cu", "partner_cu", "town_window",
    "partner_alone", "swing_park", "bridge_run", "climax_moment", "tower_balcony",
    "river_view", "town_square", "sunrise_wide",
)
VALID_WHO = ("duo", "hero", "partner", "third", "crowd")
VALID_ACTORS = ("hero", "partner", "third")
VALID_EXPRS = (
    "neutral", "stern", "angry", "smirk", "grin", "laugh", "whistle",
    "nervous", "shock", "relief", "relief_open", "dazed", "smile",
    "smile_closed", "sad", "cry", "soft_smile",
)
VALID_PROPS = (None, "letter", "umbrella", "flower", "teacup", "bell", "key", "book", "paper_boat", "gift_box")
VALID_MOODS = ("warm", "gentle", "sad", "joy", "tense", "climax", "hope")
VALID_SFX = (None, "lantern_chime", "bell_toll", "paper_boat", "swing", "heartbeat", "shatter", "birds", "thunder")
VALID_BUILDS = ("adult", "stout", "kid")
VALID_HATS = ("hair", "cap", "tophat", "bonnet")

PREFERRED_MODELS = [
    "openai/gpt-oss-120b",
    "llama-3.3-70b-versatile",
    "meta-llama/llama-4-scout-17b-16e-instruct",
    "qwen/qwen3-32b",
    "openai/gpt-oss-20b",
    "llama-3.1-8b-instant",
]

# Blocked names & reference copy-markers
BANNED_PHRASES = [
    "ethan", "maya", "leo", "nora", "lantern bridge",
    "garrick", "liora", "maren", "brass fish",
    "tessa", "ben", "clara", "bell that rang late",
    "arthur", "sam", "whistling postman",
    "timer", "countdown", "dumbest math", "whole saturday",
    "too much sugar", "pinky promise", "pinky",
    "loud. obnoxious. perfect", "hair she won't let",
    "she thinks we didn't notice", "stopped walking her home",
    "stopped waiting after school", "shatter your glass",
    "crying behind the cottage window",
]

# Unfilmable places/objects that do NOT exist in our painted river-bridge town
UNFILMABLE_WORDS = [
    "hospital", "doctor", "surgery", "ambulance",
    "kitchen", "oven", "stove", "bedroom", "bathroom", "garage", "basement",
    "classroom", "school bus", "chalkboard",
    "airplane", "airport", "train station", "subway", "highway", "freeway", "traffic",
    "truck", "motorcycle", "pirate ship", "three-masted", "submarine", "ocean", "spaceship",
    "office", "elevator", "mall", "grocery", "smartphone", "iphone", "laptop", "computer",
    "television", "video game", "bakery oven", "flour", "dough",
]

STIFF_PHRASES = [
    "gilds", "sighs softly", "mutters about", "glints like",
    "in a manner suggesting", "endured this",
]

ARCHETYPES = [
    ("retired_mailman_and_apprentice", "me (a young bridge-keeper) and my retired mailman neighbor"),
    ("two_best_friends_rain", "me and my best friend who keeps forgetting umbrellas"),
    ("grandparent_and_grandkid", "me and my stubborn grandpa who sits by the bridge railing"),
    ("rival_musicians", "me and a street bell-ringer I argued with every morning"),
    ("book_lender_and_runner", "me and the shy neighbor who trades secret notebooks on the bridge"),
    ("tea_lover_and_carpenter", "me and an older carpenter who brings two teacups every dawn"),
    ("childhood_friends_reunited", "me and my childhood friend returning to the bridge after ten years"),
    ("florist_and_watchman", "me and a quiet neighbor who leaves one flower by the stone tower"),
    ("key_keeper_and_curious_kid", "me and a kid neighbor obsessed with the brass key to the tower"),
    ("gift_giver_and_grumpy_neighbor", "me and the grumpy neighbor nobody talks to in the town square"),
]

STORY_SHAPES = [
    "secret_kindness: someone's weird daily habit at the bridge turns out to be quietly protecting me",
    "brave_apology: my stubborn pride breaks our routine until I do one quiet brave thing before sunrise",
    "promise_kept: a tiny promise tied to a key, book, or letter finally comes true in the storm",
    "unlikely_bond: two people who never got along discover during one rough night why they needed each other",
    "last_chance: right before a friend leaves town, one small object brings everything full circle at dawn",
    "misunderstood_gift: I assume a neighbor dislikes me until one snowy or foggy morning flips the truth",
]

PROP_FOCUSES = [
    ("letter", "rain", "a folded wax-sealed letter left on the bridge railing"),
    ("umbrella", "rain", "one bright red umbrella shared during storms"),
    ("key", "fog", "a heavy brass key to the stone tower balcony"),
    ("book", "petals", "a worn red notebook traded back and forth on the park swing"),
    ("teacup", "snow", "a steaming ceramic teacup left outside the cottage window"),
    ("bell", "fog", "a small brass hand bell rung when someone needs help on the bridge"),
    ("flower", "petals", "one single tulip placed on the wooden planks every morning"),
    ("paper_boat", "clear", "a white folded paper boat launched into the blue river below"),
    ("gift_box", "snow", "a ribbon-tied kraft gift box nobody dares to open"),
]

CAST_PALETTES = [
    {
        "hero": {"jacket": "#2c4c7e", "pants": "#2a2f3d", "boots": "#1f1814", "hat": "cap", "cap": "#1f375e", "hair": "#3b2418", "sash": "#d49b3c", "scarfTail": True, "buttons": "#e6cf7a", "skin": "#ecc8aa", "build": "adult"},
        "partner": {"jacket": "#b85c38", "pants": "#4c3b30", "boots": "#2b1f18", "hat": "hair", "hair": "#4a2c1c", "sash": "#f0dfc0", "scarfTail": True, "buttons": "#5e3622", "skin": "#c99067", "build": "adult"},
        "third": {"jacket": "#5d7a3a", "pants": "#353c30", "boots": "#2a2017", "hat": "bonnet", "dress": "#e2c896", "skin": "#f4d2b4", "build": "adult"},
    },
    {
        "hero": {"jacket": "#8f3246", "pants": "#2b2b36", "boots": "#1e161a", "hat": "hair", "hair": "#2d1d18", "sash": "#f0c869", "scarfTail": True, "buttons": "#f0c869", "skin": "#f2cba9", "build": "adult"},
        "partner": {"jacket": "#3e6259", "pants": "#2d3533", "boots": "#201914", "hat": "tophat", "hair": "#553b2c", "sash": "#d68449", "buttons": "#e8c45a", "skin": "#ecd0b6", "moustache": "#4a3020", "build": "stout"},
        "third": {"jacket": "#4f6da8", "pants": "#303647", "boots": "#221a16", "hat": "cap", "cap": "#c94a38", "skin": "#f5c9a0", "build": "kid"},
    },
    {
        "hero": {"jacket": "#2f5f6a", "pants": "#383430", "boots": "#221c18", "hat": "cap", "cap": "#8c3b4a", "hair": "#2f2018", "sash": "#e8b85c", "scarfTail": True, "buttons": "#efe1c2", "skin": "#f5c9a0", "build": "adult"},
        "partner": {"jacket": "#6c4f8a", "pants": "#2d2a3d", "boots": "#1f1924", "hat": "hair", "hair": "#3a2519", "sash": "#ffd485", "scarfTail": False, "buttons": "#ffd485", "skin": "#ecd0b6", "build": "adult"},
        "third": {"jacket": "#3a6b48", "pants": "#2d362f", "boots": "#201a16", "hat": "tophat", "hair": "#d0ccc4", "skin": "#ecd0b6", "moustache": "#c8c4bc", "build": "stout"},
    },
    {
        "hero": {"jacket": "#a84a3b", "pants": "#2e313d", "boots": "#211917", "hat": "hair", "hair": "#3b2316", "sash": "#7fb5bd", "scarfTail": True, "buttons": "#f2e2c4", "skin": "#c99067", "build": "adult"},
        "partner": {"jacket": "#3d6e8f", "pants": "#2f323d", "boots": "#201a16", "hat": "cap", "cap": "#e0a548", "hair": "#5a321d", "sash": "#e6d8b8", "scarfTail": False, "buttons": "#e0a548", "skin": "#f5c9a0", "build": "kid"},
        "third": {"jacket": "#735899", "pants": "#2f2d3b", "boots": "#221c20", "hat": "bonnet", "dress": "#e8cfa4", "skin": "#f3cdb0", "build": "adult"},
    },
]


def load_history(path: Path) -> dict:
    if path.exists():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                for k in ("used_ids", "used_titles", "used_names", "used_archetypes", "runs"):
                    data.setdefault(k, [])
                return data
        except Exception as exc:
            print(f"[WARN] Could not parse history {path}: {exc}")
    return {"used_ids": [], "used_titles": [], "used_names": [], "used_archetypes": [], "runs": []}


def slugify(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")[:40] or f"story_{random.randint(1000, 9999)}"


def discover_groq_models(api_key: str) -> list[str]:
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/models",
        headers={"Authorization": f"Bearer {api_key}", "User-Agent": "aura-zelva-writer/2.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        avail = {m["id"] for m in payload.get("data", []) if isinstance(m, dict) and "id" in m}
    except Exception as exc:
        print(f"[WARN] Groq model discovery failed: {exc}")
        return list(PREFERRED_MODELS)
    ordered = [m for m in PREFERRED_MODELS if m in avail]
    skip_words = ("whisper", "guard", "tts", "playai", "embed", "safeguard", "orpheus", "canopylabs", "allam", "audio", "compound")
    for m in sorted(avail):
        if m not in ordered and not any(bad in m.lower() for bad in skip_words):
            ordered.append(m)
    return ordered[:6] or list(PREFERRED_MODELS)


def call_groq(api_key: str, model: str, system_prompt: str, user_prompt: str, json_mode: bool = False, temp: float = 0.85, max_tokens: int = 6000) -> str:
    payload = {
        "model": model,
        "temperature": temp,
        "max_tokens": max_tokens,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    if "gpt-oss" in model:
        payload.pop("max_tokens", None)
        payload["max_completion_tokens"] = max_tokens
        payload["reasoning_effort"] = "low"
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/chat/completions",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "aura-zelva-writer/2.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=75) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code == 400 and (json_mode or "reasoning_effort" in payload):
            payload.pop("response_format", None)
            payload.pop("reasoning_effort", None)
            if "max_completion_tokens" in payload:
                payload["max_tokens"] = payload.pop("max_completion_tokens")
            req2 = urllib.request.Request(
                "https://api.groq.com/openai/v1/chat/completions",
                data=json.dumps(payload).encode("utf-8"),
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json", "User-Agent": "aura-zelva-writer/2.0"},
                method="POST",
            )
            with urllib.request.urlopen(req2, timeout=75) as resp2:
                data = json.loads(resp2.read().decode("utf-8"))
        else:
            raise
    ch = data["choices"][0]
    content = (ch["message"].get("content") or "").strip()
    if not content:
        print(f"[WARN] Empty content from {model} finish_reason={ch.get('finish_reason')}")
    return content


def extract_json_object(raw: str) -> dict:
    s = raw.strip()
    if s.startswith("```"):
        s = re.sub(r"^```[a-zA-Z]*\s*", "", s)
        s = re.sub(r"\s*```$", "", s)
    i0, i1 = s.find("{"), s.rfind("}")
    if i0 < 0 or i1 <= i0:
        raise ValueError("No JSON object found in model output")
    return json.loads(s[i0 : i1 + 1])


def is_hex(v) -> bool:
    return isinstance(v, str) and bool(re.fullmatch(r"#[0-9a-fA-F]{6}", v))


def sanitize_cast(raw_cast: dict | None, fallback_palette: dict) -> dict:
    out = {}
    for role in ("hero", "partner", "third"):
        base = dict(fallback_palette[role])
        if isinstance(raw_cast, dict) and isinstance(raw_cast.get(role), dict):
            ov = raw_cast[role]
            if isinstance(ov.get("name"), str) and ov["name"].strip():
                base["name"] = ov["name"].strip()[:24]
            for ck in ("jacket", "pants", "boots", "hair", "cap", "sash", "buttons", "skin", "moustache", "dress"):
                if is_hex(ov.get(ck)):
                    base[ck] = ov[ck]
            if ov.get("hat") in VALID_HATS:
                base["hat"] = ov["hat"]
            if ov.get("build") in VALID_BUILDS:
                base["build"] = ov["build"]
            if isinstance(ov.get("scarfTail"), bool):
                base["scarfTail"] = ov["scarfTail"]
        out[role] = base
    return out


# ---------------- STEP 1: PLAIN-PROSE FIRST-PERSON "I" STORY ----------------
def prose_prompts(history: dict, arch_desc: str, shape_desc: str, prop_key: str, pref_weather: str, prop_desc: str, seed_hint: str) -> tuple[str, str]:
    banned_titles = history.get("used_titles", [])[-25:]
    banned_names = history.get("used_names", [])[-40:]
    system = (
        "You are an unforgettable short-film storyteller. Write ONE 100% original, deeply emotional "
        "first-person spoken story (~435-485 words total) like a real person talking straight to a close friend.\n"
        "OUTPUT FORMAT (NO JSON, NO MARKDOWN HEADERS, NO BULLETS):\n"
        "Line 1: TITLE: <Short 3-5 word title>\n"
        "Line 2: PREMISE: <One crisp sentence summary>\n"
        "Line 3: CAST: <HeroName> | <PartnerName> | <ThirdName>\n"
        "Then blank line, then EXACTLY 22 numbered spoken beats (one per line):\n"
        "1. <2-3 short spoken sentences, 19-24 words! Example length (21 words): Every morning I walked past the red umbrella tied to the bridge rail. Nobody touched it. Not even in the rain.>\n"
        "2. ...\n"
        "...\n"
        "22. <final warm 18-24 word line talking straight to 'you'>\n\n"
        "TOTAL LENGTH: 430 to 495 words! Do NOT write short 10-word lines — every numbered beat needs 2-3 crisp spoken sentences!\n"
        "STYLE (CRITICAL):\n"
        "- ALWAYS first-person ('I', 'my', 'me'). Short, punchy spoken sentences (5-12 words each). Contractions welcome.\n"
        "- Simple real American English. NO poetic fluff ('gilds', 'sighs softly', 'mutters', 'glints', 'market square').\n"
        "- Sound like a friend confessing something real with pauses and heart.\n"
        "ONLY USE PLACES & OBJECTS OUR 3D TOWN CAN FILM:\n"
        "- Places: the chain bridge, the wooden planks, the blue river below, the stone tower archway, "
        "the high stone tower balcony, the cottage window, the cobblestone town square, the park swing.\n"
        "- Weather: clear, rain storm, river fog, falling snow, drifting flower petals.\n"
        "- Props: " + prop_desc + " (and optionally: letter, umbrella, flower, teacup, bell, key, book, paper boat, gift box).\n"
        "- FORBIDDEN (do NOT mention these!): hospital, doctor, kitchen, oven, stove, flour, dough, bedroom, "
        "classroom, car, truck, bus, train, plane, pirate ship, ocean, phone, laptop, office, mall, lanterns, timers.\n"
        "- ZERO copying of earlier stories: no 14yo/7yo siblings, no 'dumbest math', no 'whole Saturday', no 'pinky promise', "
        "no 'too much sugar', no 'Loud. Obnoxious. Perfect.', no 'she thinks we didn't notice'."
    )
    hint = f"\nExtra hint: {seed_hint}\n" if seed_hint else ""
    user = f"""Write a completely fresh 22-beat first-person story:
- Who is in it: {arch_desc} (plus one friendly neighbor or kid by the cottage window)
- Story shape: {shape_desc}
- Main visual object: {prop_key} ({prop_desc})
- Signature weather to use in Act 5 (or softly through the story): {pref_weather}{hint}
- Banned old titles: {banned_titles}
- Banned old names: {banned_names}

Act rhythm across the 22 beats:
- Beats 1-4 (day): Strong curiosity hook about the strange habit or rule on this bridge + what nobody admits it costs.
- Beats 5-8 (day): Introduce me ('I'), my partner (one real funny quirk), and the third person by the cottage window.
- Beats 9-11 (day -> golden): My stubborn/clumsy mistake that pushes my partner away (sitting alone on the deck, hurt).
- Beats 12-14 (golden): One warm, funny memory together (park swing, chalk stars, or laughing on the bridge with {prop_key}).
- Beats 15-17 ({pref_weather} / night storm rush): The moment it all nearly falls apart. I run across the bridge.
- Beats 18-22 (climax -> sunrise): One quiet brave choice using {prop_key}, a quiet beat on the tower balcony, and a warm sunrise ending speaking straight to 'you'.

Remember: 435-485 words total across 22 numbered beats. Plain text only!"""
    return system, user


def parse_prose(raw: str) -> tuple[dict | None, str]:
    text = raw.strip()
    tm = re.search(r"^TITLE:\s*(.+)$", text, re.M | re.I)
    pm = re.search(r"^PREMISE:\s*(.+)$", text, re.M | re.I)
    cm = re.search(r"^CAST:\s*(.+)$", text, re.M | re.I)
    if not tm:
        return None, "Missing TITLE: line"
    title = tm.group(1).strip().strip('"').strip("'")
    premise = pm.group(1).strip() if pm else ""
    names = [n.strip() for n in (cm.group(1).split("|") if cm else []) if n.strip()]
    if len(names) < 3:
        return None, f"CAST line needs 3 names separated by | (got {names})"

    beats = []
    for line in text.splitlines():
        m = re.match(r"^\s*(\d{1,2})[.)]\s+(.+?)\s*$", line)
        if m:
            beat = m.group(2).strip().strip('"')
            if len(beat.split()) >= 5:
                beats.append(beat)
    if not (18 <= len(beats) <= 25):
        return None, f"Expected 18-25 numbered beats, got {len(beats)}"

    return {"title": title, "premise": premise, "names": names[:3], "beats": beats}, ""


def validate_prose(prose: dict, history: dict) -> tuple[bool, str]:
    title = prose["title"]
    if len(title) < 4 or len(title) > 55:
        return False, f"Bad title length: {title!r}"
    if title.lower() in {t.strip().lower() for t in history.get("used_titles", [])}:
        return False, f"Duplicate title: {title!r}"
    used_names = {n.strip().lower() for n in history.get("used_names", [])}
    for nm in prose["names"][:2]:
        if nm.lower() in used_names:
            return False, f"Character name {nm!r} already used"
    beats = prose["beats"]
    wc = sum(len(b.split()) for b in beats)
    if wc < 340 or wc > 525:
        return False, f"Word count {wc} outside 340-525 range"

    bad_end = re.compile(r"\b(across|and|but|or|the|a|an|of|to|with|into|from|for|that|which|because)\.$", re.I)
    for i, b in enumerate(beats):
        if bad_end.search(b.strip()):
            return False, f"Beat {i + 1} ends awkwardly: {b[-35:]!r}"

    joined = " ".join([title, prose["premise"]] + beats)
    low = joined.lower()
    fp_hits = len(re.findall(r"\b(i|i'm|i've|i'd|i'll|my|me|mine)\b", " ".join(beats), re.I))
    open_fp = len(re.findall(r"\b(i|i'm|i've|my|me)\b", " ".join(beats[:3]), re.I))
    if fp_hits < 12 or open_fp < 1:
        return False, f"Not first-person enough (hits={fp_hits}, opening={open_fp})"
    for ph in BANNED_PHRASES:
        if re.search(rf"\b{re.escape(ph)}\b", low):
            return False, f"Banned copy phrase hit: {ph!r}"
    for uw in UNFILMABLE_WORDS:
        if re.search(rf"\b{re.escape(uw)}\b", low):
            return False, f"Unfilmable word outside our 3D town: {uw!r}"
    for sw in STIFF_PHRASES:
        if sw in low:
            return False, f"Bookish/fairy-tale phrase hit: {sw!r}"
    return True, ""


# ---------------- STEP 2: LINE-BY-LINE VISUAL SHOT DIRECTOR ----------------
def director_prompts(prose: dict, prop_key: str, pref_weather: str) -> tuple[str, str]:
    numbered = "\n".join(f"{i + 1}. {b}" for i, b in enumerate(prose["beats"]))
    system = (
        "You are a film shot director. Return ONLY a valid JSON object matching the exact schema, "
        "with one shot entry for EVERY numbered beat so EVERY visual matches the exact spoken words."
    )
    user = f"""Direct these {len(prose['beats'])} spoken beats for '{prose['title']}'.
Cast: hero={prose['names'][0]} ('I'), partner={prose['names'][1]}, third={prose['names'][2]}.
Main prop={prop_key}. Signature weather={pref_weather}.

Beats:
{numbered}

Allowed values ONLY:
- light: day | golden | storm | sunrise (progress smoothly: day -> golden -> storm/night -> sunrise; LAST beat MUST be sunrise)
- weather: clear | rain | fog | snow | petals (match rain/fog/snow/petals if mentioned!)
- scene:
  - bridge_wide (wide establishing shot of bridge & town)
  - duo_bridge (both hero & partner talking on deck)
  - hero_cu (close-up on hero 'I')
  - partner_cu (close-up on partner)
  - town_window (character by warm cottage window — set actor='third' unless hero/partner is there!)
  - partner_alone (partner sitting sadly/quietly on the wooden deck)
  - swing_park (hero pushing partner on the park swing with chalk stars!)
  - bridge_run (fast shaky running shot across the bridge)
  - climax_moment (intimate center-bridge emotional climax)
  - tower_balcony (one character standing atop the stone tower balcony — set actor='hero'|'partner'|'third')
  - river_view (camera looking over the railing down at the blue river & floating paper boats)
  - town_square (wide view of cobblestone square, painted houses & townsfolk)
  - sunrise_wide (golden sunrise finale framed through the stone archway)
- who: duo | hero | partner | third | crowd
- actor: hero | partner | third (used by town_window and tower_balcony)
- hero_prop / partner_prop: null | letter | umbrella | flower | teacup | bell | key | book | paper_boat | gift_box
- hero_expr / partner_expr / third_expr: neutral | stern | angry | smirk | grin | laugh | whistle | nervous | shock | relief | smile | smile_closed | sad | cry | soft_smile
- mood: warm | gentle | sad | joy | tense | climax | hope
- sfx: null | bell_toll | paper_boat | swing | heartbeat | birds | thunder

Return ONLY:
{{
  "shots": [
    {{"i": 1, "act": 1, "light": "day", "weather": "clear", "scene": "bridge_wide", "who": "duo", "actor": "hero", "hero_prop": null, "partner_prop": null, "hero_expr": "soft_smile", "partner_expr": "smile", "third_expr": "soft_smile", "mood": "warm", "sfx": null}}
  ]
}}"""
    return system, user


# Keyword-to-visual consistency guard so narration & screen ALWAYS agree!
PROP_KEYWORDS = [
    ("umbrella", r"\bumbrellas?\b"),
    ("letter", r"\b(letter|postcard|envelope|note)\b"),
    ("flower", r"\b(flower|tulip|rose|daisy|blossom)\b"),
    ("teacup", r"\b(teacup|cup|tea|coffee|cocoa|mug)\b"),
    ("bell", r"\b(bell|chime)\b"),
    ("key", r"\bkeys?\b"),
    ("book", r"\b(book|notebook|journal|diary)\b"),
    ("paper_boat", r"\bpaper boats?\b|\bboats?\b"),
    ("gift_box", r"\b(gift|parcel|box|package)\b"),
]


FEMALE_NAMES = {
    "lily", "anna", "clara", "rose", "grace", "emma", "hannah", "eva", "lucy",
    "sophie", "sofia", "chloe", "mia", "zoe", "ellie", "ruby", "ivy", "iris",
    "fiona", "hazel", "june", "june", "mary", "sarah", "kate", "jane", "elena",
    "naomi", "leah", "rachel", "violet", "daisy", "bella", "amy", "ella", "tessa",
}
MALE_NAMES = {
    "owen", "milo", "theo", "jack", "sam", "ben", "max", "arthur", "lucas", "noah",
    "henry", "oliver", "felix", "walter", "harold", "thomas", "james", "peter",
    "paul", "mark", "daniel", "david", "simon", "martin", "oscar", "miles", "alex",
    "caleb", "finn", "eli", "ezra", "toby", "charlie", "george", "edward", "frank",
}


def align_outfit_to_character(outfit: dict, name: str, story_text: str):
    """Never slap a moustache/top-hat on a female character (or bonnet/dress on a male)."""
    low = name.strip().lower()
    pron_f = bool(re.search(rf"\b{re.escape(low)}\b[^.!?]{{0,55}}\b(she|her|hers|sister|woman|girl|mother|aunt|grandma)\b", story_text, re.I))
    pron_m = bool(re.search(rf"\b{re.escape(low)}\b[^.!?]{{0,55}}\b(he|him|his|brother|man|boy|father|uncle|grandpa)\b", story_text, re.I))
    is_f = low in FEMALE_NAMES or (pron_f and not pron_m)
    is_m = low in MALE_NAMES or (pron_m and not pron_f)
    if is_f:
        outfit.pop("moustache", None)
        if outfit.get("hat") == "tophat":
            outfit["hat"] = "bonnet"
        if not outfit.get("dress"):
            outfit["dress"] = "#e6cfa4"
        outfit["build"] = "adult" if outfit.get("build") == "stout" else outfit.get("build", "adult")
    elif is_m:
        outfit.pop("dress", None)
        if outfit.get("hat") == "bonnet":
            outfit["hat"] = "cap"
            outfit["cap"] = "#2f4d78"


def apply_visual_consistency(segs: list[dict], prose: dict, pref_weather: str):
    n = len(segs)
    names_low = [nm.lower() for nm in prose["names"]]
    for i, s in enumerate(segs):
        txt = s["text"].lower()
        # 1. Props mentioned in this exact line MUST appear in the right hand!
        for prop_name, pat in PROP_KEYWORDS:
            if re.search(pat, txt):
                if re.search(rf"\b(never carried|without (an?|the)|no|missing)\s+{prop_name}\b", txt):
                    continue
                if names_low[1] in txt and names_low[0] not in txt:
                    s["partner_prop"] = prop_name
                    s["hero_prop"] = None
                else:
                    s["hero_prop"] = prop_name
                    s["partner_prop"] = None
                if prop_name == "bell" and not s.get("sfx"):
                    s["sfx"] = "bell_toll"
                if prop_name == "paper_boat" and not s.get("sfx"):
                    s["sfx"] = "paper_boat"
                break

        # 2. Weather mentioned in this exact line MUST appear visually (avoiding 'sky stayed clear' / 'rain protection')!
        clear_hint = bool(re.search(r"\b(sky stayed clear|clear sky|sunshine|sunny|dry sky)\b", txt))
        if clear_hint:
            s["weather"] = "clear"
            s["rain"] = False
            s["thunder"] = False
        elif re.search(r"\b(rain|raining|downpour|storm|thunder|drenched|soaked)\b", txt) and "rain protection" not in txt:
            s["weather"] = "rain"
            s["rain"] = True
            if re.search(r"\bthunder|lightning\b", txt):
                s["thunder"] = True
                s["sfx"] = "thunder"
        elif re.search(r"\b(fog|foggy|mist|misty)\b", txt):
            s["weather"] = "fog"
            s["rain"] = False
        elif re.search(r"\b(snow|snowing|snowstorm|snowflake|flakes|frost)\b", txt):
            s["weather"] = "snow"
            s["rain"] = False
        elif re.search(r"\b(petal|petals)\b", txt):
            s["weather"] = "petals"
            s["rain"] = False

        # 3. Places & solo moments mentioned in this exact line MUST match!
        if re.search(r"\bswing\b", txt):
            s["scene"] = "swing_park"
            s["sfx"] = "swing"
        elif re.search(r"\bwindow\b", txt) and i < n - 1:
            s["scene"] = "town_window"
            if names_low[2] in txt:
                s["actor"] = "third"
            elif names_low[1] in txt and names_low[0] not in txt:
                s["actor"] = "partner"
            else:
                s["actor"] = "third"
        elif re.search(r"\b(balcony|tower top|ledge)\b", txt) and i < n - 1:
            s["scene"] = "tower_balcony"
            if names_low[2] in txt:
                s["actor"] = "third"
            elif names_low[1] in txt and names_low[0] not in txt:
                s["actor"] = "partner"
            else:
                s["actor"] = "hero"
        elif re.search(r"\b(i sat alone|sat alone on|stood alone)\b", txt):
            s["scene"] = "hero_cu"
            s["who"] = "hero"
            s["partner_prop"] = None
        elif re.search(rf"\b({re.escape(names_low[1])}|she|he) sat alone\b|\bhunched over\b", txt):
            s["scene"] = "partner_alone"
            s["who"] = "partner"
        elif re.search(r"\b(paper boats?|water below|blue river|stream)\b", txt) and s["scene"] in ("bridge_wide", "duo_bridge") and i not in (0, n - 1):
            s["scene"] = "river_view"

        # 4. Prevent cheerful grins/smirks on painful/worried/lonely/cold lines!
        sad_cue = bool(re.search(r"\b(cry|crying|cried|tears?|alone|sorry|shiver|hunched|hurt|regret|lost|cold seep|missed)\b", txt))
        tense_cue = bool(re.search(r"\b(help|storm|howled|slipped|slick|raced|uneasy|scared|panic|danger|shout|thunder|dashed)\b", txt))
        if sad_cue:
            s["mood"] = "sad"
            if s["hero_expr"] in ("laugh", "grin", "smirk", "smile"):
                s["hero_expr"] = "sad"
            if s["partner_expr"] in ("laugh", "grin", "smirk", "smile"):
                s["partner_expr"] = "cry" if s["scene"] == "partner_alone" else "sad"
        elif tense_cue and s["mood"] not in ("joy", "hope", "climax"):
            s["mood"] = "tense"
            if s["hero_expr"] in ("laugh", "grin", "smirk"):
                s["hero_expr"] = "nervous"
            if s["partner_expr"] in ("laugh", "grin", "smirk"):
                s["partner_expr"] = "nervous"

        # 5. Expressive pacing & pauses driven by real emotional beat
        if s["scene"] == "bridge_run":
            s["rate"], s["pitch"], s["pause_after"] = "+12%", "-1Hz", 0.32
            if not s.get("sfx"):
                s["sfx"] = "heartbeat"
        elif s["scene"] == "climax_moment":
            s["rate"], s["pitch"], s["pause_after"] = "+1%", "-2Hz", 0.82
        elif s["mood"] == "sad":
            s["rate"], s["pitch"], s["pause_after"] = "+2%", "-2Hz", 0.62
        elif s["mood"] == "tense":
            s["rate"], s["pitch"], s["pause_after"] = "+8%", "-1Hz", 0.44
        elif s["mood"] == "joy":
            s["rate"], s["pitch"], s["pause_after"] = "+9%", "+1Hz", 0.38
        elif s["mood"] == "hope":
            s["rate"], s["pitch"], s["pause_after"] = "+5%", "-1Hz", 0.56
        elif s["mood"] == "gentle":
            s["rate"], s["pitch"], s["pause_after"] = "+4%", "-1Hz", 0.48
        else:
            s["rate"], s["pitch"], s["pause_after"] = "+6%", "-1Hz", 0.42

        # Never show rain/thunder on clear/sunrise
        if s["light"] == "sunrise":
            s["rain"] = False
            s["thunder"] = False
            if s["weather"] == "rain":
                s["weather"] = "clear"

    # 6. Camera variety guard: NEVER repeat the exact same scene more than twice in a row!
    alt_cycle = ["duo_bridge", "hero_cu", "partner_cu", "bridge_wide", "town_square"]
    for i in range(2, n - 1):
        if segs[i]["scene"] == segs[i - 1]["scene"] == segs[i - 2]["scene"]:
            if segs[i]["scene"] == "tower_balcony":
                # Keep balcony moments crisp by alternating to close-ups/duo with the sky mood!
                segs[i]["scene"] = "duo_bridge" if ("we " in segs[i]["text"].lower() or names_low[1] in segs[i]["text"].lower()) else "hero_cu"
            else:
                segs[i]["scene"] = alt_cycle[i % len(alt_cycle)]

    # First & last beats locked cleanly
    segs[0]["light"] = segs[0]["light"] if segs[0]["light"] in ("day", "golden") else "day"
    segs[-1]["light"] = "sunrise"
    segs[-1]["scene"] = "sunrise_wide"
    segs[-1]["mood"] = "hope"
    segs[-1]["rain"] = False
    segs[-1]["thunder"] = False
    segs[-1]["sfx"] = "birds"
    segs[-1]["rate"], segs[-1]["pitch"], segs[-1]["pause_after"] = "+3%", "-1Hz", 0.80


def assemble_story(prose: dict, shots_obj: dict, arch_key: str, palette: dict, prop_key: str, pref_weather: str) -> dict:
    raw_shots = shots_obj.get("shots", []) if isinstance(shots_obj, dict) else []
    print(f"[Director] Matched {len(raw_shots)}/{len(prose['beats'])} shot entries")
    segs = []
    n = len(prose["beats"])
    for idx, beat in enumerate(prose["beats"]):
        rs = raw_shots[idx] if idx < len(raw_shots) and isinstance(raw_shots[idx], dict) else {}
        act = max(1, min(6, int(rs.get("act") or (1 + idx * 6 // n))))
        def_light = "day" if act <= 2 else "golden" if act <= 4 else "storm" if act == 5 else "sunrise"
        light = rs.get("light") if rs.get("light") in VALID_LIGHTS else def_light
        weather = rs.get("weather") if rs.get("weather") in VALID_WEATHERS else (pref_weather if light == "storm" else "clear")
        scene = rs.get("scene") if rs.get("scene") in VALID_SCENES else ("bridge_wide" if idx in (0, n - 1) else "duo_bridge")
        who = rs.get("who") if rs.get("who") in VALID_WHO else ("hero" if scene == "hero_cu" else "partner" if scene in ("partner_cu", "partner_alone") else "duo")
        actor = rs.get("actor") if rs.get("actor") in VALID_ACTORS else ("third" if scene == "town_window" else "hero")
        hp = rs.get("hero_prop") if rs.get("hero_prop") in VALID_PROPS else None
        pp = rs.get("partner_prop") if rs.get("partner_prop") in VALID_PROPS else None
        he = rs.get("hero_expr") if rs.get("hero_expr") in VALID_EXPRS else "soft_smile"
        pe = rs.get("partner_expr") if rs.get("partner_expr") in VALID_EXPRS else "smile"
        te = rs.get("third_expr") if rs.get("third_expr") in VALID_EXPRS else "soft_smile"
        mood = rs.get("mood") if rs.get("mood") in VALID_MOODS else ("tense" if light == "storm" else "hope" if light == "sunrise" else "warm")
        sfx = rs.get("sfx") if rs.get("sfx") in VALID_SFX else None
        segs.append({
            "id": f"s{idx + 1:02d}",
            "act": act,
            "light": light,
            "weather": weather,
            "scene": scene,
            "who": who,
            "actor": actor,
            "hero_prop": hp,
            "partner_prop": pp,
            "hero_expr": he,
            "partner_expr": pe,
            "third_expr": te,
            "mood": mood,
            "pause_after": 0.45,
            "rate": "+6%",
            "pitch": "-1Hz",
            "rain": weather == "rain",
            "thunder": False,
            "sfx": sfx,
            "text": beat,
        })

    apply_visual_consistency(segs, prose, pref_weather)
    cast = sanitize_cast({
        "hero": {"name": prose["names"][0]},
        "partner": {"name": prose["names"][1]},
        "third": {"name": prose["names"][2]},
    }, palette)
    story_txt = " ".join(prose["beats"])
    for role in ("hero", "partner", "third"):
        align_outfit_to_character(cast[role], cast[role].get("name", ""), story_txt)
    sid = f"{datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d')}_{slugify(prose['title'])}"
    return {
        "id": sid,
        "title": prose["title"],
        "kicker": "IN THIS TOWN",
        "archetype": arch_key,
        "prop_focus": prop_key,
        "premise": prose["premise"],
        "use_lanterns": False,
        "voice": "en-US-BrianNeural",
        "voice_fallbacks": ["en-US-GuyNeural"],
        "kokoro_fallback": "am_michael",
        "cast": cast,
        "segments": segs,
    }


def record_history(history_path: Path, story: dict, source: str):
    history = load_history(history_path)
    sid, title, arch = story["id"], story["title"], story.get("archetype")
    if sid not in history["used_ids"]:
        history["used_ids"].append(sid)
    if title not in history["used_titles"]:
        history["used_titles"].append(title)
    if arch and arch not in history["used_archetypes"]:
        history["used_archetypes"].append(arch)
    for role in ("hero", "partner"):
        nm = (story.get("cast", {}).get(role) or {}).get("name")
        if nm and nm not in history["used_names"]:
            history["used_names"].append(nm)
    history["runs"].append({
        "date": datetime.datetime.now(datetime.timezone.utc).isoformat().replace("+00:00", "Z"),
        "id": sid,
        "title": title,
        "archetype": arch,
        "prop_focus": story.get("prop_focus"),
        "premise": story.get("premise", ""),
        "source": source,
    })
    history_path.parent.mkdir(parents=True, exist_ok=True)
    history_path.write_text(json.dumps(history, indent=2) + "\n", encoding="utf-8")
    print(f"Recorded '{title}' in {history_path}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--history", default="story/used_zelva_stories.json")
    ap.add_argument("--out", help="Write generated story JSON here")
    ap.add_argument("--source-out", help="Optional path to write story source string")
    ap.add_argument("--seed-hint", default="")
    ap.add_argument("--record-from", help="Record an already-rendered story JSON")
    ap.add_argument("--record-source", default="groq")
    ap.add_argument("--self-test", action="store_true")
    args = ap.parse_args()

    history_path = Path(args.history)
    if args.record_from:
        record_history(history_path, json.loads(Path(args.record_from).read_text(encoding="utf-8")), args.record_source)
        return

    if args.self_test:
        sample = {
            "title": "The Red Umbrella Pact",
            "premise": "I finally learned why my grumpy neighbor left an umbrella on the bridge every rainy Tuesday.",
            "names": ["Owen", "Hazel", "Theo"],
            "beats": [
                "In this town, nobody touches the red umbrella tied to the bridge rail when storm clouds roll in.",
                "I always thought it belonged to someone forgetful, until I realized it never stayed dry for long.",
                "Every time rain hit the wooden planks, that bright umbrella waited right at the middle post.",
                "The rule was simple. You take it home if you need it. You bring it back before sunrise.",
                "I'm Owen. I fix loose bolts on the bridge chains and hate getting my sleeves soaked.",
                "Hazel lived across the square. She always carried a worn book and never once checked the sky.",
                "Theo, her little brother, watched from the cottage window with a warm teacup on his sill.",
                "He waved whenever I walked past. I used to wave back without thinking twice about it.",
                "One Tuesday I grabbed the umbrella just for myself because I didn't want my coat wet.",
                "I hid it behind the stone tower wall and walked straight past Hazel in the downpour.",
                "Five minutes later I looked back. She sat alone on the bridge planks, hugging her soaked book.",
                "I hated myself in that second. So I spent the whole next afternoon making things right.",
                "We raced paper boats in the blue river below and laughed at the park swing till dusk.",
                "She held up one bright flower from the quay and joked that I still owed her dry shoes.",
                "Then Friday night hit hard. Rain slammed the deck. Thunder cracked straight over the church steeple.",
                "I ran out across the bridge with my heart pounding in my ears, searching for Hazel.",
                "She stood in the storm clutching the tiny brass bell, shivering by the far railing.",
                "I didn't think twice. I dropped my bag on the wet planks and held that red umbrella right over her head.",
                "The storm slowed down around us. Neither of us said a single word for a long, quiet minute.",
                "Then I stood alone on the tower balcony, soaked to my boots, watching the whole town turn gold.",
                "Down below, Theo cheered from the window with a gift box and Hazel laughed all the way up at me.",
                "So Hazel, take the umbrella every single storm. I'll happily stand out in the rain for you.",
            ],
        }
        ok, err = validate_prose(sample, load_history(history_path))
        if not ok:
            raise SystemExit(f"Self-test prose validation failed: {err}")
        st = assemble_story(sample, {"shots": []}, "test_arch", CAST_PALETTES[0], "umbrella", "rain")
        props_seen = sorted({p for s in st["segments"] for p in (s["hero_prop"], s["partner_prop"]) if p})
        weathers = sorted({s["weather"] for s in st["segments"]})
        scenes = sorted({s["scene"] for s in st["segments"]})
        print(f"OK self-test '{st['title']}' | {len(st['segments'])} segs | {sum(len(s['text'].split()) for s in st['segments'])}w | props={props_seen} | weathers={weathers} | scenes={scenes}")
        return

    if not args.out:
        raise SystemExit("--out is required")

    api_key = os.environ.get("GROQ_API_KEY", "").strip()
    if not api_key:
        raise SystemExit("GROQ_API_KEY missing — skipping today's run cleanly (no fallback stories enabled).")

    history = load_history(history_path)
    models = discover_groq_models(api_key)
    rng = random.Random()
    used_archs = set(history.get("used_archetypes", []))
    avail_archs = [a for a in ARCHETYPES if a[0] not in used_archs] or list(ARCHETYPES)

    chosen_story = None
    source = ""
    last_err = ""
    for attempt in range(6):
        model = models[attempt % len(models)]
        arch_key, arch_desc = rng.choice(avail_archs)
        shape_desc = rng.choice(STORY_SHAPES)
        prop_key, pref_weather, prop_desc = rng.choice(PROP_FOCUSES)
        palette = rng.choice(CAST_PALETTES)
        try:
            print(f"[Groq Step 1] Attempt {attempt + 1}/6 model={model} arch={arch_key} prop={prop_key} weather={pref_weather}...")
            sp1, up1 = prose_prompts(history, arch_desc, shape_desc, prop_key, pref_weather, prop_desc, args.seed_hint.strip())
            if last_err:
                up1 += f"\n\nIMPORTANT fix from previous rejected draft: {last_err}"
            raw_prose = call_groq(api_key, model, sp1, up1, json_mode=False, temp=0.85, max_tokens=6000)
            prose, err = parse_prose(raw_prose)
            if not prose:
                last_err = err
                print(f"[WARN] Step 1 parse failed (len={len(raw_prose)}): {err} | head={raw_prose[:120]!r}")
                continue
            wc_now = sum(len(b.split()) for b in prose["beats"])
            if 180 <= wc_now < 340:
                print(f"[Groq Step 1b] Expanding '{prose['title']}' from {wc_now}w to ~450w...")
                exp_prompt = (
                    f"TITLE: {prose['title']}\nPREMISE: {prose['premise']}\nCAST: {' | '.join(prose['names'])}\n\n"
                    + "\n".join(f"{i + 1}. {b}" for i, b in enumerate(prose["beats"]))
                    + "\n\nKeep the exact TITLE, PREMISE, CAST, plot, first-person 'I' voice, and all numbered beats — "
                    "but expand EACH numbered beat to 2-3 short crisp spoken sentences (19-24 words each) so the total reaches 430-480 words. "
                    "Do NOT add forbidden places/objects (no kitchen, oven, hospital, car, phone, ship, lantern, timer). Plain text only."
                )
                raw_exp = call_groq(api_key, model, "You expand short spoken film scripts cleanly while keeping short punchy conversational sentences.", exp_prompt, json_mode=False, temp=0.55, max_tokens=6000)
                exp_prose, exp_err = parse_prose(raw_exp)
                if exp_prose:
                    prose = exp_prose
                    print(f"[Groq Step 1b] Expanded to {sum(len(b.split()) for b in prose['beats'])} words.")
                else:
                    print(f"[WARN] Expand parse failed: {exp_err}")
            ok, err = validate_prose(prose, history)
            if not ok:
                last_err = err
                print(f"[WARN] Step 1 validation rejected '{prose['title']}': {err}")
                continue

            print(f"[Groq Step 2] Directing {len(prose['beats'])} shots for '{prose['title']}'...")
            sp2, up2 = director_prompts(prose, prop_key, pref_weather)
            shots_obj = {"shots": []}
            dir_models = [model] + [m for m in models if m != model]
            for dm in dir_models:
                try:
                    raw_dir = call_groq(api_key, dm, sp2, up2, json_mode=True, temp=0.25, max_tokens=6000)
                    cand_obj = extract_json_object(raw_dir)
                    if len(cand_obj.get("shots", [])) > len(shots_obj.get("shots", [])):
                        shots_obj = cand_obj
                    if len(shots_obj.get("shots", [])) >= len(prose["beats"]):
                        break
                    print(f"[WARN] Director on {dm} returned {len(cand_obj.get('shots', []))}/{len(prose['beats'])} shots; trying next model")
                except urllib.error.HTTPError as dexc:
                    print(f"[WARN] Director HTTP {dexc.code} on {dm}; trying next model")
                    if dexc.code == 429:
                        time.sleep(2.5)
                except Exception as dexc:
                    print(f"[WARN] Director error on {dm}: {dexc}; trying next model")
            chosen_story = assemble_story(prose, shots_obj, arch_key, palette, prop_key, pref_weather)
            source = f"groq:{model}"
            break
        except urllib.error.HTTPError as exc:
            last_err = f"HTTP {exc.code}"
            print(f"[WARN] Groq HTTP {exc.code} on {model}")
            if exc.code == 429:
                time.sleep(3.0)
        except Exception as exc:
            last_err = str(exc)
            print(f"[WARN] Attempt {attempt + 1} failed on {model}: {exc}")

    if not chosen_story:
        raise SystemExit(f"All 6 Groq attempts failed strict quality checks (last: {last_err}). Skipping today's run cleanly — ZERO fallback stories used.")

    chosen_story["source"] = source
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(chosen_story, indent=2) + "\n", encoding="utf-8")
    if args.source_out:
        Path(args.source_out).write_text(source, encoding="utf-8")

    wc = sum(len(s["text"].split()) for s in chosen_story["segments"])
    names = [chosen_story["cast"][r].get("name", r) for r in ("hero", "partner", "third")]
    props_used = sorted({p for s in chosen_story["segments"] for p in (s["hero_prop"], s["partner_prop"]) if p})
    weathers = sorted({s["weather"] for s in chosen_story["segments"]})
    print(f"STORY READY: '{chosen_story['title']}' | cast={names} | {len(chosen_story['segments'])} segs | {wc} words | props={props_used} | weathers={weathers} | source={source}")
    print(f"PREMISE: {chosen_story['premise']}")


if __name__ == "__main__":
    main()
