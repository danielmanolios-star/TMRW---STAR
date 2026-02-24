import { useState, useMemo } from "react";
import {
  Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, Area, ComposedChart,
} from "recharts";

// ─── Types ───────────────────────────────────────────────────────────────────

interface ModelInputs {
  preExistingCustomers: number;
  preExistingJourneyMonth: number;
  churnRate: number;
  monthlyNewCustomers: number[];
  totalActivePatients: number[];
  monthNames: string[];
  year2MonthlyNewCustomers: number[];
  year3MonthlyNewCustomers: number[];
}

interface InventoryInputs {
  epigeneticKitsPerPatient: number;
  greenKitWastage: number;
  redStartingInventory: number;
  greenStartingInventory: number;
  leadTimeMonths: number;
  redOrderSchedule: number[];
  greenOrderSchedule: number[];
  prePlacedOrders: PrePlacedOrder[];
}

interface PrePlacedOrder {
  arrivalMonth: number;
  red: number;
  green: number;
}

interface PatientActivity {
  id: number;
  phase: string;
  activity: string;
  role: string;
  mins: number[];
}

interface RetestBreakdown {
  T: number;
  source: "cohort" | "pre-existing";
  cohortMonth?: number;
  kits: number;
}

interface ForecastRow {
  m: number;
  year: number;
  monthName: string;
  shortName: string;
  newCustomers: number;
  totalActivePatients: number;
  redOnboarding: number;
  redRetest: number;
  totalRedKits: number;
  totalGreenKits: number;
  redInventoryClosing: number;
  greenInventoryClosing: number;
  retestBreakdown: RetestBreakdown[];
}

// ─── Seed data ────────────────────────────────────────────────────────────────

const INITIAL_MODEL_INPUTS: ModelInputs = {
  preExistingCustomers: 166,
  preExistingJourneyMonth: 7,
  churnRate: 0.03,
  monthlyNewCustomers: [43, 55, 71, 92, 119, 153, 197, 260, 330, 422, 543, 700],
  totalActivePatients: [209, 264, 336, 428, 540, 685, 873, 1112, 1426, 1828, 2346, 3015],
  monthNames: ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"],
  year2MonthlyNewCustomers: [820, 950, 1080, 1200, 1320, 1430, 1530, 1620, 1700, 1770, 1830, 1880],
  year3MonthlyNewCustomers: [1920, 1960, 1990, 2020, 2050, 2070, 2090, 2110, 2130, 2145, 2160, 2175],
};

const INITIAL_INVENTORY_INPUTS: InventoryInputs = {
  epigeneticKitsPerPatient: 1.05,
  greenKitWastage: 1.01,
  redStartingInventory: 500,
  greenStartingInventory: 500,
  leadTimeMonths: 4,
  redOrderSchedule:   [0,0,0,0,0,0,0,0,0,0,0,0],
  greenOrderSchedule: [0,0,0,0,0,0,0,0,0,0,0,0],
  prePlacedOrders: [
    { arrivalMonth: 2, red: 1000, green: 1000 },
  ],
};

const PATIENT_ACTIVITIES: PatientActivity[] = [
  { id: 13, phase: "Re-testing (3x p.a.)", activity: "4-month clinical framework results analysis", role: "Integrative Clinician", mins: [0,0,0,0,0,20,0,0,0,20,0,0] },
  { id: 14, phase: "Re-testing (3x p.a.)", activity: "4-month results analysis and follow up — medical", role: "GP/NP", mins: [0,0,0,0,0,10,0,0,0,10,0,0] },
  { id: 15, phase: "Re-testing (3x p.a.)", activity: "New plan and dashboard creation", role: "Integrative Clinician", mins: [0,0,0,0,0,15,0,0,0,15,0,0] },
  { id: 16, phase: "Re-testing (3x p.a.)", activity: "4-monthly TMRW insights and results session", role: "Integrative Clinician", mins: [0,0,0,0,0,30,0,0,0,30,0,0] },
];

// ─── Colour tokens ────────────────────────────────────────────────────────────

const C = {
  totalRed:   "#cc0000",
  onboarding: "#ff8080",
  retests:    "#ff8080",
  totalGreen: "#2e7d32",
};

// ─── Core logic ───────────────────────────────────────────────────────────────

function deriveRetestSequence(activities: PatientActivity[]): number[] {
  const retestPhase = activities.filter(a => a.phase.startsWith("Re-testing"));
  const activeMonths = new Set<number>();
  retestPhase.forEach(act => act.mins.forEach((m, i) => { if (m > 0) activeMonths.add(i + 1); }));
  const sorted = [...activeMonths].sort((a, b) => a - b);
  if (sorted.length < 2) return [1, ...sorted];
  const gap = sorted[1] - sorted[0];
  const sequence = [1];
  let next = sorted[0];
  while (next <= 60) { sequence.push(next); next += gap; }
  return sequence;
}

function buildNewCustomerSeries(mi: ModelInputs, years: number): number[] {
  const s = [...mi.monthlyNewCustomers];
  if (years >= 2) s.push(...mi.year2MonthlyNewCustomers);
  if (years >= 3) s.push(...mi.year3MonthlyNewCustomers);
  return s;
}

