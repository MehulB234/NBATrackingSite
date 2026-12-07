import type { ReactNode } from 'react'

interface MetricCardProps {
  label: string
  value: string
  detail: string
  icon: ReactNode
  tone?: 'positive' | 'negative' | 'neutral'
}

export function MetricCard({ label, value, detail, icon, tone = 'neutral' }: MetricCardProps) {
  return (
    <section className="metric-card">
      <div className="metric-card__top">
        <span>{label}</span>
        <span className={`metric-card__icon metric-card__icon--${tone}`}>{icon}</span>
      </div>
      <div className="metric-card__value">{value}</div>
      <div className="metric-card__detail">{detail}</div>
    </section>
  )
}
