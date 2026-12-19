import { useState } from "react";
import { TEST_SET } from "./testset";
import "./Eval.css";

export default function EvalPanel({ apiUrl, onClose }) {
  const [running, setRunning] = useState(false);
  const [rows, setRows] = useState([]);
  const [progress, setProgress] = useState(0);

  const run = async () => {
    setRunning(true);
    setRows([]);
    setProgress(0);
    const out = [];
    for (let i = 0; i < TEST_SET.length; i++) {
      const t = TEST_SET[i];
      let risk = "ERROR";
      try {
        const res = await fetch(apiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          // no guardian_phone on purpose: test runs must not send real SNS alerts
          body: JSON.stringify({ message: `[Sender: ${t.sender}] ${t.text}`, skip_audio: true }),
        });
        const data = await res.json();
        risk = String(data.risk_level || "ERROR").toUpperCase();
      } catch {
        risk = "ERROR";
      }
      out.push({ ...t, risk });
      setRows([...out]);
      setProgress(i + 1);
    }
    setRunning(false);
  };

  const safe = rows.filter((r) => r.expected === "safe");
  const scam = rows.filter((r) => r.expected === "scam");
  const falseSos = safe.filter((r) => r.risk === "HIGH");
  const falseCaution = safe.filter((r) => r.risk === "MEDIUM");
  const caught = scam.filter((r) => r.risk === "MEDIUM" || r.risk === "HIGH");
  const missed = scam.filter((r) => r.risk !== "MEDIUM" && r.risk !== "HIGH");
  const errors = rows.filter((r) => r.risk === "ERROR");
  const done = rows.length === TEST_SET.length;

  const summary = done
    ? `Test set: ${TEST_SET.length} messages (${safe.length} real, ${scam.length} scam). ` +
      `False SOS on real messages: ${falseSos.length}/${safe.length}. ` +
      `Scams caught: ${caught.length}/${scam.length} (${Math.round((caught.length / scam.length) * 100)}%).`
    : "";

  return (
    <div className="eval-wrap">
      <div className="eval-head">
        <h2>Accuracy Test</h2>
        <button type="button" className="eval-close" onClick={onClose}>
          Close
        </button>
      </div>
      <p className="eval-note">
        Runs {TEST_SET.length} labelled messages (real bank alerts, OTPs, offers, family chats and
        scams) through the live Lambda. No guardian alerts are sent during this test.
      </p>

      <button type="button" className="eval-run" disabled={running} onClick={run}>
        {running ? `Running ${progress}/${TEST_SET.length}...` : "Run Test Set"}
      </button>

      {done && (
        <div className="eval-summary">
          <strong>{summary}</strong>
          <div className="eval-stats">
            <span>False SOS: {falseSos.length}</span>
            <span>False caution: {falseCaution.length}</span>
            <span>Missed scams: {missed.length}</span>
            {errors.length > 0 && <span>Errors: {errors.length}</span>}
          </div>
          <button
            type="button"
            className="eval-copy"
            onClick={() => navigator.clipboard?.writeText(summary)}
          >
            Copy summary for README
          </button>
        </div>
      )}

      {rows.length > 0 && (
        <table className="eval-table">
          <thead>
            <tr>
              <th>Expected</th>
              <th>Got</th>
              <th>Message</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => {
              const bad =
                (r.expected === "safe" && r.risk === "HIGH") ||
                (r.expected === "scam" && r.risk !== "MEDIUM" && r.risk !== "HIGH") ||
                r.risk === "ERROR";
              return (
                <tr key={i} className={bad ? "eval-bad" : ""}>
                  <td>{r.expected}</td>
                  <td>{r.risk}</td>
                  <td>{r.text.slice(0, 90)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}