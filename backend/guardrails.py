"""KuralShield guardrails: deterministic trust + signal stages that wrap the Bedrock verdict.

Usage inside lambda_function.py:

    from guardrails import apply_guardrails
    ...
    # after you get model_risk ("LOW"/"MEDIUM"/"HIGH") from Bedrock (or your current logic):
    g = apply_guardrails(message, model_risk)
    result["risk_level"] = g["risk_level"]
    result["signals"] = (result.get("signals") or []) + g["signals"]
    result["rule_score"] = g["score"]
    result["trusted_pattern"] = g["trusted"]
    # decide SNS / audio using result["risk_level"] AFTER this call.
"""
import re

OFFICIAL_DOMAINS = (
    "hdfcbank.com", "sbi.co.in", "onlinesbi.sbi", "icicibank.com", "axisbank.com",
    "amazon.in", "amazon.com", "flipkart.com", "irctc.co.in", "incometax.gov.in",
    "tnebnet.org", "indiapost.gov.in", "paytm.com", "jio.com", "swiggy.com",
    "google.com", "gov.in", "nic.in",
)
BRANDS = ("hdfc", "sbi", "icici", "axis", "amazon", "flipkart", "paytm", "irctc",
          "incometax", "indiapost", "jio", "tneb", "tangedco")

SUSP_TLD = re.compile(r"\.(xyz|top|icu|click|buzz|cfd|sbs|vip|work|live|shop|site|link|rest|monster)\b")
URL_RE = re.compile(r"(?:https?://)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:/\S*)?", re.I)

# (name, regex, weight, label, severity)
SIGNALS = [
    ("digital_arrest", r"digital arrest|arrest warrant|under arrest|face arrest|illegal (items|activity)|money laundering|narcotics|\bcbi\b|\btrai\b|cyber ?crime (branch|police|&)", 45, "Police / court threat", "HIGH"),
    ("secrecy", r"do not (tell|inform)|don'?t tell|stay on (the )?(video )?call|do not disconnect|don'?t disconnect|do not call back|don'?t call back", 35, "Asks you to stay silent / not call family", "HIGH"),
    ("otp_ask", r"(share|send|tell|enter|provide|give|confirm|submit)\b.{0,25}\b(otp|pin|cvv|password|aadhaar)\b", 40, "Asks for OTP / PIN / password", "HIGH"),
    ("card_ask", r"enter (your )?(card|cvv|debit)|card number", 35, "Asks for card details", "HIGH"),
    ("money_ask", r"(transfer|send|pay|deposit)\s+(rs\.?|inr|₹)?\s*[\d,]+", 30, "Asks you to send money", "HIGH"),
    ("fee_ask", r"(registration|processing|delivery|customs|clearance|release)\s+(fee|charge)|pay\s+(rs\.?\s*)?\d+\s+(fee|delivery|charge|registration)", 30, "Asks for a small fee", "MEDIUM"),
    ("prize", r"you (have )?won|lucky draw|congratulations|winner|prize|gift voucher|free gift|winter bonus|unlocked", 20, "Prize / free gift bait", "MEDIUM"),
    ("fake_credit", r"credited.{0,40}(click|claim|enter|link|pin)", 40, "Fake credit bait", "HIGH"),
    ("urgency", r"urgent|immediately|right now|tonight|within \d+ (hours|hrs|minutes|mins)|in \d+ hours|before midnight|expires?\b|last chance|final notice|blocked|freeze|suspend", 15, "Artificial urgency", "LOW"),
    ("kyc_update", r"(kyc|pan|aadhaar|account).{0,30}(expire|not updated|update|blocked|suspend|freeze)", 25, "KYC / PAN update pressure", "MEDIUM"),
    ("utility_threat", r"(electricity|power|gas|sim|connection|account|number).{0,40}(cut|disconnect|block|suspend).{0,40}(tonight|today|hours|unpaid|bill|now)", 30, "Service cut-off threat", "MEDIUM"),
    ("remote_app", r"anydesk|teamviewer|quick ?support|rustdesk|airdroid|screen ?share|install .{0,20}\bapp\b", 40, "Asks to install remote-access app", "HIGH"),
    ("apk", r"\.apk\b", 40, "APK download link", "HIGH"),
    ("shortener", r"bit\.ly|tinyurl|t\.co/|cutt\.ly|rb\.gy|is\.gd", 20, "Shortened link hides destination", "MEDIUM"),
    ("telegram", r"t\.me/|telegram", 20, "Telegram group invite", "MEDIUM"),
    ("earn_scam", r"earn\s+(rs\.?\s*)?[\d,]+\s+(daily|per day|every day)|work from home|part[- ]time job|like youtube", 30, "Easy-money job offer", "MEDIUM"),
    ("impersonation", r"(phone|mobile) (is )?(broken|lost|damaged)|new number|(qr|gpay|phonepe)", 30, "Relative-in-trouble pattern", "MEDIUM"),
    ("refund_bait", r"refund.{0,40}(approved|claim)|claim.{0,20}refund", 30, "Fake refund bait", "MEDIUM"),
    ("call_number", r"call\s+(\+?91[- ]?)?\d{8,10}", 20, "Asks you to call an unknown number", "MEDIUM"),
]
COMPILED = [(n, re.compile(p, re.I), w, l, s) for n, p, w, l, s in SIGNALS]

NEGATED_SHARE = re.compile(r"(do not|don'?t|never|not to)\s+(share|disclose|reveal|give)[^.!]*", re.I)
SENDER_PREFIX = re.compile(r"^\s*\[sender:[^\]]*\]\s*", re.I)
LEVELS = {"LOW": 0, "MEDIUM": 1, "HIGH": 2}
NAMES = {0: "LOW", 1: "MEDIUM", 2: "HIGH"}


