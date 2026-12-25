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

  return (
    <div className="rounded-2xl border border-[#e6e8f2] bg-white p-5 shadow-xs">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-[#181b25]">
          {yKey} by {xKey}
        </h3>
        <span className="rounded-full bg-[#eef0ff] px-2.5 py-0.5 text-[11px] font-medium text-[#4a5be0]">
          {useLine ? "Line chart" : "Bar chart"}
        </span>
      </div>
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%">
          {useLine ? (
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef0f8" />
              <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: "#6b7280" }} />
              <YAxis tick={{ fontSize: 11, fill: "#6b7280" }} />
              <Tooltip />
              <Line
                type="monotone"
                dataKey={yKey}
                stroke="#5b6ef5"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: "#5b6ef5" }}
              />
            </LineChart>
          ) : (
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#eef0f8" />
              <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: "#6b7280" }} />
              <YAxis tick={{ fontSize: 11, fill: "#6b7280" }} />
              <Tooltip />
              <Bar dataKey={yKey} fill="#5b6ef5" radius={[6, 6, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
