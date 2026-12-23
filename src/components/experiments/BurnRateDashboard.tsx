import { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence, useInView } from "framer-motion";
import { Zap, RotateCcw } from "lucide-react";

// A production-shaped SLO + burn-rate dashboard, driven by a simulated
// request stream so you can actually see the alert policies fire. Loosely
// follows the Google SRE Workbook's multi-window multi-burn-rate approach
// (fast burn pages, slow burn tickets, dual windows prevent flapping).
//
// Simulation tick = 1 second wall clock = 1 simulated minute. History
// buffer holds 360 ticks (6 simulated hours) so the longest alert window
// has enough data.

const SLO = 0.999;                         // 99.9% availability target
const ERROR_BUDGET = 1 - SLO;              // 0.001 → 0.1% allowed error rate
const BASELINE_ERROR_RATE = 0.0005;        // 0.05% — healthy; burn rate 0.5

const HISTORY_LEN = 360;                   // 6 simulated hours
const CHART_POINTS = 60;                   // last 60 min on the chart

const FAST_BURN = 14.4;                    // page threshold
const SLOW_BURN = 3;                       // ticket threshold

type Tick = { t: number; errorRate: number; burnRate: number };

type Incident = {
  // How many simulated ticks until this incident clears
  remaining: number;
  // Burn-rate multiplier added on top of baseline while active
  magnitude: number;
};

function seedHistory(): Tick[] {
  const now = Date.now();
  const out: Tick[] = [];
  for (let i = HISTORY_LEN - 1; i >= 0; i--) {
    // Slight jitter around baseline so the chart doesn't look dead flat
    const jitter = (Math.random() - 0.5) * BASELINE_ERROR_RATE * 0.4;
    const errorRate = BASELINE_ERROR_RATE + jitter;
    out.push({
      t: now - i * 1000,
      errorRate,
      burnRate: errorRate / ERROR_BUDGET,
    });
  }
  return out;
}

function windowAvgBurn(history: Tick[], points: number): number {
  const slice = history.slice(-Math.min(points, history.length));
  if (slice.length === 0) return 0;
  const sum = slice.reduce((acc, p) => acc + p.burnRate, 0);
  return sum / slice.length;
}

// Policy evaluation: Google-style dual-window requires BOTH windows to
// exceed the burn threshold to fire. One of two → warn.
type PolicyState = "ok" | "warn" | "firing";
function evaluate(short: number, long: number, threshold: number): PolicyState {
  const s = short >= threshold;
  const l = long >= threshold;
  if (s && l) return "firing";
  if (s || l) return "warn";
  return "ok";
}

function formatRunway(budgetRemaining: number, burnRate: number): string {
  if (burnRate <= 0.01) return "—";
  // Budget remaining is a fraction of the 30-day error budget. At burn
  // rate R, the budget drains R× faster than the window allows.
  const daysLeft = (budgetRemaining * 30) / burnRate;
  if (daysLeft >= 30) return "30d+";
  if (daysLeft >= 1) return `${daysLeft.toFixed(1)}d`;
  const hoursLeft = daysLeft * 24;
  if (hoursLeft >= 1) return `${hoursLeft.toFixed(1)}h`;
  return `${(hoursLeft * 60).toFixed(0)}m`;
}

