import { useState, useCallback, useRef } from "react";

const CATEGORIES = {
  auth: {
    label: "Auth / Login",
    color: "#0f5132",
    bg: "#d1e7dd",
    border: "#badbcc",
    patterns: [/login/i, /signin/i, /sign-in/i, /authenticate/i, /auth\/token/i, /\/token$/i, /session\/create/i, /oauth/i, /sso/i, /\/jwt/i, /\/access_token/i],
  },
  otp: {
    label: "OTP / 2FA",
    color: "#664d03",
    bg: "#fff3cd",
    border: "#ffecb5",
    patterns: [/\/otp/i, /\/verify/i, /\/challenge/i, /\/mfa/i, /\/2fa/i, /\/pin/i, /totp/i, /hotp/i, /one.time/i],
  },
  account: {
    label: "Account",
    color: "#084298",
    bg: "#cfe2ff",
    border: "#b6d4fe",
    patterns: [/\/account/i, /\/profile/i, /\/balance/i, /\/dashboard/i, /\/kyc/i, /\/customer/i, /\/user\/me/i, /\/portfolio/i, /\/statement/i, /\/passbook/i],
  },
  transaction: {
    label: "Transactions",
    color: "#842029",
    bg: "#f8d7da",
    border: "#f5c2c7",
    patterns: [/\/transfer/i, /\/payment/i, /\/pay\b/i, /\/txn/i, /\/transaction/i, /\/debit/i, /\/credit/i, /\/fund/i, /\/remit/i, /\/neft/i, /\/rtgs/i, /\/imps/i, /\/upi/i, /\/beneficiary/i, /\/send.money/i],
  },
  noise: {
    label: "Noise",
    color: "#6c757d",
    bg: "#f1f3f5",
    border: "#ced4da",
    patterns: [/\.js(\?|$)/i, /\.css(\?|$)/i, /\.woff/i, /\.ttf/i, /\.eot/i, /\.png/i, /\.jpg/i, /\.jpeg/i, /\.gif/i, /\.svg/i, /\.ico/i, /\.webp/i, /analytics/i, /gtm\./i, /googletagmanager/i, /doubleclick/i, /facebook\.net/i, /cdn\./i, /cloudfront/i, /akamai/i, /hotjar/i, /segment\./i, /mixpanel/i, /\/fonts\//i, /\/static\//i, /\.map$/i],
  },
};

function classifyEntry(entry) {
  const url = (entry.request?.url || "").toLowerCase();
  for (const [cat, def] of Object.entries(CATEGORIES)) {
    if (def.patterns.some((p) => p.test(url))) return cat;
  }
  return "other";
}

const CLEANSE_MIME_TYPES = new Set([
  "text/css",
  "text/javascript",
  "application/javascript",
  "application/x-javascript",
  "application/octet-stream",
  "image/png",
  "image/svg+xml",
]);

/** Path ends with .js / .svg / .png (query string ignored) */
const CLEANSE_URL_EXT = /\.(js|mjs|cjs|svg|png)$/i;

function normalizeMimeType(mimeType) {
  return (mimeType || "").split(";")[0].trim().toLowerCase();
}

function hasCleanseUrlExtension(url) {
  let path = url;
  try {
    path = new URL(url).pathname;
  } catch {
    path = url.split("?")[0].split("#")[0];
  }
  return CLEANSE_URL_EXT.test(path);
}

function isCleanseTarget(entry) {
  if (CLEANSE_MIME_TYPES.has(normalizeMimeType(entry.mimeType))) return true;
  if (hasCleanseUrlExtension(entry.url || "")) return true;
  return false;
}

function cleanseEntries(entries) {
  const kept = entries.filter((e) => !isCleanseTarget(e));
  return {
    entries: kept.map((e, i) => ({ ...e, id: i })),
    removed: entries.length - kept.length,
  };
}

function parseHAR(harJson) {
  const entries = harJson?.log?.entries || [];
  return entries.map((e, i) => ({
    id: i,
    url: e.request?.url || "",
    method: e.request?.method || "GET",
    status: e.response?.status || 0,
    statusText: e.response?.statusText || "",
    time: Math.round(e.time || 0),
    reqHeaders: e.request?.headers || [],
    resHeaders: e.response?.headers || [],
    reqBody: e.request?.postData?.text || null,
    resBody: e.response?.content?.text || null,
    mimeType: e.response?.content?.mimeType || "",
    category: classifyEntry(e),
  }));
}

const THEME = {
  bg: "#f8f9fa",
  surface: "#ffffff",
  border: "#dee2e6",
  borderLight: "#e9ecef",
  text: "#212529",
  textMuted: "#6c757d",
  textLight: "#868e96",
  headerBg: "#ffffff",
  rowHover: "#f1f3f5",
  rowSelected: "#e7f1ff",
  accent: "#0d6efd",
  success: "#198754",
  warning: "#fd7e14",
  danger: "#dc3545",
};

function getUrlPath(url) {
  try {
    const u = new URL(url);
    return u.pathname + u.search;
  } catch {
    return url;
  }
}

function formatMimeType(mimeType) {
  const base = normalizeMimeType(mimeType);
  if (!base) return "—";
  if (base.length > 14) return base.slice(0, 12) + "…";
  return base;
}

function maskSensitive(text) {
  if (!text) return text;
  return text
    .replace(/(password["'\s:=]+)[^\s&"',}]{3,}/gi, "$1****")
    .replace(/(token["'\s:=]+)[A-Za-z0-9._\-]{8,}/gi, "$1****")
    .replace(/(otp["'\s:=]+)\d{4,8}/gi, "$1****")
    .replace(/(cvv["'\s:=]+)\d{3,4}/gi, "$1****")
    .replace(/(\b\d{4})[\s-]?\d{4}[\s-]?\d{4}[\s-]?(\d{4}\b)/g, "$1 **** **** $2");
}

function StatusCell({ status }) {
  const color = status >= 200 && status < 300 ? THEME.success : status >= 300 && status < 400 ? THEME.warning : status >= 400 ? THEME.danger : THEME.textLight;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontFamily: "var(--mono, ui-monospace, monospace)", fontSize: 13, color: THEME.text }}>
      <span style={{ width: 8, height: 8, borderRadius: "50%", background: color, flexShrink: 0 }} />
      {status || "—"}
    </span>
  );
}

function CatBadge({ cat }) {
  const def = CATEGORIES[cat] || { label: "Other", color: "#6c757d", bg: "#f1f3f5", border: "#ced4da" };
  return (
    <span style={{ fontFamily: "var(--mono, ui-monospace, monospace)", fontSize: 11, fontWeight: 600, color: def.color, background: def.bg, padding: "2px 8px", borderRadius: 4, border: `1px solid ${def.border}`, whiteSpace: "nowrap" }}>
      {def.label}
    </span>
  );
}

function DetailPanel({ entry, onClose, showSensitive, setShowSensitive }) {
  const [tab, setTab] = useState("request");
  if (!entry) return null;

  const tabs = ["request", "response", "headers", "timing"];
  return (
    <div style={{ position: "absolute", top: 0, right: 0, width: 480, height: "100%", background: THEME.surface, borderLeft: `1px solid ${THEME.border}`, boxShadow: "-4px 0 12px rgba(0,0,0,0.06)", display: "flex", flexDirection: "column", zIndex: 10, fontFamily: "system-ui" }}>
      <div style={{ padding: "14px 16px", borderBottom: `1px solid ${THEME.border}`, display: "flex", alignItems: "flex-start", gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontFamily: "var(--mono, ui-monospace, monospace)", fontSize: 12, fontWeight: 600, color: THEME.text }}>{entry.method}</span>
            <StatusCell status={entry.status} />
            <CatBadge cat={entry.category} />
          </div>
          <div style={{ fontSize: 12, color: THEME.textMuted, wordBreak: "break-all", fontFamily: "var(--mono, ui-monospace, monospace)", lineHeight: 1.5 }}>{entry.url}</div>
        </div>
        <button onClick={onClose} style={{ background: "none", border: "none", color: THEME.textMuted, cursor: "pointer", fontSize: 18, lineHeight: 1, padding: 2, flexShrink: 0 }}>✕</button>
      </div>
      <div style={{ display: "flex", borderBottom: `1px solid ${THEME.border}`, padding: "0 16px", gap: 0 }}>
        {tabs.map((t) => (
          <button key={t} onClick={() => setTab(t)} style={{ background: "none", border: "none", borderBottom: tab === t ? `2px solid ${THEME.accent}` : "2px solid transparent", color: tab === t ? THEME.accent : THEME.textMuted, cursor: "pointer", padding: "10px 14px", fontSize: 12, fontWeight: 600, textTransform: "capitalize", letterSpacing: "0.04em" }}>
            {t}
          </button>
        ))}
      </div>
      <div style={{ flex: 1, overflow: "auto", padding: 16 }}>
        {tab === "request" && (
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
              <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em" }}>Request body</div>
              <button onClick={() => setShowSensitive(!showSensitive)} style={{ background: "#1e293b", border: "1px solid #334155", color: "#94a3b8", cursor: "pointer", padding: "3px 10px", borderRadius: 4, fontSize: 11 }}>
                {showSensitive ? "Mask sensitive" : "Show all"}
              </button>
            </div>
            {entry.reqBody ? (
              <pre style={{ margin: 0, fontSize: 11, color: "#94a3b8", background: "#0a0f1a", border: "1px solid #1e293b", borderRadius: 6, padding: 12, overflowX: "auto", fontFamily: "'JetBrains Mono', monospace", whiteSpace: "pre-wrap", wordBreak: "break-all" }}>
                {showSensitive ? entry.reqBody : maskSensitive(entry.reqBody)}
              </pre>
            ) : (
              <div style={{ color: "#475569", fontSize: 12, fontStyle: "italic" }}>No request body</div>
            )}
          </div>
        )}
        {tab === "response" && (
          <div>
            <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Response body</div>
            {entry.resBody ? (
              <pre style={{ margin: 0, fontSize: 11, color: "#94a3b8", background: "#0a0f1a", border: "1px solid #1e293b", borderRadius: 6, padding: 12, overflowX: "auto", fontFamily: "'JetBrains Mono', monospace", whiteSpace: "pre-wrap", wordBreak: "break-all", maxHeight: 400 }}>
                {showSensitive ? entry.resBody : maskSensitive(entry.resBody)}
              </pre>
            ) : (
              <div style={{ color: "#475569", fontSize: 12, fontStyle: "italic" }}>No response body</div>
            )}
          </div>
        )}
        {tab === "headers" && (
          <div>
            <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Request headers</div>
            <div style={{ background: "#0a0f1a", border: "1px solid #1e293b", borderRadius: 6, overflow: "hidden", marginBottom: 16 }}>
              {entry.reqHeaders.slice(0, 30).map((h, i) => (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "160px 1fr", borderBottom: `1px solid ${THEME.border}`, fontSize: 11 }}>
                  <div style={{ padding: "5px 10px", color: "#60a5fa", fontFamily: "'JetBrains Mono', monospace", borderRight: "1px solid #1e293b", wordBreak: "break-all" }}>{h.name}</div>
                  <div style={{ padding: "5px 10px", color: "#94a3b8", fontFamily: "'JetBrains Mono', monospace", wordBreak: "break-all" }}>{showSensitive ? h.value : maskSensitive(h.value)}</div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>Response headers</div>
            <div style={{ background: "#0a0f1a", border: "1px solid #1e293b", borderRadius: 6, overflow: "hidden" }}>
              {entry.resHeaders.slice(0, 20).map((h, i) => (
                <div key={i} style={{ display: "grid", gridTemplateColumns: "160px 1fr", borderBottom: `1px solid ${THEME.border}`, fontSize: 11 }}>
                  <div style={{ padding: "5px 10px", color: "#a78bfa", fontFamily: "'JetBrains Mono', monospace", borderRight: "1px solid #1e293b", wordBreak: "break-all" }}>{h.name}</div>
                  <div style={{ padding: "5px 10px", color: "#94a3b8", fontFamily: "'JetBrains Mono', monospace", wordBreak: "break-all" }}>{h.value}</div>
                </div>
              ))}
            </div>
          </div>
        )}
        {tab === "timing" && (
          <div>
            <div style={{ fontSize: 11, color: "#64748b", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 12 }}>Timing</div>
            <div style={{ background: "#0a0f1a", border: "1px solid #1e293b", borderRadius: 6, padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                <span style={{ color: "#64748b", fontSize: 12 }}>Total time</span>
                <span style={{ color: "#e2e8f0", fontFamily: "'JetBrains Mono', monospace", fontSize: 12 }}>{entry.time} ms</span>
              </div>
              <div style={{ height: 8, background: "#1e293b", borderRadius: 4, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${Math.min(100, (entry.time / 3000) * 100)}%`, background: entry.time > 2000 ? "#f87171" : entry.time > 500 ? "#fbbf24" : "#4ade80", borderRadius: 4 }} />
              </div>
              <div style={{ color: "#475569", fontSize: 11, marginTop: 8 }}>
                {entry.time > 2000 ? "Slow — may indicate heavy payload" : entry.time > 500 ? "Moderate" : "Fast"}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function HARAnalyser() {
  const [entries, setEntries] = useState([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [showNoise, setShowNoise] = useState(false);
  const [showSensitive, setShowSensitive] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState(null);
  const [fileName, setFileName] = useState(null);
  const [cleanseNotice, setCleanseNotice] = useState(null);
  const fileRef = useRef();

  const loadHAR = useCallback((text, name) => {
    try {
      const json = JSON.parse(text);
      const parsed = parseHAR(json);
      setEntries(parsed);
      setFileName(name);
      setSelected(null);
      setFilter("all");
      setSearch("");
      setCleanseNotice(null);
      setError(null);
    } catch {
      setError("Invalid HAR file. Please upload a valid .har JSON file.");
    }
  }, []);

  const onCleanse = useCallback(() => {
    const { entries: cleansed, removed } = cleanseEntries(entries);
    if (removed === 0) {
      setCleanseNotice("No static assets to remove (CSS, JS, images, octet-stream, .js/.svg/.png).");
      return;
    }
    setEntries(cleansed);
    setSelected((prev) => {
      if (!prev || isCleanseTarget(prev)) return null;
      return cleansed.find((e) => e.url === prev.url && e.method === prev.method && e.time === prev.time) ?? null;
    });
    setCleanseNotice(`Removed ${removed} static ${removed === 1 ? "asset" : "assets"} (CSS, JS, images, octet-stream).`);
  }, [entries]);

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => loadHAR(ev.target.result, file.name);
    reader.readAsText(file);
  }, [loadHAR]);

  const onFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => loadHAR(ev.target.result, file.name);
    reader.readAsText(file);
  };

  const counts = entries.reduce((acc, e) => { acc[e.category] = (acc[e.category] || 0) + 1; return acc; }, {});
  const totalNoise = counts.noise || 0;
  const critical = (counts.auth || 0) + (counts.otp || 0) + (counts.account || 0) + (counts.transaction || 0);
  const cleansableCount = entries.filter(isCleanseTarget).length;

  const filtered = entries.filter((e) => {
    if (!showNoise && e.category === "noise") return false;
    if (filter !== "all" && e.category !== filter) return false;
    if (search && !e.url.toLowerCase().includes(search.toLowerCase())) return false;
    return true;
  });

  const exportCSV = () => {
    const rows = [["#", "URL", "Method", "Status", "Type"]];
    filtered.forEach((e, i) => rows.push([i + 1, `"${e.url}"`, e.method, e.status, formatMimeType(e.mimeType)]));
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "har-analysis.csv"; a.click();
  };

  const TABS = [
    { id: "all", label: "All" },
    { id: "auth", label: "Auth / Login" },
    { id: "otp", label: "OTP / 2FA" },
    { id: "account", label: "Account" },
    { id: "transaction", label: "Transactions" },
    { id: "other", label: "Other" },
  ];

  const styles = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { background: #f8f9fa; color: #212529; font-family: system-ui, -apple-system, sans-serif; }
    ::-webkit-scrollbar { width: 8px; height: 8px; }
    ::-webkit-scrollbar-track { background: #f1f3f5; }
    ::-webkit-scrollbar-thumb { background: #ced4da; border-radius: 4px; }
    .row-hover:hover { background: #f1f3f5 !important; cursor: pointer; }
    .tab-btn { transition: color 0.15s, border-color 0.15s, background 0.15s; }
    .drop-zone { transition: border-color 0.2s, background 0.2s; }
  `;

  if (entries.length === 0) {
    return (
      <>
        <style>{styles}</style>
        <div style={{ minHeight: "100vh", background: THEME.bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 32, fontFamily: "system-ui, -apple-system, sans-serif" }}>
          <div style={{ marginBottom: 12, display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 8, height: 8, borderRadius: "50%", background: "#10b981", boxShadow: "0 0 8px #10b981" }} />
            <span style={{ fontSize: 11, letterSpacing: "0.15em", color: "#10b981", fontWeight: 700, textTransform: "uppercase" }}>Bank Traffic Analyser</span>
          </div>
          <h1 style={{ fontSize: 36, fontWeight: 700, color: THEME.text, textAlign: "center", lineHeight: 1.1, marginBottom: 10, letterSpacing: "-0.02em" }}>
            HAR File<br /><span style={{ color: "#38bdf8" }}>URL Analyser</span>
          </h1>
          <p style={{ color: THEME.textMuted, fontSize: 15, textAlign: "center", maxWidth: 420, lineHeight: 1.7, marginBottom: 40 }}>
            Upload a bank website HAR file. Instantly classifies login, OTP, account, and transaction traffic. All processing stays in your browser.
          </p>
          <div
            className="drop-zone"
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => fileRef.current?.click()}
            style={{ width: "100%", maxWidth: 480, border: `2px dashed ${dragging ? THEME.accent : THEME.border}`, borderRadius: 8, background: dragging ? "#e7f1ff" : THEME.surface, padding: "48px 32px", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, cursor: "pointer" }}
          >
            <div style={{ fontSize: 40, color: dragging ? "#38bdf8" : "#334155" }}>⬆</div>
            <div style={{ fontSize: 16, fontWeight: 600, color: THEME.text }}>Drop your .har file here</div>
            <div style={{ fontSize: 13, color: THEME.textMuted }}>or click to browse</div>
            <input ref={fileRef} type="file" accept=".har,application/json" onChange={onFileChange} style={{ display: "none" }} />
          </div>
          {error && <div style={{ marginTop: 16, color: "#f87171", fontSize: 13, textAlign: "center" }}>{error}</div>}
          <div style={{ marginTop: 48, display: "flex", gap: 32, flexWrap: "wrap", justifyContent: "center" }}>
            {[["Auth & Login", "#10b981"], ["OTP & 2FA", "#f59e0b"], ["Account Data", "#3b82f6"], ["Transactions", "#ec4899"]].map(([label, color]) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <div style={{ width: 6, height: 6, borderRadius: "50%", background: color }} />
                <span style={{ fontSize: 12, color: "#64748b" }}>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <style>{styles}</style>
      <div style={{ height: "100vh", background: THEME.bg, display: "flex", flexDirection: "column", fontFamily: "system-ui, -apple-system, sans-serif", overflow: "hidden" }}>
        {/* Header */}
        <div style={{ padding: "16px 24px", borderBottom: `1px solid ${THEME.border}`, display: "flex", alignItems: "center", gap: 16, flexShrink: 0, background: THEME.headerBg }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 22, fontWeight: 700, color: THEME.text }}>HAR Viewer</span>
          </div>
          <div style={{ fontSize: 12, color: THEME.textMuted, fontFamily: "var(--mono, ui-monospace, monospace)", background: THEME.bg, padding: "4px 10px", borderRadius: 4, border: `1px solid ${THEME.border}` }}>{fileName}</div>
          <div style={{ flex: 1 }} />
          {/* Summary pills */}
          {[
            { label: "Total", val: entries.length, color: "#94a3b8" },
            { label: "Critical", val: critical, color: "#f87171" },
            { label: "Noise", val: totalNoise, color: "#475569" },
          ].map(({ label, val, color }) => (
            <div key={label} style={{ display: "flex", alignItems: "center", gap: 5 }}>
              <span style={{ fontSize: 11, color: THEME.textMuted }}>{label}</span>
              <span style={{ fontSize: 13, fontWeight: 800, color, fontFamily: "'JetBrains Mono', monospace" }}>{val}</span>
            </div>
          ))}
          <button
            onClick={onCleanse}
            disabled={cleansableCount === 0}
            title={cleansableCount === 0 ? "No static assets left (CSS, JS, octet-stream, .js/.svg/.png)" : `Remove ${cleansableCount} static ${cleansableCount === 1 ? "asset" : "assets"} (CSS, JS, octet-stream, .js, .svg, .png)`}
            style={{
              background: cleansableCount === 0 ? "#0a0f1a" : "#1a1208",
              border: `1px solid ${cleansableCount === 0 ? "#1e293b" : "#b4530940"}`,
              color: cleansableCount === 0 ? "#475569" : "#fbbf24",
              cursor: cleansableCount === 0 ? "not-allowed" : "pointer",
              padding: "5px 12px",
              borderRadius: 6,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.04em",
            }}
          >
            Cleanse{cleansableCount > 0 ? ` (${cleansableCount})` : ""}
          </button>
          <button onClick={exportCSV} style={{ background: THEME.surface, border: `1px solid ${THEME.accent}`, color: THEME.accent, cursor: "pointer", padding: "5px 12px", borderRadius: 6, fontSize: 11, fontWeight: 700, letterSpacing: "0.04em" }}>
            Export CSV
          </button>
          <button onClick={() => { setEntries([]); setFileName(null); setCleanseNotice(null); }} style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, color: THEME.textMuted, cursor: "pointer", padding: "5px 10px", borderRadius: 6, fontSize: 11 }}>
            New file
          </button>
        </div>

        {/* Stats bar */}
        <div style={{ padding: "10px 20px", borderBottom: `1px solid ${THEME.border}`, display: "flex", gap: 10, flexShrink: 0, flexWrap: "wrap", background: THEME.surface }}>
          {Object.entries(CATEGORIES).filter(([k]) => k !== "noise").map(([key, def]) => (
            <div key={key} style={{ display: "flex", alignItems: "center", gap: 6, background: def.bg, border: `1px solid ${def.border}40`, borderRadius: 6, padding: "4px 10px" }}>
              <span style={{ fontSize: 11, color: def.color, fontWeight: 700 }}>{counts[key] || 0}</span>
              <span style={{ fontSize: 11, color: def.color + "aa" }}>{def.label}</span>
            </div>
          ))}
          <div style={{ display: "flex", alignItems: "center", gap: 6, background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 6, padding: "4px 10px" }}>
            <span style={{ fontSize: 11, color: THEME.textMuted, fontWeight: 700 }}>{totalNoise}</span>
            <span style={{ fontSize: 11, color: THEME.textLight }}>Noise filtered</span>
          </div>
        </div>

        {cleanseNotice && (
          <div style={{ padding: "8px 20px", borderBottom: `1px solid ${THEME.border}`, background: "#fff3cd", color: "#856404", fontSize: 12, fontFamily: "var(--mono, ui-monospace, monospace)" }}>
            {cleanseNotice}
          </div>
        )}

        {/* Toolbar */}
        <div style={{ padding: "8px 20px", borderBottom: `1px solid ${THEME.border}`, display: "flex", alignItems: "center", gap: 12, flexShrink: 0, background: THEME.surface }}>
          <div style={{ display: "flex", gap: 2 }}>
            {TABS.map((t) => {
              const def = CATEGORIES[t.id];
              const active = filter === t.id;
              return (
                <button key={t.id} className="tab-btn" onClick={() => setFilter(t.id)}
                  style={{ background: active ? THEME.rowSelected : "transparent", border: `1px solid ${active ? THEME.accent : "transparent"}`, color: active ? THEME.accent : THEME.textMuted, cursor: "pointer", padding: "5px 12px", borderRadius: 6, fontSize: 11, fontWeight: 600 }}>
                  {t.label}
                  {t.id !== "all" && <span style={{ marginLeft: 5, opacity: 0.7 }}>{counts[t.id] || 0}</span>}
                </button>
              );
            })}
          </div>
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search URLs..." style={{ flex: 1, maxWidth: 480, background: THEME.surface, border: `1px solid ${THEME.border}`, color: THEME.text, padding: "5px 12px", borderRadius: 6, fontSize: 12, fontFamily: "'JetBrains Mono', monospace", outline: "none" }} />
          <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer", fontSize: 11, color: THEME.textMuted }}>
            <input type="checkbox" checked={showNoise} onChange={(e) => setShowNoise(e.target.checked)} />
            Show noise
          </label>
          <span style={{ fontSize: 11, color: THEME.textLight }}>{filtered.length} entries</span>
        </div>

        {/* Main content */}
        <div style={{ flex: 1, display: "flex", overflow: "hidden", position: "relative" }}>
          {/* Table */}
          <div style={{ flex: 1, overflow: "auto", minWidth: 0 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
              <thead>
                <tr style={{ background: THEME.surface, position: "sticky", top: 0, zIndex: 2, borderBottom: `2px solid ${THEME.border}` }}>
                  {[
                    { key: "#", width: 48 },
                    { key: "URL", width: "auto" },
                    { key: "Method", width: 80 },
                    { key: "Status", width: 90 },
                    { key: "Type", width: 140 },
                  ].map(({ key, width }) => (
                    <th key={key} style={{ padding: "10px 12px", textAlign: "left", fontSize: 12, fontWeight: 600, color: THEME.textMuted, borderBottom: `1px solid ${THEME.border}`, whiteSpace: "nowrap", width }}>{key}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map((e, rowIndex) => {
                  const isSelected = selected?.id === e.id;
                  return (
                    <tr key={e.id} className="row-hover" onClick={() => setSelected(isSelected ? null : e)}
                      style={{ background: isSelected ? THEME.rowSelected : THEME.surface, borderBottom: `1px solid ${THEME.borderLight}` }}>
                      <td style={{ padding: "8px 12px", color: THEME.textMuted, fontFamily: "var(--mono, ui-monospace, monospace)", fontSize: 13 }}>{rowIndex + 1}</td>
                      <td style={{ padding: "8px 12px", maxWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontFamily: "var(--mono, ui-monospace, monospace)", fontSize: 13, color: THEME.text }} title={e.url}>{getUrlPath(e.url)}</td>
                      <td style={{ padding: "8px 12px", whiteSpace: "nowrap", fontFamily: "var(--mono, ui-monospace, monospace)", fontSize: 13, color: THEME.text }}>{e.method}</td>
                      <td style={{ padding: "8px 12px", whiteSpace: "nowrap" }}><StatusCell status={e.status} /></td>
                      <td style={{ padding: "8px 12px", whiteSpace: "nowrap", fontFamily: "var(--mono, ui-monospace, monospace)", fontSize: 13, color: THEME.textMuted }} title={e.mimeType}>{formatMimeType(e.mimeType)}</td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr><td colSpan={5} style={{ padding: 40, textAlign: "center", color: THEME.textLight, fontSize: 13 }}>No entries match the current filter</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Detail panel */}
          {selected && (
            <DetailPanel entry={selected} onClose={() => setSelected(null)} showSensitive={showSensitive} setShowSensitive={setShowSensitive} />
          )}
        </div>
      </div>
    </>
  );
}
