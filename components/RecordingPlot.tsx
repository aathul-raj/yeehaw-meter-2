"use client";

import { useEffect, useRef, useState } from "react";
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  Tooltip,
  Filler,
} from "chart.js";
import zoomPlugin from "chartjs-plugin-zoom";
import type { Recording, RecordingSeries } from "@/lib/types";
import { POWER_LIMIT_W } from "@/lib/rules";

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  Tooltip,
  Filler,
  zoomPlugin,
);

// One panel per physical signal, in stacked order. `match` selects datasets by
// label prefix; temperature folds all present sensors into one panel.
const PANELS: { key: string; title: string; color: string; match: (l: string) => boolean }[] = [
  { key: "v", title: "Voltage · V", color: "#b34a2c", match: (l) => l.startsWith("Voltage") },
  { key: "i", title: "Current · A", color: "#2f5fb3", match: (l) => l.startsWith("Current") },
  { key: "p", title: "Power · W", color: "#2f6f4f", match: (l) => l.startsWith("Power") },
  { key: "e", title: "Energy · Wh", color: "#7a4fb3", match: (l) => l.startsWith("Energy") },
  { key: "t", title: "Temperature · °C", color: "#9a6a16", match: (l) => l.startsWith("Sensor") },
];

const TEMP_SHADES = ["#9a6a16", "#c08a2e", "#7a5210", "#caa45a", "#5e3f0d"];

