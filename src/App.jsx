import { useEffect, useRef, useState } from "react";
import "./Elder.css";
import EvalPanel from "./EvalPanel";

const API_URL =
  import.meta.env.VITE_KURAL_SHIELD_API_URL ||
  "https://6z4pr54ne3jgy6kc7y3eupdnv40idopy.lambda-url.us-east-1.on.aws/";

const PRESETS = [
  {
    id: "digital-arrest",
    label: "Digital Arrest",
    sender: "+91-98XXX-XXXXX (Unknown)",
    text: "Urgent notice from Cyber Crime & Mumbai Police: A parcel with illegal items in your ID was seized. You are under Digital Arrest. Do not disconnect, transfer Rs 95,000 to verify or face immediate warrant.",
  },
  {
    id: "trojan-festive",
    label: "Festive Parcel Trap",
    sender: "INDPOST-REWARD",
    text: "Happy Pongal & Winter Bonus! Your parcel is held for customs clearance. Confirm address at bit.ly/winter-parcel-verify.xyz or pay Rs 49 fee before 5 PM.",
  },
  {
    id: "kyc-otp",
    label: "KYC / OTP Trap",
    sender: "VM-BANKALERT",
    text: "Dear customer, your bank account KYC expires tonight. Share OTP or update via sbi-kyc-update.top to avoid freeze.",
  },
  {
    id: "credit-bait",
    label: "Fake Credit Offer",
    sender: "VK-REWARD",
    text: "Rs 50,000 credited to your account! Click free-winter-bonus.xyz and enter UPI PIN to claim before midnight.",
  },
  {
    id: "real-bank",
    label: "Real Bank Credit",
    sender: "VM-HDFCBK",
    text: "HDFC Bank: Rs 2,500.00 credited to A/c XX1234 on 19-Dec via UPI. Avl bal Rs 18,430.",
  },
  {
    id: "real-otp",
    label: "Real OTP",
    sender: "VM-SBIOTP",
    text: "Your OTP for login is 482913. Valid for 10 minutes. Do not share it with anyone.",
  },
  {
    id: "real-offer",
    label: "Real Store Offer",
    sender: "FLIPKT",
    text: "Flipkart Big Saving Days: up to 50% off on electronics. Shop at flipkart.com. T&C apply.",
  },
  {
    id: "safe",
    label: "Family Message",
    sender: "Amma",
    text: "Evening bus-la varumpothu vettu paal vaangittu va. Dinner ready.",
  },
];

const SIMULATOR_ALERTS = [
  {
    channel: "CALL TRANSCRIPT",
    sender: "Spoofed CBI / Police",
    text: "Stay on video call, do not tell your family. Transfer Rs 50,000 to clear arrest warrant.",
  },
  {
    channel: "SMS / RCS",
    sender: "WINTER-GIFT",
    text: "Winter gift voucher unlocked! Download reward-claim.apk and enter UPI PIN.",
  },
  {
    channel: "WHATSAPP FORWARD",
    sender: "Relative (Unverified)",
    text: "Urgent! Phone broken, send Rs 15,000 via QR right now, don't call back.",
  },
];

function detectReasons(data, sourceText) {
  const low = `${sourceText} ${data?.scam_type || ""} ${data?.summary_en || ""}`.toLowerCase();
  return {
    authority: /police|cbi|trai|arrest|warrant|court/.test(low),
    parcel: /parcel|customs|indpost/.test(low),
    otp: /otp|pin|kyc|cvv|aadhaar/.test(low),
    bait: /credited|bonus|gift|free|reward|lucky|refund/.test(low),
    link: /\.apk|\.xyz|\.top|bit\.ly|t\.me/.test(low),
  };
}

