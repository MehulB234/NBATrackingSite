import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatUnits } from '../utils/analytics'

export interface TimingChartPoint {
  label: string
  netProfit: number
  unitsWagered: number
}

interface TimingComparisonChartProps {
  data: TimingChartPoint[]
}

export default function TimingComparisonChart({ data }: TimingComparisonChartProps) {
  return (
    <div className="timing-chart" role="img" aria-label="Overnight versus day-of profit and units wagered">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 12, right: 12, left: 3, bottom: 0 }}>
          <CartesianGrid stroke="#242b28" strokeDasharray="3 5" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: '#9aa49f', fontSize: 10 }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={(value: number) => `${formatUnits(value)}u`} tick={{ fill: '#78827d', fontSize: 9 }} axisLine={false} tickLine={false} width={55} />
          <Tooltip
            formatter={(value) => [`${formatUnits(Number(value))}u`, '']}
            contentStyle={{ color: '#e8ebee', background: '#171c1a', border: '1px solid #303a35', borderRadius: 7, fontSize: 10 }}
            itemStyle={{ color: '#79dbae' }}
            labelStyle={{ color: '#aab4af', marginBottom: 4 }}
          />
          <Legend wrapperStyle={{ color: '#89938e', fontSize: 9 }} />
          <Bar dataKey="netProfit" name="Net profit" fill="#70d7a4" radius={[4, 4, 0, 0]} />
          <Bar dataKey="unitsWagered" name="Units wagered" fill="#4a7260" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
