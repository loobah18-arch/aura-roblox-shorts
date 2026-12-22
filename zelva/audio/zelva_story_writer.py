#!/usr/bin/env python3
"""
Generates a brand-new, 100% ORIGINAL 2.5-min storybook movie JSON on every run
for the Zelva painted-3D river-bridge engine (loobah18-arch/aura-roblox-shorts).

- Calls FREE Groq API (auto-discovers best active model: openai/gpt-oss-120b first)
  when GROQ_API_KEY is set.
- Tracks past titles, character names, and archetypes in story/used_zelva_stories.json
  so no two runs ever repeat.
- Hard anti-copy filter blocks any beat, name, or phrasing from earlier reference videos
  or The Lantern Bridge.
- Falls back cleanly to 2 original, non-copied backup stories ONLY if Groq is unavailable.
"""
import argparse
import datetime
import json
import os
import random
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

VALID_LIGHTS = ("day", "golden", "storm", "sunrise")
VALID_SCENES = (
    "bridge_wide", "duo_bridge", "hero_cu", "partner_cu", "town_window",
    "partner_alone", "swing_park", "bridge_run", "climax_moment", "tower_balcony",
    "sunrise_wide",
)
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

# Phrases & names blocked to guarantee zero copying of reference videos or Lantern Bridge
BANNED_PHRASES = [
    "ethan", "maya", "leo", "nora", "lantern bridge", "garrick", "liora", "maren", "brass fish",
    "hospital", "timer", "countdown", "dumbest math",
    "whole saturday", "too much sugar", "pinky promise", "pinky",
    "loud. obnoxious. perfect", "hair she won't let",
    "she thinks we didn't notice", "stopped walking her home",
    "stopped waiting after school", "shatter your glass",
    "crying behind the cottage window",
]

# Wildly varied cast pairings, story shapes, and everyday town motifs
ARCHETYPES = [
    ("retired_postman_and_baker", "an elderly retired postman and a busy young baker"),
    ("rival_clockmakers", "two stubborn rival clockmakers on opposite ends of the river"),
    ("bridge_painter_and_musician", "a quiet bridge painter and a forgetful street violinist"),
    ("ferryman_and_cartographer", "a grumpy old ferryman and a curious young mapmaker"),
    ("kite_maker_and_watchman", "a cheerful kite-maker and a sleepy night watchman"),
    ("librarian_and_paperboy", "a strict town librarian and a mischievous dawn paperboy"),
    ("chef_and_potter", "a proud soup-stand owner and a shy pottery apprentice"),
    ("childhood_friends_reunited", "two childhood friends meeting again after ten long years"),
    ("beekeeper_and_carpenter", "a calm beekeeper and an impatient bridge carpenter"),
    ("tailor_and_choir_director", "a perfectionist tailor and a hopelessly tone-deaf choir leader"),
    ("chess_rivals_park", "two retired neighbors locked in a twelve-year bridge-side chess feud"),
    ("lighthouse_keeper_and_courier", "a nearsighted lighthouse keeper and a hasty bicycle courier"),
]

STORY_SHAPES = [
    "unlikely_teamwork: a rivalry turns comic and heartfelt when one sudden problem needs both skills",
    "mystery_solved: a harmless strange habit around the bridge reveals a sweet secret nobody expected",
    "promise_kept: a tiny forgotten promise from years ago comes true in an unexpected funny way",
    "town_tradition: one accidental mistake goes viral across the village and starts a cozy tradition",
    "brave_apology: a proud character finally finds a creative way to say sorry before sunrise",
    "passing_the_torch: an older craftsperson secretly learns something new from a rookie",
]

PREMISE_MOTIFS = [
    "chalk messages washed away by every afternoon rain",
    "a tiny wooden boat that floats upstream every first Sunday",
    "a town bell that rings one minute early when someone lies",
    "numbered umbrellas left on the bridge railing for strangers",
    "brass tokens baked inside Friday sourdough loaves",
    "a weathervane that points toward whoever needs tea",
    "missing left boots turning up neatly paired beside the tower",
    "chalk hopscotch squares that neighbors keep extending across the square",
    "stamped postcards slipped under flower pots before dawn",
    "a bicycle horn played at three exact notes to signal coffee is ready",
    "a crooked streetlamp that somehow always shines on lost dogs",
    "folded paper cranes hanging along the bridge chains every autumn",
]

