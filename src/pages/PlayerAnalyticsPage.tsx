import { useOutletContext } from 'react-router-dom'
import { BreakdownTable } from '../components/BreakdownTable'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import { calculatePlayerBreakdown } from '../utils/analytics'

export function PlayerAnalyticsPage() {
  const { bets } = useOutletContext<DashboardContext>()
  const players = calculatePlayerBreakdown(bets)

  return (
    <>
      <PageHeading title="Player analytics" description="Explore how your player picks perform throughout the season." />
      <BreakdownTable
        title="Player performance"
        description="Results grouped by player, with lotto records separated from official picks."
        labelHeader="Player"
        rows={players.map((row) => ({ label: row.playerName, summary: row }))}
      />
    </>
  )
}
