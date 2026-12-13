import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Crown, Gamepad2, Target, Trophy, UserPlus, UserCheck } from 'lucide-react'
import * as api from '../../api/mockApi'
import type { GameHistory, PublicUser } from '../../api/types'
import { useAuth } from '../auth/AuthContext'

export function ProfilePage() {
  const { id } = useParams()
  const { user: currentUser } = useAuth()
  const [profile, setProfile] = useState<PublicUser | null>(null)
  const [history, setHistory] = useState<GameHistory[]>([])
  const [following, setFollowing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const profileId = id ?? currentUser?.id
    if (!profileId) return
    setLoading(true)
    setError('')
    Promise.all([api.getPlayerStats(profileId), api.getFollowing()]).then(([stats, ids]) => {
      if (stats) { setProfile(stats.user); setHistory(stats.history) }
      setFollowing(ids.includes(profileId)); setLoading(false)
    }).catch((requestError) => {
      setError(requestError instanceof Error ? requestError.message : 'Could not load player profile.')
    }).finally(() => setLoading(false))
  }, [id, currentUser?.id])

  const toggleFollow = async () => {
    if (!profile) return
    if (following) await api.unfollowPlayer(profile.id)
    else await api.followPlayer(profile.id)
    setFollowing((value) => !value)
  }

  if (loading) return <div className="loading-state">Loading profile...</div>
  if (error) return <div className="page"><div className="alert error" role="alert">{error}</div></div>
  if (!profile) return <div className="empty-state">Player not found.</div>

  return <div className="page"><section className="profile-hero"><div className="avatar profile-avatar">{profile.avatar}</div><div className="profile-name"><p className="eyebrow">Player profile</p><h1>{profile.username}</h1><span>{profile.id === currentUser?.id ? 'Your profile' : 'Arena competitor'}</span></div>{profile.id !== currentUser?.id && <button className="secondary-button" onClick={() => void toggleFollow()}>{following ? <UserCheck size={17}/> : <UserPlus size={17}/>} {following ? 'Following' : 'Follow'}</button>}</section>
    <section className="stat-grid profile-stats"><div className="stat-card"><div className="stat-icon violet"><Crown size={20}/></div><div><span>Rank</span><strong>#{profile.totalPoints > 15000 ? 1 : 12}</strong></div></div><div className="stat-card"><div className="stat-icon green"><Trophy size={20}/></div><div><span>Total points</span><strong>{profile.totalPoints.toLocaleString()}</strong></div></div><div className="stat-card"><div className="stat-icon blue"><Gamepad2 size={20}/></div><div><span>Games played</span><strong>{profile.gamesPlayed}</strong></div></div><div className="stat-card"><div className="stat-icon amber"><Target size={20}/></div><div><span>Avg. accuracy</span><strong>{profile.averageAccuracy}%</strong></div></div></section>
    <section className="panel"><div className="panel-heading"><h2>Recent games</h2></div>{history.length ? <div className="activity-list">{history.slice(0, 8).map((item) => <div className="activity-row" key={item.id}><div className="activity-icon"><Gamepad2 size={17}/></div><div><strong>{item.difficulty} challenge</strong><small>{new Date(item.date).toLocaleDateString()}</small></div><div className="activity-result"><strong>{item.score} pts</strong><small>{item.accuracy}% accuracy</small></div></div>)}</div> : <div className="empty-state">No recent games.</div>}</section>
  </div>
}
