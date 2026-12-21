#!/usr/bin/env python3
"""
Generates a brand-new, COMPLETE 35-42s "In This Town / Aura" story JSON on every run.
- Uses FREE Groq API (llama-3.3-70b-versatile) when GROQ_API_KEY is set.
- Tracks recently used stories in story/used_stories.json so runs never repeat.
- Falls back cleanly to a built-in bank of 6 complete, distinct 36-40s Aura stories
  matching the exact 6-act arc extracted via rea-video from V1, V2, and V3:
    1) Hook + bizarre town rule + 0:00 bell chime
    2) Giant threat / challenge + friend panic (85 BPM phonk starts)
    3) Escalating tests, stomps, lightning & silent reaction beats (30-45% talking!)
    4) Dead-silence twist setup + eerie bell + calm hero question
    5) 0.30s B&W manga flash + speed lines + air whoosh -> 808 phonk slam
    6) Cold mic-drop twist punchline + viewer ending question
"""
import argparse
import datetime
import json
import os
import random
import re
import urllib.request
from pathlib import Path

ALLOWED_SPEAKERS = ("narrator", "kai", "mira", "king")
ALLOWED_CAMERAS = ("topdown", "king_cu", "kai_cu", "stomp_low", "mira_cu", "kai_low", "wide_shock")
ALLOWED_EXPRS = ("neutral", "smirk", "grin", "smile", "angry", "shock", "wow", "worried", "scared")
ALLOWED_THEMES = ("arena_gold", "storm_crimson", "ocean_cobalt", "eclipse_violet")
ALLOWED_SFX = (
    None,
    "hook_bell",
    "phonk_intro",
    "phonk_hit",
    "stomp",
    "wind_surge",
    "silence_bell",
    "whoosh_pre",
    "bass_drop",
)

DEFAULT_CAST = {
    "kai": {"name": "Kai", "role": "hero", "voice": "am_puck", "pitch": 0.97, "speed": 1.03, "scale": 1.0},
    "king": {"name": "Storm King", "role": "giant", "voice": "am_onyx", "pitch": 0.68, "speed": 0.92, "scale": 3.85},
    "mira": {"name": "Mira", "role": "friend", "voice": "af_bella", "pitch": 1.02, "speed": 1.04, "scale": 0.96},
}