export function BurnRateDashboard() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { margin: "-80px" });
  const [history, setHistory] = useState<Tick[]>(() => seedHistory());
  const [incident, setIncident] = useState<Incident | null>(null);
  const [budget, setBudget] = useState(1.0);

  useEffect(() => {
    if (!inView) return;
    const id = setInterval(() => {
      setIncident((prev) => (prev && prev.remaining > 1 ? { ...prev, remaining: prev.remaining - 1 } : null));
      setHistory((prev) => {
        const jitter = (Math.random() - 0.5) * BASELINE_ERROR_RATE * 0.4;
        const incidentErrorRate = incident ? incident.magnitude * ERROR_BUDGET : 0;
        const errorRate = Math.max(0, BASELINE_ERROR_RATE + jitter + incidentErrorRate);
        const burnRate = errorRate / ERROR_BUDGET;
        const next: Tick = { t: Date.now(), errorRate, burnRate };
        const trimmed = [...prev.slice(-(HISTORY_LEN - 1)), next];
        return trimmed;
      });
      // Budget drains proportional to burn rate. Each tick represents one
      // simulated minute of a 30-day window.
      setBudget((prev) => {
        const lastBurn = incident
          ? (BASELINE_ERROR_RATE + incident.magnitude * ERROR_BUDGET) / ERROR_BUDGET
          : BASELINE_ERROR_RATE / ERROR_BUDGET;
        const drainPerTick = lastBurn / (30 * 24 * 60);
        return Math.max(0, prev - drainPerTick);
      });
    }, 1000);
    return () => clearInterval(id);
  }, [inView, incident]);

  const burn5m = useMemo(() => windowAvgBurn(history, 5), [history]);
  const burn30m = useMemo(() => windowAvgBurn(history, 30), [history]);
  const burn1h = useMemo(() => windowAvgBurn(history, 60), [history]);
  const burn6h = useMemo(() => windowAvgBurn(history, 360), [history]);

  const policies = [
    {
      key: "fast",
      label: "Fast burn · page",
      detail: "5m & 1h ≥ 14.4×",
      state: evaluate(burn5m, burn1h, FAST_BURN),
    },
    {
      key: "slow",
      label: "Slow burn · ticket",
      detail: "30m & 6h ≥ 3×",
      state: evaluate(burn30m, burn6h, SLOW_BURN),
    },
    {
      key: "budget",
      label: "Budget low",
      detail: "< 10% remaining",
      state: (budget < 0.1 ? "firing" : budget < 0.25 ? "warn" : "ok") as PolicyState,
    },
  ];

  const currentSli = useMemo(() => {
    // Rolling SLI over the full 6h window
    const avgErrorRate =
      history.reduce((acc, p) => acc + p.errorRate, 0) / history.length;
    return 1 - avgErrorRate;
  }, [history]);

  const chartData = history.slice(-CHART_POINTS);

  function injectIncident() {
    setIncident({ remaining: 12, magnitude: 20 });
  }
  function resetWindow() {
    setBudget(1.0);
    setHistory(seedHistory());
    setIncident(null);
  }

  return (
    <div ref={ref} className="grid gap-4">
      {/* Header strip */}
      <div className="glass rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="relative inline-flex h-2 w-2">
            <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-70 animate-ping" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
          </span>
          <div>
            <p className="text-sm text-white font-medium">
              <span className="font-mono text-white/60">service:</span> checkout-api
            </p>
            <p className="text-xs text-white/50 font-mono">
              SLO · 99.9% availability · 30d rolling window
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={injectIncident}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass text-xs font-mono text-white/80 hover:text-white hover:bg-white/5 transition"
          >
            <Zap size={13} className="text-amber-300" />
            Inject incident
          </button>
          <button
            type="button"
            onClick={resetWindow}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full glass text-xs font-mono text-white/60 hover:text-white hover:bg-white/5 transition"
          >
            <RotateCcw size={13} />
            Reset window
          </button>
        </div>
      </div>

      {/* Stats row */}
      <div className="grid sm:grid-cols-3 gap-4">
        <StatTile
          label="Current SLI"
          value={`${(currentSli * 100).toFixed(3)}%`}
          sublabel={currentSli >= SLO ? "within target" : "below SLO"}
          tone={currentSli >= SLO ? "ok" : "bad"}
        />
        <StatTile
          label="Error budget remaining"
          value={`${(budget * 100).toFixed(1)}%`}
          sublabel={`of monthly 0.1% budget`}
          tone={budget < 0.1 ? "bad" : budget < 0.25 ? "warn" : "ok"}
        />
        <StatTile
          label="Runway at current burn"
          value={formatRunway(budget, burn1h)}
          sublabel={`burn ${burn1h.toFixed(1)}× over 1h`}
          tone={burn1h >= FAST_BURN ? "bad" : burn1h >= SLOW_BURN ? "warn" : "ok"}
        />
      </div>

      {/* Chart */}
      <div className="glass rounded-2xl p-4 sm:p-5">
        <div className="flex items-baseline justify-between mb-3">
          <p className="text-sm text-white/80 font-medium">
            Burn rate <span className="text-white/40 font-mono">(error rate ÷ budget rate)</span>
          </p>
          <p className="text-xs text-white/40 font-mono">last 60 min</p>
        </div>
        <BurnRateChart data={chartData} />
      </div>

      {/* Alert policies */}
      <div className="grid sm:grid-cols-3 gap-4">
        {policies.map((p) => (
          <PolicyTile key={p.key} label={p.label} detail={p.detail} state={p.state} />
        ))}
      </div>

      <p className="text-xs text-white/40 font-mono leading-relaxed">
        Simulated at 1 real second = 1 simulated minute. Multi-window dual-condition
        alerting per the Google SRE Workbook: a policy fires only when both its short
        and long windows exceed the burn-rate threshold, so a transient spike doesn't
        page you.
      </p>
    </div>
  );
}

function StatTile({
  label,
  value,
  sublabel,
  tone,
}: {
  label: string;
  value: string;
  sublabel: string;
  tone: "ok" | "warn" | "bad";
}) {
  const color =
    tone === "ok" ? "text-emerald-300" :
    tone === "warn" ? "text-amber-300" :
    "text-rose-400";
  return (
    <div className="glass rounded-2xl p-4">
      <p className="text-xs font-mono uppercase tracking-wider text-white/40">{label}</p>
      <AnimatePresence mode="popLayout">
        <motion.p
          key={value}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25 }}
          className={`mt-1 text-2xl font-semibold ${color}`}
        >
          {value}
        </motion.p>
      </AnimatePresence>
      <p className="text-xs text-white/50 mt-1">{sublabel}</p>
    </div>
  );
}