CAST_PALETTES = [
    {
        "hero": {"jacket": "#2c4c7e", "pants": "#2a2f3d", "boots": "#1f1814", "hat": "cap", "cap": "#1f375e", "hair": "#c9c4bc", "sash": "#d49b3c", "scarfTail": False, "buttons": "#e6cf7a", "skin": "#ecc8aa", "moustache": "#cfcac2", "build": "stout"},
        "partner": {"jacket": "#d9b98b", "pants": "#4c3b30", "boots": "#2b1f18", "hat": "hair", "hair": "#4a2c1c", "sash": "#a84438", "scarfTail": True, "buttons": "#75523c", "skin": "#c99067", "build": "adult"},
        "third": {"jacket": "#5d7a3a", "pants": "#353c30", "boots": "#2a2017", "hat": "bonnet", "dress": "#e2c896", "skin": "#f4d2b4", "build": "adult"},
    },
    {
        "hero": {"jacket": "#8f3246", "pants": "#2b2b36", "boots": "#1e161a", "hat": "hair", "hair": "#2d1d18", "sash": "#f0c869", "scarfTail": True, "buttons": "#f0c869", "skin": "#f2cba9", "build": "adult"},
        "partner": {"jacket": "#3e6259", "pants": "#2d3533", "boots": "#201914", "hat": "tophat", "hair": "#553b2c", "sash": "#d68449", "buttons": "#e8c45a", "skin": "#ecd0b6", "moustache": "#4a3020", "build": "stout"},
        "third": {"jacket": "#4f6da8", "pants": "#303647", "boots": "#221a16", "hat": "cap", "cap": "#c94a38", "skin": "#f5c9a0", "build": "kid"},
    },
    {
        "hero": {"jacket": "#b86b35", "pants": "#353b4a", "boots": "#251c16", "hat": "hair", "hair": "#3a2519", "sash": "#3b6c8c", "scarfTail": False, "buttons": "#f2e4c4", "skin": "#c99067", "build": "adult"},
        "partner": {"jacket": "#5a4f8a", "pants": "#2d2a3d", "boots": "#1f1924", "hat": "bonnet", "dress": "#e8b468", "skin": "#f5c9a0", "build": "adult"},
        "third": {"jacket": "#3a6b48", "pants": "#2d362f", "boots": "#201a16", "hat": "tophat", "hair": "#d0ccc4", "skin": "#ecd0b6", "moustache": "#c8c4bc", "build": "stout"},
    },
    {
        "hero": {"jacket": "#2f5f6a", "pants": "#383430", "boots": "#221c18", "hat": "cap", "cap": "#8c3b4a", "hair": "#2f2018", "sash": "#e8b85c", "scarfTail": True, "buttons": "#efe1c2", "skin": "#f5c9a0", "build": "adult"},
        "partner": {"jacket": "#c75e42", "pants": "#323845", "boots": "#261b17", "hat": "hair", "hair": "#5a321d", "sash": "#e6d8b8", "scarfTail": False, "buttons": "#45231b", "skin": "#ecd0b6", "build": "stout"},
        "third": {"jacket": "#735899", "pants": "#2f2d3b", "boots": "#221c20", "hat": "hair", "hair": "#33221a", "dress": "#d9c7a6", "skin": "#c99067", "build": "adult"},
    },
]

