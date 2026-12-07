export const chartPalette = ['#2563EB', '#6366F1', '#F59E0B', '#06B6D4', '#8B5CF6', '#14B8A6', '#F97316', '#A855F7']

export function formatChartDate(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function chartTooltipStyle() {
  return {
    background: 'var(--card)',
    border: '1px solid var(--border)',
    borderRadius: 10,
    color: 'var(--text-primary)',
    boxShadow: 'var(--shadow-card)',
    fontSize: 12,
  }
}
