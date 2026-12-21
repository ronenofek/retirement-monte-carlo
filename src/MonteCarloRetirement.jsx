import { useState, useMemo, useEffect, useCallback } from "react";
import {
  ComposedChart, Area, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar
} from "recharts";

function randNormal(mean, std) {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  const z = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  return mean + z * std;
}

function percentile(sorted, p) {
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx), hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function fmtUSD(n) {
  if (n == null || isNaN(n)) return "—";
  const abs = Math.abs(n);
  if (abs >= 1e6) return (n < 0 ? "-$" : "$") + (abs / 1e6).toFixed(2) + "M";
  if (abs >= 1e3) return (n < 0 ? "-$" : "$") + Math.round(abs / 1e3) + "K";
  return (n < 0 ? "-$" : "$") + Math.round(abs);
}

function runSimulation(p) {
  const ageGap = p.partnerAge - p.yourAge;
  const transitionAge = Math.max(p.medicareAge, p.medicareAge - ageGap);
  const planHorizon = Math.max(p.yourLifeExp, p.partnerLifeExp - ageGap);
  const years = Math.max(1, Math.round(planHorizon - p.yourAge + 1));
  const trials = p.trials;

  const allPaths = new Array(trials);
  let successCount = 0;
  const endingBalances = new Array(trials);

  for (let t = 0; t < trials; t++) {
    let balance = p.startingBalance;
    let cumInfl = 1;
    let failed = false;
    const path = new Array(years);
    for (let i = 0; i < years; i++) {
      const age = p.yourAge + i;
      const partnerAgeNow = age + ageGap;
      const phase = age < p.yourRetireAge ? "Working" : (age < transitionAge ? "Bridge" : "Medicare");

      const inflDraw = Math.max(-0.05, randNormal(p.inflMean, p.inflStd));
      cumInfl *= (1 + inflDraw);

      let contrib = 0;
      if (age < p.yourRetireAge) contrib += p.yourContrib * Math.pow(1 + p.salaryGrowth, i);
      if (partnerAgeNow < p.partnerRetireAge) contrib += p.partnerContrib * Math.pow(1 + p.salaryGrowth, i);

      let spend = 0;
      if (phase === "Bridge") spend = p.bridgeSpend * cumInfl;
      else if (phase === "Medicare") spend = p.medicareSpend * cumInfl;

      let guaranteed = 0;
      if (age >= p.ssYouAge) guaranteed += p.ssYou * cumInfl;
      if (partnerAgeNow >= p.ssPartnerAge) guaranteed += p.ssPartner * cumInfl;
      if (phase !== "Working") guaranteed += p.otherIncome * cumInfl;
      if (phase !== "Working" && age >= p.pensionIncomeAge) guaranteed += p.pensionIncome * cumInfl;

      const netWithdrawal = phase === "Working" ? 0 : Math.max(spend - guaranteed, 0);

      // TODO(taxes, simplified): grosses up each withdrawal by a single blended effective tax
      // rate, redrawn randomly every year (like returns/inflation) rather than assumed fixed —
      // taxMean/taxStd represent both "what's my real blended rate" uncertainty and "what state
      // or country will I actually be living in" uncertainty. This is still a simplification:
      // no account-type buckets (Traditional/Roth/taxable all get the same rate), no real tax
      // brackets, and no RMD logic forcing withdrawals at the required age. See
      // retirement_inputs.md for how to calibrate taxMean/taxStd for your situation.
      const taxRate = netWithdrawal > 0
        ? Math.min(0.6, Math.max(0, randNormal(p.taxMean, p.taxStd)))
        : 0;
      const grossWithdrawal = netWithdrawal > 0 ? netWithdrawal / (1 - taxRate) : 0;

      const retMean = phase === "Working" ? p.retPreMean : p.retPostMean;
      const retStd = phase === "Working" ? p.retPreStd : p.retPostStd;
      const ret = randNormal(retMean, retStd);
      const growth = phase === "Working" ? (balance + contrib / 2) * ret : Math.max(balance, 0) * ret;

      balance = balance + contrib + growth - grossWithdrawal;
      if (balance <= 0) {
        balance = 0;
        if (phase !== "Working") failed = true;
      }
      path[i] = balance;
    }
    allPaths[t] = path;
    endingBalances[t] = path[years - 1];
    if (!failed) successCount++;
  }

  const byYear = [];
  for (let i = 0; i < years; i++) {
    const vals = allPaths.map(p2 => p2[i]).sort((a, b) => a - b);
    byYear.push({
      age: p.yourAge + i,
      p10: percentile(vals, 0.10),
      p25: percentile(vals, 0.25),
      p50: percentile(vals, 0.50),
      p75: percentile(vals, 0.75),
      p90: percentile(vals, 0.90),
    });
  }

  const sortedEnding = [...endingBalances].sort((a, b) => a - b);
  const binCount = 20;
  const maxEnd = sortedEnding[sortedEnding.length - 1] || 1;
  const binSize = maxEnd / binCount || 1;
  const bins = new Array(binCount).fill(0);
  endingBalances.forEach(v => {
    let idx = Math.floor(v / binSize);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    bins[idx]++;
  });
  const histogram = bins.map((count, i) => ({
    bin: fmtUSD(i * binSize),
    count,
  }));

  return {
    successRate: successCount / trials,
    medianEnding: percentile(sortedEnding, 0.5),
    p10Ending: percentile(sortedEnding, 0.10),
    p90Ending: percentile(sortedEnding, 0.90),
    byYear,
    histogram,
    transitionAge,
    planHorizon,
  };
}