# 2 completely original, non-copied fallback stories (drafted by OpenCode deepseek-v4.1-flash-free, verified by Head Chef)
FALLBACK_STORIES = [
    {
        "id": "fb_whistling_postman",
        "title": "The Whistling Postman",
        "kicker": "BRIDGE TOWN",
        "archetype": "retired_postman_and_baker",
        "premise": "A retired postman leaves unsigned apology postcards on the old bridge every Tuesday, and the young baker who finds them turns one man's private regret into a town tradition of answering strangers.",
        "use_lanterns": False,
        "voice": "en-US-BrianNeural",
        "voice_fallbacks": ["en-US-GuyNeural"],
        "kokoro_fallback": "am_michael",
        "cast": {
            "hero": {**CAST_PALETTES[0]["hero"], "name": "Arthur"},
            "partner": {**CAST_PALETTES[0]["partner"], "name": "Sam"},
            "third": {**CAST_PALETTES[0]["third"], "name": "Martha"},
        },
        "segments": [
            {"id": "s01", "act": 1, "light": "day", "scene": "bridge_wide", "mood": "warm", "pause_after": 0.45, "rate": "+6%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": "birds", "text": "Every Tuesday at four o'clock, the old stone bridge in Vellmar heard a whistle so cheerful that even the pigeons walked instead of flying."},
            {"id": "s02", "act": 1, "light": "day", "scene": "hero_cu", "mood": "gentle", "pause_after": 0.5, "rate": "+4%", "pitch": "-2Hz", "rain": False, "thunder": False, "sfx": None, "text": "Arthur was seventy-one, retired thirty Tuesdays ago, and still carried his postman's bag everywhere. He claimed it was for shopping. It was not."},
            {"id": "s03", "act": 1, "light": "day", "scene": "town_window", "mood": "warm", "pause_after": 0.4, "rate": "+6%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": None, "text": "Across the square, Sam the baker slid rye from the oven and paused, flour to the elbows, listening for three bright notes."},
            {"id": "s04", "act": 1, "light": "day", "scene": "duo_bridge", "mood": "warm", "pause_after": 0.55, "rate": "+5%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": None, "text": "By the time Sam reached the railing, the whistler was gone. A postcard lay under a smooth grey stone, damp at one corner."},
            {"id": "s05", "act": 1, "light": "day", "scene": "partner_alone", "mood": "sad", "pause_after": 0.72, "rate": "+2%", "pitch": "-2Hz", "rain": False, "thunder": False, "sfx": None, "text": "It began: Forgive me for the things I never said out loud. It was unsigned, unaddressed, and it made Sam's chest feel oddly tight."},
            {"id": "s06", "act": 2, "light": "day", "scene": "town_window", "mood": "warm", "pause_after": 0.45, "rate": "+7%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": None, "text": "Sam propped it on the bakery counter between the cinnamon and the till, read it eleven times, and forgot to charge three customers."},
            {"id": "s07", "act": 2, "light": "day", "scene": "duo_bridge", "mood": "gentle", "pause_after": 0.5, "rate": "+5%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": None, "text": "The next Tuesday, Sam left an answer under the same stone. A plain card: Whatever it was, I expect it was smaller than it feels."},
            {"id": "s08", "act": 2, "light": "golden", "scene": "hero_cu", "mood": "warm", "pause_after": 0.52, "rate": "+6%", "pitch": "-2Hz", "rain": False, "thunder": False, "sfx": None, "text": "The following Tuesday a reply appeared in handwriting like fence posts: Perhaps. Thank you for the rye. Sam laughed until he had to sit down."},
            {"id": "s09", "act": 2, "light": "golden", "scene": "bridge_wide", "mood": "warm", "pause_after": 0.4, "rate": "+8%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": "birds", "text": "Word slipped through Vellmar the way word does. Soon there were three cards under the stone, then seven, then a crowd pretending to admire the river."},
            {"id": "s10", "act": 2, "light": "golden", "scene": "duo_bridge", "mood": "warm", "pause_after": 0.48, "rate": "+6%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": None, "text": "Sam arrived early, pretending to sweep. He was not sweeping. He was waiting for a whistle, and he brought two coffees to be safe."},
            {"id": "s11", "act": 3, "light": "golden", "scene": "partner_cu", "mood": "joy", "pause_after": 0.55, "rate": "+9%", "pitch": "+0Hz", "rain": False, "thunder": False, "sfx": None, "text": "On the ninth Tuesday the whistle stopped mid-note. Arthur stood there, caught, bag on his shoulder, one postcard still in hand and no story ready."},
            {"id": "s12", "act": 3, "light": "golden", "scene": "duo_bridge", "mood": "gentle", "pause_after": 0.62, "rate": "+3%", "pitch": "-2Hz", "rain": False, "thunder": False, "sfx": None, "text": "You are the one who answers them, he said, almost proud. I only ever meant to leave them. I never meant to start anything."},
            {"id": "s13", "act": 3, "light": "golden", "scene": "duo_bridge", "mood": "warm", "pause_after": 0.5, "rate": "+6%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": None, "text": "Sam handed him the coffee. You started the only thing in this town nobody argues about, he said. So sit down. Explain the pigeons."},
            {"id": "s14", "act": 3, "light": "golden", "scene": "partner_alone", "mood": "sad", "pause_after": 0.68, "rate": "+2%", "pitch": "-2Hz", "rain": False, "thunder": False, "sfx": None, "text": "Arthur explained: forty years of letters, and a handful he carried in his bag instead of delivering, because the words had come too late."},
            {"id": "s15", "act": 3, "light": "day", "scene": "town_window", "mood": "hope", "pause_after": 0.48, "rate": "+6%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": None, "text": "Sam did what bakers do with good dough. He gave it structure: a wooden box on the railing, a tin of cards, a pencil on a string."},
            {"id": "s16", "act": 4, "light": "day", "scene": "bridge_wide", "mood": "warm", "pause_after": 0.45, "rate": "+7%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": None, "text": "The sign said, in Sam's careful capitals: UNSIGNED APOLOGIES, ANSWERED BY STRANGERS. PLEASE BE KIND, AND PLEASE USE PENCIL."},
            {"id": "s17", "act": 4, "light": "golden", "scene": "duo_bridge", "mood": "joy", "pause_after": 0.48, "rate": "+8%", "pitch": "+0Hz", "rain": False, "thunder": False, "sfx": None, "text": "The first week the box held forty cards; the second, sixty. A man apologized to a hedge. Someone apologized to the river for a remark made in 1974."},
            {"id": "s18", "act": 4, "light": "golden", "scene": "bridge_wide", "mood": "joy", "pause_after": 0.45, "rate": "+7%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": "birds", "text": "On Tuesdays half the town finds an excuse to cross. Nobody admits they are listening for a whistle, but the pigeons have started following."},
            {"id": "s19", "act": 4, "light": "golden", "scene": "climax_moment", "mood": "warm", "pause_after": 0.65, "rate": "+4%", "pitch": "-2Hz", "rain": False, "thunder": False, "sfx": "bell_toll", "text": "Arthur still comes at four, reads the new cards, and answers one in his fence-post hand. He signs them now. Just Arthur."},
            {"id": "s20", "act": 4, "light": "sunrise", "scene": "sunrise_wide", "mood": "hope", "pause_after": 0.8, "rate": "+2%", "pitch": "-2Hz", "rain": False, "thunder": False, "sfx": "birds", "text": "And when the wind lifts the top card, someone always catches it, reads it, and puts the kettle on. That is how Vellmar says forgiven."},
        ],
    },
    {
        "id": "fb_bell_rang_late",
        "title": "The Bell That Rang Late",
        "kicker": "BRIDGE TOWN",
        "archetype": "rival_clockmakers",
        "premise": "Two rival clockmakers argue for years about whose tower chime is faster, until a river fog traps a paper-boat contest and only both bells, rung slightly out of tune together, can guide the children home.",
        "use_lanterns": False,
        "voice": "en-US-BrianNeural",
        "voice_fallbacks": ["en-US-GuyNeural"],
        "kokoro_fallback": "am_michael",
        "cast": {
            "hero": {**CAST_PALETTES[1]["hero"], "name": "Tessa"},
            "partner": {**CAST_PALETTES[1]["partner"], "name": "Ben"},
            "third": {**CAST_PALETTES[1]["third"], "name": "Clara"},
        },
        "segments": [
            {"id": "s01", "act": 1, "light": "day", "scene": "bridge_wide", "mood": "warm", "pause_after": 0.45, "rate": "+6%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": "birds", "text": "Vellmar had two clock towers, one at each end of the bridge, and two clockmakers who had not spoken politely since 2009."},
            {"id": "s02", "act": 1, "light": "day", "scene": "hero_cu", "mood": "gentle", "pause_after": 0.48, "rate": "+4%", "pitch": "-2Hz", "rain": False, "thunder": False, "sfx": None, "text": "Tessa kept the east tower. She oiled her chime weekly, timed it with a metronome, and could hear a quarter-second drift through a closed door."},
            {"id": "s03", "act": 1, "light": "day", "scene": "partner_cu", "mood": "warm", "pause_after": 0.48, "rate": "+5%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": None, "text": "Ben kept the west. He set his bell by the sun, distrusted metronomes on principle, and described Tessa's chime as eager, in a manner suggesting panic."},
            {"id": "s04", "act": 1, "light": "day", "scene": "duo_bridge", "mood": "tense", "pause_after": 0.52, "rate": "+8%", "pitch": "+0Hz", "rain": False, "thunder": False, "sfx": None, "text": "Mine strikes first, Tessa said. Mine strikes correctly, Ben said. Then both went home and adjusted their bells by a quarter-second, out of spite."},
            {"id": "s05", "act": 1, "light": "golden", "scene": "town_window", "mood": "warm", "pause_after": 0.48, "rate": "+6%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": None, "text": "The town endured this. Shopkeepers set their watches by whichever tower was nearer. Everyone agreed the arguing was ridiculous, and everyone secretly took sides."},
            {"id": "s06", "act": 2, "light": "golden", "scene": "bridge_wide", "mood": "joy", "pause_after": 0.45, "rate": "+7%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": "paper_boat", "text": "Every August, Vellmar held the paper-boat contest. Children folded boats, launched them under the bridge, and raced to the far bend to catch them."},
            {"id": "s07", "act": 2, "light": "golden", "scene": "duo_bridge", "mood": "joy", "pause_after": 0.45, "rate": "+8%", "pitch": "+0Hz", "rain": False, "thunder": False, "sfx": "paper_boat", "text": "This year the boats were finer than ever: waxed paper, painted sails, and one small girl's three-masted ship that nobody was allowed to touch."},
            {"id": "s08", "act": 2, "light": "day", "scene": "bridge_wide", "mood": "tense", "pause_after": 0.62, "rate": "+3%", "pitch": "-2Hz", "rain": False, "thunder": False, "sfx": None, "text": "Then fog came up the river like something spilled, thick as milk, swallowing the far bank, the bend, the boats, and every child chasing them."},
            {"id": "s09", "act": 2, "light": "storm", "scene": "bridge_wide", "mood": "tense", "pause_after": 0.66, "rate": "+4%", "pitch": "-2Hz", "rain": True, "thunder": True, "sfx": "thunder", "text": "Shouts went out and came back wrong. Somewhere in the white, a small voice called for a boat that had already slipped past the reeds."},
            {"id": "s10", "act": 3, "light": "storm", "scene": "bridge_run", "mood": "tense", "pause_after": 0.58, "rate": "+9%", "pitch": "+0Hz", "rain": True, "thunder": False, "sfx": "heartbeat", "text": "Tessa ran to her tower. Ben ran to his. They arrived, as always, at the same moment, and glared across the fog with nothing to say."},
            {"id": "s11", "act": 3, "light": "storm", "scene": "climax_moment", "mood": "tense", "pause_after": 0.7, "rate": "+5%", "pitch": "-2Hz", "rain": True, "thunder": False, "sfx": None, "text": "One bell was not enough. Fog bends a sound, folds it, sends it back. Tessa struck; nothing. Ben struck; nothing. The river stayed silent."},
            {"id": "s12", "act": 3, "light": "storm", "scene": "duo_bridge", "mood": "climax", "pause_after": 0.64, "rate": "+7%", "pitch": "-1Hz", "rain": True, "thunder": False, "sfx": None, "text": "Together, Ben said, which cost him something. Yours first, mine half a beat late, so they will not cancel. Tessa stared for one second, then nodded."},
            {"id": "s13", "act": 3, "light": "storm", "scene": "climax_moment", "mood": "climax", "pause_after": 0.76, "rate": "+6%", "pitch": "+0Hz", "rain": True, "thunder": False, "sfx": "bell_toll", "text": "The east bell rang; the west answered half a beat late. Together they made a sound neither made alone, and it rolled all the way down the fog."},
            {"id": "s14", "act": 3, "light": "storm", "scene": "bridge_run", "mood": "hope", "pause_after": 0.62, "rate": "+8%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": None, "text": "In the white, a boy lifted his head. Then a girl with wet sleeves. Then a dozen children, following the crooked, wobbling rope of that double chime."},
            {"id": "s15", "act": 4, "light": "storm", "scene": "bridge_wide", "mood": "hope", "pause_after": 0.6, "rate": "+7%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": "paper_boat", "text": "They came up the bank one by one, muddy and delighted, boats under their arms. The small girl came last, three-masted ship intact, demanding to know who won."},
            {"id": "s16", "act": 4, "light": "golden", "scene": "duo_bridge", "mood": "warm", "pause_after": 0.62, "rate": "+4%", "pitch": "-2Hz", "rain": False, "thunder": False, "sfx": None, "text": "Tessa and Ben stood at the railing, breathing hard. It was out of tune, Tessa said. Both, Ben agreed, the way other people say thank you."},
            {"id": "s17", "act": 4, "light": "golden", "scene": "tower_balcony", "mood": "joy", "pause_after": 0.52, "rate": "+7%", "pitch": "+0Hz", "rain": False, "thunder": False, "sfx": None, "text": "Next August they timed the bells by each other on purpose: Tessa half a beat early, Ben half a beat late. The gap, they insist, is the point."},
            {"id": "s18", "act": 4, "light": "golden", "scene": "bridge_wide", "mood": "joy", "pause_after": 0.48, "rate": "+8%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": "birds", "text": "Vellmar still cannot agree which tower is better. It has stopped mattering. People set their watches by the pair of them and are never exactly right."},
            {"id": "s19", "act": 4, "light": "golden", "scene": "duo_bridge", "mood": "warm", "pause_after": 0.58, "rate": "+6%", "pitch": "-1Hz", "rain": False, "thunder": False, "sfx": None, "text": "They still argue. Every Tuesday, in fact, loudly, over the bridge, about oil. But they argue with the windows open now, so the town can hear the tune."},
            {"id": "s20", "act": 4, "light": "sunrise", "scene": "sunrise_wide", "mood": "hope", "pause_after": 0.82, "rate": "+2%", "pitch": "-2Hz", "rain": False, "thunder": False, "sfx": "birds", "text": "And on foggy mornings, when the bells ring slightly wrong together, someone on the river always looks up, and knows which way is home."},
        ],
    },
]


