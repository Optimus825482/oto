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

export type TrendMode = "week" | "today" | "live";

interface AdminTrendChartProps {
  mode: TrendMode;
  trend: { date: string; pageViews: number; inquiries: number }[];
  trendToday: { hour: number; pageViews: number; inquiries: number }[];
  trendLive: { bucket: string; pageViews: number }[];
}

const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/** Ağır grafik kütüphanesi yalnızca panelde, lazy chunk olarak yüklenir. */
export function AdminTrendChart({
  mode,
  trend,
  trendToday,
  trendLive,
}: AdminTrendChartProps) {
  const data =
    mode === "live"
      ? trendLive.map((row) => ({
          label: row.bucket,
          pageViews: row.pageViews,
          inquiries: 0,
        }))
      : mode === "today"
        ? trendToday.map((row) => ({
            label: hourLabel(row.hour),
            pageViews: row.pageViews,
            inquiries: row.inquiries,
          }))
        : trend.map((row) => ({
            label: new Date(`${row.date}T12:00:00`).toLocaleDateString("tr-TR", {
              weekday: "short",
            }),
            pageViews: row.pageViews,
            inquiries: row.inquiries,
          }));

  const tooltipLabel = (label: string) =>
    mode === "live"
      ? `Son 5 dk · ${label}`
      : mode === "today"
        ? `Saat ${label}`
        : label;

  return (
    <div className="mt-4 h-56 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart
          data={data}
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
            minTickGap={mode === "today" ? 28 : 12}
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
            labelFormatter={(label) => tooltipLabel(String(label))}
            formatter={(value, name) => [
              String(value),
              name === "pageViews"
                ? mode === "live"
                  ? "Ziyaret"
                  : "Görüntüleme"
                : "Talep",
            ]}
          />
          <Area
            type="monotone"
            dataKey="pageViews"
            stroke="#F57C00"
            strokeWidth={2}
            fill="url(#obp-views)"
          />
          {mode !== "live" && (
            <Area
              type="monotone"
              dataKey="inquiries"
              stroke="#0A2240"
              strokeWidth={2}
              fill="url(#obp-inquiries)"
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
