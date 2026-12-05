import React from "react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const COLORS = ["#15803d", "#d97706", "#0284c7", "#7c3aed", "#dc2626"];

export default function PriceTrendChart({ history = [] }) {
  if (!history.length) return null;

  const marketNames = Array.from(new Set(history.map((h) => h.market_name)));
  const byDate = {};
  history.forEach((row) => {
    if (!byDate[row.recorded_date]) {
      byDate[row.recorded_date] = { date: row.recorded_date };
    }
    byDate[row.recorded_date][row.market_name] = row.modal_price_per_quintal;
  });
  const chartData = Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));

  return (
    <div className="h-[360px] w-full rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis dataKey="date" tick={{ fontSize: 12 }} />
          <YAxis
            tick={{ fontSize: 12 }}
            tickFormatter={(v) => `₹${v}`}
          />
          <Tooltip formatter={(val) => [`₹${val} / quintal`, "Modal Price"]} />
          <Legend />
          {marketNames.map((mkt, idx) => (
            <Line
              key={mkt}
              type="monotone"
              dataKey={mkt}
              stroke={COLORS[idx % COLORS.length]}
              strokeWidth={2.5}
              dot={{ r: 4 }}
              activeDot={{ r: 6 }}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
