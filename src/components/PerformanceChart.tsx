import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ProfitPoint } from '../utils/analytics'
import { formatUnits } from '../utils/analytics'

interface PerformanceChartProps {
  data: ProfitPoint[]
}

export default function PerformanceChart({ data }: PerformanceChartProps) {
  return (
    <div className="performance-chart" role="img" aria-label="Cumulative net profit from settled bets">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 12, left: 3, bottom: 0 }}>
          <defs>
            <linearGradient id="profitFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#66d49f" stopOpacity={0.2} />
              <stop offset="100%" stopColor="#66d49f" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="#242b28" strokeDasharray="3 5" vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(value: string) => new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            tick={{ fill: '#78827d', fontSize: 9 }}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            tickFormatter={(value: number) => `${formatUnits(value)}u`}
            tick={{ fill: '#78827d', fontSize: 9 }}
            axisLine={false}
            tickLine={false}
            width={48}
          />
          <Tooltip
            labelFormatter={(value) => new Date(`${value}T12:00:00`).toLocaleDateString()}
            formatter={(value) => [`${formatUnits(Number(value))}u`, 'Cumulative profit']}
            contentStyle={{ color: '#e8ebee', background: '#171c1a', border: '1px solid #303a35', borderRadius: 7, fontSize: 10 }}
            itemStyle={{ color: '#79dbae' }}
            labelStyle={{ color: '#aab4af', marginBottom: 4 }}
          />
          <Area type="monotone" dataKey="profit" stroke="#70d7a4" strokeWidth={2} fill="url(#profitFill)" />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