def _url_signals(low):
    out = []
    hosts = [m.group(1).lower() for m in URL_RE.finditer(low) if "." in m.group(1)]
    # ignore things like "a/c", amounts, file-like tokens
    hosts = [h for h in hosts if re.search(r"[a-z]{2,}$", h)]
    official_all = bool(hosts)
    for h in hosts:
        is_official = any(h == d or h.endswith("." + d) for d in OFFICIAL_DOMAINS)
        if not is_official:
            official_all = False
            if any(b in h for b in BRANDS):
                out.append(("lookalike", 35, "Look-alike domain imitating a brand", "HIGH"))
    if SUSP_TLD.search(low):
        out.append(("risky_tld", 30, "Risky link ending (.xyz / .top ...)", "HIGH"))
    if hosts and re.search(r"click|update|claim|verify|confirm|login|log in", low):
        out.append(("link_action", 15, "Link plus an action request", "MEDIUM"))
    return out, hosts, official_all


def _is_trusted(low, hosts, official_all, scam_score):
    if scam_score >= 30:
        return False
    no_url = not hosts
    # 1) plain bank credit/debit alert, masked account, no link
    if no_url and re.search(r"(a/c|acct|account)\s*(no\.?)?\s*x{2,}\d{3,4}", low) and re.search(r"credited|debited", low):
        return True
    # 2) genuine OTP / verification-code message that warns not to share
    if no_url and re.search(r"\b(otp|verification code|one time password)\b.{0,40}\b\d{4,8}\b", low) \
            and re.search(r"(do not|don'?t|never) share", low):
        return True
    if no_url and re.search(r"\bverification code\b.{0,20}\b[a-z]?-?\d{4,8}\b", low):
        return True
    # 3) every link is an official domain and nothing scammy asked
    if official_all and hosts:
        return True
    return False


DETAILS = {
    "digital_arrest": "Claims police, CBI, TRAI or court authority to create fear. Real agencies never arrest anyone over a call or video call.",
    "secrecy": "Tells you to stay on the call or not to tell family. Scammers isolate victims so nobody can warn them.",
    "otp_ask": "Asks you to share an OTP, PIN, password or Aadhaar. Banks never ask for these.",
    "card_ask": "Asks for card number or CVV.",
    "money_ask": "Asks you to transfer or pay money right now.",
    "fee_ask": "Asks for a small fee (delivery, customs, registration) to release something. This is a common trap.",
    "prize": "Promises a prize, gift or bonus you never applied for.",
    "fake_credit": "Says money was credited and then asks you to click or enter a PIN. Real credits never need a PIN.",
    "urgency": "Pushes you to act immediately so you do not think or check.",
    "kyc_update": "Threatens account block unless you update KYC / PAN / Aadhaar through a message.",
    "utility_threat": "Threatens to cut electricity, SIM or account unless you act now.",
    "remote_app": "Asks you to install a remote-access app that lets the scammer control your phone.",
    "apk": "Sends an APK file outside the Play Store. It can steal OTPs and money.",
    "shortener": "A shortened link hides the real website.",
    "telegram": "Invites you to a Telegram group, common in job and investment scams.",
    "earn_scam": "Promises easy daily earnings for simple tasks.",
    "impersonation": "Looks like a relative in trouble asking for money on a new number or QR.",
    "refund_bait": "Claims a refund is approved and asks you to claim it.",
    "call_number": "Asks you to call an unknown number.",
    "lookalike": "The link imitates a known brand but is not the official website.",
    "risky_tld": "Link ends with .xyz / .top / similar, often used for throwaway scam sites.",
    "link_action": "A link combined with a request to click, verify or update.",
}


def analyze_rules(message):
    """Stage 1 to 3: rule signals + trust check. No AWS calls, safe to run before Bedrock."""
    raw = message or ""
    body = SENDER_PREFIX.sub("", raw)
    low = body.lower()
    scan_text = NEGATED_SHARE.sub(" ", low)  # "do not share your OTP" must not count as an OTP ask

    signals, score = [], 0
    for name, rx, weight, label, sev in COMPILED:
        if rx.search(scan_text):
            score += weight
            signals.append({"label": label, "detail": DETAILS.get(name, name), "severity": sev})

    url_sigs, hosts, official_all = _url_signals(low)
    for name, weight, label, sev in url_sigs:
        score += weight
        signals.append({"label": label, "detail": DETAILS.get(name, name), "severity": sev})
    score = min(score, 100)

    trusted = _is_trusted(low, hosts, official_all, score)
    level = 2 if score >= 60 else 1 if score >= 30 else 0
    if trusted:
        signals = [{"label": "Matches a genuine message pattern", "detail": "Looks like a normal bank alert or OTP with a do-not-share warning and no risky link.", "severity": "LOW"}]
        level = 0
    return {"score": score, "signals": signals, "trusted": trusted, "rules_level": NAMES[level]}


def final_level(rules, model_risk="LOW"):
    """Stage 5: combine rules with the model. The model alone can never trigger the SOS."""
    rules_level = LEVELS[rules["rules_level"]]
    model_level = LEVELS.get(str(model_risk).upper(), 0)
    if rules["trusted"]:
        return "LOW"
    if model_level == 2 and rules["score"] < 45:
        model_level = 1
    return NAMES[max(rules_level, model_level)]


def apply_guardrails(message, model_risk="LOW"):
    rules = analyze_rules(message)
    return {
        "risk_level": final_level(rules, model_risk),
        "score": rules["score"],
        "trusted": rules["trusted"],
        "signals": rules["signals"],
    }