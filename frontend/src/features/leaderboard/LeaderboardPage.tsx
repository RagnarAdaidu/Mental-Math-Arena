import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, Crown } from 'lucide-react'
import * as api from '../../api/mockApi'
import type { LeaderboardEntry } from '../../api/types'
import { useAuth } from '../auth/AuthContext'

export function LeaderboardPage() {
  const { user } = useAuth()
  const [period, setPeriod] = useState<'global'|'weekly'|'daily'>('global')
  const [entries, setEntries] = useState<LeaderboardEntry[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    api.getLeaderboard(period)
      .then((result) => { if (active) setEntries(result) })
      .catch((requestError) => { if (active) setError(requestError instanceof Error ? requestError.message : 'Could not load leaderboard.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [period])

  const filtered = entries.filter((entry) => entry.username.toLowerCase().includes(search.toLowerCase()))
  const position = entries.findIndex((entry) => entry.id === user?.id) + 1

  if (loading) return <div className="loading-state">Loading leaderboard...</div>
  if (error) return <div className="page"><div className="alert error" role="alert">{error}</div></div>

  return <div className="page"><header className="page-header"><div><p className="eyebrow">Hall of numbers</p><h1>Leaderboard</h1></div><div className="search-box"><Search size={17}/><input aria-label="Search players" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search players"/></div></header>
    <div className="leaderboard-tools"><div className="segmented">{(['global','weekly','daily'] as const).map((item) => <button key={item} className={period === item ? 'active' : ''} onClick={() => setPeriod(item)}>{item}</button>)}</div>{position > 0 && <div className="my-position"><Crown size={16}/> Your position <strong>#{position}</strong></div>}</div>
    <div className="leaderboard-table"><div className="table-head"><span>Rank</span><span>Player</span><span>Points</span><span>Games</span><span>Best</span><span>Accuracy</span></div>{filtered.map((entry, index) => <Link to={`/profile/${entry.id}`} className={`table-row ${entry.id === user?.id ? 'current' : ''}`} key={entry.id}><span className="rank">#{index + 1}</span><span className="player-cell"><div className="avatar">{entry.avatar}</div><strong>{entry.username}</strong>{entry.id === user?.id && <small>You</small>}</span><strong>{entry.totalPoints.toLocaleString()}</strong><span>{entry.gamesPlayed}</span><span>{entry.bestScore}</span><span>{entry.accuracy}%</span></Link>)}{filtered.length === 0 && <div className="empty-state">No players match this search.</div>}</div>
  </div>
}