function buildActivePatientSeries(newSeries: number[], churnRate: number, preExisting: number): number[] {
  const out: number[] = [];
  let active = preExisting;
  for (let i = 0; i < newSeries.length; i++) {
    active = active * (1 - churnRate) + newSeries[i];
    out.push(Math.round(active));
  }
  return out;
}

function computeKitForecast(
  modelInputs: ModelInputs,
  inventoryInputs: InventoryInputs,
  activities: PatientActivity[],
  years = 1
): { rows: ForecastRow[]; retestSequence: number[] } {
  const { preExistingCustomers, preExistingJourneyMonth, churnRate } = modelInputs;
  const {
    epigeneticKitsPerPatient, greenKitWastage, redStartingInventory, greenStartingInventory,
    leadTimeMonths, redOrderSchedule, greenOrderSchedule, prePlacedOrders = [],
  } = inventoryInputs;

  const retestSequence = deriveRetestSequence(activities);
  const newCustomerSeries = buildNewCustomerSeries(modelInputs, years);
  const activePatientSeries = buildActivePatientSeries(newCustomerSeries, churnRate, preExistingCustomers);
  const totalMonths = 12 * years;

  const allMonthNames: string[] = [];
  const yearLabels = ["Y1", "Y2", "Y3"];
  for (let y = 0; y < years; y++) {
    modelInputs.monthNames.forEach(mn => allMonthNames.push(`${mn} ${yearLabels[y]}`));
  }

  const rows: ForecastRow[] = [];
  let redInventory = redStartingInventory;
  let greenInventory = greenStartingInventory;

  for (let m = 1; m <= totalMonths; m++) {
    let redOnboarding = 0, redRetest = 0;
    const retestBreakdown: RetestBreakdown[] = [];

    for (const T of retestSequence) {
      const cohortForecastMonth = m - T + 1;
      if (cohortForecastMonth >= 1) {
        const survived = newCustomerSeries[cohortForecastMonth - 1] * Math.pow(1 - churnRate, T - 1);
        const kits = survived * epigeneticKitsPerPatient;
        if (T === 1) {
          redOnboarding += kits;
        } else {
          redRetest += kits;
          retestBreakdown.push({ T, source: "cohort", cohortMonth: cohortForecastMonth, kits });
        }
      }
      const preExJourneyMonthAtM = preExistingJourneyMonth + (m - 1);
      if (preExJourneyMonthAtM === T && T !== 1) {
        const kits = preExistingCustomers * Math.pow(1 - churnRate, m - 1) * epigeneticKitsPerPatient;
        redRetest += kits;
        retestBreakdown.push({ T, source: "pre-existing", kits });
      }
    }

    const totalRedKits   = Math.ceil(redOnboarding + redRetest);
    const totalGreenKits = Math.ceil(activePatientSeries[m - 1] * greenKitWastage);
    const redArriving    = m - 1 - leadTimeMonths >= 0 ? (redOrderSchedule[m - 1 - leadTimeMonths] ?? 0) : 0;
    const greenArriving  = m - 1 - leadTimeMonths >= 0 ? (greenOrderSchedule[m - 1 - leadTimeMonths] ?? 0) : 0;
    const prePlaced      = prePlacedOrders.filter(o => o.arrivalMonth === m);
    const prePlacedRed   = prePlaced.reduce((s, o) => s + (o.red   ?? 0), 0);
    const prePlacedGreen = prePlaced.reduce((s, o) => s + (o.green ?? 0), 0);
    redInventory   = redInventory   + redArriving   + prePlacedRed   - totalRedKits;
    greenInventory = greenInventory + greenArriving + prePlacedGreen - totalGreenKits;

    rows.push({
      m, year: Math.ceil(m / 12),
      monthName: allMonthNames[m - 1],
      shortName: modelInputs.monthNames[(m - 1) % 12],
      newCustomers: newCustomerSeries[m - 1],
      totalActivePatients: activePatientSeries[m - 1],
      redOnboarding: Math.ceil(redOnboarding),
      redRetest: Math.ceil(redRetest),
      totalRedKits, totalGreenKits,
      redInventoryClosing: redInventory,
      greenInventoryClosing: greenInventory,
      retestBreakdown,
    });
  }
  return { rows, retestSequence };
}

// ─── UI Helpers ───────────────────────────────────────────────────────────────

const fmt = (n: number) => Math.round(n).toLocaleString();

function MiniBar({ value, max }: { value: number; max: number }) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  const neg = value < 0;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <div style={{ flex: 1, height: 4, background: "#e5e5e5", borderRadius: 2, overflow: "hidden" }}>
        <div style={{ width: `${neg ? 100 : pct}%`, height: "100%", background: neg ? "#cc0000" : "#111", borderRadius: 2 }} />
      </div>
      <span style={{ fontSize: 11, fontFamily: "'Public Sans', sans-serif", minWidth: 52, textAlign: "right", color: neg ? "#cc0000" : "#666" }}>
        {neg ? "−" : ""}{fmt(Math.abs(value))}
      </span>
    </div>
  );
}

function EditableCell({ value, onChange, suffix = "" }: { value: number; onChange: (v: number) => void; suffix?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
      <input
        type="number"
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        style={{
          width: 72, background: "#fff", border: "1px solid #ccc", borderRadius: 3,
          color: "#111", padding: "3px 7px", fontSize: 13,
          fontFamily: "'Public Sans', sans-serif", outline: "none",
        }}
      />
      {suffix && <span style={{ color: "#888", fontSize: 12 }}>{suffix}</span>}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div style={{
      background: "#111", color: "#fff", padding: "8px 14px",
      fontSize: 11, fontFamily: "'Public Sans', sans-serif",
      fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.1em",
      marginBottom: 0, borderRadius: "6px 6px 0 0",
    }}>
      {children}
    </div>
  );
}

