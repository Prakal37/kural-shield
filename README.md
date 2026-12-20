# KuralShield

**Festive-season scam protection for elders: a friendly Tamil / English voice, plain-language warnings, and one-tap family help.**

Team **PraX** (Prakalya R B) · Winter Hacks, Bharat Builds Tour (WeMakeDevs × AWS Builder Center)

- **Live app:** https://kural-shield.vercel.app/
- **Demo video:** [YOUTUBE_LINK]
- **Code:** https://github.com/Prakal37/kural-shield

## The problem
Every winter and festive season, elders receive messages and calls that look real: "50% off", "Rs 50,000 credited", "your parcel is held at customs", "you are under digital arrest". Tools that flag everything quickly lose trust, because genuine bank alerts and OTPs get flagged too. Tools that flag too little let the scam through. And most security apps are written for young, technical users.

## What KuralShield does
Paste (or receive) a message, call transcript or link. KuralShield checks it in stages and answers in a few big, plain words:

| Result | What the elder sees and hears |
|---|---|
| 🟢 **SAFE** | A green tick. Genuine bank alerts and OTPs stay quiet. No alarm. |
| 🟡 **CAUTION** | "Be careful. Do not tap the link. Check only in your bank app." Calm voice. |
| 🔴 **HIGH** | Full-screen STOP screen with three short lines, a spoken warning, a one-tap call button (son/daughter, or the 1930 cyber helpline), and an optional alert to family. |

The long explanation ("why is this a scam?") is spoken and tucked under a button, so the main screen stays simple. The voice speaks **Tamil or English**, and the interface is built for elders: large type, high contrast, 60 px+ buttons, a single column that works on phones.

## How it works
```mermaid
flowchart LR
  U[Elder / family] --> W[React app on Vercel]
  W -->|message| L[AWS Lambda: kural-shield-analyzer]
  L --> R[Stages 1-3: trust check, rule signals, link forensics]
  R --> B[Stage 4: Amazon Bedrock, Nova Lite]
  B --> D[Stage 5: decision SAFE / CAUTION / HIGH]
  D --> DB[(DynamoDB: scan log + alert cooldown)]
  D -->|HIGH, strong evidence, opt-in| S[SNS family alert]
  D --> W
```

1. **Trust check.** Genuine bank credit/debit alerts (masked account, no link), OTP messages with a "do not share" warning, and messages whose links are official domains are recognised first, so they are not flagged.
2. **Signal rules.** Police/court threats, requests for OTP / PIN / card details, "do not tell your family" pressure, small "fees", APK and remote-app installs, fake refunds, easy-money jobs.
3. **Link forensics.** Shortened links, risky endings (.xyz, .top), look-alike brand domains.
4. **Amazon Bedrock (Nova Lite)** reads the context for cases the rules cannot judge.
5. **Decision.** The model alone can never trigger the STOP screen or a family alert: HIGH needs strong rule evidence as well. This keeps false alarms down.

## Family alerts without spam
Family alerts are **opt-in** (a checkbox in *Family setup*, off by default). When on, an alert is sent only if the verdict is HIGH **and** the rules agree, and the same message alerts at most **once per 30 minutes** (a single conditional write in DynamoDB). SAFE and CAUTION messages never alert family. The accuracy test never sends alerts.

## AWS services
- **AWS Lambda** (Function URL, Python): the analysis pipeline
- **Amazon Bedrock** (`amazon.nova-lite-v1:0`): contextual verdict
- **Amazon DynamoDB**: scan audit log and alert cooldown
- **Amazon SNS**: family alert (email)

## Voice
Voice clips are **pre-generated neural Tamil and English speech** (`scripts/generate_audio.py`, stored in `public/audio`) and played in sequence: a headline clip, then clips for the reasons found (police threat, fake parcel, OTP request, bait, risky link), then a family line. This makes the voice reliable at demo time with no API dependency. If a clip cannot play, the app falls back to Tamil speech from Lambda (Sarvam AI, when a key is configured) and then to the browser's own speech synthesis.

## Accuracy
Built-in **Accuracy Test** button (runs against the live Lambda, sends no alerts or audio).

Tested on **38 labelled messages (19 real, 19 scam): 0 false STOP alerts, 19/19 scams flagged.** The first 28 messages were used to tune the rules and 10 were held out. This is a small set written by the team, so real-world accuracy will be lower. Expanding it with real reported scam messages is the first item on the roadmap.

## Honest scope
A browser app cannot silently read SMS or calls because of OS sandboxing. The web version therefore works by paste-to-scan and a **Simulate incoming alert** button for demos. It does not scan the phone for malware.

**Roadmap**
- Android companion app for background SMS and call screening
- Guided phone safety checkup (suspicious apps, remote-access tools)
- Larger, real-world test set; more Indian languages
- Per-family sign-up for alerts (SMS / WhatsApp) instead of a shared topic

## Run locally
```bash
npm install
npm run dev          # http://localhost:5173
```
Optional: set `VITE_KURAL_SHIELD_API_URL` to your Lambda Function URL.

Backend is in `backend/` (Python 3, boto3). Lambda environment variables: `BEDROCK_MODEL_ID`, `SNS_TOPIC_ARN`, `DDB_TABLE_NAME`, `ALLOWED_ORIGIN`, optional `SARVAM_API_KEY`.

Regenerate voice clips (optional):
```bash
pip install edge-tts
python scripts/generate_audio.py
```

## Repository layout
```
src/            React app (App.jsx, Elder.css, EvalPanel.jsx, testset.js)
public/audio/   pre-generated Tamil / English voice clips
backend/        Lambda handler and guardrails (trust check + rules)
scripts/        voice clip generator
```

## Helplines
India Cyber Crime Helpline **1930** · cybercrime.gov.in