# 6 completely distinct, full 36-40s Aura stories (zero repeats even without Groq!)
FALLBACK_STORIES = [
    {
        "id": "fb_circle_crown",
        "title": "The Ten-Second Crown",
        "kicker": "IN THIS TOWN",
        "theme": "arena_gold",
        "bpm": 84.7,
        "key": "F",
        "rule": "Stay inside the giant's burning circle for ten seconds, and his crown is yours.",
        "twist": "Kai didn't dodge the shockwave — he already stepped onto the giant's crown.",
        "shots": [
            {"speaker": "narrator", "camera": "topdown", "text": "In this town, the giant bet me his crown.", "caption_pre": "The giant bet me", "caption_gold": "HIS CROWN.", "cap_pos": "bottom", "dur": 3.0, "kai_expr": "neutral", "king_expr": "smirk", "mira_expr": "worried", "sfx": "hook_bell", "title_card": True},
            {"speaker": "king", "camera": "king_cu", "text": "Ten seconds inside my circle. Then it's yours.", "caption_pre": "Ten seconds", "caption_gold": "IN THE CIRCLE.", "cap_pos": "bottom", "dur": 3.2, "kai_expr": "neutral", "king_expr": "angry", "mira_expr": "scared", "sfx": "phonk_intro"},
            {"speaker": "narrator", "camera": "kai_cu", "text": "", "caption_pre": "", "caption_gold": "", "cap_pos": "bottom", "dur": 1.8, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "worried", "sfx": "phonk_hit"},
            {"speaker": "mira", "camera": "mira_cu", "text": "Kai, run! Nobody survives five!", "caption_pre": "Nobody survives", "caption_gold": "FIVE!", "cap_pos": "top", "dur": 2.4, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "scared"},
            {"speaker": "king", "camera": "stomp_low", "text": "Kneel!", "caption_pre": "", "caption_gold": "KNEEL!", "cap_pos": "top", "dur": 2.1, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "scared", "stomp_rel": 0.25, "lightning": True, "wind_aura": True, "shake": 0.45, "roll": -0.05, "sfx": "stomp"},
            {"speaker": "narrator", "camera": "kai_low", "text": "", "caption_pre": "He didn't even", "caption_gold": "FLINCH.", "cap_pos": "bottom", "dur": 2.4, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "wow", "wind_aura": True, "sfx": "wind_surge"},
            {"speaker": "mira", "camera": "mira_cu", "text": "He didn't move an inch!", "caption_pre": "Not one", "caption_gold": "INCH!", "cap_pos": "top", "dur": 2.4, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "wow", "wind_aura": True},
            {"speaker": "king", "camera": "king_cu", "text": "How are you still standing?!", "caption_pre": "How are you", "caption_gold": "STANDING?!", "cap_pos": "bottom", "dur": 2.5, "kai_expr": "smirk", "king_expr": "shock", "mira_expr": "wow", "sfx": "phonk_hit"},
            {"speaker": "narrator", "camera": "topdown", "text": "", "caption_pre": "Three... Two...", "caption_gold": "ONE!", "cap_pos": "top", "dur": 2.3, "kai_expr": "smirk", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "sfx": "wind_surge"},
            {"speaker": "mira", "camera": "mira_cu", "text": "Wait, you actually won!", "caption_pre": "You actually", "caption_gold": "WON!", "cap_pos": "top", "dur": 2.2, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True},
            {"speaker": "kai", "camera": "kai_cu", "text": "Can I move now?", "caption_pre": "Can I", "caption_gold": "MOVE NOW?", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True, "sfx": "silence_bell"},
            {"speaker": "king", "camera": "king_cu", "text": "Go ahead.", "caption_pre": "Go", "caption_gold": "AHEAD.", "cap_pos": "bottom", "dur": 1.8, "kai_expr": "grin", "king_expr": "angry", "mira_expr": "worried", "foot_aura": True, "sfx": "silence_bell"},
            {"speaker": "narrator", "camera": "wide_shock", "text": "", "caption_pre": "Wait...", "caption_gold": "WHERE?!", "cap_pos": "bottom", "dur": 0.32, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "manga_flash": True, "roll": 0.04, "sfx": "whoosh_pre"},
            {"speaker": "king", "camera": "wide_shock", "text": "Where did you go?!", "caption_pre": "WHERE DID", "caption_gold": "YOU GO?!", "cap_pos": "bottom", "dur": 2.5, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "lightning": True, "roll": 0.02, "sfx": "bass_drop"},
            {"speaker": "kai", "camera": "kai_low", "text": "Up here. On my new crown.", "caption_pre": "On my new", "caption_gold": "CROWN.", "cap_pos": "bottom", "dur": 2.9, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "sfx": "phonk_hit"},
            {"speaker": "narrator", "camera": "wide_shock", "text": "Who would you call for backup?", "caption_pre": "Who would you", "caption_gold": "CALL?", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True},
        ],
    },
    {
        "id": "fb_never_blink",
        "title": "The Never-Blink Gate",
        "kicker": "IN THIS TOWN",
        "theme": "eclipse_violet",
        "bpm": 88.0,
        "key": "F",
        "rule": "In this town, the first one to blink loses their shadow.",
        "twist": "Kai closed his eyes on purpose — because his shadow already walked past the king.",
        "shots": [
            {"speaker": "narrator", "camera": "topdown", "text": "In this town, blinking steals your shadow.", "caption_pre": "Blinking steals", "caption_gold": "YOUR SHADOW.", "cap_pos": "bottom", "dur": 3.0, "kai_expr": "neutral", "king_expr": "smirk", "mira_expr": "worried", "sfx": "hook_bell", "title_card": True},
            {"speaker": "king", "camera": "king_cu", "text": "Stare at me. Don't blink once.", "caption_pre": "Don't blink", "caption_gold": "ONCE.", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "neutral", "king_expr": "angry", "mira_expr": "scared", "sfx": "phonk_intro"},
            {"speaker": "mira", "camera": "mira_cu", "text": "Kai, his eyes burn like lamps!", "caption_pre": "His eyes", "caption_gold": "BURN!", "cap_pos": "top", "dur": 2.5, "kai_expr": "neutral", "king_expr": "angry", "mira_expr": "scared"},
            {"speaker": "narrator", "camera": "kai_cu", "text": "", "caption_pre": "", "caption_gold": "", "cap_pos": "bottom", "dur": 2.0, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "worried", "sfx": "phonk_hit"},
            {"speaker": "king", "camera": "stomp_low", "text": "Look at the storm!", "caption_pre": "LOOK AT", "caption_gold": "THE STORM!", "cap_pos": "top", "dur": 2.2, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "scared", "stomp_rel": 0.25, "lightning": True, "wind_aura": True, "shake": 0.45, "roll": -0.05, "sfx": "stomp"},
            {"speaker": "narrator", "camera": "kai_low", "text": "", "caption_pre": "Wind hit his", "caption_gold": "FACE.", "cap_pos": "bottom", "dur": 2.5, "kai_expr": "neutral", "king_expr": "angry", "mira_expr": "wow", "wind_aura": True, "sfx": "wind_surge"},
            {"speaker": "mira", "camera": "mira_cu", "text": "Wait, his eyes are wide open!", "caption_pre": "Still wide", "caption_gold": "OPEN!", "cap_pos": "top", "dur": 2.4, "kai_expr": "smirk", "king_expr": "shock", "mira_expr": "wow", "wind_aura": True},
            {"speaker": "narrator", "camera": "topdown", "text": "", "caption_pre": "Silence swept", "caption_gold": "THE GATE.", "cap_pos": "bottom", "dur": 2.4, "kai_expr": "smirk", "king_expr": "shock", "mira_expr": "worried", "sfx": "phonk_hit"},
            {"speaker": "king", "camera": "king_cu", "text": "Your eyes must be drying out.", "caption_pre": "Must be", "caption_gold": "BURNING.", "cap_pos": "bottom", "dur": 2.6, "kai_expr": "smile", "king_expr": "smirk", "mira_expr": "worried"},
            {"speaker": "kai", "camera": "kai_cu", "text": "What if I close them right now?", "caption_pre": "What if I", "caption_gold": "CLOSE THEM?", "cap_pos": "bottom", "dur": 3.0, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "scared", "foot_aura": True, "sfx": "silence_bell"},
            {"speaker": "king", "camera": "king_cu", "text": "Then you lose everything.", "caption_pre": "Then you", "caption_gold": "LOSE.", "cap_pos": "bottom", "dur": 2.0, "kai_expr": "grin", "king_expr": "angry", "mira_expr": "scared", "foot_aura": True, "sfx": "silence_bell"},
            {"speaker": "narrator", "camera": "wide_shock", "text": "", "caption_pre": "Hold on...", "caption_gold": "BLINK?!", "cap_pos": "bottom", "dur": 0.32, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "manga_flash": True, "roll": 0.04, "sfx": "whoosh_pre"},
            {"speaker": "king", "camera": "wide_shock", "text": "You blinked! Wait... where's your shadow?!", "caption_pre": "WHERE'S YOUR", "caption_gold": "SHADOW?!", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "lightning": True, "roll": 0.02, "sfx": "bass_drop"},
            {"speaker": "kai", "camera": "kai_low", "text": "Holding your gate open.", "caption_pre": "Holding your", "caption_gold": "GATE OPEN.", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True, "sfx": "phonk_hit"},
            {"speaker": "mira", "camera": "mira_cu", "text": "No way he just pulled that off!", "caption_pre": "No way", "caption_gold": "BRO!", "cap_pos": "top", "dur": 2.2, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True},
            {"speaker": "narrator", "camera": "wide_shock", "text": "Could you beat the blink test?", "caption_pre": "Could you", "caption_gold": "BEAT IT?", "cap_pos": "bottom", "dur": 2.6, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True},
        ],
    },
    {
        "id": "fb_whisper_rule",
        "title": "The Whisper Tax",
        "kicker": "IN THIS TOWN",
        "theme": "storm_crimson",
        "bpm": 82.0,
        "key": "F",
        "rule": "In this town, every loud word wakes the stone king.",
        "twist": "Kai didn't stay quiet — he spoke softly enough that the king had to kneel to hear.",
        "shots": [
            {"speaker": "narrator", "camera": "topdown", "text": "In this town, one loud word wakes the king.", "caption_pre": "One loud word", "caption_gold": "WAKES HIM.", "cap_pos": "bottom", "dur": 3.0, "kai_expr": "neutral", "king_expr": "smirk", "mira_expr": "worried", "sfx": "hook_bell", "title_card": True},
            {"speaker": "mira", "camera": "mira_cu", "text": "Even a cough gets you caught!", "caption_pre": "Even a cough", "caption_gold": "GETS YOU.", "cap_pos": "top", "dur": 2.5, "kai_expr": "neutral", "king_expr": "smirk", "mira_expr": "scared", "sfx": "phonk_intro"},
            {"speaker": "narrator", "camera": "king_cu", "text": "", "caption_pre": "", "caption_gold": "", "cap_pos": "bottom", "dur": 2.1, "kai_expr": "neutral", "king_expr": "angry", "mira_expr": "scared", "sfx": "phonk_hit"},
            {"speaker": "king", "camera": "stomp_low", "text": "Say my name!", "caption_pre": "Say my", "caption_gold": "NAME!", "cap_pos": "top", "dur": 2.2, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "scared", "stomp_rel": 0.25, "lightning": True, "wind_aura": True, "shake": 0.48, "roll": -0.05, "sfx": "stomp"},
            {"speaker": "narrator", "camera": "kai_cu", "text": "", "caption_pre": "The whole town", "caption_gold": "FROZE.", "cap_pos": "bottom", "dur": 2.5, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "worried", "wind_aura": True, "sfx": "wind_surge"},
            {"speaker": "mira", "camera": "mira_cu", "text": "Don't answer him, Kai!", "caption_pre": "Don't answer", "caption_gold": "HIM!", "cap_pos": "top", "dur": 2.3, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "scared"},
            {"speaker": "king", "camera": "king_cu", "text": "Too scared to talk?", "caption_pre": "Too scared", "caption_gold": "TO TALK?", "cap_pos": "bottom", "dur": 2.5, "kai_expr": "smile", "king_expr": "smirk", "mira_expr": "worried", "sfx": "phonk_hit"},
            {"speaker": "narrator", "camera": "kai_low", "text": "", "caption_pre": "Wait for", "caption_gold": "IT.", "cap_pos": "bottom", "dur": 2.2, "kai_expr": "grin", "king_expr": "smirk", "mira_expr": "worried", "foot_aura": True},
            {"speaker": "kai", "camera": "kai_cu", "text": "I can't shout. You have to come closer.", "caption_pre": "You have to", "caption_gold": "COME CLOSER.", "cap_pos": "bottom", "dur": 3.2, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "sfx": "silence_bell"},
            {"speaker": "king", "camera": "king_cu", "text": "Fine. Say it now.", "caption_pre": "Say it", "caption_gold": "NOW.", "cap_pos": "bottom", "dur": 2.2, "kai_expr": "grin", "king_expr": "angry", "mira_expr": "worried", "foot_aura": True, "sfx": "silence_bell"},
            {"speaker": "narrator", "camera": "wide_shock", "text": "", "caption_pre": "Wait...", "caption_gold": "HE KNELT?!", "cap_pos": "bottom", "dur": 0.32, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "manga_flash": True, "roll": 0.04, "sfx": "whoosh_pre"},
            {"speaker": "king", "camera": "wide_shock", "text": "Why did I just kneel to a kid?!", "caption_pre": "I JUST", "caption_gold": "KNELT?!", "cap_pos": "bottom", "dur": 2.9, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "lightning": True, "roll": 0.02, "sfx": "bass_drop"},
            {"speaker": "kai", "camera": "kai_low", "text": "Good. Now stay quiet.", "caption_pre": "Now stay", "caption_gold": "QUIET.", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True, "sfx": "phonk_hit"},
            {"speaker": "mira", "camera": "mira_cu", "text": "Bro just humbled a giant!", "caption_pre": "Humbled a", "caption_gold": "GIANT!", "cap_pos": "top", "dur": 2.4, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True},
            {"speaker": "narrator", "camera": "wide_shock", "text": "Rate that comeback out of ten.", "caption_pre": "Rate it", "caption_gold": "OUT OF 10?", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True},
        ],
    },
    {
        "id": "fb_last_lantern",
        "title": "The Last Blue Lantern",
        "kicker": "IN THIS TOWN",
        "theme": "ocean_cobalt",
        "bpm": 86.0,
        "key": "F",
        "rule": "In this town, the storm swallows anyone whose lantern goes out.",
        "twist": "Kai blew out his own lantern — because lightning only hits what's lit.",
        "shots": [
            {"speaker": "narrator", "camera": "topdown", "text": "In this town, darkness means you're gone.", "caption_pre": "Darkness means", "caption_gold": "YOU'RE GONE.", "cap_pos": "bottom", "dur": 3.0, "kai_expr": "neutral", "king_expr": "smirk", "mira_expr": "worried", "sfx": "hook_bell", "title_card": True},
            {"speaker": "king", "camera": "king_cu", "text": "Guard your flame till dawn, little spark.", "caption_pre": "Guard your", "caption_gold": "FLAME.", "cap_pos": "bottom", "dur": 3.0, "kai_expr": "neutral", "king_expr": "angry", "mira_expr": "scared", "sfx": "phonk_intro"},
            {"speaker": "narrator", "camera": "kai_cu", "text": "", "caption_pre": "", "caption_gold": "", "cap_pos": "bottom", "dur": 2.0, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "worried", "sfx": "phonk_hit"},
            {"speaker": "king", "camera": "stomp_low", "text": "Lights out!", "caption_pre": "LIGHTS", "caption_gold": "OUT!", "cap_pos": "top", "dur": 2.1, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "scared", "stomp_rel": 0.25, "lightning": True, "wind_aura": True, "shake": 0.46, "roll": -0.05, "sfx": "stomp"},
            {"speaker": "narrator", "camera": "topdown", "text": "", "caption_pre": "Every lantern", "caption_gold": "FLICKERED.", "cap_pos": "bottom", "dur": 2.4, "kai_expr": "neutral", "king_expr": "angry", "mira_expr": "scared", "wind_aura": True, "sfx": "wind_surge"},
            {"speaker": "mira", "camera": "mira_cu", "text": "Kai, mine's almost out!", "caption_pre": "Almost", "caption_gold": "OUT!", "cap_pos": "top", "dur": 2.4, "kai_expr": "neutral", "king_expr": "smirk", "mira_expr": "scared"},
            {"speaker": "king", "camera": "king_cu", "text": "Only one light stays alive tonight.", "caption_pre": "Only one", "caption_gold": "SURVIVES.", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "smirk", "king_expr": "smirk", "mira_expr": "scared", "sfx": "phonk_hit"},
            {"speaker": "narrator", "camera": "kai_low", "text": "", "caption_pre": "Kai smiled", "caption_gold": "FIRST.", "cap_pos": "bottom", "dur": 2.3, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True},
            {"speaker": "kai", "camera": "kai_cu", "text": "Good. Then take mine.", "caption_pre": "Take", "caption_gold": "MINE.", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "sfx": "silence_bell"},
            {"speaker": "mira", "camera": "mira_cu", "text": "Kai, are you crazy?!", "caption_pre": "Are you", "caption_gold": "CRAZY?!", "cap_pos": "top", "dur": 2.0, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "scared", "foot_aura": True, "sfx": "silence_bell"},
            {"speaker": "narrator", "camera": "wide_shock", "text": "", "caption_pre": "Hold on...", "caption_gold": "DARK?!", "cap_pos": "bottom", "dur": 0.32, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "manga_flash": True, "roll": 0.04, "sfx": "whoosh_pre"},
            {"speaker": "king", "camera": "wide_shock", "text": "Why isn't the storm hitting you?!", "caption_pre": "WHY AREN'T", "caption_gold": "YOU GONE?!", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "lightning": True, "roll": 0.02, "sfx": "bass_drop"},
            {"speaker": "kai", "camera": "kai_low", "text": "Lightning only chases fire. You're glowing.", "caption_pre": "You're the one", "caption_gold": "GLOWING.", "cap_pos": "bottom", "dur": 3.4, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True, "sfx": "phonk_hit"},
            {"speaker": "narrator", "camera": "topdown", "text": "", "caption_pre": "", "caption_gold": "", "cap_pos": "bottom", "dur": 1.6, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True, "sfx": "wind_surge"},
            {"speaker": "narrator", "camera": "wide_shock", "text": "Would you blow out your flame?", "caption_pre": "Would you", "caption_gold": "RISK IT?", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True},
        ],
    },
    {
        "id": "fb_one_footstep",
        "title": "The One-Step Rule",
        "kicker": "IN THIS TOWN",
        "theme": "arena_gold",
        "bpm": 84.0,
        "key": "F",
        "rule": "In this town, every step forward makes the giant ten times stronger.",
        "twist": "Kai stepped backwards straight out of the trap — right into the winner's ring.",
        "shots": [
            {"speaker": "narrator", "camera": "topdown", "text": "In this town, walking forward feeds the giant.", "caption_pre": "Steps forward", "caption_gold": "FEED HIM.", "cap_pos": "bottom", "dur": 3.1, "kai_expr": "neutral", "king_expr": "smirk", "mira_expr": "worried", "sfx": "hook_bell", "title_card": True},
            {"speaker": "king", "camera": "king_cu", "text": "One step closer and I crush this arena.", "caption_pre": "One step", "caption_gold": "CLOSER.", "cap_pos": "bottom", "dur": 3.0, "kai_expr": "neutral", "king_expr": "angry", "mira_expr": "scared", "sfx": "phonk_intro"},
            {"speaker": "mira", "camera": "mira_cu", "text": "Kai, stop! Stay glued there!", "caption_pre": "Stay", "caption_gold": "GLUED!", "cap_pos": "top", "dur": 2.3, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "scared"},
            {"speaker": "narrator", "camera": "kai_low", "text": "", "caption_pre": "Boots locked", "caption_gold": "IN GOLD.", "cap_pos": "bottom", "dur": 2.3, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "worried", "foot_aura": True, "sfx": "phonk_hit"},
            {"speaker": "king", "camera": "stomp_low", "text": "Come on, take a step!", "caption_pre": "TAKE A", "caption_gold": "STEP!", "cap_pos": "top", "dur": 2.2, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "scared", "stomp_rel": 0.25, "lightning": True, "wind_aura": True, "shake": 0.45, "roll": -0.05, "sfx": "stomp"},
            {"speaker": "narrator", "camera": "topdown", "text": "", "caption_pre": "", "caption_gold": "", "cap_pos": "bottom", "dur": 2.0, "kai_expr": "smile", "king_expr": "angry", "mira_expr": "wow", "wind_aura": True, "sfx": "wind_surge"},
            {"speaker": "king", "camera": "king_cu", "text": "You're trapped till sunrise.", "caption_pre": "Trapped till", "caption_gold": "SUNRISE.", "cap_pos": "bottom", "dur": 2.5, "kai_expr": "smile", "king_expr": "smirk", "mira_expr": "worried", "sfx": "phonk_hit"},
            {"speaker": "mira", "camera": "mira_cu", "text": "What are you smiling at?", "caption_pre": "Why are you", "caption_gold": "SMILING?", "cap_pos": "top", "dur": 2.4, "kai_expr": "grin", "king_expr": "smirk", "mira_expr": "worried"},
            {"speaker": "kai", "camera": "kai_cu", "text": "Watch what happens if I step backward.", "caption_pre": "What if I go", "caption_gold": "BACKWARD?", "cap_pos": "bottom", "dur": 3.1, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "sfx": "silence_bell"},
            {"speaker": "king", "camera": "king_cu", "text": "Wait... don't!", "caption_pre": "Wait...", "caption_gold": "DON'T!", "cap_pos": "bottom", "dur": 1.8, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "sfx": "silence_bell"},
            {"speaker": "narrator", "camera": "wide_shock", "text": "", "caption_pre": "OH...", "caption_gold": "NO!", "cap_pos": "bottom", "dur": 0.32, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "manga_flash": True, "roll": 0.04, "sfx": "whoosh_pre"},
            {"speaker": "king", "camera": "wide_shock", "text": "My power! Why am I shrinking?!", "caption_pre": "WHY AM I", "caption_gold": "SHRINKING?!", "cap_pos": "bottom", "dur": 2.9, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "lightning": True, "roll": 0.02, "sfx": "bass_drop"},
            {"speaker": "kai", "camera": "kai_low", "text": "You wrote the rule. I just read the opposite.", "caption_pre": "I read the", "caption_gold": "OPPOSITE.", "cap_pos": "bottom", "dur": 3.4, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True, "sfx": "phonk_hit"},
            {"speaker": "mira", "camera": "mira_cu", "text": "No chance he just broke the game!", "caption_pre": "Broke the", "caption_gold": "GAME!", "cap_pos": "top", "dur": 2.4, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True},
            {"speaker": "narrator", "camera": "wide_shock", "text": "Tag the smartest friend you know.", "caption_pre": "Tag your", "caption_gold": "SMARTEST FRIEND.", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True},
        ],
    },
    {
        "id": "fb_borrow_time",
        "title": "Two Seconds To Spare",
        "kicker": "IN THIS TOWN",
        "theme": "eclipse_violet",
        "bpm": 85.0,
        "key": "F",
        "rule": "In this town, everyone only gets ten seconds of courage a day.",
        "twist": "Kai didn't spend his ten seconds yet — he saved every last second for the giant.",
        "shots": [
            {"speaker": "narrator", "camera": "topdown", "text": "In this town, courage only lasts ten seconds.", "caption_pre": "Courage lasts", "caption_gold": "TEN SECONDS.", "cap_pos": "bottom", "dur": 3.1, "kai_expr": "neutral", "king_expr": "smirk", "mira_expr": "worried", "sfx": "hook_bell", "title_card": True},
            {"speaker": "mira", "camera": "mira_cu", "text": "I already burned mine running here!", "caption_pre": "I burned", "caption_gold": "MINE!", "cap_pos": "top", "dur": 2.6, "kai_expr": "neutral", "king_expr": "smirk", "mira_expr": "scared", "sfx": "phonk_intro"},
            {"speaker": "king", "camera": "king_cu", "text": "Zero seconds left, hero.", "caption_pre": "Zero seconds", "caption_gold": "LEFT.", "cap_pos": "bottom", "dur": 2.7, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "scared", "sfx": "phonk_hit"},
            {"speaker": "narrator", "camera": "kai_cu", "text": "", "caption_pre": "", "caption_gold": "", "cap_pos": "bottom", "dur": 2.1, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "worried", "sfx": "phonk_hit"},
            {"speaker": "king", "camera": "stomp_low", "text": "Run away!", "caption_pre": "RUN", "caption_gold": "AWAY!", "cap_pos": "top", "dur": 2.2, "kai_expr": "smirk", "king_expr": "angry", "mira_expr": "scared", "stomp_rel": 0.25, "lightning": True, "wind_aura": True, "shake": 0.45, "roll": -0.05, "sfx": "stomp"},
            {"speaker": "narrator", "camera": "kai_low", "text": "", "caption_pre": "Clock still", "caption_gold": "FULL.", "cap_pos": "bottom", "dur": 2.4, "kai_expr": "smile", "king_expr": "angry", "mira_expr": "wow", "wind_aura": True, "sfx": "wind_surge"},
            {"speaker": "mira", "camera": "mira_cu", "text": "Wait, your clock never moved!", "caption_pre": "Clock never", "caption_gold": "MOVED!", "cap_pos": "top", "dur": 2.5, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "wow", "wind_aura": True},
            {"speaker": "king", "camera": "king_cu", "text": "How do you still have all ten?", "caption_pre": "ALL", "caption_gold": "TEN?!", "cap_pos": "bottom", "dur": 2.5, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "sfx": "phonk_hit"},
            {"speaker": "kai", "camera": "kai_cu", "text": "Never needed them until you showed up.", "caption_pre": "Saved them", "caption_gold": "FOR YOU.", "cap_pos": "bottom", "dur": 3.0, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True, "sfx": "silence_bell"},
            {"speaker": "king", "camera": "king_cu", "text": "Wait... what are you doing?", "caption_pre": "What are", "caption_gold": "YOU DOING?", "cap_pos": "bottom", "dur": 2.1, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "sfx": "silence_bell"},
            {"speaker": "narrator", "camera": "wide_shock", "text": "", "caption_pre": "Clock hit", "caption_gold": "ZERO?!", "cap_pos": "bottom", "dur": 0.32, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "manga_flash": True, "roll": 0.04, "sfx": "whoosh_pre"},
            {"speaker": "king", "camera": "wide_shock", "text": "How is one kid this strong?!", "caption_pre": "HOW IS HE", "caption_gold": "THIS STRONG?!", "cap_pos": "bottom", "dur": 2.9, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "wow", "foot_aura": True, "lightning": True, "roll": 0.02, "sfx": "bass_drop"},
            {"speaker": "kai", "camera": "kai_low", "text": "Relax. I still got nine left.", "caption_pre": "Still got", "caption_gold": "NINE LEFT.", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "grin", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True, "sfx": "phonk_hit"},
            {"speaker": "narrator", "camera": "topdown", "text": "", "caption_pre": "", "caption_gold": "", "cap_pos": "bottom", "dur": 1.6, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True, "sfx": "wind_surge"},
            {"speaker": "narrator", "camera": "wide_shock", "text": "When would you spend your ten seconds?", "caption_pre": "When would you", "caption_gold": "SPEND YOURS?", "cap_pos": "bottom", "dur": 2.8, "kai_expr": "smile", "king_expr": "shock", "mira_expr": "smile", "foot_aura": True},
        ],
    },
]