const DEFAULTS = {
  yourAge: 60, yourRetireAge: 62, yourLifeExp: 95,
  partnerAge: 55, partnerRetireAge: 65, partnerLifeExp: 95,
  startingBalance: 600000,
  yourContrib: 24000, partnerContrib: 12000, salaryGrowth: 0.03,
  retPreMean: 0.06, retPreStd: 0.12,
  retPostMean: 0.045, retPostStd: 0.08,
  inflMean: 0.03, inflStd: 0.01,
  taxMean: 0.18, taxStd: 0.06,
  ssYou: 30000, ssYouAge: 67,
  ssPartner: 24000, ssPartnerAge: 67,
  otherIncome: 0,
  pensionIncome: 0, pensionIncomeAge: 67,
  medicareAge: 65,
  bridgeSpend: 95000, medicareSpend: 80000,
  trials: 2000,
};

function Field({ label, value, onChange, min, max, step, type = "range", suffix, mono }) {
  return (
    <div className="field">
      <div className="field-row">
        <span className="field-label">{label}</span>
        <span className={"field-value" + (mono ? " mono" : "")}>
          {suffix === "%" ? (value * 100).toFixed(1) + "%" : (suffix === "$" ? fmtUSD(value) : value)}
        </span>
      </div>
      {type === "range" ? (
        <input
          type="range" min={min} max={max} step={step} value={value}
          onChange={e => onChange(parseFloat(e.target.value))}
          className="slider"
        />
      ) : (
        <input
          type="number" value={value} step={step}
          onChange={e => onChange(parseFloat(e.target.value) || 0)}
          className="num-input"
        />
      )}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <div className="section">
      <div className="section-title">{title}</div>
      <div className="section-body">{children}</div>
    </div>
  );
}

const INPUTS_FILE = "/retirement_inputs.json";

