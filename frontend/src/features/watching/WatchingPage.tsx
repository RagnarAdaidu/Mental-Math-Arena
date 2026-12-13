import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Eye, Radio, Users, UserPlus, UserCheck, Timer, Activity } from 'lucide-react'
import * as api from '../../api/mockApi'
import type { ActivePlayer } from '../../api/types'
export function WatchingPage({ onlyInitially = false }: { onlyInitially?: boolean }) {
  const [players, setPlayers] = useState<ActivePlayer[]>([])
  const [following, setFollowing] = useState<string[]>([])
  const [onlyFollowing, setOnlyFollowing] = useState(onlyInitially)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const refresh = async () => {
    setError('')
    try {
      const [active, ids] = await Promise.all([api.getActivePlayers(), api.getFollowing()])
      setPlayers(active)
      setFollowing(ids)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not load active players.')
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { void refresh() }, [])

  const toggleFollow = async (id: string) => {
    if (following.includes(id)) await api.unfollowPlayer(id)
    else await api.followPlayer(id)
    await refresh()
  }

  const visible = onlyFollowing ? players.filter((player) => following.includes(player.id)) : players
  if (loading) return <div className="loading-state">Loading live players...</div>
  if (error) return <div className="page"><div className="alert error" role="alert">{error}</div></div>
  return <div className="page"><header className="page-header"><div><p className="eyebrow"><Radio size={14}/> Live arena</p><h1>Watch players</h1></div><button className={`filter-button ${onlyFollowing ? 'active' : ''}`} onClick={() => setOnlyFollowing((value) => !value)}><Users size={17}/> Following</button></header>{visible.length ? <div className="watch-grid">{visible.map((player) => <article className="watch-card" key={player.id}><div className="watch-card-head"><Link to={`/profile/${player.id}`} className="player-cell"><div className="avatar">{player.avatar}</div><div><strong>{player.username}</strong><small>{player.status}</small></div></Link><button className="icon-button" aria-label={following.includes(player.id) ? 'Unfollow player' : 'Follow player'} onClick={() => void toggleFollow(player.id)}>{following.includes(player.id) ? <UserCheck size={18}/> : <UserPlus size={18}/>}</button></div><div className="live-score"><span>Live score</span><strong>{player.currentScore}</strong></div><div className="progress-meta"><span>{player.completed}/{player.total} numbers</span><span>{player.difficulty}</span></div><div className="progress-track"><div style={{ width: `${Math.round(player.completed / player.total * 100)}%` }}/></div><div className="watch-meta"><span><Timer size={15}/>{player.elapsed}s</span><span>{player.accuracy}% accuracy</span></div><Link className="watch-button" to={`/watch/${player.id}`}><Eye size={17}/> Watch live</Link></article>)}</div> : <div className="empty-state"><Users size={22}/><h3>No followed players live</h3><p>Follow a player or turn off the following filter.</p></div>}</div>
}

export function SpectatorPage() {
  const { id } = useParams()
  const [player, setPlayer] = useState<ActivePlayer | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!id) return
    let active = true
    let lastSequence = 0
    let reconnectTimer: number | undefined
    let socket: WebSocket | undefined
    const connect = () => {
      socket = new WebSocket(api.getLivePlayerSocketUrl(id))
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as { sequence?: number; payload?: ActivePlayer }
          if (message.sequence !== undefined && message.sequence <= lastSequence) return
          if (message.sequence !== undefined) lastSequence = message.sequence
          if (active && message.payload) setPlayer(message.payload)
        } catch {
          if (active) setError('Received an invalid live update.')
        }
      }
      socket.onerror = () => {
        if (active && !player) setError('Could not connect to the live session.')
      }
      socket.onclose = (event) => {
        if (!active) return
        if (event.code === 4401 || event.code === 4404) {
          setError(event.code === 4401 ? 'Your session has expired. Sign in again.' : 'This player is no longer active.')
          return
        }
        reconnectTimer = window.setTimeout(connect, 1000)
      }
    }
    connect()
    return () => {
      active = false
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer)
      socket?.close()
    }
  }, [id])

  if (!player) return error ? <div className="alert error">{error}</div> : <div className="loading-state">Connecting to arena...</div>
  const completed = player.status === 'Completed'
  const percent = Math.round(player.completed / player.total * 100)

  return <div className="page spectator"><header className="page-header"><div><p className="eyebrow"><Radio size={14}/> Live spectator mode</p><h1>{player.username}</h1></div><div className="live-indicator"><span/> {completed ? 'Completed' : 'Live'}</div></header><section className="spectator-layout"><div className="spectator-main"><div className="player-summary"><div className="avatar large">{player.avatar}</div><div><strong>{player.username}</strong><small>{player.difficulty} challenge</small></div><div className="spectator-score"><span>Score</span><strong>{player.currentScore}</strong></div></div><div className="number-stream">{Array.from({ length: player.total }, (_, index) => <div className={index < player.completed ? 'processed' : ''} key={index}>{index < player.completed ? 'OK' : index + 1}</div>)}</div></div><aside className="spectator-panel"><h2>Current run</h2><div className="spectator-stat"><span>Progress</span><strong>{percent}%</strong></div><div className="progress-track"><div style={{ width: `${percent}%` }}/></div><div className="spectator-stat"><span><Activity size={16}/> Accuracy</span><strong>{player.accuracy}%</strong></div><div className="spectator-stat"><span><Timer size={16}/> Time elapsed</span><strong>{player.elapsed}s</strong></div>{completed && <div className="completion-card"><strong>Challenge complete</strong><span>Final score: {player.currentScore}</span></div>}</aside></section></div>
}