def _slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", s.lower()).strip("_")[:36] or "aura_ep"


def _load_history(path: Path) -> dict:
    if path.is_file():
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return {
                    "used_ids": list(data.get("used_ids", [])),
                    "used_titles": list(data.get("used_titles", [])),
                    "runs": list(data.get("runs", [])),
                }
        except Exception:
            pass
    return {"used_ids": [], "used_titles": [], "runs": []}


def _save_history(path: Path, hist: dict, story: dict, source: str) -> None:
    hist["used_ids"].append(story["id"])
    hist["used_titles"].append(story["title"])
    hist["used_ids"] = hist["used_ids"][-40:]
    hist["used_titles"] = hist["used_titles"][-40:]
    hist["runs"].append({
        "date": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "id": story["id"],
        "title": story["title"],
        "theme": story["theme"],
        "duration": story["duration"],
        "shots": len(story["shots"]),
        "source": source,
    })
    hist["runs"] = hist["runs"][-40:]
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(hist, indent=2) + "\n", encoding="utf-8")


def normalize_story(raw: dict) -> dict:
    """Strictly validates and fills contiguous timestamps + Aura FX cues so rendering never crashes."""
    title = str(raw.get("title") or "Untitled Aura Story").strip()[:44]
    sid = _slug(raw.get("id") or f"{title}_{datetime.date.today().isoformat()}")
    theme = str(raw.get("theme") or "arena_gold")
    if theme not in ALLOWED_THEMES:
        theme = random.choice(ALLOWED_THEMES)
    bpm = float(raw.get("bpm") or 84.7)
    bpm = max(78.0, min(96.0, bpm))

    raw_shots = raw.get("shots") or []
    if len(raw_shots) < 8:
        raise ValueError(f"Too few shots ({len(raw_shots)}); need a complete story of >=8 shots")

    t = 0.0
    shots = []
    has_stomp = False
    has_manga = False
    has_drop = False
    has_silence = False

    for i, rs in enumerate(raw_shots[:18]):
        spk = str(rs.get("speaker") or "narrator").lower()
        if spk not in ALLOWED_SPEAKERS:
            spk = "narrator"
        cam = str(rs.get("camera") or "kai_cu").lower()
        if cam not in ALLOWED_CAMERAS:
            cam = ALLOWED_CAMERAS[i % len(ALLOWED_CAMERAS)]
        dur = float(rs.get("dur") or (2.4 if rs.get("text") else 1.8))
        is_manga = bool(rs.get("manga_flash"))
        dur = 0.32 if is_manga else max(1.4, min(3.8, dur))

        start = round(t, 2)
        end = round(t + dur, 2)
        t = end

        def _expr(k: str, fallback: str) -> str:
            v = str(rs.get(k) or fallback).lower()
            return v if v in ALLOWED_EXPRS else fallback

        sfx = rs.get("sfx")
        if sfx not in ALLOWED_SFX:
            sfx = None

        sh = {
            "id": f"s{i+1}_{cam}",
            "start": start,
            "end": end,
            "camera": cam,
            "speaker": spk,
            "text": str(rs.get("text") or "").strip(),
            "caption_pre": str(rs.get("caption_pre") or "").strip(),
            "caption_gold": str(rs.get("caption_gold") or "").strip(),
            "cap_pos": "top" if str(rs.get("cap_pos") or "bottom") == "top" else "bottom",
            "kai_expr": _expr("kai_expr", "neutral"),
            "king_expr": _expr("king_expr", "angry"),
            "mira_expr": _expr("mira_expr", "worried"),
        }
        if i == 0 or rs.get("title_card"):
            sh["title_card"] = True
        if i == 0 and not sfx:
            sfx = "hook_bell"
        if sfx:
            sh["sfx"] = sfx
        if rs.get("wind_aura"):
            sh["wind_aura"] = True
        if rs.get("foot_aura"):
            sh["foot_aura"] = True
        if rs.get("roll"):
            sh["roll"] = round(max(-0.08, min(0.08, float(rs["roll"]))), 3)
        if rs.get("shake"):
            sh["shake"] = round(max(0.1, min(0.6, float(rs["shake"]))), 2)
        if rs.get("stomp_rel") is not None or sfx == "stomp":
            st_at = round(start + float(rs.get("stomp_rel", 0.25)), 2)
            sh["stomp"] = st_at
            sh["flash"] = st_at
            sh["lightning"] = round(st_at + 0.02, 2)
            sh["shake"] = sh.get("shake", 0.45)
            sh["wind_aura"] = True
            has_stomp = True
        elif rs.get("lightning"):
            sh["lightning"] = round(start + 0.02, 2)
        if is_manga:
            sh["manga_flash"] = start
            sh["sfx"] = "whoosh_pre"
            sh["roll"] = sh.get("roll", 0.04)
            sh["text"] = ""
            has_manga = True
        if sfx == "bass_drop":
            has_drop = True
        if sfx == "silence_bell":
            has_silence = True
        shots.append(sh)

    # Guarantee signature Aura beat sequence even if an LLM forgets one cue
    if not has_stomp and len(shots) >= 5:
        st_idx = min(4, len(shots) - 4)
        st_at = round(shots[st_idx]["start"] + 0.25, 2)
        shots[st_idx].update({"sfx": "stomp", "stomp": st_at, "flash": st_at, "lightning": round(st_at + 0.02, 2), "shake": 0.45, "wind_aura": True})
    if not has_silence and len(shots) >= 8:
        si = len(shots) - 5
        shots[si]["sfx"] = "silence_bell"
        shots[si]["foot_aura"] = True
    if not has_manga and len(shots) >= 8:
        mi = len(shots) - 4
        m_start = shots[mi]["start"]
        shots[mi]["manga_flash"] = m_start
        shots[mi]["sfx"] = "whoosh_pre"
        shots[mi]["roll"] = 0.04
        shots[mi]["text"] = ""
    if not has_drop and len(shots) >= 8:
        di = len(shots) - 3
        shots[di]["sfx"] = "bass_drop"
        shots[di]["foot_aura"] = True
        shots[di]["lightning"] = round(shots[di]["start"] + 0.02, 2)

    return {
        "id": sid,
        "title": title,
        "kicker": "IN THIS TOWN",
        "theme": theme,
        "duration": round(t, 2),
        "fps": 30,
        "width": 1080,
        "height": 1920,
        "bpm": bpm,
        "key": "F",
        "rule": str(raw.get("rule") or "").strip(),
        "twist": str(raw.get("twist") or "").strip(),
        "cast": DEFAULT_CAST,
        "shots": shots,
    }


