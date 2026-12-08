import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, RotateCcw, Trophy, Timer, Target } from 'lucide-react'
import * as api from '../../api/mockApi'
import type { Difficulty, GameResult } from '../../api/types'
import { formatTime } from '../../game/utils'

export function GamePage() {
  const [difficulty, setDifficulty] = useState<Difficulty>('medium')
  const [count, setCount] = useState(65)
  const [numbers, setNumbers] = useState<number[]>([])
  const [answer, setAnswer] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [countdown, setCountdown] = useState(90)
  const [loading, setLoading] = useState(true)
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const submissionLock = useRef(false)
  const [result, setResult] = useState<GameResult | null>(null)
  const [error, setError] = useState('')

  const begin = async (nextDifficulty = difficulty, nextCount = count) => {
    setLoading(true); setSubmitted(false); setResult(null); setAnswer(''); setElapsed(0); setCountdown(90); setError('')
    try { setNumbers(await api.startGame(nextDifficulty, nextCount)) } catch (error) { setError(error instanceof Error ? error.message : 'Could not start the challenge.') } finally { setLoading(false) }
  }

  useEffect(() => { void begin() }, [])

  useEffect(() => {
    if (loading || submitted) return
    const timer = window.setInterval(() => {
      setElapsed((value) => value + 1)
      setCountdown((value) => Math.max(0, value - 1))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [loading, submitted])

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (submitted || submitting || submissionLock.current) return
    if (answer.trim() === '' || !Number.isFinite(Number(answer))) { setError('Enter a valid numeric answer.'); return }
    submissionLock.current = true
    setSubmitting(true)
    try {
      const gameResult = await api.submitGame(numbers, Number(answer), elapsed, difficulty)
      setResult(gameResult); setSubmitted(true)
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not submit your answer.') } finally { submissionLock.current = false; setSubmitting(false) }
  }

  if (result) return <div className="page game-results"><Link className="back-link" to="/"><ArrowLeft size={17}/> Dashboard</Link><div className="result-card"><div className="result-badge"><Trophy size={28}/></div><p className="eyebrow">Challenge complete</p><h1>{result.accuracy === 100 ? 'Perfect sum!' : 'Challenge submitted'}</h1><div className="result-stats"><div><span>Your answer</span><strong>{result.submittedAnswer}</strong></div><div><span>Correct answer</span><strong>{result.correctAnswer}</strong></div><div><span>Difference</span><strong>{result.difference}</strong></div><div><span>Time</span><strong>{formatTime(result.timeTaken)}</strong></div><div><span>Accuracy</span><strong>{result.accuracy}%</strong></div><div><span>Points</span><strong>+{result.pointsEarned}</strong></div></div><div className="rank-result"><Target size={18}/> You are now ranked #{result.rankAchieved}</div><div className="result-actions"><button className="primary-button" onClick={() => void begin()}><RotateCcw size={17}/> Play again</button><Link className="secondary-button" to="/leaderboard">View leaderboard</Link></div></div></div>

  return <div className="game-page">
    <header className="game-header"><Link className="back-link" to="/"><ArrowLeft size={17}/> Exit challenge</Link><div className="game-timers"><span><Timer size={16}/> {formatTime(countdown)} left</span><span>Elapsed {formatTime(elapsed)}</span></div></header>
    <div className="game-toolbar"><div className="segmented" aria-label="Difficulty">{(['easy','medium','hard'] as Difficulty[]).map((level) => <button type="button" className={difficulty === level ? 'active' : ''} disabled={loading} key={level} onClick={() => { setDifficulty(level); void begin(level, count) }}>{level}</button>)}</div><label className="count-control">Numbers<select value={count} disabled={loading} onChange={(event) => { const next = Number(event.target.value); setCount(next); void begin(difficulty, next) }}><option value={25}>25</option><option value={65}>65</option><option value={100}>100</option></select></label></div>
    {error && <div className="alert error">{error}</div>}
    {loading ? <div className="loading-state">Generating challenge...</div> : <><div className="number-grid" aria-label="Numbers to sum">{numbers.map((number, index) => <div className={number < 0 ? 'number negative' : 'number'} key={`${index}-${number}`}>{number > 0 ? '+' : ''}{number}</div>)}</div><form className="answer-bar" onSubmit={submit}><label htmlFor="answer">Your final sum</label><input id="answer" inputMode="numeric" value={answer} onChange={(event) => setAnswer(event.target.value)} placeholder="Enter answer"/><button className="primary-button" type="submit" disabled={submitting || submitted}>{submitting ? 'Submitting...' : 'Submit answer'}</button></form></>}
  </div>
}
