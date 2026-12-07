import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatPercentage, formatUnits } from '../utils/analytics'
import { chartTooltipStyle } from './chartUtils'

export interface ChartMetric {
  label: string
  value: number
}

const axisColor = 'var(--text-secondary)'

export function ProfitMetricChart({
  data,
  format = 'units',
  horizontal = true,
  height = 270,
  label = 'Net profit',
  showValues = false,
}: {
  data: ChartMetric[]
  format?: 'units' | 'percentage' | 'count'
  horizontal?: boolean
  height?: number
  label?: string
  showValues?: boolean
}) {
  const axisFormat = (value: number) => format === 'percentage'
    ? formatPercentage(value)
    : format === 'units' ? `${formatUnits(value)}u` : String(value)
  return (
    <div className="chart-frame" style={{ height }} role="img" aria-label={`${label} comparison chart`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 16, left: 2, bottom: 2 }}>
          <CartesianGrid stroke="var(--border)" strokeDasharray="3 5" vertical={!horizontal} horizontal={horizontal} />
          {horizontal ? (
            <>
              <XAxis type="number" tickFormatter={axisFormat} tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis type="category" dataKey="label" width={94} tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
              <ReferenceLine x={0} stroke="var(--text-faint)" />
            </>
          ) : (
            <>
              <XAxis dataKey="label" tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={axisFormat} tick={{ fill: axisColor, fontSize: 10 }} axisLine={false} tickLine={false} width={54} />
              <ReferenceLine y={0} stroke="var(--text-faint)" />
            </>
          )}
          <Tooltip formatter={(value) => [axisFormat(Number(value)), label]} contentStyle={chartTooltipStyle()} />
          <Bar dataKey="value" name={label} radius={horizontal ? [0, 5, 5, 0] : [5, 5, 0, 0]} maxBarSize={25}>
            {showValues && <LabelList dataKey="value" position={horizontal ? 'right' : 'top'} formatter={(value) => axisFormat(Number(value))} fill="var(--text-secondary)" fontSize={10} />}
            {data.map((point, index) => (
              <Cell
                key={`${point.label}-${index}`}
                fill={point.value > 0 ? '#16A34A' : point.value < 0 ? '#DC2626' : '#94A3B8'}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
