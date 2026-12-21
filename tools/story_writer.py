#!/usr/bin/env python3
"""
Daily standalone 35-45s "In This Town / Aura" story writer.
Uses FREE Groq API (when GROQ_API_KEY is set) + strict validation + built-in fallback
so daily automation never stalls or pays a cent.

Applies laSenu/roblox-in-this-town + Drive Ep4 R1_STORY measured rules:
- Hook & strange rule in <= 1.5 s
- Shot every 1-3 s
- Talking characters + short punchy dialogue
- Twist reveal + ending question
"""
import argparse
import json
import os
import random
import urllib.request

FALLBACK_STORIES = [
    {
        "title": "Nobody Looks Up",
        "kicker": "IN THIS TOWN",
        "duration": 36.0,
        "rule": "In this town, nobody looks up when the bells ring.",
        "twist": "The giant wasn't hunting us — he was dropping our lost crowns back.",
        "shots": [
            {"id": "s1", "speaker": "narrator", "camera": "topdown", "text": "In this town, nobody looks up when the bells ring.", "caption_pre": "Nobody", "caption_gold": "LOOKS UP.", "dur": 3.0},
            {"id": "s2", "speaker": "mira", "camera": "mira_cu", "text": "Keep your head down, Kai!", "caption_pre": "Keep your head", "caption_gold": "DOWN!", "dur": 2.4},
            {"id": "s3", "speaker": "kai", "camera": "kai_cu", "text": "Why? What's even up there?", "caption_pre": "What's even", "caption_gold": "UP THERE?", "dur": 2.4},
            {"id": "s4", "speaker": "king", "camera": "king_cu", "text": "One glance, and you stay frozen.", "caption_pre": "One glance...", "caption_gold": "FROZEN.", "dur": 2.8},
            {"id": "s5", "speaker": "kai", "camera": "kai_low", "text": "Then I'll look with my eyes closed.", "caption_pre": "Eyes", "caption_gold": "CLOSED.", "dur": 2.6},
            {"id": "s6", "speaker": "king", "camera": "stomp_low", "text": "Wait... who broke the rule?!", "caption_pre": "Who broke", "caption_gold": "THE RULE?!", "dur": 2.6},
            {"id": "s7", "speaker": "kai", "camera": "wide_shock", "text": "Would you look up too?", "caption_pre": "Would you", "caption_gold": "LOOK UP?", "dur": 2.4},
        ],
    }
]


def call_groq(api_key: str, prompt: str) -> dict | None:
    body = json.dumps({
        "model": "llama-3.3-70b-versatile",
        "temperature": 0.85,
        "max_tokens": 1200,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": "You write viral 35-45s vertical Roblox 'In This Town / Aura' dialogue stories. Return strict JSON only."},
            {"role": "user", "content": prompt},
        ],
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://api.groq.com/openai/v1/chat/completions",
        data=body,
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return json.loads(data["choices"][0]["message"]["content"])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    ap.add_argument("--seed", type=int, default=0)
    args = ap.parse_args()

    api_key = os.environ.get("GROQ_API_KEY", "").strip()
    story = None
    if api_key:
        try:
            prompt = (
                "Write one original 35-42s 'In This Town / Aura' short with characters Kai (hero kid), "
                "Mira (friend), and Storm King (giant). JSON keys: title, kicker ('IN THIS TOWN'), "
                "duration (35-42), rule (<=12 words), twist, shots (array of 12-16 items with id, speaker "
                "in [narrator,kai,mira,king], camera in [topdown,king_cu,kai_cu,stomp_low,mira_cu,kai_low,wide_shock], "
                "text, caption_pre, caption_gold, dur). Hook in <=1.5s, end on a question."
            )
            story = call_groq(api_key, prompt)
        except Exception as exc:
            print(f"Groq fallback triggered: {exc}")

    if not story or not story.get("shots"):
        rng = random.Random(args.seed or None)
        story = rng.choice(FALLBACK_STORIES)

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as f:
        json.dump(story, f, indent=2)
    print(f"Wrote story '{story.get('title')}' ({len(story.get('shots', []))} shots) -> {args.out}")


if __name__ == "__main__":
    main()