function PolicyTile({
  label,
  detail,
  state,
}: {
  label: string;
  detail: string;
  state: PolicyState;
}) {
  const palette = {
    ok: { dot: "bg-emerald-400", text: "text-emerald-300", border: "border-emerald-400/20" },
    warn: { dot: "bg-amber-400", text: "text-amber-300", border: "border-amber-400/30" },
    firing: { dot: "bg-rose-500", text: "text-rose-300", border: "border-rose-500/40" },
  }[state];
  return (
    <motion.div
      animate={state === "firing" ? { boxShadow: ["0 0 0 0 rgba(244,63,94,0)", "0 0 16px 0 rgba(244,63,94,0.4)", "0 0 0 0 rgba(244,63,94,0)"] } : { boxShadow: "0 0 0 0 rgba(0,0,0,0)" }}
      transition={state === "firing" ? { duration: 1.6, repeat: Infinity } : {}}
      className={`glass rounded-2xl p-4 border ${palette.border}`}
    >
      <div className="flex items-center gap-2">
        <span className="relative inline-flex h-2.5 w-2.5">
          {state === "firing" && (
            <span className={`absolute inline-flex h-full w-full rounded-full ${palette.dot} opacity-70 animate-ping`} />
          )}
          <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${palette.dot}`} />
        </span>
        <p className={`text-xs font-mono uppercase tracking-wider ${palette.text}`}>
          {state}
        </p>
      </div>
      <p className="mt-2 text-sm text-white font-medium">{label}</p>
      <p className="text-xs text-white/50 font-mono mt-0.5">{detail}</p>
    </motion.div>
  );
}

function BurnRateChart({ data }: { data: Tick[] }) {
  const W = 800;
  const H = 180;
  const PAD_L = 30;
  const PAD_R = 8;
  const PAD_T = 12;
  const PAD_B = 22;
  const innerW = W - PAD_L - PAD_R;
  const innerH = H - PAD_T - PAD_B;

  // Y axis caps at 20× burn rate for readability; higher values clip to top
  const yMax = 20;
  const yFor = (burn: number) =>
    PAD_T + innerH - Math.min(1, burn / yMax) * innerH;
  const xFor = (i: number) =>
    PAD_L + (data.length <= 1 ? innerW : (i / (data.length - 1)) * innerW);

  const linePath = data
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yFor(p.burnRate).toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L ${xFor(data.length - 1).toFixed(1)} ${yFor(0).toFixed(1)} L ${xFor(0).toFixed(1)} ${yFor(0).toFixed(1)} Z`;

  const currentBurn = data.length > 0 ? data[data.length - 1].burnRate : 0;
  const lineColor =
    currentBurn >= FAST_BURN ? "#f43f5e" :
    currentBurn >= SLOW_BURN ? "#fbbf24" :
    "#22d3ee";

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Burn rate over time">
      <defs>
        <linearGradient id="burnArea" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={lineColor} stopOpacity="0.3" />
          <stop offset="100%" stopColor={lineColor} stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Threshold lines */}
      {[
        { y: 1, label: "1× (budget)", color: "rgba(255,255,255,0.15)" },
        { y: SLOW_BURN, label: "3× (ticket)", color: "rgba(251,191,36,0.3)" },
        { y: FAST_BURN, label: "14.4× (page)", color: "rgba(244,63,94,0.35)" },
      ].map((t) => (
        <g key={t.y}>
          <line
            x1={PAD_L} x2={W - PAD_R}
            y1={yFor(t.y)} y2={yFor(t.y)}
            stroke={t.color}
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <text
            x={W - PAD_R - 4}
            y={yFor(t.y) - 4}
            fontSize="9"
            fontFamily="JetBrains Mono Variable, monospace"
            textAnchor="end"
            fill={t.color.replace(/[\d.]+\)$/, "0.75)")}
          >
            {t.label}
          </text>
        </g>
      ))}

      {/* Y-axis ticks */}
      {[0, 5, 10, 15, 20].map((y) => (
        <text
          key={y}
          x={PAD_L - 6}
          y={yFor(y) + 3}
          fontSize="9"
          textAnchor="end"
          fontFamily="JetBrains Mono Variable, monospace"
          fill="rgba(255,255,255,0.25)"
        >
          {y === 20 ? "20+" : String(y)}
        </text>
      ))}

      {/* X-axis label */}
      <text x={PAD_L} y={H - 4} fontSize="9" fontFamily="JetBrains Mono Variable, monospace" fill="rgba(255,255,255,0.3)">
        −60m
      </text>
      <text x={W - PAD_R} y={H - 4} fontSize="9" textAnchor="end" fontFamily="JetBrains Mono Variable, monospace" fill="rgba(255,255,255,0.3)">
        now
      </text>

      {/* Area + line */}
      <path d={areaPath} fill="url(#burnArea)" />
      <path d={linePath} fill="none" stroke={lineColor} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" />

      {/* Current-value dot */}
      {data.length > 0 && (
        <motion.circle
          cx={xFor(data.length - 1)}
          cy={yFor(data[data.length - 1].burnRate)}
          r="3.5"
          fill={lineColor}
          animate={{ r: [3.5, 5, 3.5] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
    </svg>
  );
}
