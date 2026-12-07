import { useOutletContext } from 'react-router-dom'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { EmptyState } from '../components/EmptyState'
import { PageHeading } from '../components/PageHeading'
import type { DashboardContext } from '../components/DashboardLayout'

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
              <thead><tr><th>Date</th><th>Matchup</th><th>Market</th><th>Selection</th><th>Odds</th><th>Stake</th><th>Result</th></tr></thead>
              <tbody>
                {bets.map((bet) => (
                  <tr key={bet.id}>
                    <td>{new Date(`${bet.placedAt}T12:00:00`).toLocaleDateString()}</td>
                    <td>{bet.game}</td><td>{bet.market}</td><td>{bet.selection}</td>
                    <td>{bet.oddsAmerican > 0 ? `+${bet.oddsAmerican}` : bet.oddsAmerican}</td>
                    <td>${bet.stake.toFixed(2)}</td>
                    <td><span className={`result-pill result-pill--${bet.result}`}>{resultLabels[bet.result]}</span></td>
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