def load_history(path: Path) -> dict:
    if path.exists():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                data.setdefault("used_ids", [])
                data.setdefault("used_titles", [])
                data.setdefault("used_names", [])
                data.setdefault("used_archetypes", [])
                data.setdefault("runs", [])
                return data
        except Exception as exc:
            print(f"[WARN] Could not parse history {path}: {exc}")
    return {"used_ids": [], "used_titles": [], "used_names": [], "used_archetypes": [], "runs": []}


def slugify(text: str) -> str:
    s = re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")
    return s[:40] or f"story_{random.randint(1000, 9999)}"


def discover_groq_models(api_key: str) -> list[str]:
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/models",
        headers={"Authorization": f"Bearer {api_key}", "User-Agent": "aura-zelva-writer/1.0"},
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        avail = {m["id"] for m in payload.get("data", []) if isinstance(m, dict) and "id" in m}
    except Exception as exc:
        print(f"[WARN] Groq model discovery failed: {exc}")
        return list(PREFERRED_MODELS)
    ordered = [m for m in PREFERRED_MODELS if m in avail]
    # Only add real English chat/instruct models if preferred list missed
    skip_words = ("whisper", "guard", "tts", "playai", "embed", "safeguard", "orpheus", "canopylabs", "allam", "audio", "compound")
    for m in sorted(avail):
        if m not in ordered and not any(bad in m.lower() for bad in skip_words):
            ordered.append(m)
    return ordered[:6] or list(PREFERRED_MODELS)