function buildTamilScript(data, sourceText = "", guardianName = "") {
  const risk = String(data?.risk_level || "LOW").toUpperCase();
  const r = detectReasons(data, sourceText);

  if (risk === "LOW") {
    return (
      data?.guidance_ta ||
      "இந்த செய்தி பாதுகாப்பாகத் தெரிகிறது. இருந்தாலும் OTP-ஐ யாரிடமும் சொல்ல வேண்டாம்."
    );
  }

  const reasons = [];
  if (r.authority) reasons.push("போலீஸ் அல்லது நீதிமன்றம் என்ற பெயரில் பயமுறுத்துகிறார்கள்");
  if (r.parcel) reasons.push("பார்சல் அல்லது சுங்கவரி என்ற போலி காரணம் சொல்கிறார்கள்");
  if (r.otp) reasons.push("OTP அல்லது PIN கேட்கிறார்கள்");
  if (r.bait) reasons.push("இலவச பரிசு அல்லது பணம் வந்ததாக ஆசை காட்டுகிறார்கள்");
  if (r.link) reasons.push("ஆபத்தான இணைப்பு அல்லது செயலி அனுப்பியிருக்கிறார்கள்");
  const reasonLine = reasons.length ? `இதில் ${reasons.join(", ")}.` : "";

  if (risk === "MEDIUM") {
    const base = data?.guidance_ta || "கொஞ்சம் கவனமாக இருங்கள், இந்த செய்தியில் சந்தேகம் இருக்கிறது.";
    return `${base} ${reasonLine} இணைப்பை தொட வேண்டாம். வங்கியின் அதிகாரப்பூர்வ செயலியில் மட்டும் சரிபாருங்கள்.`
      .replace(/\s+/g, " ")
      .trim();
  }

  const base = data?.guidance_ta || "நிறுத்துங்கள்! இது மோசடியாக இருக்கலாம்.";
  const who = guardianName ? `${guardianName}-ஐ` : "உங்கள் மகன் அல்லது மகளை";
  const familyLine = data?.guardian_alert_sent
    ? "உங்கள் குடும்பத்தினருக்கு தகவல் அனுப்பப்பட்டுள்ளது."
    : `${who} இப்போதே அழையுங்கள்.`;
  return `${base} ${reasonLine} பணம் அனுப்ப வேண்டாம், OTP சொல்ல வேண்டாம். ${familyLine}`
    .replace(/\s+/g, " ")
    .trim();
}

function buildEnglishScript(data, sourceText = "", guardianName = "") {
  const risk = String(data?.risk_level || "LOW").toUpperCase();
  const r = detectReasons(data, sourceText);

  if (risk === "LOW") {
    return "This message looks safe. Even so, never share your OTP or PIN with anyone.";
  }

  const reasons = [];
  if (r.authority) reasons.push("it threatens you in the name of police or court");
  if (r.parcel) reasons.push("it uses a fake parcel or customs fee");
  if (r.otp) reasons.push("it asks for your OTP or PIN");
  if (r.bait) reasons.push("it tempts you with a free gift or money");
  if (r.link) reasons.push("it contains a risky link or app");
  const reasonLine = reasons.length ? `This looks suspicious because ${reasons.join(", and ")}.` : "";

  if (risk === "MEDIUM") {
    return `Please be careful. ${reasonLine} Do not tap the link. Check only in your official bank app.`
      .replace(/\s+/g, " ")
      .trim();
  }

  const who = guardianName || "your son or daughter";
  const familyLine = data?.guardian_alert_sent
    ? "Your family has been alerted."
    : `Please call ${who} right now.`;
  return `Stop. This is a scam. ${reasonLine} Do not send money and do not share any OTP. ${familyLine}`
    .replace(/\s+/g, " ")
    .trim();
}

// Make Tamil voices read English terms clearly (screen text keeps OTP / PIN as is)
const speechFix = (t) =>
  t
    .replace(/OTP/gi, "ஓ டி பி")
    .replace(/PIN/g, "பின்")
    .replace(/UPI/g, "யூ பி ஐ")
    .replace(/KYC/g, "கே ஒய் சி")
    .replace(/APK/g, "ஏ பி கே")
    .replace(/1930/g, "ஒன்று ஒன்பது மூன்று பூஜ்ஜியம்");

