"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

function isNumericValue(v) {
  if (typeof v === "number" && Number.isFinite(v)) return true;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return true;
  return false;
}

function isDateColumn(name, rows) {
  if (/date|month|year|week|day|time/i.test(name)) return true;
  const sample = rows[0]?.[name];
  return typeof sample === "string" && /^\d{4}-\d{2}/.test(sample);
}

function formatLabel(value) {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (/^\d{4}-\d{2}-\d{2}T/.test(str)) return str.slice(0, 10);
  return str.length > 20 ? `${str.slice(0, 18)}…` : str;
}

export default function ResultChart({ columns, rows }) {
  if (!columns || !rows || rows.length < 2 || rows.length > 60) return null;

  const numericCols = columns.filter(
    (col) => !/^id$|_id$/i.test(col) && rows.every((r) => isNumericValue(r[col]))
  );
  const labelCols = columns.filter((col) => !numericCols.includes(col));

  if (numericCols.length === 0 || labelCols.length === 0) return null;

  const xKey = labelCols[0];
  const yKey = numericCols[0];
  const useLine = isDateColumn(xKey, rows);

  const chartData = rows.map((r) => ({
    ...r,
    [xKey]: formatLabel(r[xKey]),
    [yKey]: Number(r[yKey]),
  }));

  const tooltipStyle = {
    backgroundColor: "#111114",
    border: "1px solid rgba(255,255,255,0.12)",
    borderRadius: "10px",
    color: "#ffffff",
    fontSize: "12px",
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0e0e10] p-3.5 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-white sm:text-sm">
          {yKey} by {xKey}
        </h3>
        <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 font-mono text-[10px] uppercase text-[#e0e0e0]">
          {useLine ? "Line chart" : "Bar chart"}
        </span>
      </div>
      <div className="h-52 w-full sm:h-64">
        <ResponsiveContainer width="100%" height="100%">
          {useLine ? (
            <LineChart data={chartData} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
              <XAxis dataKey={xKey} tick={{ fontSize: 10, fill: "rgba(255,255,255,0.55)" }} stroke="rgba(255,255,255,0.15)" />
              <YAxis width={52} tick={{ fontSize: 10, fill: "rgba(255,255,255,0.55)" }} stroke="rgba(255,255,255,0.15)" />
              <Tooltip contentStyle={tooltipStyle} />
              <Line
                type="monotone"
                dataKey={yKey}
                stroke="#e0e0e0"
                strokeWidth={2.5}
                dot={{ r: 3, fill: "#ffffff" }}
              />
            </LineChart>
          ) : (
            <BarChart data={chartData} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
              <XAxis dataKey={xKey} tick={{ fontSize: 10, fill: "rgba(255,255,255,0.55)" }} stroke="rgba(255,255,255,0.15)" />
              <YAxis width={52} tick={{ fontSize: 10, fill: "rgba(255,255,255,0.55)" }} stroke="rgba(255,255,255,0.15)" />
              <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "rgba(255,255,255,0.05)" }} />
              <Bar dataKey={yKey} fill="#e0e0e0" radius={[6, 6, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
