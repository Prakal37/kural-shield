# KuralShield

**Festive-season scam protection for elders, with a friendly Tamil / English voice and one-tap family help.**

Team **PraX** · Winter Hacks (Bharat Builds Tour, WeMakeDevs × AWS Builder Center)

- Live app: [LIVE_URL]
- Demo video: [YOUTUBE_LINK]

## The problem
Every winter and festive season, elders get messages and calls that look real: "50% off", "Rs 50,000 credited", "your parcel is held at customs", "you are under digital arrest". Most tools either miss these or raise false alarms on genuine bank alerts and OTPs, so people stop trusting them.

## What KuralShield does
Paste or receive a message, call transcript or link. KuralShield checks it in stages and answers in plain, calm language:

| Level | What the elder sees |
|---|---|
| SAFE | Quiet green tick. Genuine bank alerts and OTPs are not flagged. |
| CAUTION | Gentle voice: "Do not tap the link, check in your bank app." |
| HIGH | Full-screen SOS, spoken warning, one-tap call to son/daughter (or 1930), and an SMS/email alert to family via AWS SNS. |

The voice speaks Tamil or English. It explains *why* the message is suspicious, in words an elder understands.

## How it works
```mermaid
flowchart LR
  U[Elder / Family] --> W[React app on Vercel]
  W -->|message| L[AWS Lambda kural-shield-analyzer]
  L --> R[Stage 1-3: trust check + rule signals + link forensics]
  R --> B[Stage 4: Amazon Bedrock Nova Lite]
  B --> D[Stage 5: decision SAFE / CAUTION / HIGH]
  D --> DB[(DynamoDB scan log)]
  D -->|HIGH only| S[SNS guardian alert]
  D --> W
```

1. **Trust check**: genuine bank credit/debit alerts, OTP messages with a do-not-share warning, and official-domain messages are recognised first.
2. **Signal rules**: police/court threats, OTP or PIN requests, secrecy pressure, fake fees, APK and remote-app installs, risky links (.xyz/.top, look-alike domains, shorteners).
3. **Link forensics**: shortened links, risky endings, brand look-alikes.
4. **Amazon Bedrock (Nova Lite)** reads the context for cases the rules cannot judge.
5. **Decision**: the model alone can never trigger the SOS. HIGH needs strong rule evidence, which keeps false alarms down.

## AWS services
- **AWS Lambda** (Function URL): analysis pipeline
- **Amazon Bedrock** (`amazon.nova-lite-v1:0`): contextual verdict
- **Amazon DynamoDB**: scan audit log
- **Amazon SNS**: guardian alerts on HIGH risk
- **Voice**: Tamil speech from Lambda when a TTS key is configured, with browser `speechSynthesis` (ta-IN / en-IN) as fallback

## Accuracy (in-app "Accuracy Test" button)
Tested on 38 labelled messages (19 real, 19 scam): **0 false SOS alerts, 19/19 scams flagged**. The first 28 were used to tune the rules and 10 were held out. This is a small set written by the team, so real-world accuracy will be lower; we plan to keep expanding it with real reported scam messages. The test sends no guardian alerts.

## Honest scope
A browser app cannot silently read SMS or calls because of OS sandboxing. The web version uses **Simulate Incoming Alert** and paste-to-scan. The roadmap is an Android companion app for background SMS/call screening, a guided phone safety checkup, and a larger real-world test set.

## Run locally
```bash
npm install
npm run dev        # http://localhost:5173
```
Set `VITE_KURAL_SHIELD_API_URL` to your Lambda Function URL. Backend code is in `backend/` (Python 3, boto3). Lambda environment variables: `BEDROCK_MODEL_ID`, `SNS_TOPIC_ARN`, `DDB_TABLE_NAME`, `ALLOWED_ORIGIN`, optional `SARVAM_API_KEY`.

## Helplines
India Cyber Crime Helpline: **1930** · cybercrime.gov.in