import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Trophy, Gamepad2, Target, Flame, Play, Eye, Crown, Activity } from 'lucide-react'
import * as api from '../../api/mockApi'
import type { DashboardData } from '../../api/types'
import { useAuth } from '../auth/AuthContext'

export function DashboardPage() {
  const { user } = useAuth()
  const [data, setData] = useState<DashboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    api.getDashboard()
      .then(setData)
      .catch((requestError) => setError(requestError instanceof Error ? requestError.message : 'Could not load dashboard.'))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return <div className="loading-state">Loading arena...</div>
  if (error) return <div className="page"><div className="alert error" role="alert">{error}</div></div>

  const stats = [
    { label: 'Global rank', value: `#${data?.rank ?? '-'}`, icon: Crown, tone: 'violet' },
    { label: 'Games played', value: data?.gamesPlayed ?? 0, icon: Gamepad2, tone: 'blue' },
    { label: 'Best score', value: data?.bestScore?.toLocaleString() ?? 0, icon: Trophy, tone: 'green' },
    { label: 'Avg. accuracy', value: `${data?.averageAccuracy ?? 0}%`, icon: Target, tone: 'amber' },
  ]

  return <div className="page">
    <header className="page-header"><div><p className="eyebrow">Arena overview</p><h1>Welcome back, {user?.username}</h1></div><div className="streak-pill"><Flame size={18}/> {data?.streak ?? 0} day streak</div></header>

    <section className="stat-grid">{stats.map(({ label, value, icon: Icon, tone }) => <div className="stat-card" key={label}><div className={`stat-icon ${tone}`}><Icon size={20}/></div><div><span>{label}</span><strong>{value}</strong></div></div>)}</section>

    <section className="dashboard-grid">
      <div className="daily-card"><div><p className="eyebrow">Daily challenge</p><h2>Speed Sum</h2><p>Complete 65 mixed numbers in 90 seconds.</p></div><div className="challenge-reward"><span>Reward</span><strong>+250 XP</strong></div><Link className="primary-button" to="/play"><Play size={17}/> Start challenge</Link></div>
      <div className="panel quick-links"><h2>Quick actions</h2><div className="quick-grid"><Link to="/play"><Play size={20}/><span>Play<small>Start a challenge</small></span></Link><Link to="/leaderboard"><Trophy size={20}/><span>Rankings<small>View leaderboard</small></span></Link><Link to="/watch"><Eye size={20}/><span>Watch<small>Live players</small></span></Link></div></div>
    </section>

    <section className="panel activity-panel"><div className="panel-heading"><h2>Recent activity</h2><Activity size={18}/></div>{data?.recentActivity.length ? <div className="activity-list">{data.recentActivity.map((item) => <div className="activity-row" key={item.id}><div className="activity-icon"><Gamepad2 size={17}/></div><div><strong>{item.difficulty} challenge</strong><small>{new Date(item.date).toLocaleDateString()}</small></div><div className="activity-result"><strong>{item.score} pts</strong><small>{item.accuracy}% accuracy</small></div></div>)}</div> : <div className="empty-state">No completed games yet. Your first result will appear here.</div>}</section>
  </div>
}