// Short, plain screen text. The long explanation is spoken and tucked under "Why?".
const TEXT = {
  ta: {
    tagline: "மோசடியிலிருந்து பாதுகாப்பு",
    pasteLabel: "சந்தேகமான செய்தி அல்லது அழைப்பை இங்கே ஒட்டவும்",
    placeholder: "இங்கே ஒட்டவும்...",
    check: "சரிபார்",
    checking: "சரிபார்க்கிறது...",
    safeTitle: "இது பாதுகாப்பானது",
    safeLine: "ஆனாலும் OTP-ஐ யாரிடமும் சொல்ல வேண்டாம்.",
    cautionTitle: "கவனம்!",
    cautionLine: "இணைப்பை தொடாதீர்கள். வங்கி செயலியில் மட்டும் சரிபாருங்கள்.",
    stopTitle: "நிறுத்துங்கள்! இது மோசடி",
    stopLines: ["பணம் அனுப்பாதீர்கள்", "OTP சொல்லாதீர்கள்", "அழைப்பை துண்டியுங்கள்"],
    listen: "🔊 மீண்டும் கேளுங்கள்",
    callFamily: (n) => `📞 ${n || "மகன் / மகள்"}-ஐ அழையுங்கள்`,
    call1930: "📞 1930 உதவி எண்ணை அழையுங்கள்",
    addFamily: "குடும்ப அமைப்பில் மகன் / மகள் எண்ணை சேர்த்தால், ஒரே தொடுதலில் அழைக்கலாம்.",
    why: "ஏன் இது மோசடி?",
    understood: "புரிந்தது",
    familyAlerted: "✔ குடும்பத்தினருக்கு தகவல் அனுப்பப்பட்டது",
    settings: "⚙ குடும்ப அமைப்பு & டெமோ",
  },
  en: {
    tagline: "Protection from scam calls and messages",
    pasteLabel: "Paste the message or call you are unsure about",
    placeholder: "Paste here...",
    check: "Check",
    checking: "Checking...",
    safeTitle: "This looks safe",
    safeLine: "Still, never share your OTP with anyone.",
    cautionTitle: "Be careful!",
    cautionLine: "Do not tap the link. Check only in your bank app.",
    stopTitle: "STOP! This is a scam",
    stopLines: ["Do not send money", "Do not share OTP", "End the call"],
    listen: "🔊 Listen again",
    callFamily: (n) => `📞 Call ${n || "son / daughter"}`,
    call1930: "📞 Call 1930 helpline",
    addFamily: "Add your son or daughter's number in Family setup to call with one tap.",
    why: "Why is this a scam?",
    understood: "I understand",
    familyAlerted: "✔ Your family has been alerted",
    settings: "⚙ Family setup & demo",
  },
};

