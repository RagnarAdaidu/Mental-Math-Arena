import { seedActivePlayers, seedLeaderboard, seedUsers } from './seedData'
import type { ActivePlayer, DashboardData, Difficulty, GameHistory, GameResult, LeaderboardEntry, User } from './types'
import { calculateAccuracy, calculateScore, generateChallenge, sumNumbers } from '../game/utils'

const KEYS = {
  users: 'mindsprint_users',
  session: 'mindsprint_session',
  history: 'mindsprint_history',
  leaderboard: 'mindsprint_leaderboard',
  following: 'mindsprint_following',
}

const delay = (ms = 320) => new Promise((resolve) => setTimeout(resolve, ms))

function read<T>(key: string, fallback: T): T {
  const raw = localStorage.getItem(key)
  if (!raw) return fallback
  try { return JSON.parse(raw) as T } catch { return fallback }
}

function write<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value))
}

function initialize(): void {
  if (!localStorage.getItem(KEYS.users)) write(KEYS.users, seedUsers)
  if (!localStorage.getItem(KEYS.leaderboard)) write(KEYS.leaderboard, seedLeaderboard)
  if (!localStorage.getItem(KEYS.history)) write(KEYS.history, {})
  if (!localStorage.getItem(KEYS.following)) write(KEYS.following, {})
}

initialize()

function users(): User[] { return read<User[]>(KEYS.users, seedUsers) }
function leaderboard(): LeaderboardEntry[] { return read<LeaderboardEntry[]>(KEYS.leaderboard, seedLeaderboard) }

function getSessionUser(): User | null {
  const id = read<string | null>(KEYS.session, null)
  return users().find((user) => user.id === id) ?? null
}

export async function login(email: string, password: string): Promise<User> {
  await delay()
  const user = users().find((item) => item.email.toLowerCase() === email.trim().toLowerCase())
  if (!user || user.password !== password) throw new Error('Email or password is incorrect.')
  write(KEYS.session, user.id)
  return user
}

export async function signup(username: string, email: string, password: string): Promise<User> {
  await delay()
  const normalizedEmail = email.trim().toLowerCase()
  const normalizedUsername = username.trim()
  if (users().some((item) => item.email.toLowerCase() === normalizedEmail)) throw new Error('That email is already registered.')
  if (users().some((item) => item.username.toLowerCase() === normalizedUsername.toLowerCase())) throw new Error('That username is already taken.')

  const id = `u${Date.now()}`
  const user: User = {
    id,
    username: normalizedUsername,
    email: normalizedEmail,
    password,
    avatar: normalizedUsername.slice(0, 2).toUpperCase(),
    totalPoints: 0,
    gamesPlayed: 0,
    bestScore: 0,
    averageAccuracy: 0,
    streak: 0,
  }
  write(KEYS.users, [...users(), user])
  write(KEYS.leaderboard, [...leaderboard(), { id, username: normalizedUsername, avatar: user.avatar, totalPoints: 0, gamesPlayed: 0, bestScore: 0, accuracy: 0 }])
  write(KEYS.session, id)
  return user
}

export async function logout(): Promise<void> {
  await delay(120)
  localStorage.removeItem(KEYS.session)
}

export async function getCurrentUser(): Promise<User | null> {
  await delay(80)
  return getSessionUser()
}

export async function getPlayers(): Promise<User[]> { await delay(); return users() }

export async function getPlayerById(id: string): Promise<User | null> {
  await delay()
  return users().find((user) => user.id === id) ?? null
}

export async function getDashboard(): Promise<DashboardData> {
  await delay()
  const user = getSessionUser()
  if (!user) throw new Error('Not authenticated')
  const sorted = [...leaderboard()].sort((a, b) => b.totalPoints - a.totalPoints)
  const rank = sorted.findIndex((entry) => entry.id === user.id) + 1
  const history = getAllHistory()[user.id] ?? []
  return { rank, gamesPlayed: user.gamesPlayed, bestScore: user.bestScore, averageAccuracy: user.averageAccuracy, streak: user.streak, recentActivity: history.slice(0, 5) }
}

export async function getLeaderboard(period: 'global' | 'weekly' | 'daily' = 'global'): Promise<LeaderboardEntry[]> {
  await delay()
  const entries = leaderboard()
  const factor = period === 'daily' ? 0.72 : period === 'weekly' ? 0.88 : 1
  return entries
    .map((entry) => ({ ...entry, totalPoints: period === 'global' ? entry.totalPoints : Math.round(entry.totalPoints * factor) }))
    .sort((a, b) => b.totalPoints - a.totalPoints || b.accuracy - a.accuracy || a.username.localeCompare(b.username))
}

