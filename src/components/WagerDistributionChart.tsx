import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { chartPalette, chartTooltipStyle } from './chartUtils'

export interface MarketDistributionPoint {
  label: string
  wagers: number
}

export function WagerDistributionChart({ data, totalWagers }: { data: MarketDistributionPoint[]; totalWagers: number }) {
  return (
    <div className="chart-frame chart-frame--donut" role="img" aria-label={`Wager distribution by market, ${totalWagers} total wagers`}>
      <div className="donut-total" aria-hidden="true"><strong>{totalWagers}</strong><span>Wagers</span></div>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="wagers" nameKey="label" innerRadius="57%" outerRadius="82%" paddingAngle={2} stroke="none">
            {data.map((point, index) => <Cell key={point.label} fill={chartPalette[index % chartPalette.length]} />)}
          </Pie>
          <Tooltip formatter={(value) => [value, 'Wagers']} contentStyle={chartTooltipStyle()} />
          <Legend verticalAlign="bottom" height={35} iconType="circle" wrapperStyle={{ color: 'var(--text-secondary)', fontSize: 10 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}