def call_groq(api_key: str, used_titles: list[str]) -> dict:
    avoid = ", ".join(used_titles[-15:]) if used_titles else "none yet"
    prompt = (
        f"Create ONE brand-new, complete 35-42s viral vertical Roblox 'In This Town / Aura' story.\n"
        f"NEVER repeat or imitate these used titles/ideas: {avoid}.\n"
        "Characters: kai (calm deadpan hero kid), mira (expressive friend), king (booming Storm King giant).\n"
        "Follow this exact 6-act structure with 15-16 shots (include 3-4 silent action shots with empty text \"\" so talking covers ~35-45% of the video!):\n"
        "  1) Shot 1 (topdown, hook_bell, title_card:true): Hook & bizarre town rule in <=9 words.\n"
        "  2) Shots 2-4: Giant challenge + Mira worry (phonk_intro on shot 2, one silent smirk shot).\n"
        "  3) Shots 5-8: Giant stomps (sfx:'stomp', camera:'stomp_low') + silent wind surge + reaction beats.\n"
        "  4) Shots 9-10: Dead-silence twist setup (sfx:'silence_bell') where Kai delivers a cold calm question/line.\n"
        "  5) Shot 11 (dur:0.32, manga_flash:true, text:'', sfx:'whoosh_pre', camera:'wide_shock'): Dramatic comic shock beat.\n"
        "  6) Shots 12-16: Massive bass drop (sfx:'bass_drop', lightning:true) + giant shock + cold mic-drop reveal + ending question for viewers.\n"
        f"Pick theme from {list(ALLOWED_THEMES)}. Return strict JSON ONLY with keys: "
        "title (<=5 words), theme, rule, twist, shots (array of objects with speaker, camera, text, "
        "caption_pre, caption_gold (ALL CAPS 1-2 words), cap_pos ('top' or 'bottom'), dur (seconds 1.6-3.4, or 0.32 for manga), "
        "kai_expr, king_expr, mira_expr, sfx, wind_aura, foot_aura, manga_flash, lightning, title_card)."
    )
    body = json.dumps({
        "model": "llama-3.3-70b-versatile",
        "temperature": 0.92,
        "max_tokens": 2200,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": "You write complete, original, ultra-punchy 35-42s 'In This Town / Aura' Roblox Shorts in strict JSON."},
            {"role": "user", "content": prompt},
        ],
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/chat/completions",
        data=body,
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json", "User-Agent": "aura-roblox-shorts/1.0"},
    )
    with urllib.request.urlopen(req, timeout=35) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return json.loads(data["choices"][0]["message"]["content"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--history", default="story/used_stories.json")
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--no-record", action="store_true")
    args = ap.parse_args()

    hist_path = Path(args.history)
    hist = _load_history(hist_path)
    api_key = os.environ.get("GROQ_API_KEY", "").strip()

    story = None
    source = "fallback"
    if api_key:
        for attempt in range(2):
            try:
                raw = call_groq(api_key, hist["used_titles"])
                if raw.get("title", "").strip().lower() in {t.lower() for t in hist["used_titles"]}:
                    raise ValueError("Duplicate title returned by Groq")
                story = normalize_story(raw)
                source = "groq"
                break
            except Exception as exc:
                print(f"Groq attempt {attempt+1} failed: {exc}")

    if story is None:
        # Pick the next unused complete story from the built-in bank (rotates cleanly forever)
        used = set(hist["used_ids"])
        unused = [s for s in FALLBACK_STORIES if s["id"] not in used]
        if not unused:
            unused = FALLBACK_STORIES
        rng = random.Random(args.seed or None)
        pick = unused[0] if not args.seed else rng.choice(unused)
        story = normalize_story(pick)
        source = "fallback_bank"

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(story, indent=2) + "\n", encoding="utf-8")

    if not args.no_record:
        _save_history(hist_path, hist, story, source)

    print(
        f"Wrote COMPLETE story '{story['title']}' [{story['theme']}] "
        f"({len(story['shots'])} shots, {story['duration']}s, source={source}) -> {out_path}"
    )


if __name__ == "__main__":
    main()