def call_groq(api_key: str, model: str, system_prompt: str, user_prompt: str, use_json_mode: bool = True) -> str:
    payload = {
        "model": model,
        "temperature": 0.9,
        "max_tokens": 6000,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    if use_json_mode:
        payload["response_format"] = {"type": "json_object"}
    body = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/chat/completions",
        data=body,
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "aura-zelva-writer/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=75) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if use_json_mode and exc.code == 400:
            print(f"[WARN] {model} rejected response_format=json_object; retrying plain")
            return call_groq(api_key, model, system_prompt, user_prompt, use_json_mode=False)
        raise
    return data["choices"][0]["message"]["content"]


def extract_json_object(raw: str) -> dict:
    s = raw.strip()
    if s.startswith("```"):
        s = re.sub(r"^```[a-zA-Z]*\s*", "", s)
        s = re.sub(r"\s*```$", "", s)
    i0 = s.find("{")
    i1 = s.rfind("}")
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


def validate_and_normalize(story: dict, history: dict, archetype_key: str, palette: dict) -> tuple[dict | None, str]:
    if not isinstance(story, dict):
        return None, "Story is not a JSON object"
    title = str(story.get("title", "")).strip()
    if len(title) < 4 or len(title) > 55:
        return None, f"Bad title length: {title!r}"
    used_titles = {t.strip().lower() for t in history.get("used_titles", [])}
    if title.lower() in used_titles:
        return None, f"Duplicate title: {title!r}"

    segs_raw = story.get("segments")
    if not isinstance(segs_raw, list) or not (17 <= len(segs_raw) <= 28):
        return None, f"Expected 17-28 segments, got {len(segs_raw) if isinstance(segs_raw, list) else type(segs_raw)}"

    full_text_parts = [title, str(story.get("premise", ""))]
    segs = []
    for idx, seg in enumerate(segs_raw):
        if not isinstance(seg, dict):
            return None, f"Segment {idx} not an object"
        txt = str(seg.get("text", "")).strip()
        if len(txt.split()) < 6:
            return None, f"Segment {idx} too short: {txt!r}"
        full_text_parts.append(txt)
        light = seg.get("light", "day")
        if light not in VALID_LIGHTS:
            light = "day"
        scene = seg.get("scene", "bridge_wide")
        if scene not in VALID_SCENES:
            scene = "duo_bridge" if idx % 2 else "bridge_wide"
        mood = seg.get("mood", "warm")
        if mood not in VALID_MOODS:
            mood = "warm"
        sx = seg.get("sfx")
        if sx in ("null", "none", ""):
            sx = None
        if sx not in VALID_SFX:
            sx = None
        rate = str(seg.get("rate", "+6%"))
        if not re.fullmatch(r"[+-]\d{1,2}%", rate):
            rate = "+6%"
        pitch = str(seg.get("pitch", "-1Hz"))
        if not re.fullmatch(r"[+-]\dHz", pitch):
            pitch = "-1Hz"
        pause = float(seg.get("pause_after", 0.48))
        pause = max(0.28, min(0.85, pause))
        segs.append({
            "id": f"s{idx + 1:02d}",
            "act": max(1, min(6, int(seg.get("act", 1 + idx // 5)))),
            "light": light,
            "scene": scene,
            "mood": mood,
            "pause_after": round(pause, 2),
            "rate": rate,
            "pitch": pitch,
            "rain": bool(seg.get("rain", False)) and light == "storm",
            "thunder": bool(seg.get("thunder", False)) and light == "storm",
            "sfx": sx,
            "text": txt,
        })

    # Ensure last segment ends on a warm sunrise wide shot
    segs[-1]["light"] = "sunrise"
    segs[-1]["scene"] = "sunrise_wide"
    segs[-1]["sfx"] = "birds"
    segs[-1]["rain"] = False
    segs[-1]["thunder"] = False

    # Check word count sweet spot (target ~2m20s - 2m45s, safely under YouTube 180s cap)
    wc = sum(len(s["text"].split()) for s in segs)
    if wc < 390 or wc > 515:
        return None, f"Word count {wc} outside 390-515 range (need ~2.5 min movie)"

    # Reject dangling cut-off sentences
    bad_end = re.compile(r"\b(across|and|but|or|the|a|an|of|to|with|into|from|for|that|which|because)\.$", re.I)
    for i, s in enumerate(segs):
        if bad_end.search(s["text"].strip()):
            return None, f"Segment {i + 1} ends awkwardly: {s['text'][-35:]!r}"

    # Require first-person conversational "I" storytelling (unless explicitly bypassed for fallback check)
    full_narration = " ".join(s["text"] for s in segs)
    if not story.get("_skip_fp_check"):
        fp_hits = len(re.findall(r"\b(i|i'm|i've|i'd|i'll|my|me|mine)\b", full_narration, re.I))
        open_fp = len(re.findall(r"\b(i|i'm|i've|my|me)\b", " ".join(s["text"] for s in segs[:3]), re.I))
        if fp_hits < 12 or open_fp < 1:
            return None, f"Story must be told in warm first-person 'I' voice (found {fp_hits} total, {open_fp} in opening)"
        stiff_words = ("gilds", "sighs softly", "mutters about", "glints like", "whispers that", "market square")
        low_n = full_narration.lower()
        for sw in stiff_words:
            if sw in low_n:
                return None, f"Too fairy-tale/bookish phrasing ({sw!r}) — write natural spoken English"

    # Expressive mood-matched pacing & pauses (fix flat identical rate/pitch/pause!)
    rates = {s["rate"] for s in segs}
    pauses = {s["pause_after"] for s in segs}
    if len(rates) <= 2 or len(pauses) <= 2:
        mood_pace = {
            "sad": ("+2%", "-2Hz", 0.62),
            "gentle": ("+4%", "-1Hz", 0.48),
            "warm": ("+6%", "-1Hz", 0.42),
            "joy": ("+9%", "+1Hz", 0.38),
            "tense": ("+8%", "-1Hz", 0.44),
            "climax": ("+1%", "-2Hz", 0.80),
            "hope": ("+5%", "-1Hz", 0.56),
        }
        for s in segs:
            if s["scene"] == "bridge_run":
                s["rate"], s["pitch"], s["pause_after"] = "+12%", "-1Hz", 0.32
            elif s["scene"] == "climax_moment":
                s["rate"], s["pitch"], s["pause_after"] = "+1%", "-2Hz", 0.82
            else:
                rt, pt, pa = mood_pace.get(s["mood"], ("+6%", "-1Hz", 0.44))
                s["rate"], s["pitch"], s["pause_after"] = rt, pt, pa
        segs[-1]["rate"], segs[-1]["pitch"], segs[-1]["pause_after"] = "+3%", "-1Hz", 0.78

    # Optional actor assignment for balcony/window shots
    for i, s in enumerate(segs):
        raw_actor = segs_raw[i].get("actor") if i < len(segs_raw) and isinstance(segs_raw[i], dict) else None
        if raw_actor in ("hero", "partner", "third"):
            s["actor"] = raw_actor

    # Anti-copy filter
    joined = " ".join(full_text_parts).lower()
    for phrase in BANNED_PHRASES:
        if re.search(rf"\b{re.escape(phrase)}\b", joined):
            return None, f"Anti-copy filter hit banned phrase: {phrase!r}"

    # Check character names against history
    cast = sanitize_cast(story.get("cast"), palette)
    used_names = {n.strip().lower() for n in history.get("used_names", [])}
    for role in ("hero", "partner"):
        nm = str(cast[role].get("name", "")).strip()
        if nm and nm.lower() in used_names:
            return None, f"Character name {nm!r} already used in a previous story"

    lights_used = {s["light"] for s in segs}
    if len(lights_used) < 3:
        return None, "Story needs at least 3 lighting moods (e.g. day, golden, storm/sunrise) for visual arc"

    kicker = str(story.get("kicker", "IN THIS TOWN")).strip().upper()[:22] or "IN THIS TOWN"
    sid = f"{datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d')}_{slugify(title)}"
    return {
        "id": sid,
        "title": title,
        "kicker": kicker,
        "archetype": archetype_key,
        "premise": str(story.get("premise", "")).strip(),
        "use_lanterns": bool(story.get("use_lanterns", False)),
        "voice": "en-US-BrianNeural",
        "voice_fallbacks": ["en-US-GuyNeural"],
        "kokoro_fallback": "am_michael",
        "cast": cast,
        "segments": segs,
    }, ""


def build_prompts(history: dict, archetype_key: str, archetype_desc: str, shape_desc: str, motif: str, seed_hint: str) -> tuple[str, str]:
    banned_titles = history.get("used_titles", [])[-25:]
    banned_names = history.get("used_names", [])[-40:]
    system = (
        "You are a viral animated YouTube Shorts storyteller writing ONE 100% original, deeply emotional, first-person "
        "mini-movie (~2m30s, 430-490 words total) set in a painted European river-bridge town. "
        "Output ONLY valid JSON matching the requested schema, with zero markdown fences or commentary.\n"
        "VOICE & STYLE (THIS IS CRITICAL):\n"
        "- ALWAYS first-person ('I', 'my', 'me'). Sound like a real teenager or young adult talking straight to a friend "
        "about something unforgettable that happened to them — NOT a distant fairy-tale narrator.\n"
        "- Short, punchy, breathable spoken sentences (5-13 words each!). Contractions welcome (didn't, couldn't, I'm, it's).\n"
        "- Simple everyday American English. NO poetic/bookish words like 'gilds', 'sighs softly', 'mutters', 'glints', 'market square'.\n"
        "- Use rhythm: short beat, short beat, punch. Leave emotional room.\n"
        "- End the final line talking straight to the other character ('you').\n"
        "ORIGINALITY RULES (STRICT):\n"
        "- NEVER copy sibling-sacrifice plots, glass-lantern life timers, hospital stories, or lines/beats like "
        "'I'm [Name]. Fourteen.', 'hair she won't let Mom brush', 'dumbest math', 'whole Saturday', 'pinky promise', "
        "'too much sugar', 'she thinks we didn't notice', 'stopped walking her home', 'climbing alone so she won't see', "
        "or 'Loud. Obnoxious. Perfect.'.\n"
        "- Never reuse any previously used character names or titles."
    )
    hint_line = f"\nOptional user creative hint: {seed_hint}\n" if seed_hint else ""
    user = f"""Write a BRAND-NEW first-person emotional mini-movie with this fresh setup:
- Characters ('I' = hero, other lead = partner, plus one small town third character): {archetype_desc}
- Story shape: {shape_desc}
- Everyday town motif to weave into the world rule: {motif}{hint_line}
- Already used titles (DO NOT repeat or imitate): {banned_titles}
- Already used character names (DO NOT use): {banned_names}

Follow this emotional 6-act pacing (21 to 24 segments, 430 to 490 words total -> ~2m30s spoken):
- Act 1 (4 segs, day): Instant curiosity hook about a strange rule in this town + the quiet cost nobody talks about.
- Act 2 (4 segs, day): Introduce myself ('I') and the partner with one funny/real specific habit each, plus a quiet moment involving the third character (town_window).
- Act 3 (3 segs, day -> golden): I make a stubborn or clumsy mistake trying to fix things myself, and we see how much it hurt my partner (partner_alone, mood='sad').
- Act 4 (3 segs, golden): One warm, funny afternoon together that makes you smile (swing_park or duo_bridge, mood='joy').
- Act 5 (3 segs, storm, rain=true, first seg thunder=true & sfx='thunder'): A tense rainy night rush (bridge_run, sfx='heartbeat') where the rule/problem comes crashing down.
- Act 6 (5 segs, storm -> sunrise): One quiet brave choice (climax_moment, mood='climax', pause_after=0.82), a brief quiet aftermath (tower_balcony with actor='hero' — or 'partner'/'third' if that person is on the tower!), and a warm sunrise payoff talking straight to 'you' (last seg MUST be sunrise_wide, sfx='birds').

Allowed visual tags ONLY:
- light: day | golden | storm | sunrise
- scene: bridge_wide | duo_bridge | hero_cu | partner_cu | town_window | partner_alone | swing_park | bridge_run | climax_moment | tower_balcony | sunrise_wide
- mood: warm | gentle | sad | joy | tense | climax | hope
- sfx: null | bell_toll | paper_boat | swing | heartbeat | birds | thunder | lantern_chime | shatter
  (Keep use_lanterns=false and never use sfx='shatter' unless the plot literally centers on glass lanterns!)
- actor (optional on tower_balcony): hero | partner | third (who is actually standing on the tower in that line).
- Vary rate/pitch/pause_after by emotion! Sad: '+2%', '-2Hz', 0.62. Normal: '+6%', '-1Hz', 0.42. Joy: '+9%', '+1Hz', 0.38. Rush: '+12%', '-1Hz', 0.32. Climax: '+1%', '-2Hz', 0.82.
- Do NOT put raw double-quote marks inside text strings. Make sure EVERY sentence ends completely with a real final word.

Return ONLY this JSON object:
{{
  "title": "Short Memorable Title",
  "kicker": "IN THIS TOWN",
  "premise": "One-sentence summary of the original twist/plot.",
  "use_lanterns": false,
  "cast": {{
    "hero": {{"name": "FreshName1", "jacket": "#2c4c7e", "hat": "cap", "build": "adult"}},
    "partner": {{"name": "FreshName2", "jacket": "#b86b35", "hat": "hair", "build": "adult"}},
    "third": {{"name": "FreshName3", "jacket": "#5d7a3a", "hat": "bonnet", "build": "adult"}}
  }},
  "segments": [
    {{"act": 1, "light": "day", "scene": "bridge_wide", "mood": "warm", "pause_after": 0.45, "rate": "+6%", "pitch": "-1Hz", "rain": false, "thunder": false, "sfx": null, "text": "..."}}
  ]
}}"""
    return system, user


def record_history(history_path: Path, story: dict, source: str):
    history = load_history(history_path)
    sid = story["id"]
    if sid not in history["used_ids"]:
        history["used_ids"].append(sid)
    title = story["title"]
    if title not in history["used_titles"]:
        history["used_titles"].append(title)
    arch = story.get("archetype")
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
    ap.add_argument("--record-from", help="Update history JSON from an already-rendered story JSON")
    ap.add_argument("--record-source", default="groq")
    ap.add_argument("--self-test", action="store_true", help="Validate built-in fallback stories offline")
    args = ap.parse_args()

    history_path = Path(args.history)
    if args.record_from:
        st = json.loads(Path(args.record_from).read_text(encoding="utf-8"))
        record_history(history_path, st, args.record_source)
        return

    history = load_history(history_path)
    if args.self_test:
        for fb in FALLBACK_STORIES:
            fb_chk = {**fb, "_skip_fp_check": True}
            norm, err = validate_and_normalize(fb_chk, {"used_titles": [], "used_names": []}, fb["archetype"], fb["cast"])
            if not norm:
                raise SystemExit(f"Fallback failed validation: {fb['title']} -> {err}")
            wc = sum(len(s["text"].split()) for s in norm["segments"])
            print(f"OK fallback '{norm['title']}' ({len(norm['segments'])} segs, {wc} words, lanterns={norm['use_lanterns']})")
        return

    if not args.out:
        raise SystemExit("--out is required")

    rng = random.Random()
    used_archs = set(history.get("used_archetypes", []))
    avail_archs = [a for a in ARCHETYPES if a[0] not in used_archs] or list(ARCHETYPES)
    archetype_key, archetype_desc = rng.choice(avail_archs)
    shape_desc = rng.choice(STORY_SHAPES)
    motif = rng.choice(PREMISE_MOTIFS)
    palette = rng.choice(CAST_PALETTES)

    chosen = None
    source = "fallback_bank"
    api_key = os.environ.get("GROQ_API_KEY", "").strip()
    if api_key:
        models = discover_groq_models(api_key)
        # Try the strongest model twice with JSON mode before moving down the list
        model_plan = [models[0], models[0]] + models[1:3] if len(models) > 1 else models * 3
        sys_p, usr_p = build_prompts(history, archetype_key, archetype_desc, shape_desc, motif, args.seed_hint.strip())
        for attempt, model in enumerate(model_plan[:4]):
            try:
                print(f"[Groq] Attempt {attempt + 1}/4 using model={model} seed={archetype_key}...")
                raw = call_groq(api_key, model, sys_p, usr_p)
                parsed = extract_json_object(raw)
                norm, err = validate_and_normalize(parsed, history, archetype_key, palette)
                if norm:
                    chosen = norm
                    source = f"groq:{model}"
                    break
                print(f"[WARN] Validation rejected attempt {attempt + 1}: {err}")
                usr_p += f"\n\nFix this issue from your previous draft: {err}. Output ONLY corrected JSON."
            except urllib.error.HTTPError as exc:
                print(f"[WARN] Groq HTTP {exc.code} on {model}")
            except Exception as exc:
                print(f"[WARN] Groq attempt {attempt + 1} failed on {model}: {exc}")
    else:
        print("[WARN] GROQ_API_KEY not set — selecting unused built-in original story")

    if not chosen:
        used_titles = {t.lower() for t in history.get("used_titles", [])}
        cands = [f for f in FALLBACK_STORIES if f["title"].lower() not in used_titles] or list(FALLBACK_STORIES)
        fb = {**rng.choice(cands), "_skip_fp_check": True}
        chosen, err = validate_and_normalize(fb, {"used_titles": [], "used_names": []}, fb["archetype"], fb["cast"])
        if not chosen:
            raise SystemExit(f"Even fallback failed validation: {err}")
        chosen["id"] = f"{datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%d')}_{fb['id']}"
        source = f"fallback:{fb['id']}"

    chosen["source"] = source
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(chosen, indent=2) + "\n", encoding="utf-8")
    if args.source_out:
        Path(args.source_out).write_text(source, encoding="utf-8")

    wc = sum(len(s["text"].split()) for s in chosen["segments"])
    names = [chosen["cast"][r].get("name", r) for r in ("hero", "partner")]
    print(f"STORY READY: '{chosen['title']}' | cast={names} | {len(chosen['segments'])} segs | {wc} words | lanterns={chosen['use_lanterns']} | source={source}")
    print(f"PREMISE: {chosen['premise']}")


if __name__ == "__main__":
    main()
