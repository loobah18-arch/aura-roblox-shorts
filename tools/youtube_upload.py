#!/usr/bin/env python3
"""
YouTube Shorts uploader for @woosclips (STRICTLY GATED OFF during testing!).
Requires repo secrets CLIENT_ID, CLIENT_SECRET, REFRESH_TOKEN AND repo var UPLOAD_ENABLED=true.
"""
import argparse
import json
import os
import sys
import urllib.parse
import urllib.request


def refresh_access_token(client_id: str, client_secret: str, refresh_token: str) -> str:
    data = urllib.parse.urlencode({
        "client_id": client_id,
        "client_secret": client_secret,
        "refresh_token": refresh_token,
        "grant_type": "refresh_token",
    }).encode("utf-8")
    req = urllib.request.Request("https://oauth2.googleapis.com/token", data=data)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))["access_token"]


def upload_short(video_path: str, title: str, description: str, privacy: str = "public"):
    token = refresh_access_token(
        os.environ["CLIENT_ID"],
        os.environ["CLIENT_SECRET"],
        os.environ["REFRESH_TOKEN"],
    )
    meta = json.dumps({
        "snippet": {
            "title": title[:95],
            "description": description,
            "tags": ["inthistown", "roblox", "aura", "shorts", "robloxstory"],
            "categoryId": "24",
        },
        "status": {"privacyStatus": privacy, "selfDeclaredMadeForKids": False},
    }).encode("utf-8")

    # Resumable upload init
    init_req = urllib.request.Request(
        "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
        data=meta,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json; charset=UTF-8",
            "X-Upload-Content-Type": "video/mp4",
            "X-Upload-Content-Length": str(os.path.getsize(video_path)),
        },
        method="POST",
    )
    with urllib.request.urlopen(init_req, timeout=30) as resp:
        upload_url = resp.headers["Location"]

    with open(video_path, "rb") as f:
        video_bytes = f.read()
    put_req = urllib.request.Request(
        upload_url,
        data=video_bytes,
        headers={"Content-Type": "video/mp4", "Content-Length": str(len(video_bytes))},
        method="PUT",
    )
    with urllib.request.urlopen(put_req, timeout=180) as resp:
        out = json.loads(resp.read().decode("utf-8"))
    print(f"Uploaded YouTube Short: https://youtube.com/shorts/{out['id']}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True)
    ap.add_argument("--title", required=True)
    ap.add_argument("--description", default="#InThisTown #Roblox #Aura #Shorts")
    ap.add_argument("--privacy", default="public", choices=["public", "unlisted", "private"])
    args = ap.parse_args()

    if os.environ.get("UPLOAD_ENABLED", "false").lower() != "true":
        print("UPLOAD_ENABLED is not 'true' — upload skipped safely (test mode).")
        sys.exit(0)
    upload_short(args.video, args.title, args.description, args.privacy)


if __name__ == "__main__":
    main()
