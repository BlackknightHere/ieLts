"""Speak one text file with edge-tts and save the audio plus per-word timings.

usage: python tts.py <text.txt> <voice> <rate> <out.mp3> <out.json>
The JSON is a list of {"t": start seconds, "d": duration seconds, "w": word}.
"""
import asyncio
import json
import sys

import edge_tts


async def main(text_path, voice, rate, mp3_path, json_path):
    with open(text_path, encoding="utf-8") as f:
        text = f.read()
    talk = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
    words = []
    with open(mp3_path, "wb") as audio:
        async for chunk in talk.stream():
            if chunk["type"] == "audio":
                audio.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                words.append({"t": chunk["offset"] / 1e7, "d": chunk["duration"] / 1e7, "w": chunk["text"]})
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(words, f, ensure_ascii=False)


if __name__ == "__main__":
    asyncio.run(main(*sys.argv[1:6]))
