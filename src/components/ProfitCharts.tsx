import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { formatUnits } from '../utils/analytics'
import type { ProfitPoint } from '../utils/analytics'
import { chartTooltipStyle, formatChartDate } from './chartUtils'

export interface DailyProfitPoint {
  date: string
  profit: number
}

export interface TimingProfitPoint extends ProfitPoint {
  overnight: number
  dayOf: number
}

const gridColor = 'var(--border)'
const axisColor = 'var(--text-secondary)'

export function CumulativeProfitChart({ data }: { data: ProfitPoint[] }) {
  return (
    <div className="chart-frame chart-frame--large" role="img" aria-label="Interactive cumulative net profit chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
          <defs><linearGradient id="overviewProfitFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563EB" stopOpacity={0.24} /><stop offset="100%" stopColor="#2563EB" stopOpacity={0.015} /></linearGradient></defs>
          <CartesianGrid stroke={gridColor} strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="date" tickFormatter={formatChartDate} tick={{ fill: axisColor, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={28} />
          <YAxis tickFormatter={(value: number) => `${formatUnits(value)}u`} tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} width={54} />
          <ReferenceLine y={0} stroke="var(--text-faint)" strokeDasharray="4 4" />
          <Tooltip labelFormatter={(value) => formatChartDate(String(value))} formatter={(value) => [`${formatUnits(Number(value))}u`, 'Cumulative profit']} contentStyle={chartTooltipStyle()} />
          <Area type="linear" dataKey="profit" stroke="#2563EB" strokeWidth={2.5} fill="url(#overviewProfitFill)" activeDot={{ r: 5, strokeWidth: 0 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

export function DailyProfitChart({ data }: { data: DailyProfitPoint[] }) {
  return (
    <div className="chart-frame" role="img" aria-label="Daily settled profit and loss bar chart">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={gridColor} strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="date" tickFormatter={formatChartDate} tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={26} />
          <YAxis tickFormatter={(value: number) => `${formatUnits(value)}u`} tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} width={52} />
          <ReferenceLine y={0} stroke="var(--text-faint)" />
          <Tooltip labelFormatter={(value) => formatChartDate(String(value))} formatter={(value) => [`${formatUnits(Number(value))}u`, 'Daily profit']} contentStyle={chartTooltipStyle()} />
          <Bar dataKey="profit" name="Daily profit" radius={[4, 4, 0, 0]} maxBarSize={24}>
            {data.map((point) => <Cell key={point.date} fill={point.profit >= 0 ? '#16A34A' : '#DC2626'} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function TimingCumulativeChart({ data }: { data: TimingProfitPoint[] }) {
  return (
    <div className="chart-frame chart-frame--large" role="img" aria-label="Cumulative profit curves for overnight and day-of wagers">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={gridColor} strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="date" tickFormatter={formatChartDate} tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} minTickGap={28} />
          <YAxis tickFormatter={(value: number) => `${formatUnits(value)}u`} tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} width={54} />
          <ReferenceLine y={0} stroke="var(--text-faint)" strokeDasharray="4 4" />
          <Tooltip labelFormatter={(value) => formatChartDate(String(value))} formatter={(value) => [`${formatUnits(Number(value))}u`]} contentStyle={chartTooltipStyle()} />
          <Legend wrapperStyle={{ color: axisColor, fontSize: 11 }} />
          <Line type="monotone" dataKey="overnight" name="Overnight" stroke="#2563EB" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
          <Line type="monotone" dataKey="dayOf" name="Day-of" stroke="#8B5CF6" strokeWidth={2.5} dot={false} activeDot={{ r: 4 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}
