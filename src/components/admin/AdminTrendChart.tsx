"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface AdminTrendChartProps {
  trend: { date: string; pageViews: number; inquiries: number }[];
}

/** Ağır grafik kütüphanesi yalnızca panelde, lazy chunk olarak yüklenir. */
export function AdminTrendChart({ trend }: AdminTrendChartProps) {
  return (
    <div className="mt-4 h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={trend.map((row) => ({
            ...row,
            label: new Date(`${row.date}T12:00:00`).toLocaleDateString("tr-TR", {
              day: "2-digit",
              month: "short",
            }),
          }))}
          margin={{ top: 4, right: 8, left: -18, bottom: 0 }}
        >
          <defs>
            <linearGradient id="obp-views" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#F57C00" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#F57C00" stopOpacity={0.02} />
            </linearGradient>
            <linearGradient id="obp-inquiries" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0A2240" stopOpacity={0.28} />
              <stop offset="100%" stopColor="#0A2240" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "#64748B" }}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            width={40}
            tick={{ fontSize: 11, fill: "#64748B" }}
          />
          <Tooltip
            contentStyle={{
              borderRadius: 12,
              border: "1px solid #E2E8F0",
              fontSize: 12,
            }}
            formatter={(value, name) => [
              String(value),
              name === "pageViews" ? "Görüntüleme" : "Talep",
            ]}
          />
          <Area
            type="monotone"
            dataKey="pageViews"
            stroke="#F57C00"
            strokeWidth={2}
            fill="url(#obp-views)"
          />
          <Area
            type="monotone"
            dataKey="inquiries"
            stroke="#0A2240"
            strokeWidth={2}
            fill="url(#obp-inquiries)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