function Panel({ label, children, style = {} }: { label: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ border: "1px solid #ddd", borderRadius: 6, overflow: "hidden", ...style }}>
      <SectionLabel>{label}</SectionLabel>
      <div style={{ padding: 20, background: "#fff" }}>{children}</div>
    </div>
  );
}

interface TooltipPayloadItem {
  name: string;
  color: string;
  value: number;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}

function ChartTooltip({ active, payload, label }: ChartTooltipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: "#fff", border: "1px solid #ddd", borderRadius: 6, padding: "10px 14px", fontSize: 12, fontFamily: "'Public Sans', sans-serif", boxShadow: "0 4px 16px rgba(0,0,0,0.1)" }}>
      <div style={{ color: "#888", marginBottom: 6, fontSize: 10, textTransform: "uppercase", letterSpacing: "0.08em" }}>{label}</div>
      {payload.map(p => (
        <div key={p.name} style={{ display: "flex", justifyContent: "space-between", gap: 20, marginBottom: 3 }}>
          <span style={{ color: p.color }}>{p.name}</span>
          <span style={{ color: "#111", fontWeight: 600 }}>
            {p.value < 0 ? "−" : ""}{Math.abs(Math.round(p.value)).toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}

// ─── Dot renderer for Retests line ────────────────────────────────────────────

interface DotProps {
  cx?: number;
  cy?: number;
  payload?: { Retests?: number };
}

function RetestDot({ cx, cy, payload }: DotProps) {
  if (!payload?.Retests || cx === undefined || cy === undefined) return null;
  return <circle cx={cx} cy={cy} r={3} fill={C.retests} strokeWidth={0} />;
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function KitForecast() {
  const [modelInputs, setModelInputs] = useState<ModelInputs>(INITIAL_MODEL_INPUTS);
  const [inventoryInputs, setInventoryInputs] = useState<InventoryInputs>(INITIAL_INVENTORY_INPUTS);
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<string>("forecast");
  const [chartHorizon, setChartHorizon] = useState<number>(1);

  const { rows: rows3yr, retestSequence } = useMemo(
    () => computeKitForecast(modelInputs, inventoryInputs, PATIENT_ACTIVITIES, 3),
    [modelInputs, inventoryInputs]
  );
  const { rows } = useMemo(
    () => computeKitForecast(modelInputs, inventoryInputs, PATIENT_ACTIVITIES, 1),
    [modelInputs, inventoryInputs]
  );

  const chartRows = rows3yr.slice(0, 12 * chartHorizon);
  const crossoverRow = rows3yr.find(r => r.redRetest > r.redOnboarding);

  const totalRedYear   = rows.reduce((s, r) => s + r.totalRedKits, 0);
  const totalGreenYear = rows.reduce((s, r) => s + r.totalGreenKits, 0);
  const totalKitCost   = (totalRedYear + totalGreenYear) * 150;
  const journeyRetestMonths = retestSequence.filter(t => t !== 1);

  function updateOrderSchedule(type: "red" | "green", idx: number, val: number) {
    setInventoryInputs(prev => {
      const key = type === "red" ? "redOrderSchedule" : "greenOrderSchedule";
      const updated = [...prev[key]]; updated[idx] = val;
      return { ...prev, [key]: updated };
    });
  }

  const tabs = [
    { id: "forecast", label: "Kit Forecast" },
    { id: "chart",    label: "Chart" },
    { id: "inputs",   label: "Inputs & Orders" },
    { id: "journey",  label: "Journey Signal" },
  ];

  return (
    <div style={{ minHeight: "100vh", background: "#f9f9f9", fontFamily: "'Public Sans', sans-serif", color: "#111", padding: "36px 28px" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Crimson+Text:ital,wght@0,400;0,600;1,400&family=Public+Sans:wght@300;400;500;600&display=swap');
        * { box-sizing: border-box; }
        input[type=number]::-webkit-inner-spin-button,
        input[type=number]::-webkit-outer-spin-button { opacity: 0.3; }
        ::-webkit-scrollbar { width: 5px; height: 5px; }
        ::-webkit-scrollbar-track { background: #f0f0f0; }
        ::-webkit-scrollbar-thumb { background: #ccc; border-radius: 3px; }
        button:hover { opacity: 0.8; }
      `}</style>

      {/* ── Header ── */}
      <div style={{ marginBottom: 32 }}>
        <h1 style={{
          fontFamily: "'Crimson Text', serif", fontSize: 36, fontWeight: 600,
          color: "#cc0000", margin: "0 0 6px", letterSpacing: "-0.01em", lineHeight: 1.1,
        }}>
          Test & Kit Inventory Forecast
        </h1>
        <p style={{ fontSize: 13, color: "#666", margin: 0, fontWeight: 400 }}>
          FY26 · 12-month · Retest cadence derived live from Journey tab · Sequence: Month {retestSequence.join(", ")}
          {crossoverRow && <span style={{ marginLeft: 12, color: "#333" }}>· Retests overtake onboarding at <strong>{crossoverRow.monthName}</strong></span>}
        </p>
      </div>

      {/* ── Summary cards ── */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 28 }}>
        {[
          { label: "Total Red Kits (Y1)",   value: fmt(totalRedYear),        sub: "epigenetic tests" },
          { label: "Total Green Kits (Y1)", value: fmt(totalGreenYear),      sub: "monthly boxes" },
          { label: "Total Kit Cost (Y1)",   value: `$${fmt(totalKitCost)}`,  sub: "@ $150 / kit" },
          {
            label: "Crossover Month",
            value: crossoverRow ? crossoverRow.monthName : "Beyond Y3",
            sub: crossoverRow ? "retests > onboarding" : "growth still dominates",
          },
        ].map(card => (
          <div key={card.label} style={{ background: "#fff", border: "1px solid #ddd", borderRadius: 6, overflow: "hidden" }}>
            <div style={{ background: "#111", padding: "6px 14px" }}>
              <div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 600 }}>{card.label}</div>
            </div>
            <div style={{ padding: "14px 16px" }}>
              <div style={{ fontFamily: "'Crimson Text', serif", fontSize: 32, fontWeight: 600, color: "#111", lineHeight: 1 }}>{card.value}</div>
              <div style={{ fontSize: 11, color: "#888", marginTop: 5 }}>{card.sub}</div>
            </div>
          </div>
        ))}
      </div>

      {/* ── Tabs ── */}
      <div style={{ display: "flex", gap: 0, marginBottom: 24, borderBottom: "2px solid #111" }}>
        {tabs.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
            background: activeTab === tab.id ? "#111" : "transparent",
            border: "none", cursor: "pointer",
            padding: "9px 20px", fontSize: 13, fontWeight: 500,
            color: activeTab === tab.id ? "#fff" : "#666",
            fontFamily: "'Public Sans', sans-serif",
            transition: "all 0.12s",
          }}>
            {tab.label}
          </button>
        ))}
      </div>

      {/* ══ FORECAST TAB ══ */}
      {activeTab === "forecast" && (
        <div style={{ background: "#fff", border: "1px solid #ddd", borderRadius: 6, overflow: "hidden" }}>
          <SectionLabel>Monthly Kit Dispatch — Year 1</SectionLabel>
          <div style={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: "1px solid #e5e5e5" }}>
                  {["Month","New Customers","Active Patients","Red — Onboarding","Red — Retests","Total Red","Total Green","Red Inv. Close","Green Inv. Close"].map(h => (
                    <th key={h} style={{ padding: "9px 14px", textAlign: "left", fontWeight: 600, fontSize: 11, color: "#555", textTransform: "uppercase", letterSpacing: "0.07em", whiteSpace: "nowrap", background: "#f5f5f5" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => {
                  const isExpanded = expandedRow === i;
                  const hasRetest  = row.retestBreakdown.length > 0;
                  const redDef     = row.redInventoryClosing < 0;
                  const greenDef   = row.greenInventoryClosing < 0;
                  const maxRed     = Math.max(...rows.map(r => r.totalRedKits), 1);
                  return [
                    <tr
                      key={row.m}
                      onClick={() => hasRetest && setExpandedRow(isExpanded ? null : i)}
                      style={{ background: i % 2 === 0 ? "#fff" : "#fafafa", cursor: hasRetest ? "pointer" : "default", borderBottom: "1px solid #f0f0f0" }}
                      onMouseEnter={e => (e.currentTarget.style.background = "#f5f5f5")}
                      onMouseLeave={e => (e.currentTarget.style.background = i % 2 === 0 ? "#fff" : "#fafafa")}
                    >
                      <td style={{ padding: "10px 14px", fontWeight: 600, color: "#111" }}>
                        {row.shortName}{hasRetest && <span style={{ marginLeft: 5, fontSize: 10, color: "#999" }}>▼</span>}
                      </td>
                      <td style={{ padding: "10px 14px", color: "#333" }}>{fmt(row.newCustomers)}</td>
                      <td style={{ padding: "10px 14px", color: "#666" }}>{fmt(row.totalActivePatients)}</td>
                      <td style={{ padding: "10px 14px", minWidth: 140 }}>
                        <div style={{ marginBottom: 4, color: "#333" }}>{fmt(row.redOnboarding)}</div>
                        <MiniBar value={row.redOnboarding} max={maxRed} />
                      </td>
                      <td style={{ padding: "10px 14px", minWidth: 140 }}>
                        <div style={{ marginBottom: 4, color: row.redRetest > 0 ? "#111" : "#bbb" }}>{fmt(row.redRetest)}</div>
                        <MiniBar value={row.redRetest} max={maxRed} />
                      </td>
                      <td style={{ padding: "10px 14px", fontWeight: 700, color: C.totalRed }}>{fmt(row.totalRedKits)}</td>
                      <td style={{ padding: "10px 14px", fontWeight: 700, color: C.totalGreen }}>{fmt(row.totalGreenKits)}</td>
                      <td style={{ padding: "10px 14px", color: redDef ? "#cc0000" : "#666" }}>
                        {redDef ? "−" : ""}{fmt(Math.abs(row.redInventoryClosing))}{redDef && " ⚠"}
                      </td>
                      <td style={{ padding: "10px 14px", color: greenDef ? "#cc0000" : "#666" }}>
                        {greenDef ? "−" : ""}{fmt(Math.abs(row.greenInventoryClosing))}{greenDef && " ⚠"}
                      </td>
                    </tr>,
                    isExpanded && (
                      <tr key={`${row.m}-exp`} style={{ background: "#f9f9f9", borderBottom: "1px solid #e5e5e5" }}>
                        <td colSpan={9} style={{ padding: "12px 20px 16px" }}>
                          <div style={{ fontSize: 10, color: "#888", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 10 }}>Retest breakdown — {row.shortName}</div>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                            {row.retestBreakdown.map((b, j) => (
                              <div key={j} style={{ background: "#fff", border: "1px solid #ddd", borderRadius: 5, padding: "10px 14px", minWidth: 200 }}>
                                <div style={{ fontSize: 11, color: "#888", marginBottom: 4 }}>Journey month {b.T} retest</div>
                                <div style={{ fontSize: 12, color: "#666", marginBottom: 6 }}>
                                  {b.source === "pre-existing"
                                    ? `Pre-existing cohort (${modelInputs.preExistingCustomers} customers)`
                                    : `Cohort from month ${b.cohortMonth ?? ""} (${b.cohortMonth ? modelInputs.monthlyNewCustomers[b.cohortMonth - 1] : 0} joined)`}
                                </div>
                                <div style={{ fontWeight: 700, fontSize: 15, color: "#111" }}>{fmt(b.kits)} kits</div>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ),
                  ];
                })}
              </tbody>
              <tfoot>
                <tr style={{ borderTop: "2px solid #111", background: "#f5f5f5" }}>
                  <td colSpan={3} style={{ padding: "10px 14px", fontSize: 11, fontWeight: 600, color: "#666", textTransform: "uppercase", letterSpacing: "0.07em" }}>FY26 Totals</td>
                  <td style={{ padding: "10px 14px", fontWeight: 700 }}>{fmt(rows.reduce((s, r) => s + r.redOnboarding, 0))}</td>
                  <td style={{ padding: "10px 14px", fontWeight: 700 }}>{fmt(rows.reduce((s, r) => s + r.redRetest, 0))}</td>
                  <td style={{ padding: "10px 14px", fontWeight: 700, color: C.totalRed }}>{fmt(totalRedYear)}</td>
                  <td style={{ padding: "10px 14px", fontWeight: 700, color: C.totalGreen }}>{fmt(totalGreenYear)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* ══ CHART TAB ══ */}
      {activeTab === "chart" && (() => {
        const chartData = chartRows.map(r => ({
          month: r.monthName,
          "Onboarding":  r.redOnboarding,
          "Retests":     r.redRetest,
          "Total Red":   r.totalRedKits,
          "Total Green": r.totalGreenKits,
          "Red Inv.":    r.redInventoryClosing,
          "Green Inv.":  r.greenInventoryClosing,
        }));

        const retestMonthNames  = chartRows.filter(r => r.redRetest > 0).map(r => r.monthName);
        const crossoverInView   = crossoverRow && chartRows.find(r => r.m === crossoverRow.m);
        const yRows             = [1, 2, 3].map(y => rows3yr.filter(r => r.year === y));
        const yearSummaries     = yRows.map((yr, i) => ({
          label:   `Year ${i + 1}`,
          red:     yr.reduce((s, r) => s + r.totalRedKits, 0),
          retest:  yr.reduce((s, r) => s + r.redRetest, 0),
          onboard: yr.reduce((s, r) => s + r.redOnboarding, 0),
        }));

        const xFmt = (v: string) => {
          const parts = v.split(" ");
          if (chartHorizon === 1) return parts[0];
          if (parts[0] === "Jan") return parts[1];
          if (retestMonthNames.includes(v)) return parts[0];
          return "";
        };

        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>

            {/* Horizon toggle + year cards */}
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 20, flexWrap: "wrap" }}>
              <div>
                <div style={{ fontSize: 10, color: "#888", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: 8, fontWeight: 600 }}>Forecast Horizon</div>
                <div style={{ display: "flex", gap: 0, border: "1px solid #ddd", borderRadius: 5, overflow: "hidden" }}>
                  {[{ years: 1, label: "Year 1" }, { years: 2, label: "Years 1–2" }, { years: 3, label: "Years 1–3" }].map((opt, i) => (
                    <button key={opt.years} onClick={() => setChartHorizon(opt.years)} style={{
                      padding: "7px 18px", cursor: "pointer", fontSize: 13, fontWeight: 500, border: "none",
                      borderLeft: i > 0 ? "1px solid #ddd" : "none",
                      fontFamily: "'Public Sans', sans-serif",
                      background: chartHorizon === opt.years ? "#111" : "#fff",
                      color:      chartHorizon === opt.years ? "#fff" : "#666",
                      transition: "all 0.12s",
                    }}>
                      {opt.label}
                    </button>
                  ))}
                </div>
                {crossoverRow && (
                  <div style={{ marginTop: 8, fontSize: 12, color: "#333" }}>
                    Retests overtake onboarding at <strong>{crossoverRow.monthName}</strong>
                  </div>
                )}
              </div>

              {/* Year summary cards */}
              <div style={{ display: "flex", gap: 10 }}>
                {yearSummaries.map((ys, i) => {
                  const retestPct = ys.red > 0 ? Math.round((ys.retest / ys.red) * 100) : 0;
                  const active    = chartHorizon > i;
                  return (
                    <div key={ys.label} style={{ background: "#fff", border: "1px solid #ddd", borderRadius: 6, overflow: "hidden", minWidth: 145, opacity: active ? 1 : 0.3, transition: "opacity 0.2s" }}>
                      <div style={{ background: "#111", padding: "5px 12px" }}>
                        <div style={{ fontSize: 10, color: "#aaa", textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 600 }}>{ys.label}</div>
                      </div>
                      <div style={{ padding: "12px 14px" }}>
                        <div style={{ fontFamily: "'Crimson Text', serif", fontSize: 26, fontWeight: 600, color: "#111" }}>{fmt(ys.red)}</div>
                        <div style={{ fontSize: 11, color: "#888", marginBottom: 10 }}>red kits</div>
                        <div style={{ fontSize: 11, color: "#555", marginBottom: 4 }}>
                          Retests: <strong>{retestPct}%</strong>
                        </div>
                        <div style={{ height: 4, background: "#eee", borderRadius: 2 }}>
                          <div style={{ width: `${retestPct}%`, height: "100%", background: "#111", borderRadius: 2, transition: "width 0.4s" }} />
                        </div>
                        <div style={{ fontSize: 10, color: "#aaa", marginTop: 6 }}>{fmt(ys.onboard)} onboard · {fmt(ys.retest)} retest</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Kit dispatch chart */}
            <Panel label="Monthly Kit Dispatch">
              <div style={{ display: "flex", gap: 20, marginBottom: 16, flexWrap: "wrap" }}>
                {[
                  { color: C.onboarding, label: "Onboarding (area)", dash: false },
                  { color: C.retests,    label: "Retests (dashed)",  dash: true },
                  { color: C.totalRed,   label: "Total Red",         dash: false },
                  { color: C.totalGreen, label: "Total Green",       dash: true },
                ].map(l => (
                  <div key={l.label} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: "#555" }}>
                    <div style={{ width: 22, height: 0, borderTop: `2px ${l.dash ? "dashed" : "solid"} ${l.color}` }} />
                    {l.label}
                  </div>
                ))}
                <div style={{ fontSize: 11, color: "#999", marginLeft: "auto" }}>Grey dashes = retest months · Vertical line = crossover</div>
              </div>
              <ResponsiveContainer width="100%" height={340}>
                <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: "#888", fontSize: 10, fontFamily: "'Public Sans', sans-serif" }} axisLine={{ stroke: "#ddd" }} tickLine={false} tickFormatter={xFmt} />
                  <YAxis tick={{ fill: "#888", fontSize: 11, fontFamily: "'Public Sans', sans-serif" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : String(v)} />
                  <Tooltip content={<ChartTooltip />} />
                  {retestMonthNames.map(mn => <ReferenceLine key={mn} x={mn} stroke="#ccc" strokeDasharray="4 4" />)}
                  {crossoverInView && crossoverRow && (
                    <ReferenceLine
                      x={crossoverRow.monthName}
                      stroke="#111"
                      strokeWidth={1.5}
                      strokeDasharray="6 3"
                      label={{ value: "crossover", position: "insideTopRight", fill: "#111", fontSize: 9, fontFamily: "'Public Sans', sans-serif" }}
                    />
                  )}
                  {chartHorizon >= 2 && <ReferenceLine x="Dec Y1" stroke="#ddd" strokeWidth={1} />}
                  {chartHorizon >= 3 && <ReferenceLine x="Dec Y2" stroke="#ddd" strokeWidth={1} />}
                  <Area
                    type="monotone"
                    dataKey="Onboarding"
                    fill={C.onboarding}
                    fillOpacity={0.15}
                    stroke={C.onboarding}
                    strokeWidth={1.5}
                    dot={false}
                    activeDot={{ r: 3, fill: C.onboarding, strokeWidth: 0 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="Retests"
                    stroke={C.retests}
                    strokeWidth={1.5}
                    strokeDasharray="6 3"
                    dot={<RetestDot />}
                    activeDot={{ r: 3, fill: C.retests, strokeWidth: 0 }}
                  />
                  <Line type="monotone" dataKey="Total Red"   stroke={C.totalRed}   strokeWidth={2.5} dot={false} activeDot={{ r: 3, fill: C.totalRed,   strokeWidth: 0 }} />
                  <Line type="monotone" dataKey="Total Green" stroke={C.totalGreen} strokeWidth={2}   strokeDasharray="6 3" dot={false} activeDot={{ r: 3, fill: C.totalGreen, strokeWidth: 0 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </Panel>

            {/* Inventory chart */}
            <Panel label="Closing Inventory Levels">
              <p style={{ fontSize: 12, color: "#888", margin: "0 0 16px" }}>Running stock after dispatch. Values below zero indicate a deficit.</p>
              <ResponsiveContainer width="100%" height={230}>
                <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#eee" vertical={false} />
                  <XAxis dataKey="month" tick={{ fill: "#888", fontSize: 10, fontFamily: "'Public Sans', sans-serif" }} axisLine={{ stroke: "#ddd" }} tickLine={false} tickFormatter={xFmt} />
                  <YAxis tick={{ fill: "#888", fontSize: 11, fontFamily: "'Public Sans', sans-serif" }} axisLine={false} tickLine={false} tickFormatter={(v: number) => v >= 1000 || v <= -1000 ? `${(v / 1000).toFixed(1)}k` : String(v)} />
                  <Tooltip content={<ChartTooltip />} />
                  <ReferenceLine y={0} stroke="#cc0000" strokeOpacity={0.5} strokeWidth={1} strokeDasharray="4 2" />
                  {chartHorizon >= 2 && <ReferenceLine x="Dec Y1" stroke="#ddd" strokeWidth={1} />}
                  {chartHorizon >= 3 && <ReferenceLine x="Dec Y2" stroke="#ddd" strokeWidth={1} />}
                  <Area type="monotone" dataKey="Red Inv."   fill={C.totalRed}   fillOpacity={0.08} stroke={C.totalRed}   strokeWidth={2} dot={false} activeDot={{ r: 3, fill: C.totalRed,   strokeWidth: 0 }} />
                  <Area type="monotone" dataKey="Green Inv." fill={C.totalGreen} fillOpacity={0.08} stroke={C.totalGreen} strokeWidth={2} dot={false} activeDot={{ r: 3, fill: C.totalGreen, strokeWidth: 0 }} />
                </ComposedChart>
              </ResponsiveContainer>
              {chartRows.some(r => r.redInventoryClosing < 0 || r.greenInventoryClosing < 0) && (
                <div style={{ marginTop: 14, padding: "9px 14px", background: "#fff5f5", border: "1px solid #fcc", borderRadius: 5, fontSize: 12, color: "#cc0000" }}>
                  ⚠ Inventory deficit detected — review order schedules in the Inputs tab.
                </div>
              )}
            </Panel>

            {chartHorizon > 1 && (
              <div style={{ padding: "11px 16px", background: "#fff", border: "1px solid #ddd", borderRadius: 6, fontSize: 12, color: "#888" }}>
                Year 2 &amp; 3 projections use extrapolated assumptions — Y2: ~820 to ~1,880 new customers/month; Y3: approaching ~2,175/month steady state.
              </div>
            )}

          </div>
        );
      })()}

      {/* ══ INPUTS TAB ══ */}
      {activeTab === "inputs" && (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>

          <Panel label="Kit Parameters">
            {([
              { label: "Red kit wastage multiplier",   key: "epigeneticKitsPerPatient" as const, suffix: "×",      inv: true },
              { label: "Green kit wastage multiplier", key: "greenKitWastage"          as const, suffix: "×",      inv: true },
              { label: "Red starting inventory",       key: "redStartingInventory"     as const, suffix: "units",  inv: true },
              { label: "Green starting inventory",     key: "greenStartingInventory"   as const, suffix: "units",  inv: true },
              { label: "Lead time",                    key: "leadTimeMonths"           as const, suffix: "months", inv: true },
            ] as Array<{ label: string; key: keyof InventoryInputs; suffix: string; inv: boolean }>).map(({ label, key, suffix }) => (
              <div key={key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
                <span style={{ fontSize: 13, color: "#444" }}>{label}</span>
                <EditableCell
                  value={inventoryInputs[key] as number}
                  onChange={v => setInventoryInputs(p => ({ ...p, [key]: v }))}
                  suffix={suffix}
                />
              </div>
            ))}
            <div style={{ marginTop: 4, paddingTop: 14, borderTop: "1px solid #eee" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 13, color: "#444" }}>Pre-existing customers journey month</span>
                <EditableCell value={modelInputs.preExistingJourneyMonth} onChange={v => setModelInputs(p => ({ ...p, preExistingJourneyMonth: v }))} suffix="month" />
              </div>
              <p style={{ fontSize: 11, color: "#aaa", marginTop: 5 }}>Pre-existing customers treated as being at this journey month at model start</p>
            </div>
          </Panel>

          <Panel label="Order Schedules">
            <p style={{ fontSize: 12, color: "#888", margin: "0 0 14px" }}>Orders placed now arrive in {inventoryInputs.leadTimeMonths} months</p>
            <div style={{ display: "grid", gridTemplateColumns: "auto 1fr 1fr", gap: "8px 14px", alignItems: "center" }}>
              <div /><div style={{ fontSize: 10, color: "#888", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 600 }}>Red</div>
              <div style={{ fontSize: 10, color: "#888", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 600 }}>Green</div>
              {modelInputs.monthNames.map((month, i) => [
                <div key={`m${i}`} style={{ fontSize: 12, color: "#555" }}>{month}</div>,
                <EditableCell key={`r${i}`} value={inventoryInputs.redOrderSchedule[i]}   onChange={v => updateOrderSchedule("red",   i, v)} />,
                <EditableCell key={`g${i}`} value={inventoryInputs.greenOrderSchedule[i]} onChange={v => updateOrderSchedule("green", i, v)} />,
              ])}
            </div>
          </Panel>

          <Panel label="Pre-placed Orders" style={{ gridColumn: "1 / -1" }}>
            <p style={{ fontSize: 12, color: "#888", margin: "0 0 16px" }}>
              Stock arriving in a specific month regardless of lead time — e.g. orders placed before the forecast window.
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "auto 1fr 1fr auto", gap: "10px 16px", alignItems: "center" }}>
              <div style={{ fontSize: 10, color: "#888", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 600 }}>Arrival Month</div>
              <div style={{ fontSize: 10, color: "#888", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 600 }}>Red Units</div>
              <div style={{ fontSize: 10, color: "#888", textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 600 }}>Green Units</div>
              <div />
              {inventoryInputs.prePlacedOrders.map((order, i) => [
                <div key={`lbl-${i}`} style={{ fontSize: 13, color: "#333", fontWeight: 500 }}>
                  {modelInputs.monthNames[(order.arrivalMonth - 1) % 12]} (month {order.arrivalMonth})
                </div>,
                <EditableCell key={`pr-${i}`} value={order.red}   onChange={v => setInventoryInputs(p => { const u = [...p.prePlacedOrders]; u[i] = { ...u[i], red: v };   return { ...p, prePlacedOrders: u }; })} suffix="units" />,
                <EditableCell key={`pg-${i}`} value={order.green} onChange={v => setInventoryInputs(p => { const u = [...p.prePlacedOrders]; u[i] = { ...u[i], green: v }; return { ...p, prePlacedOrders: u }; })} suffix="units" />,
                <button
                  key={`rm-${i}`}
                  onClick={() => setInventoryInputs(p => ({ ...p, prePlacedOrders: p.prePlacedOrders.filter((_, j) => j !== i) }))}
                  style={{ background: "none", border: "1px solid #ddd", borderRadius: 4, color: "#cc0000", cursor: "pointer", padding: "3px 10px", fontSize: 12, fontFamily: "'Public Sans', sans-serif" }}
                >
                  Remove
                </button>,
              ])}
            </div>
            <button
              onClick={() => setInventoryInputs(p => ({ ...p, prePlacedOrders: [...p.prePlacedOrders, { arrivalMonth: 1, red: 0, green: 0 }] }))}
              style={{ marginTop: 14, background: "none", border: "1px solid #ddd", borderRadius: 5, color: "#444", cursor: "pointer", padding: "6px 16px", fontSize: 12, fontFamily: "'Public Sans', sans-serif" }}
            >
              + Add pre-placed order
            </button>
          </Panel>

        </div>
      )}

      {/* ══ JOURNEY SIGNAL TAB ══ */}
      {activeTab === "journey" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <Panel label="Derived Retest Sequence">
            <p style={{ fontSize: 13, color: "#666", marginBottom: 16, lineHeight: 1.6 }}>
              The kit dispatch schedule is derived automatically from the "Re-testing" phase activities below. Any month with non-zero minutes triggers a kit send. The gap between months {journeyRetestMonths[0]} and {journeyRetestMonths[1]} ({journeyRetestMonths[1] - journeyRetestMonths[0]} months) sets the repeating cadence.
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {retestSequence.map(t => (
                <div key={t} style={{ background: t === 1 ? "#111" : "#f5f5f5", border: "1px solid #ddd", borderRadius: 4, padding: "5px 13px", fontSize: 12, color: t === 1 ? "#fff" : "#333", fontWeight: t === 1 ? 600 : 400 }}>
                  Month {t} {t === 1 ? "(onboarding)" : "(retest)"}
                </div>
              ))}
            </div>
          </Panel>

          <Panel label="Re-testing Phase Activities (from Journey Tab)">
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid #eee" }}>
                    <th style={{ padding: "6px 12px", textAlign: "left", fontSize: 10, color: "#888", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.07em", background: "#f5f5f5" }}>Activity</th>
                    <th style={{ padding: "6px 12px", textAlign: "left", fontSize: 10, color: "#888", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.07em", background: "#f5f5f5" }}>Role</th>
                    {modelInputs.monthNames.map(mn => <th key={mn} style={{ padding: "6px 10px", textAlign: "center", fontSize: 10, color: "#888", fontWeight: 600, background: "#f5f5f5" }}>{mn}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {PATIENT_ACTIVITIES.map(act => (
                    <tr key={act.id} style={{ borderBottom: "1px solid #f0f0f0" }}>
                      <td style={{ padding: "8px 12px", color: "#333" }}>{act.activity}</td>
                      <td style={{ padding: "8px 12px", color: "#888", whiteSpace: "nowrap" }}>{act.role}</td>
                      {act.mins.map((m, i) => (
                        <td key={i} style={{ padding: "8px 10px", textAlign: "center", color: m > 0 ? "#111" : "#ddd", background: m > 0 ? "#f0f0f0" : "transparent", fontWeight: m > 0 ? 600 : 400, fontSize: 12 }}>
                          {m > 0 ? `${m}m` : "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p style={{ fontSize: 11, color: "#aaa", marginTop: 12 }}>Highlighted cells indicate re-testing months. These drive the live kit dispatch schedule above.</p>
          </Panel>
        </div>
      )}

      {/* Footer */}
      <div style={{ marginTop: 32, paddingTop: 16, borderTop: "1px solid #ddd", display: "flex", justifyContent: "space-between", fontSize: 11, color: "#aaa" }}>
        <span>TMRW Health · Capacity Planning · Test &amp; Inventory Forecast</span>
        <span>churn {(modelInputs.churnRate * 100).toFixed(0)}% · lead time {inventoryInputs.leadTimeMonths}mo · pre-ex @ journey month {modelInputs.preExistingJourneyMonth}</span>
      </div>
    </div>
  );
}