export async function getActivePlayers(): Promise<ActivePlayer[]> { await delay(); return seedActivePlayers }

export async function followPlayer(playerId: string): Promise<void> {
  await delay()
  const user = getSessionUser()
  if (!user) throw new Error('Not authenticated')
  if (user.id === playerId) throw new Error('You cannot follow yourself.')
  const following = read<Record<string, string[]>>(KEYS.following, {})
  const ids = following[user.id] ?? []
  if (ids.includes(playerId)) return
  following[user.id] = [...ids, playerId]
  write(KEYS.following, following)
}

export async function unfollowPlayer(playerId: string): Promise<void> {
  await delay()
  const user = getSessionUser()
  if (!user) throw new Error('Not authenticated')
  const following = read<Record<string, string[]>>(KEYS.following, {})
  following[user.id] = (following[user.id] ?? []).filter((id) => id !== playerId)
  write(KEYS.following, following)
}

export async function getFollowing(): Promise<string[]> {
  await delay()
  const user = getSessionUser()
  if (!user) return []
  const following = read<Record<string, string[]>>(KEYS.following, {})
  return following[user.id] ?? []
}

export async function startGame(difficulty: Difficulty, count = 65): Promise<number[]> {
  await delay(180)
  return generateChallenge(difficulty, count)
}

function getAllHistory(): Record<string, GameHistory[]> {
  return read<Record<string, GameHistory[]>>(KEYS.history, {})
}

export async function submitGame(numbers: number[], submittedAnswer: number, seconds: number, difficulty: Difficulty): Promise<GameResult> {
  await delay()
  if (!Number.isFinite(submittedAnswer)) throw new Error('Enter a valid numeric answer.')
  const user = getSessionUser()
  if (!user) throw new Error('Not authenticated')

  const correctAnswer = sumNumbers(numbers)
  const accuracy = calculateAccuracy(submittedAnswer, correctAnswer)
  const pointsEarned = calculateScore(difficulty, accuracy, seconds, numbers.length)
  const entry: GameHistory = {
    id: `game-${Date.now()}`,
    date: new Date().toISOString(),
    score: pointsEarned,
    accuracy,
    timeTaken: seconds,
    difficulty,
    correctAnswer,
    submittedAnswer,
  }

  const allHistory = getAllHistory()
  allHistory[user.id] = [entry, ...(allHistory[user.id] ?? [])]
  write(KEYS.history, allHistory)

  const updatedUser: User = {
    ...user,
    totalPoints: user.totalPoints + pointsEarned,
    gamesPlayed: user.gamesPlayed + 1,
    bestScore: Math.max(user.bestScore, pointsEarned),
    averageAccuracy: Math.round(((user.averageAccuracy * user.gamesPlayed) + accuracy) / (user.gamesPlayed + 1)),
    streak: accuracy === 100 ? user.streak + 1 : 0,
  }
  write(KEYS.users, users().map((item) => item.id === user.id ? updatedUser : item))

  const updatedBoard = leaderboard().map((item) => item.id === user.id ? {
    ...item,
    totalPoints: updatedUser.totalPoints,
    gamesPlayed: updatedUser.gamesPlayed,
    bestScore: updatedUser.bestScore,
    accuracy: updatedUser.averageAccuracy,
  } : item)
  write(KEYS.leaderboard, updatedBoard)

  const sorted = [...updatedBoard].sort((a, b) => b.totalPoints - a.totalPoints)
  const rankAchieved = sorted.findIndex((item) => item.id === user.id) + 1
  return { submittedAnswer, correctAnswer, difference: Math.abs(submittedAnswer - correctAnswer), timeTaken: seconds, accuracy, pointsEarned, rankAchieved }
}

export async function getGameHistory(): Promise<GameHistory[]> {
  await delay()
  const user = getSessionUser()
  if (!user) return []
  return getAllHistory()[user.id] ?? []
}

export async function getPlayerStats(id: string): Promise<{ user: User; history: GameHistory[] } | null> {
  await delay()
  const user = users().find((item) => item.id === id)
  if (!user) return null
  return { user, history: getAllHistory()[id] ?? [] }
}
