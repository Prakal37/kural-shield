"""Pre-generate KuralShield voice clips (Tamil + English) as static mp3 files.

Run once from the repo root:
    pip install edge-tts
    python scripts/generate_audio.py

Output: public/audio/ta/*.mp3 and public/audio/en/*.mp3
The React app plays these clips in sequence (no API key, no credits, works offline at demo time).
"""
import asyncio
from pathlib import Path

import edge_tts

OUT = Path(__file__).resolve().parents[1] / "public" / "audio"
RATE = "-10%"  # slightly slower for elders

VOICES = {"ta": "ta-IN-PallaviNeural", "en": "en-IN-NeerjaNeural"}

CLIPS = {
    "ta": {
        "stop": "நிறுத்துங்கள்! இது மோசடி. பணம் அனுப்ப வேண்டாம். ஓ டி பி யாரிடமும் சொல்ல வேண்டாம்.",
        "caution": "கவனம்! இந்த செய்தியில் சந்தேகம் உள்ளது. இணைப்பை தொட வேண்டாம். வங்கியின் செயலியில் மட்டும் சரிபாருங்கள்.",
        "authority": "இதில் போலீஸ் அல்லது நீதிமன்றம் என்ற பெயரில் பயமுறுத்துகிறார்கள்.",
        "parcel": "பார்சல் அல்லது சுங்கவரி என்று போலி காரணம் சொல்கிறார்கள்.",
        "otp": "ஓ டி பி அல்லது பின் எண்ணை கேட்கிறார்கள்.",
        "bait": "இலவச பரிசு அல்லது பணம் வந்ததாக ஆசை காட்டுகிறார்கள்.",
        "link": "ஆபத்தான இணைப்பு அல்லது செயலியை அனுப்பியிருக்கிறார்கள்.",
        "callfamily": "உங்கள் மகன் அல்லது மகளை இப்போதே அழையுங்கள்.",
        "alerted": "உங்கள் குடும்பத்தினருக்கு தகவல் அனுப்பப்பட்டுள்ளது.",
        "safe": "இந்த செய்தி பாதுகாப்பாகத் தெரிகிறது. இருந்தாலும் ஓ டி பி யாரிடமும் சொல்ல வேண்டாம்.",
    },
    "en": {
        "stop": "Stop! This is a scam. Do not send money. Do not share your O T P with anyone.",
        "caution": "Be careful! This message looks suspicious. Do not tap the link. Check only in your bank app.",
        "authority": "It threatens you in the name of police or court.",
        "parcel": "It uses a fake parcel or customs fee.",
        "otp": "It asks for your O T P or PIN.",
        "bait": "It tempts you with a free gift or money.",
        "link": "It contains a risky link or app.",
        "callfamily": "Please call your son or daughter right now.",
        "alerted": "Your family has been alerted.",
        "safe": "This message looks safe. Even so, never share your O T P with anyone.",
    },
}


async def main():
    for lang, clips in CLIPS.items():
        folder = OUT / lang
        folder.mkdir(parents=True, exist_ok=True)
        for name, text in clips.items():
            path = folder / f"{name}.mp3"
            await edge_tts.Communicate(text, VOICES[lang], rate=RATE).save(str(path))
            print("saved", path.relative_to(OUT.parent.parent))


asyncio.run(main())