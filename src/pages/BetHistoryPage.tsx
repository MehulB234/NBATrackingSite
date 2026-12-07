import { Link, useOutletContext } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'
import { formatUnits } from '../utils/analytics'

const resultLabels = { pending: 'Pending', win: 'Win', loss: 'Loss', push: 'Push' }

export function BetHistoryPage() {
  const { bets } = useOutletContext<DashboardContext>()

  return (
    <>
      <PageHeading
        title="Bet history"
        description="Every wager, organized and ready to review."
        action={<Link className="button button--primary" to="/add"><Plus size={17} /> Add a bet</Link>}
      />
      <section className="panel data-panel">
        <div className="panel-heading">
          <div><h2>All bets</h2><p>{bets.length ? `${bets.length} bet${bets.length === 1 ? '' : 's'} tracked this season` : 'Your complete betting log'}</p></div>
          <span className="period-pill">2026–27 Season</span>
        </div>
        {bets.length === 0 ? <EmptyState title="No bets in your history" /> : (
          <div className="table-scroll">
            <table className="bet-table">
              <thead>
                <tr>
                  <th>Date</th><th>Player</th><th>Original pick</th><th>Market</th>
                  <th>Direction</th><th>Line</th><th>Odds</th><th>Stake (u)</th>
                  <th>Classification</th><th>Result</th><th>Sportsbook</th>
                </tr>
              </thead>
              <tbody>
                {bets.map((bet) => (
                  <tr key={bet.id}>
                    <td>{new Date(`${bet.date}T12:00:00`).toLocaleDateString()}</td>
                    <td>{bet.playerName}</td>
                    <td>{bet.originalPick}</td>
                    <td>{bet.market}</td>
                    <td>{bet.direction === 'not_applicable' ? '—' : bet.direction}</td>
                    <td>{bet.line === null ? '—' : bet.line}</td>
                    <td>{bet.oddsAmerican > 0 ? `+${bet.oddsAmerican}` : bet.oddsAmerican}</td>
                    <td>{formatUnits(bet.stakeUnits)}u</td>
                    <td>{bet.classification}</td>
                    <td>
                      <span className={`result-pill result-pill--${bet.result}`}>{resultLabels[bet.result]}</span>
                      {bet.isHookLoss && <span className="hook-loss-badge">Hook</span>}
                    </td>
                    <td>{bet.sportsbook ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
