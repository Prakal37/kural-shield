import base64
import hashlib
import time
import json
import os
import re
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone

import boto3

from guardrails import analyze_rules, final_level

REGION = os.environ.get("AWS_REGION", "us-east-1")
BEDROCK_MODEL_ID = os.environ.get("BEDROCK_MODEL_ID", "amazon.nova-lite-v1:0")
SNS_TOPIC_ARN = os.environ.get("SNS_TOPIC_ARN", "")
DDB_TABLE_NAME = os.environ.get("DDB_TABLE_NAME", "")
ALLOWED_ORIGIN = os.environ.get("ALLOWED_ORIGIN", "*")

SARVAM_API_KEY = os.environ.get("SARVAM_API_KEY", "")
SARVAM_SPEAKER = os.environ.get("SARVAM_SPEAKER", "anushka")
ELEVENLABS_API_KEY = os.environ.get("ELEVENLABS_API_KEY", "")
ELEVENLABS_VOICE_ID = os.environ.get("ELEVENLABS_VOICE_ID", "")

bedrock_runtime = boto3.client("bedrock-runtime", region_name=REGION)
polly_client = boto3.client("polly", region_name=REGION)
sns_client = boto3.client("sns", region_name=REGION) if SNS_TOPIC_ARN else None
dynamodb = boto3.resource("dynamodb", region_name=REGION) if DDB_TABLE_NAME else None