export default function RecordingPlot({
  recording,
  onClose,
}: {
  recording: Recording;
  onClose: () => void;
}) {
  const [data, setData] = useState<RecordingSeries | null>(null);
  const [error, setError] = useState(false);
  const [hires, setHires] = useState(false);
  const charts = useRef<Chart[]>([]);

  useEffect(() => {
    let alive = true;
    setData(null);
    setError(false);
    const tick = hires ? 1 : 5;
    fetch(`/api/recording/${recording.id}?tick=${tick}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => alive && setData(d))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [recording.id, hires]);

  function resetZoom() {
    charts.current.forEach((c) => c.resetZoom());
  }

  return (
    <div>
      <div className="plot-head">
        <div>
          <div className="section-title" style={{ margin: 0 }}>
            {recording.filename}
          </div>
          <div className="label" style={{ marginTop: 4 }}>
            {recording.startTime} · {recording.duration}s
          </div>
        </div>
        <div className="plot-controls">
          <button
            className={`btn ${hires ? "active" : ""}`}
            onClick={() => setHires((v) => !v)}
            title="Full-resolution data (larger download)"
          >
            {hires ? "Hi-res ✓" : "Hi-res"}
          </button>
          <button className="btn" onClick={resetZoom}>
            Reset Zoom
          </button>
          <button className="btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>

      {data && <StatStrip s={data.summary} />}

      {!data && !error && <div className="loading">Loading telemetry…</div>}
      {error && (
        <div className="empty">Telemetry unavailable for this recording.</div>
      )}

      {data &&
        PANELS.map((panel, pi) => {
          const dss = data.datasets.filter((d) => panel.match(d.label));
          const present = dss.filter(
            (d) => d.points.some((p) => p.y != null && (panel.key !== "t" || p.y > -1)),
          );
          if (present.length === 0) return null;
          return (
            <Panel
              key={panel.key}
              title={panel.title}
              datasets={present}
              color={panel.color}
              isTemp={panel.key === "t"}
              limit={panel.key === "p" ? POWER_LIMIT_W : null}
              register={(c) => {
                charts.current[pi] = c;
              }}
            />
          );
        })}

      <p className="hint">Drag to pan · scroll/pinch to zoom · double-click pans back.</p>
    </div>
  );
}

function Panel({
  title,
  datasets,
  color,
  isTemp,
  limit,
  register,
}: {
  title: string;
  datasets: RecordingSeries["datasets"];
  color: string;
  isTemp: boolean;
  limit: number | null;
  register: (c: Chart) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    // Span of the x-axis, for drawing a flat reference line.
    let xMin = Infinity;
    let xMax = -Infinity;
    for (const d of datasets)
      for (const p of d.points) {
        if (p.x < xMin) xMin = p.x;
        if (p.x > xMax) xMax = p.x;
      }

    const seriesData = datasets.map((d, i) => ({
      label: d.label,
      data: d.points
        .filter((p) => !isTemp || p.y == null || p.y > -1)
        .map((p) => ({ x: p.x, y: p.y })),
      borderColor: isTemp ? TEMP_SHADES[i % TEMP_SHADES.length] : color,
      borderWidth: 1.1,
      pointRadius: 0,
      spanGaps: true,
      tension: 0,
    }));

    if (limit != null && Number.isFinite(xMin)) {
      seriesData.push({
        label: `${limit / 1000} kW limit`,
        data: [
          { x: xMin, y: limit },
          { x: xMax, y: limit },
        ],
        borderColor: "#a23b2a",
        borderWidth: 1,
        pointRadius: 0,
        spanGaps: true,
        tension: 0,
        // dashed via segment config below
        borderDash: [5, 4],
      } as any);
    }

    const chart = new Chart(ref.current, {
      type: "line",
      data: { datasets: seriesData },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        parsing: false,
        normalized: true,
        interaction: { mode: "nearest", axis: "x", intersect: false },
        scales: {
          x: {
            type: "linear",
            ticks: {
              maxTicksLimit: 8,
              color: "#8a857a",
              font: { family: "ui-monospace, monospace", size: 10 },
              callback: (v) => `${Number(v).toFixed(0)}s`,
            },
            grid: { color: "rgba(0,0,0,0.05)" },
          },
          y: {
            ticks: {
              maxTicksLimit: 5,
              color: "#8a857a",
              font: { family: "ui-monospace, monospace", size: 10 },
            },
            grid: { color: "rgba(0,0,0,0.05)" },
          },
        },
        plugins: {
          legend: { display: isTemp, labels: { boxWidth: 10, font: { size: 10 } } },
          tooltip: {
            backgroundColor: "#181712",
            titleFont: { family: "ui-monospace, monospace", size: 10 },
            bodyFont: { family: "ui-monospace, monospace", size: 11 },
            callbacks: {
              title: (items) => `t = ${Number(items[0].parsed.x).toFixed(2)}s`,
            },
          },
          zoom: {
            pan: { enabled: true, mode: "x" },
            zoom: {
              wheel: { enabled: true },
              pinch: { enabled: true },
              mode: "x",
            },
          },
        },
      },
    });
    register(chart);
    return () => chart.destroy();
  }, [datasets, color, isTemp, limit, register]);

  return (
    <div className="panel">
      <div className="panel-label">{title}</div>
      <div className="chart-box">
        <canvas ref={ref} />
      </div>
    </div>
  );
}

function StatStrip({ s }: { s: RecordingSeries["summary"] }) {
  const overPower = s.peakPower != null && s.peakPower > POWER_LIMIT_W;
  const overViol = (s.violations ?? 0) > 0;
  const items: [string, string, string, boolean][] = [
    ["Peak V", fmt(s.peakVoltage), "V", false],
    ["Peak A", fmt(s.peakCurrent), "A", false],
    ["Peak kW", fmt(s.peakPower == null ? null : s.peakPower / 1000), "kW", overPower],
    ["Energy", fmt(s.totalEnergy), "Wh", false],
    ["Peak °C", fmt(s.peakTemp), "°", false],
    ["Violations", s.violations == null ? "—" : String(s.violations), "", overViol],
  ];
  return (
    <div className="stats">
      {items.map(([k, v, u, over]) => (
        <div className={`stat ${over ? "over" : ""}`} key={k}>
          <div className="k">{k}</div>
          <div className="v">
            {v}
            {u && v !== "—" ? <span className="u">{u}</span> : null}
          </div>
        </div>
      ))}
    </div>
  );
}

function fmt(n: number | null): string {
  if (n == null || !Number.isFinite(n)) return "—";
  if (Math.abs(n) >= 10000) return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return n.toLocaleString(undefined, { maximumFractionDigits: 1 });
}