export default function MonteCarloRetirement() {
  const [p, setP] = useState(DEFAULTS);
  const set = (key) => (val) => setP(prev => ({ ...prev, [key]: val }));

  // fileStatus: "loading" | "loaded" | "missing" | "error"
  const [fileStatus, setFileStatus] = useState("loading");
  // saveStatus: "idle" | "saving" | "saved" | "error"
  const [saveStatus, setSaveStatus] = useState("idle");

  const loadFromFile = useCallback(() => {
    setFileStatus("loading");
    fetch(INPUTS_FILE, { cache: "no-store" })
      .then(r => { if (!r.ok) throw new Error("not found"); return r.json(); })
      .then(data => {
        setP(prev => ({ ...prev, ...data }));
        setFileStatus("loaded");
      })
      .catch(() => setFileStatus("missing"));
  }, []);

  useEffect(() => { loadFromFile(); }, [loadFromFile]);

  const saveToFile = useCallback(() => {
    setSaveStatus("saving");
    fetch("/api/save-inputs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(p),
    })
      .then(r => { if (!r.ok) throw new Error("save failed"); return r.json(); })
      .then(() => {
        setSaveStatus("saved");
        setTimeout(() => setSaveStatus("idle"), 2000);
      })
      .catch(() => setSaveStatus("error"));
  }, [p]);

  const result = useMemo(() => runSimulation(p), [p]);

  const successPct = (result.successRate * 100).toFixed(0);
  const successColor = result.successRate >= 0.85 ? "var(--teal)" : result.successRate >= 0.65 ? "var(--amber)" : "var(--red)";

  return (
    <div className="mc-root">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap');

        .mc-root {
          --bg: #0F1720;
          --panel: #16212C;
          --panel-2: #1C2836;
          --border: #24313F;
          --text: #E8ECEF;
          --muted: #8B98A5;
          --teal: #4FD1C5;
          --amber: #F2994A;
          --red: #E5654E;
          --teal-fill: rgba(79,209,197,0.14);
          --teal-fill-2: rgba(79,209,197,0.28);
          font-family: 'Inter', sans-serif;
          background: var(--bg);
          color: var(--text);
          border-radius: 12px;
          padding: 28px;
          min-height: 100%;
        }
        .mc-header { margin-bottom: 20px; }
        .mc-title {
          font-family: 'Space Grotesk', sans-serif;
          font-weight: 700;
          font-size: 26px;
          letter-spacing: -0.02em;
          margin: 0;
        }
        .mc-sub {
          color: var(--muted);
          font-size: 13.5px;
          margin-top: 4px;
        }
        .mc-layout {
          display: grid;
          grid-template-columns: 300px 1fr;
          gap: 20px;
          align-items: start;
        }
        @media (max-width: 860px) {
          .mc-layout { grid-template-columns: 1fr; }
        }
        .sidebar {
          background: var(--panel);
          border: 1px solid var(--border);
          border-radius: 10px;
          padding: 16px;
          max-height: 900px;
          overflow-y: auto;
        }
        .section { margin-bottom: 18px; }
        .section:last-child { margin-bottom: 0; }
        .section-title {
          font-family: 'Space Grotesk', sans-serif;
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--teal);
          margin-bottom: 10px;
          padding-bottom: 6px;
          border-bottom: 1px solid var(--border);
        }
        .field { margin-bottom: 12px; }
        .field-row {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
          margin-bottom: 4px;
        }
        .field-label { font-size: 12.5px; color: var(--text); }
        .field-value {
          font-size: 12.5px; color: var(--muted);
        }
        .field-value.mono { font-family: 'IBM Plex Mono', monospace; }
        .slider {
          width: 100%;
          -webkit-appearance: none;
          height: 4px;
          border-radius: 2px;
          background: var(--border);
          outline: none;
        }
        .slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          width: 14px; height: 14px;
          border-radius: 50%;
          background: var(--teal);
          cursor: pointer;
          border: 2px solid var(--bg);
        }
        .slider::-moz-range-thumb {
          width: 14px; height: 14px;
          border-radius: 50%;
          background: var(--teal);
          cursor: pointer;
          border: 2px solid var(--bg);
        }
        .num-input {
          width: 100%;
          background: var(--panel-2);
          border: 1px solid var(--border);
          color: var(--text);
          font-family: 'IBM Plex Mono', monospace;
          font-size: 13px;
          padding: 6px 8px;
          border-radius: 6px;
          outline: none;
        }
        .num-input:focus { border-color: var(--teal); }
        .main { display: flex; flex-direction: column; gap: 16px; }
        .stat-strip {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 12px;
        }
        @media (max-width: 700px) {
          .stat-strip { grid-template-columns: repeat(2, 1fr); }
        }
        .stat-card {
          background: var(--panel);
          border: 1px solid var(--border);
          border-radius: 10px;
          padding: 14px 16px;
        }
        .stat-label {
          font-size: 10.5px;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--muted);
          margin-bottom: 6px;
        }
        .stat-value {
          font-family: 'Space Grotesk', sans-serif;
          font-size: 24px;
          font-weight: 700;
        }
        .stat-value.small { font-size: 19px; font-family: 'IBM Plex Mono', monospace; font-weight: 500;}
        .chart-panel {
          background: var(--panel);
          border: 1px solid var(--border);
          border-radius: 10px;
          padding: 16px;
        }
        .chart-title {
          font-family: 'Space Grotesk', sans-serif;
          font-size: 14px;
          font-weight: 700;
          margin-bottom: 2px;
        }
        .chart-caption {
          font-size: 11.5px;
          color: var(--muted);
          margin-bottom: 10px;
        }
        .legend-row {
          display: flex; gap: 16px; margin-top: 8px; flex-wrap: wrap;
        }
        .legend-item {
          display: flex; align-items: center; gap: 6px;
          font-size: 11px; color: var(--muted);
        }
        .legend-swatch { width: 10px; height: 10px; border-radius: 2px; }
        .charts-row {
          display: grid;
          grid-template-columns: 2fr 1fr;
          gap: 16px;
        }
        @media (max-width: 860px) {
          .charts-row { grid-template-columns: 1fr; }
        }
        .custom-tooltip {
          background: var(--panel-2);
          border: 1px solid var(--border);
          border-radius: 6px;
          padding: 8px 10px;
          font-size: 12px;
        }
        .trials-btns { display: flex; gap: 6px; }
        .trials-btn {
          flex: 1;
          background: var(--panel-2);
          border: 1px solid var(--border);
          color: var(--muted);
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11.5px;
          padding: 6px 0;
          border-radius: 6px;
          cursor: pointer;
        }
        .trials-btn.active {
          border-color: var(--teal);
          color: var(--teal);
          background: rgba(79,209,197,0.08);
        }
        .file-status {
          margin-top: 8px;
          font-size: 11px;
          color: var(--muted);
        }
        .caveat-banner {
          background: rgba(242,153,74,0.1);
          border: 1px solid rgba(242,153,74,0.35);
          border-radius: 8px;
          padding: 10px 14px;
          font-size: 12px;
          color: var(--text);
          margin-bottom: 16px;
          line-height: 1.5;
        }
        .caveat-banner b { color: var(--amber); }
      `}</style>

      <div className="mc-header">
        <h1 className="mc-title">Retirement Monte Carlo</h1>
        <div className="mc-sub">
          {p.trials.toLocaleString()} simulated futures · random annual returns instead of one fixed average · plan horizon age {result.planHorizon}
        </div>
        <div className="caveat-banner">
          <b>Taxes are simplified.</b> Withdrawals are grossed up by a single blended effective tax rate, redrawn randomly each year
          (see "Taxes on withdrawals" — the uncertainty band is meant to cover both "what's my real rate" and "what state/country will
          I be living in"). It still doesn't distinguish Traditional/Roth/taxable account types, doesn't use real tax brackets, and has
          no RMD logic forcing withdrawals at the required age — treat results as directional, not exact. See <code>retirement_inputs.md</code>.
        </div>
      </div>

      <div className="mc-layout">
        <div className="sidebar">
          <Section title="You & Partner">
            <Field label="Your age" value={p.yourAge} onChange={set("yourAge")} min={30} max={80} step={1} />
            <Field label="Your retirement age" value={p.yourRetireAge} onChange={set("yourRetireAge")} min={p.yourAge} max={80} step={1} />
            <Field label="Your life expectancy" value={p.yourLifeExp} onChange={set("yourLifeExp")} min={p.yourRetireAge} max={105} step={1} />
            <Field label="Partner's age" value={p.partnerAge} onChange={set("partnerAge")} min={30} max={80} step={1} />
            <Field label="Partner's retirement age" value={p.partnerRetireAge} onChange={set("partnerRetireAge")} min={p.partnerAge} max={80} step={1} />
            <Field label="Partner's life expectancy" value={p.partnerLifeExp} onChange={set("partnerLifeExp")} min={p.partnerRetireAge} max={105} step={1} />
            <Field label="Medicare eligibility age" value={p.medicareAge} onChange={set("medicareAge")} min={60} max={70} step={1} />
          </Section>

          <Section title="Savings">
            <Field label="Starting investable balance" value={p.startingBalance} onChange={set("startingBalance")} type="number" step={5000} mono />
            <Field label="Your annual contribution" value={p.yourContrib} onChange={set("yourContrib")} type="number" step={1000} mono />
            <Field label="Partner's annual contribution" value={p.partnerContrib} onChange={set("partnerContrib")} type="number" step={1000} mono />
            <Field label="Salary growth" value={p.salaryGrowth} onChange={set("salaryGrowth")} min={0} max={0.08} step={0.005} suffix="%" />
          </Section>

          <Section title="Market Assumptions">
            <Field label="Return, pre-retirement (avg)" value={p.retPreMean} onChange={set("retPreMean")} min={-0.02} max={0.12} step={0.005} suffix="%" />
            <Field label="Volatility, pre-retirement" value={p.retPreStd} onChange={set("retPreStd")} min={0.02} max={0.25} step={0.005} suffix="%" />
            <Field label="Return, post-retirement (avg)" value={p.retPostMean} onChange={set("retPostMean")} min={-0.02} max={0.10} step={0.005} suffix="%" />
            <Field label="Volatility, post-retirement" value={p.retPostStd} onChange={set("retPostStd")} min={0.01} max={0.20} step={0.005} suffix="%" />
            <Field label="Inflation (avg)" value={p.inflMean} onChange={set("inflMean")} min={0} max={0.08} step={0.0025} suffix="%" />
            <Field label="Inflation volatility" value={p.inflStd} onChange={set("inflStd")} min={0} max={0.04} step={0.0025} suffix="%" />
          </Section>

          <Section title="Taxes on withdrawals">
            <Field label="Effective tax rate (avg)" value={p.taxMean} onChange={set("taxMean")} min={0} max={0.40} step={0.01} suffix="%" />
            <Field label="Tax rate uncertainty (std dev)" value={p.taxStd} onChange={set("taxStd")} min={0} max={0.20} step={0.01} suffix="%" />
          </Section>

          <Section title="Retirement Income">
            <Field label="Social Security — you" value={p.ssYou} onChange={set("ssYou")} type="number" step={1000} mono />
            <Field label="SS start age — you" value={p.ssYouAge} onChange={set("ssYouAge")} min={62} max={70} step={1} />
            <Field label="Social Security — partner" value={p.ssPartner} onChange={set("ssPartner")} type="number" step={1000} mono />
            <Field label="SS start age — partner" value={p.ssPartnerAge} onChange={set("ssPartnerAge")} min={62} max={70} step={1} />
            <Field label="Other income (annual)" value={p.otherIncome} onChange={set("otherIncome")} type="number" step={1000} mono />
            <Field label="Pension income (annual)" value={p.pensionIncome} onChange={set("pensionIncome")} type="number" step={1000} mono />
            <Field label="Pension start age" value={p.pensionIncomeAge} onChange={set("pensionIncomeAge")} min={60} max={75} step={1} />
          </Section>

          <Section title="Spending">
            <Field label="Bridge phase (annual, today's $)" value={p.bridgeSpend} onChange={set("bridgeSpend")} type="number" step={2000} mono />
            <Field label="Medicare & SS phase (annual)" value={p.medicareSpend} onChange={set("medicareSpend")} type="number" step={2000} mono />
          </Section>

          <Section title="Simulation">
            <div className="trials-btns">
              {[500, 1000, 2000, 5000].map(n => (
                <button key={n} className={"trials-btn" + (p.trials === n ? " active" : "")}
                  onClick={() => set("trials")(n)}>{n.toLocaleString()}</button>
              ))}
            </div>
          </Section>

          <Section title="Data file">
            <div className="trials-btns">
              <button className="trials-btn" onClick={loadFromFile}>Load</button>
              <button className="trials-btn" onClick={saveToFile}>Save</button>
            </div>
            <div className="file-status">
              {fileStatus === "loading" && "Loading retirement_inputs.json…"}
              {fileStatus === "loaded" && "Loaded from retirement_inputs.json"}
              {fileStatus === "missing" && "No file found — using built-in defaults"}
              {fileStatus === "error" && "Couldn't read the file"}
              {saveStatus === "saving" && " · Saving…"}
              {saveStatus === "saved" && " · Saved ✓"}
              {saveStatus === "error" && " · Save failed (dev server only — run npm run dev)"}
            </div>
          </Section>
        </div>

        <div className="main">
          <div className="stat-strip">
            <div className="stat-card">
              <div className="stat-label">Success rate</div>
              <div className="stat-value" style={{ color: successColor }}>{successPct}%</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Median balance at horizon</div>
              <div className="stat-value small">{fmtUSD(result.medianEnding)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Bad case (10th pct.)</div>
              <div className="stat-value small">{fmtUSD(result.p10Ending)}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Good case (90th pct.)</div>
              <div className="stat-value small">{fmtUSD(result.p90Ending)}</div>
            </div>
          </div>

          <div className="chart-panel">
            <div className="chart-title">Range of outcomes over time</div>
            <div className="chart-caption">
              Each band shows where {p.trials.toLocaleString()} simulated retirements landed each year — not one path, a range of possible futures.
            </div>
            <ResponsiveContainer width="100%" height={340}>
              <ComposedChart data={result.byYear} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#24313F" vertical={false} />
                <XAxis dataKey="age" tick={{ fill: "#8B98A5", fontSize: 11 }} axisLine={{ stroke: "#24313F" }} tickLine={false} />
                <YAxis tickFormatter={fmtUSD} tick={{ fill: "#8B98A5", fontSize: 11 }} axisLine={{ stroke: "#24313F" }} tickLine={false} width={56} />
                <Tooltip content={({ active, payload, label }) => {
                  if (!active || !payload || !payload.length) return null;
                  const d = payload[0].payload;
                  return (
                    <div className="custom-tooltip">
                      <div style={{ color: "#8B98A5", marginBottom: 4 }}>Age {label}</div>
                      <div>90th: <b>{fmtUSD(d.p90)}</b></div>
                      <div>Median: <b style={{ color: "#4FD1C5" }}>{fmtUSD(d.p50)}</b></div>
                      <div>10th: <b>{fmtUSD(d.p10)}</b></div>
                    </div>
                  );
                }} />
                <Area type="monotone" dataKey="p90" stroke="none" fill="var(--teal-fill)" />
                <Area type="monotone" dataKey="p10" stroke="none" fill="var(--bg)" fillOpacity={1} />
                <Area type="monotone" dataKey="p75" stroke="none" fill="var(--teal-fill-2)" />
                <Area type="monotone" dataKey="p25" stroke="none" fill="var(--bg)" fillOpacity={1} />
                <Line type="monotone" dataKey="p50" stroke="#4FD1C5" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
            <div className="legend-row">
              <div className="legend-item"><span className="legend-swatch" style={{ background: "rgba(79,209,197,0.14)" }} /> 10th–90th percentile</div>
              <div className="legend-item"><span className="legend-swatch" style={{ background: "rgba(79,209,197,0.28)" }} /> 25th–75th percentile</div>
              <div className="legend-item"><span className="legend-swatch" style={{ background: "#4FD1C5" }} /> Median path</div>
            </div>
          </div>

          <div className="charts-row">
            <div className="chart-panel">
              <div className="chart-title">Distribution of outcomes at plan horizon</div>
              <div className="chart-caption">How much is left (or not) at age {result.planHorizon}, across all simulations.</div>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={result.histogram} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <XAxis dataKey="bin" tick={{ fill: "#8B98A5", fontSize: 9 }} axisLine={{ stroke: "#24313F" }} tickLine={false} interval={2} />
                  <YAxis tick={{ fill: "#8B98A5", fontSize: 10 }} axisLine={{ stroke: "#24313F" }} tickLine={false} width={28} />
                  <Tooltip content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    return <div className="custom-tooltip">{payload[0].payload.count} simulations near {payload[0].payload.bin}</div>;
                  }} />
                  <Bar dataKey="count" fill="#4FD1C5" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="chart-panel">
              <div className="chart-title">Read this like an analyst</div>
              <div className="chart-caption" style={{ marginBottom: 8 }}>
                Your Excel model shows one line. This shows the shape of your actual risk.
              </div>
              <div style={{ fontSize: 12.5, color: "var(--muted)", lineHeight: 1.6 }}>
                • Bridge → Medicare/SS transition lands at your age <b style={{ color: "var(--text)" }}>{result.transitionAge}</b>.<br />
                • A <b style={{ color: successColor }}>{successPct}%</b> success rate means that share of simulated markets never ran the balance to zero before age {result.planHorizon}.<br />
                • Widen volatility sliders to see how much the bands flare — that flare is the risk your spreadsheet's single average return can't show.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