URL_RE = re.compile(r"https?://[^\s<>'\"]+|www\.[^\s<>'\"]+", re.IGNORECASE)
SHORTENERS = {"bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "cutt.ly", "rb.gy"}
BRAND_DOMAINS = {
    "sbi": "sbi.co.in",
    "hdfc": "hdfcbank.com",
    "icici": "icicibank.com",
    "axis": "axisbank.com",
    "india post": "indiapost.gov.in",
    "indpost": "indiapost.gov.in",
    "uidai": "uidai.gov.in",
    "aadhaar": "uidai.gov.in",
}


def _cors_headers():
    return {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
    }


def _extract_body(event):
    raw = event.get("body", "")
    if not raw:
        return {}
    if event.get("isBase64Encoded"):
        raw = base64.b64decode(raw).decode("utf-8", errors="ignore")
    if isinstance(raw, dict):
        return raw
    return json.loads(raw)


def _forensic_signals(text: str):
    low = text.lower()
    signals = []
    score = 0

    if any(k in low for k in ["digital arrest", "cyber crime", "mumbai police", "cbi", "arrest warrant", "customs seized", "narcotics"]):
        signals.append({
            "label": "Authority Impersonation",
            "severity": "HIGH",
            "detail": "Claims police, customs, court, or cyber cell authority to induce fear.",
        })
        score += 40

    if any(k in low for k in ["do not disconnect", "stay on video call", "before 5 pm", "expires tonight", "immediate", "urgent", "secret", "don't tell"]):
        signals.append({
            "label": "Urgency / Secrecy Pressure",
            "severity": "MEDIUM",
            "detail": "Forces immediate action or isolation from family verification.",
        })
        score += 25

    if any(k in low for k in ["transfer rs", "upi", "otp", "kyc", "reward", "parcel", "refund", "fee", "qr"]):
        signals.append({
            "label": "Payment / OTP / Festive Bait",
            "severity": "MEDIUM",
            "detail": "Requests money transfer, OTP, PIN, or festive reward verification.",
        })
        score += 25

    if ".apk" in low or "anydesk" in low or "rustdesk" in low or "teamviewer" in low:
        signals.append({
            "label": "Trojan / Remote-Access Payload",
            "severity": "HIGH",
            "detail": "References APK installer or remote-control app that can hijack device/OTP.",
        })
        score += 45

    urls = URL_RE.findall(text)
    for raw_url in urls:
        normalized = raw_url if raw_url.startswith("http") else f"http://{raw_url}"
        parsed = urllib.parse.urlparse(normalized)
        host = (parsed.hostname or "").lower()
        if not host:
            continue

        if host in SHORTENERS:
            signals.append({
                "label": "URL Shortener Masking",
                "severity": "HIGH",
                "detail": f"Shortened link '{host}' hides the true destination domain.",
            })
            score += 30
        elif host.endswith((".xyz", ".top", ".click", ".gq", ".tk", ".zip")):
            signals.append({
                "label": "High-Risk TLD Domain",
                "severity": "HIGH",
                "detail": f"Uncommon domain '{host}' is frequently used in phishing traps.",
            })
            score += 30

        for brand, official in BRAND_DOMAINS.items():
            if brand in low and official not in host:
                signals.append({
                    "label": "Brand-Domain Mismatch",
                    "severity": "HIGH",
                    "detail": f"Mentions '{brand}' but link points to '{host}' instead of '{official}'.",
                })
                score += 35
                break

    return signals, min(score, 99)


def _fallback_analysis(message: str, signals, rule_score: int):
    if rule_score >= 60:
        risk_level = "HIGH"
        scam_type = "High-Risk Digital Arrest / Phishing Trap"
        guidance_ta = (
            "எச்சரிக்கை! இது ஆபத்தான மோசடியாக இருக்கலாம். எந்த இணைப்பையும் தொட வேண்டாம், "
            "பணம் அல்லது OTP அனுப்ப வேண்டாம். உடனே குடும்பத்தினரை அழைத்து உறுதி செய்யுங்கள்."
        )
        summary_en = "Deterministic forensic checks detected high-risk impersonation, payment pressure, or deceptive link indicators."
    elif rule_score >= 30:
        risk_level = "MEDIUM"
        scam_type = "Suspicious Verification / KYC Trap"
        guidance_ta = (
            "கவனம்! இந்த செய்தியில் சந்தேகமான கோரிக்கை உள்ளது. அதிகாரப்பூர்வ செயலியில் மட்டும் சரிபார்க்கவும்."
        )
        summary_en = "Moderate forensic signals detected; verify through an official channel before responding."
    else:
        risk_level = "LOW"
        scam_type = "No Immediate Scam Indicators"
        guidance_ta = "இந்த செய்தியில் உடனடி மோசடி அறிகுறிகள் தென்படவில்லை. இருப்பினும் OTP பகிர வேண்டாம்."
        summary_en = "No high-risk forensic triggers found in the provided message."

    confidence = max(rule_score, 85 if risk_level == "HIGH" else 55 if risk_level == "MEDIUM" else 20)
    return {
        "risk_level": risk_level,
        "scam_type": scam_type,
        "confidence": confidence,
        "analysis_source": "FORENSIC_RULES",
        "summary_en": summary_en,
        "guidance_ta": guidance_ta,
        "verification_step": "Call back on the official number or dial 1930 (Cyber Helpline).",
    }


def _analyze_with_bedrock(message: str, signals, rule_score: int, rules_level: str = "LOW", trusted: bool = False):
    fallback = _fallback_analysis(message, signals, rule_score)
    signal_summary = ", ".join(f"{s['label']} ({s['severity']})" for s in signals) or "None"

    prompt = (
        "You are KuralShield, a scam forensic analyzer for Indian citizens. "
        "Do NOT invent random scores; ground your verdict in the message and forensic signals. "
        "Return ONLY valid JSON with keys: risk_level (HIGH|MEDIUM|LOW), scam_type, confidence (0-100), "
        "summary_en, guidance_ta (short, calm Tamil spoken warning for elders), verification_step.\n"
        "Genuine bank credit/debit alerts with a masked account and no link, genuine OTP messages that say do not share, "
        "and order/travel/appointment messages from official domains are LOW. Mark HIGH only if the message asks for money, "
        "OTP/PIN/password, app install, or threatens arrest or account loss. Offers alone are not HIGH.\n"
        f"Rule engine: level={rules_level}, matches_genuine_pattern={trusted}\n"
        f"Forensic signals: {signal_summary}\n"
        f"Message: {message}"
    )

    try:
        body = json.dumps({
            "messages": [{"role": "user", "content": [{"text": prompt}]}],
            "inferenceConfig": {"maxTokens": 450, "temperature": 0.1},
        })
        resp = bedrock_runtime.invoke_model(modelId=BEDROCK_MODEL_ID, body=body)
        payload = json.loads(resp["body"].read().decode("utf-8"))
        content_blocks = payload.get("output", {}).get("message", {}).get("content", [])
        raw_text = "".join(b.get("text", "") for b in content_blocks).strip()

        json_match = re.search(r"\{.*\}", raw_text, re.DOTALL)
        parsed = json.loads(json_match.group(0) if json_match else raw_text)

        risk_level = str(parsed.get("risk_level", fallback["risk_level"])).upper()
        if risk_level not in {"HIGH", "MEDIUM", "LOW"}:
            risk_level = fallback["risk_level"]

        confidence = int(parsed.get("confidence", fallback["confidence"]))
        confidence = max(0, min(100, confidence))

        return {
            "risk_level": risk_level,
            "scam_type": str(parsed.get("scam_type") or fallback["scam_type"]),
            "confidence": confidence,
            "analysis_source": "BEDROCK_AI + FORENSICS",
            "summary_en": str(parsed.get("summary_en") or fallback["summary_en"]),
            "guidance_ta": str(parsed.get("guidance_ta") or fallback["guidance_ta"]),
            "verification_step": str(parsed.get("verification_step") or fallback["verification_step"]),
        }
    except Exception:
        return fallback


def _synthesize_tamil_mp3_base64(tamil_text: str) -> tuple:
    text = (tamil_text or "").strip()[:500]
    if not text:
        return "", ""

    # 1. Sarvam AI (Bulbul TTS - native Tamil ta-IN)
    if SARVAM_API_KEY:
        try:
            payload = json.dumps({
                "inputs": [text],
                "target_language_code": "ta-IN",
                "speaker": SARVAM_SPEAKER,
                "model": "bulbul:v2",
                "enable_preprocessing": True,
            }).encode("utf-8")
            req = urllib.request.Request(
                "https://api.sarvam.ai/text-to-speech",
                data=payload,
                headers={
                    "Content-Type": "application/json",
                    "api-subscription-key": SARVAM_API_KEY,
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                data = json.loads(resp.read().decode("utf-8"))
                audios = data.get("audios") or []
                if audios:
                    return audios[0], "sarvam"
        except Exception as exc:
            print(f"Sarvam TTS failed: {exc}")

    # 2. ElevenLabs fallback
    if ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID:
        try:
            payload = json.dumps({
                "text": text,
                "model_id": "eleven_multilingual_v2",
            }).encode("utf-8")
            req = urllib.request.Request(
                f"https://api.elevenlabs.io/v1/text-to-speech/{ELEVENLABS_VOICE_ID}",
                data=payload,
                headers={
                    "Content-Type": "application/json",
                    "xi-api-key": ELEVENLABS_API_KEY,
                },
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                return base64.b64encode(resp.read()).decode("utf-8"), "elevenlabs"
        except Exception as exc:
            print(f"ElevenLabs TTS failed: {exc}")

    # 3. Amazon Polly fallback (note: native ta-IN isn't supported; Indian English/Hindi voices)
    for voice_id, engine in [("Kajal", "neural"), ("Aditi", "standard")]:
        try:
            audio_resp = polly_client.synthesize_speech(
                Text=text,
                OutputFormat="mp3",
                VoiceId=voice_id,
                Engine=engine,
            )
            return base64.b64encode(audio_resp["AudioStream"].read()).decode("utf-8"), "polly"
        except Exception:
            continue

    return "", ""


ALERT_COOLDOWN_SECONDS = 1800  # same message alerts family at most once per 30 minutes
MIN_RULE_SCORE_FOR_ALERT = 60  # alert only on strong rule evidence, never on the model alone


def _alert_cooldown_ok(message: str) -> bool:
    """One conditional write: succeeds only if no alert for this message in the last 30 min."""
    if not dynamodb or not DDB_TABLE_NAME:
        return True
    now = int(time.time())
    key = "alert#" + hashlib.sha256(message.strip().lower().encode("utf-8")).hexdigest()[:32]
    try:
        dynamodb.Table(DDB_TABLE_NAME).put_item(
            Item={"scan_id": key, "alert_ts": now},
            ConditionExpression="attribute_not_exists(scan_id) OR alert_ts < :cutoff",
            ExpressionAttributeValues={":cutoff": now - ALERT_COOLDOWN_SECONDS},
        )
        return True
    except Exception as exc:
        if "ConditionalCheckFailed" in str(exc):
            return False
        print(f"cooldown check failed: {exc}")
        return True  # never block a real alert because of a bookkeeping error


def _send_guardian_alert(scan_id: str, analysis: dict, message: str, signals,
                         rule_score: int = 0, notify_family: bool = False) -> bool:
    # Family is alerted only when: the user turned family alerts ON, the verdict is HIGH,
    # the rules independently agree, and this message has not already alerted in the last 30 min.
    if not notify_family or not sns_client or not SNS_TOPIC_ARN:
        return False
    if analysis["risk_level"] != "HIGH" or rule_score < MIN_RULE_SCORE_FOR_ALERT:
        return False
    if not _alert_cooldown_ok(message):
        return False
    try:
        signal_lines = "\n".join(f"- {s['label']} ({s['severity']}): {s['detail']}" for s in signals) or "- High-risk scam pattern"
        subject = f"KuralShield HIGH RISK Alert [{scan_id[:8]}]"
        body = (
            f"A high-risk scam message/call was intercepted for your elder.\n\n"
            f"Type: {analysis['scam_type']}\n"
            f"Confidence: {analysis['confidence']}%\n"
            f"Signals:\n{signal_lines}\n\n"
            f"Message excerpt: {message[:400]}\n"
            f"Action: Call your parent immediately and advise them not to transfer money or share OTP."
        )
        sns_client.publish(TopicArn=SNS_TOPIC_ARN, Subject=subject[:100], Message=body)
        return True
    except Exception:
        return False


def _save_audit_log(scan_id: str, analysis: dict, message: str, alert_sent: bool):
    if not dynamodb or not DDB_TABLE_NAME:
        return
    try:
        table = dynamodb.Table(DDB_TABLE_NAME)
        table.put_item(Item={
            "scan_id": scan_id,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "risk_level": analysis["risk_level"],
            "scam_type": analysis["scam_type"],
            "confidence": analysis["confidence"],
            "analysis_source": analysis["analysis_source"],
            "guardian_alert_sent": alert_sent,
            "message_preview": message[:300],
        })
    except Exception:
        pass


LEVEL_TEXT = {
    "LOW": (
        "No Immediate Scam Indicators",
        "இந்த செய்தி பாதுகாப்பாகத் தெரிகிறது. இருந்தாலும் OTP-ஐ யாரிடமும் சொல்ல வேண்டாம்.",
        "No scam pattern found. Looks like a normal message.",
    ),
    "MEDIUM": (
        "Suspicious Message",
        "கவனம்! இந்த செய்தியில் சந்தேகம் உள்ளது. இணைப்பை தொட வேண்டாம், அதிகாரப்பூர்வ செயலியில் மட்டும் சரிபாருங்கள்.",
        "Some suspicious signals found; verify through an official channel before responding.",
    ),
    "HIGH": (
        "High-Risk Scam",
        "எச்சரிக்கை! இது ஆபத்தான மோசடி. பணம் அல்லது OTP அனுப்ப வேண்டாம். உடனே குடும்பத்தினரை அழைக்கவும்.",
        "Strong scam signals found: money, OTP or fear pressure.",
    ),
}


def _apply_final_level(analysis: dict, level: str) -> dict:
    """If guardrails changed the verdict, replace the text so words and level always agree."""
    if analysis["risk_level"] == level:
        return analysis
    scam_type, guidance_ta, summary_en = LEVEL_TEXT[level]
    analysis = dict(analysis)
    analysis.update({
        "risk_level": level,
        "scam_type": scam_type,
        "guidance_ta": guidance_ta,
        "summary_en": summary_en,
        "analysis_source": analysis.get("analysis_source", "") + " + GUARDRAILS",
    })
    return analysis


def lambda_handler(event, context):
    method = (
        event.get("requestContext", {}).get("http", {}).get("method")
        or event.get("httpMethod")
        or "POST"
    )
    if method == "OPTIONS":
        return {"statusCode": 204, "headers": _cors_headers(), "body": ""}

    try:
        payload = _extract_body(event)
        message = str(payload.get("message") or "").strip()
        if not message:
            return {
                "statusCode": 400,
                "headers": _cors_headers(),
                "body": json.dumps({"error": "message is required"}),
            }

        scan_id = str(uuid.uuid4())
        rules = analyze_rules(message)
        signals, rule_score = rules["signals"], rules["score"]
        analysis = _analyze_with_bedrock(message, signals, rule_score, rules["rules_level"], rules["trusted"])
        analysis = _apply_final_level(analysis, final_level(rules, analysis["risk_level"]))
        alert_sent = _send_guardian_alert(
            scan_id, analysis, message, signals, rule_score, bool(payload.get("notify_family"))
        )
        _save_audit_log(scan_id, analysis, message, alert_sent)

        audio_mp3_base64 = ""
        audio_source = ""
        if analysis["risk_level"] in {"HIGH", "MEDIUM"} and not payload.get("skip_audio"):
            tts_text = (
                analysis["guidance_ta"]
                .replace("OTP", "ஓ டி பி")
                .replace("PIN", "பின்")
                .replace("UPI", "யூ பி ஐ")
                .replace("KYC", "கே ஒய் சி")
            )
            audio_mp3_base64, audio_source = _synthesize_tamil_mp3_base64(tts_text)

        response_body = {
            "scan_id": scan_id,
            "risk_level": analysis["risk_level"],
            "scam_type": analysis["scam_type"],
            "confidence": analysis["confidence"],
            "analysis_source": analysis["analysis_source"],
            "summary_en": analysis["summary_en"],
            "guidance_ta": analysis["guidance_ta"],
            "verification_step": analysis["verification_step"],
            "signals": signals,
            "guardian_alert_sent": alert_sent,
            "audio_mp3_base64": audio_mp3_base64,
            "audio_source": audio_source,
        }

        return {
            "statusCode": 200,
            "headers": _cors_headers(),
            "body": json.dumps(response_body, ensure_ascii=False),
        }
    except Exception as exc:
        return {
            "statusCode": 500,
            "headers": _cors_headers(),
            "body": json.dumps({"error": str(exc)}),
        }