export default function App() {
  const [message, setMessage] = useState("");
  const [senderHint, setSenderHint] = useState("");
  const [guardianPhone, setGuardianPhone] = useState("");
  const [guardianName, setGuardianName] = useState("");
  const [lang, setLang] = useState("ta");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [autoVoice, setAutoVoice] = useState(true);
  const [familyAlerts, setFamilyAlerts] = useState(false);
  const [simIndex, setSimIndex] = useState(0);
  const [voiceStatus, setVoiceStatus] = useState("");
  const [sosDismissed, setSosDismissed] = useState(false);
  const [voicesReady, setVoicesReady] = useState(0);
  const [showEval, setShowEval] = useState(false);

  const audioRef = useRef(null);
  const lastAlertKeyRef = useRef("");
  const lastScannedTextRef = useRef("");

  const T = TEXT[lang];

  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const syncVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      setVoicesReady(list.length);
    };
    syncVoices();
    window.speechSynthesis.addEventListener("voiceschanged", syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", syncVoices);
    };
  }, []);

  const stopVoice = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  const scriptFor = (data, sourceText) =>
    lang === "en"
      ? buildEnglishScript(data, sourceText, guardianName.trim())
      : buildTamilScript(data, sourceText, guardianName.trim());

  const speakScript = (script) => {
    if (!script || typeof window === "undefined" || !("speechSynthesis" in window)) {
      return false;
    }
    const voices = window.speechSynthesis.getVoices() || [];
    const wanted = lang === "en" ? "en-in" : "ta-in";
    const fallback = lang === "en" ? "en" : "ta";
    const voice =
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(wanted)) ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith(fallback)) ||
      null;

    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(lang === "ta" ? speechFix(script) : script);
    if (voice) utter.voice = voice;
    utter.lang = lang === "en" ? "en-IN" : "ta-IN";
    utter.rate = lang === "en" ? 0.92 : 0.88;
    utter.pitch = 1.0;

    utter.onstart = () => {
      setVoiceStatus(
        lang === "en"
          ? "Speaking..."
          : voice
          ? "பேசுகிறது..."
          : "இந்த சாதனத்தில் தமிழ் குரல் இல்லை. Windows Settings > Time & Language > Speech la Tamil voice add pannunga."
      );
    };
    utter.onerror = () => {
      setVoiceStatus(
        lang === "en"
          ? "Voice is not available on this browser. Please read the message."
          : "இந்த browser-ல் தமிழ் குரல் கிடைக்கவில்லை."
      );
    };

    window.speechSynthesis.speak(utter);
    return true;
  };

  // Pre-generated clips (public/audio/{lang}/*.mp3) played in sequence: most reliable for demos.
  const clipNamesFor = (data, sourceText) => {
    const risk = String(data?.risk_level || "LOW").toUpperCase();
    if (risk === "LOW") return ["safe"];
    const r = detectReasons(data, sourceText);
    const names = [risk === "HIGH" ? "stop" : "caution"];
    if (r.authority) names.push("authority");
    if (r.parcel) names.push("parcel");
    if (r.otp) names.push("otp");
    if (r.bait) names.push("bait");
    if (r.link) names.push("link");
    if (risk === "HIGH") names.push(data?.guardian_alert_sent ? "alerted" : "callfamily");
    return names;
  };

  const playClips = async (names) => {
    for (const name of names) {
      await new Promise((resolve, reject) => {
        const a = new Audio(`/audio/${lang}/${name}.mp3`);
        audioRef.current = a;
        a.onended = resolve;
        a.onerror = () => reject(new Error(`clip missing: ${name}`));
        a.play().catch(reject);
      });
    }
  };

  const playAlertVoice = async (data, sourceText = "", fromUserClick = false) => {
    const script = scriptFor(data, sourceText);
    stopVoice();
    setVoiceStatus(lang === "en" ? "Preparing voice..." : "குரல் தயாராகிறது...");

    try {
      setVoiceStatus(lang === "en" ? "Speaking..." : "பேசுகிறது...");
      await playClips(clipNamesFor(data, sourceText));
      setVoiceStatus("");
      return;
    } catch {
      // clips missing or autoplay blocked: fall through to Lambda audio / browser speech
    }

    // Polly has no Tamil voice, so skip it and use the browser Tamil voice instead
    if (lang === "ta" && data?.audio_mp3_base64 && data?.audio_source !== "polly") {
      try {
        const audio = new Audio(`data:audio/mpeg;base64,${data.audio_mp3_base64}`);
        audioRef.current = audio;
        await audio.play();
        setVoiceStatus(`பேசுகிறது... (${data.audio_source || "AWS"})`);
        return;
      } catch {
        // fall through to browser speech
      }
    }

    const ok = speakScript(script);
    if (!ok) {
      setVoiceStatus(
        fromUserClick
          ? lang === "en"
            ? "No voice on this device. Please call your family now."
            : "இந்த சாதனத்தில் குரல் இல்லை. உடனே குடும்பத்தினரை அழையுங்கள்."
          : lang === "en"
          ? "Auto-play was blocked. Tap the listen button."
          : "தானாக ஒலிக்கவில்லை. 'மீண்டும் கேளுங்கள்' அழுத்தவும்."
      );
    }
  };

  const runScan = async (textToScan, senderLabel = senderHint, fromSim = false) => {
    const trimmed = (textToScan || "").trim();
    if (!trimmed) {
      setError(lang === "en" ? "Please paste a message first." : "முதலில் செய்தியை ஒட்டவும்.");
      return;
    }

    setLoading(true);
    setError("");
    setSosDismissed(false);
    lastScannedTextRef.current = trimmed;

    if (fromSim) {
      setMessage(trimmed);
      setSenderHint(senderLabel);
    }

    try {
      const payloadText = senderLabel ? `[Sender: ${senderLabel}] ${trimmed}` : trimmed;
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: payloadText,
          guardian_phone: guardianPhone.trim() || undefined,
          notify_family: familyAlerts,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      setResult(data);
    } catch (err) {
      setError(err.message || "Scan failed. Please check your connection.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!result || !autoVoice) return;
    const key = `${result.scan_id || ""}-${result.risk_level}-${lang}`;
    if (lastAlertKeyRef.current === key) return;
    lastAlertKeyRef.current = key;

    // Voice only for CAUTION / HIGH. Safe messages stay quiet (no nagging).
    if (result.risk_level === "HIGH" || result.risk_level === "MEDIUM") {
      playAlertVoice(result, lastScannedTextRef.current, false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, autoVoice, voicesReady, lang]);

  const triggerSimulator = () => {
    const next = SIMULATOR_ALERTS[simIndex % SIMULATOR_ALERTS.length];
    setSimIndex((prev) => prev + 1);
    runScan(next.text, `${next.channel}: ${next.sender}`, true);
  };

  const riskLevel = String(result?.risk_level || "LOW").toUpperCase();
  const showElderSos = Boolean(result && riskLevel === "HIGH" && !sosDismissed);
  const voiceText = result ? scriptFor(result, lastScannedTextRef.current) : "";
  const hasGuardian = Boolean(guardianPhone.trim());
  const guardianTelHref = hasGuardian
    ? `tel:${guardianPhone.trim().replace(/\s+/g, "")}`
    : "tel:1930";
  const callLabel = hasGuardian ? T.callFamily(guardianName.trim()) : T.call1930;

  if (showEval) {
    return (
      <div className="ks-page">
        <EvalPanel apiUrl={API_URL} onClose={() => setShowEval(false)} />
      </div>
    );
  }

  return (
    <div className="ks-page">
      {showElderSos && (
        <div className="ks-sos" role="alertdialog" aria-modal="true">
          <div className="ks-sos-inner">
            <div className="ks-sos-icon" aria-hidden="true">✋</div>
            <h2 className="ks-sos-title">{T.stopTitle}</h2>
            <ul className="ks-sos-list">
              {T.stopLines.map((line) => (
                <li key={line}>
                  <span aria-hidden="true">✖</span> {line}
                </li>
              ))}
            </ul>

            <a className="ks-btn ks-btn-call ks-btn-xl" href={guardianTelHref}>
              {callLabel}
            </a>
            {!hasGuardian && <p className="ks-hint-light">{T.addFamily}</p>}

            <button
              type="button"
              className="ks-btn ks-btn-light"
              onClick={() => playAlertVoice(result, lastScannedTextRef.current, true)}
            >
              {T.listen}
            </button>
            {voiceStatus && <p className="ks-voice-status">{voiceStatus}</p>}
            {result.guardian_alert_sent && <p className="ks-family-ok">{T.familyAlerted}</p>}

            <button
              type="button"
              className="ks-btn ks-btn-ghost"
              onClick={() => {
                stopVoice();
                setSosDismissed(true);
              }}
            >
              {T.understood}
            </button>
          </div>
        </div>
      )}

      <header className="ks-header">
        <div>
          <h1 className="ks-logo">KuralShield</h1>
          <p className="ks-tagline">{T.tagline}</p>
        </div>
        <div className="ks-lang" role="group" aria-label="Language">
          <button
            type="button"
            className={`ks-lang-btn ${lang === "ta" ? "on" : ""}`}
            onClick={() => setLang("ta")}
          >
            தமிழ்
          </button>
          <button
            type="button"
            className={`ks-lang-btn ${lang === "en" ? "on" : ""}`}
            onClick={() => setLang("en")}
          >
            English
          </button>
        </div>
      </header>

      <main className="ks-main">
        <section className="ks-card">
          <label className="ks-label" htmlFor="msg-input">
            {T.pasteLabel}
          </label>
          <textarea
            id="msg-input"
            className="ks-textarea"
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={T.placeholder}
          />
          <button
            type="button"
            className="ks-btn ks-btn-primary ks-btn-xl"
            disabled={loading}
            onClick={() => runScan(message, senderHint, false)}
          >
            {loading ? T.checking : T.check}
          </button>
          {error && <div className="ks-error">{error}</div>}
        </section>

        {result && (
          <section className={`ks-result ks-${riskLevel.toLowerCase()}`} aria-live="polite">
            <div className="ks-result-icon" aria-hidden="true">
              {riskLevel === "HIGH" ? "✋" : riskLevel === "MEDIUM" ? "⚠" : "✔"}
            </div>
            <h2 className="ks-result-title">
              {riskLevel === "HIGH" ? T.stopTitle : riskLevel === "MEDIUM" ? T.cautionTitle : T.safeTitle}
            </h2>

            {riskLevel === "HIGH" && (
              <ul className="ks-stop-list">
                {T.stopLines.map((line) => (
                  <li key={line}>
                    <span aria-hidden="true">✖</span> {line}
                  </li>
                ))}
              </ul>
            )}
            {riskLevel === "MEDIUM" && <p className="ks-result-line">{T.cautionLine}</p>}
            {riskLevel === "LOW" && <p className="ks-result-line">{T.safeLine}</p>}

            {riskLevel !== "LOW" && (
              <div className="ks-actions">
                <a className="ks-btn ks-btn-call ks-btn-xl" href={guardianTelHref}>
                  {callLabel}
                </a>
                {!hasGuardian && <p className="ks-hint">{T.addFamily}</p>}
                <button
                  type="button"
                  className="ks-btn ks-btn-secondary"
                  onClick={() => playAlertVoice(result, lastScannedTextRef.current, true)}
                >
                  {T.listen}
                </button>
                {voiceStatus && <p className="ks-voice-status-dark">{voiceStatus}</p>}
                {result.guardian_alert_sent && <p className="ks-family-ok-dark">{T.familyAlerted}</p>}
              </div>
            )}

            <details className="ks-why">
              <summary>{T.why}</summary>
              <p className="ks-why-text">{voiceText}</p>
              {Array.isArray(result.signals) && result.signals.length > 0 && (
                <ul className="ks-signals">
                  {result.signals.map((sig, idx) => (
                    <li key={idx}>
                      <strong>{sig.label}</strong>
                      <span>{sig.detail}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="ks-meta">
                Confidence {result.confidence ?? "--"}% · {result.analysis_source || "AWS Lambda"} · Scan{" "}
                {(result.scan_id || "").slice(0, 8)}
              </p>
            </details>
          </section>
        )}

        <details className="ks-settings">
          <summary>{T.settings}</summary>

          <label className="ks-label" htmlFor="guardian-name-input">
            Son / Daughter name
          </label>
          <input
            id="guardian-name-input"
            className="ks-input"
            value={guardianName}
            onChange={(e) => setGuardianName(e.target.value)}
            placeholder="e.g., Karthik"
          />

          <label className="ks-label" htmlFor="guardian-input">
            Son / Daughter phone (one-tap call + SMS alert)
          </label>
          <input
            id="guardian-input"
            className="ks-input"
            value={guardianPhone}
            onChange={(e) => setGuardianPhone(e.target.value)}
            placeholder="e.g., +919876543210"
            inputMode="tel"
          />

          <label className="ks-check">
            <input
              type="checkbox"
              checked={familyAlerts}
              onChange={(e) => setFamilyAlerts(e.target.checked)}
            />
            <span>
              Alert my family automatically on HIGH-risk scams
              <small>
                Off by default. When on, one alert is sent per scam (not more than once in 30 minutes
                for the same message). Safe and caution messages never alert family.
              </small>
            </span>
          </label>

          <label className="ks-label" htmlFor="sender-input">
            Sender / Caller ID (optional)
          </label>
          <input
            id="sender-input"
            className="ks-input"
            value={senderHint}
            onChange={(e) => setSenderHint(e.target.value)}
            placeholder="e.g., INDPOST-REWARD or +91-98XXX"
          />

          <div className="ks-label">Try an example</div>
          <div className="ks-chips">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                className="ks-chip"
                onClick={() => {
                  setMessage(p.text);
                  setSenderHint(p.sender);
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="ks-row">
            <button type="button" className="ks-btn ks-btn-secondary" disabled={loading} onClick={triggerSimulator}>
              Simulate incoming alert
            </button>
            <button
              type="button"
              className="ks-btn ks-btn-secondary"
              onClick={() => setAutoVoice((v) => !v)}
            >
              {autoVoice ? "Auto voice: ON" : "Auto voice: OFF"}
            </button>
            <button type="button" className="ks-btn ks-btn-secondary" onClick={() => setShowEval(true)}>
              Accuracy test
            </button>
          </div>

          <p className="ks-note">
            Browser note: OS sandboxing blocks silent background SMS/call interception on web builds.
            Use Simulate incoming alert for the live demo; an Android companion app is the roadmap
            for background capture.
          </p>
        </details>
      </main>
    </div>
  );
}