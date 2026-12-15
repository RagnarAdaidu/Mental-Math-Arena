import type {
  ActivePlayer,
  DashboardData,
  Difficulty,
  GameHistory,
  GameResult,
  LeaderboardEntry,
  PlayerProfile,
  Preferences,
  PublicUser,
  User,
} from './types'

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000').replace(/\/+$/, '')
const challengeIds = new WeakMap<number[], { id: string; idempotencyKey: string }>()

interface ApiErrorBody {
  code?: string
  message?: string
  fields?: { field: string; message: string }[]
}

class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  })

  if (response.status === 204) return undefined as T
  const body = await response.json().catch(() => null) as ApiErrorBody | T | null
  if (!response.ok) {
    const error = body as ApiErrorBody | null
    const fieldMessages = error?.fields?.map((field) => field.message).filter(Boolean)
    throw new ApiError(fieldMessages?.length ? fieldMessages.join(' ') : error?.message ?? 'The request failed.', response.status)
  }
  return body as T
}

const postJson = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) })

export async function login(email: string, password: string): Promise<User> {
  return request<User>('/auth/login', postJson({ email, password }))
}

export async function signup(username: string, email: string, password: string): Promise<User> {
  return request<User>('/auth/signup', postJson({ username, email, password }))
}

export async function logout(): Promise<void> {
  await request<void>('/auth/logout', { method: 'POST' })
}

export async function getCurrentUser(): Promise<User | null> {
  try {
    return await request<User>('/auth/me')
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  }
}

export async function getPlayers(): Promise<PublicUser[]> {
  const response = await request<{ items: PublicUser[] }>('/users')
  return response.items
}

export async function getPlayerById(id: string): Promise<PublicUser | null> {
  try {
    return await request<PublicUser>(`/users/${encodeURIComponent(id)}`)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

export async function getDashboard(): Promise<DashboardData> {
  return request<DashboardData>('/dashboard')
}

export async function getLeaderboard(period: 'global' | 'weekly' | 'daily' = 'global'): Promise<LeaderboardEntry[]> {
  const response = await request<{ entries: LeaderboardEntry[] }>(`/leaderboard?period=${period}`)
  return response.entries
}

export async function getActivePlayers(): Promise<ActivePlayer[]> {
  const response = await request<{ items: ActivePlayer[] }>('/live/players')
  return response.items
}

export async function getLivePlayer(id: string): Promise<ActivePlayer> {
  return request<ActivePlayer>(`/live/players/${encodeURIComponent(id)}`)
}

export function getLivePlayerSocketUrl(id: string): string {
  const baseUrl = API_BASE_URL || window.location.origin
  const socketUrl = new URL(
    `${baseUrl}/ws/live/players/${encodeURIComponent(id)}`,
    window.location.origin,
  )
  socketUrl.protocol = socketUrl.protocol === 'https:' ? 'wss:' : 'ws:'
  return socketUrl.toString()
}

export async function followPlayer(playerId: string): Promise<void> {
  await request<void>(`/users/${encodeURIComponent(playerId)}/follow`, { method: 'PUT' })
}

export async function unfollowPlayer(playerId: string): Promise<void> {
  await request<void>(`/users/${encodeURIComponent(playerId)}/follow`, { method: 'DELETE' })
}

export async function getFollowing(): Promise<string[]> {
  const response = await request<{ playerIds: string[] }>('/me/following')
  return response.playerIds
}

export async function startGame(difficulty: Difficulty, count = 65): Promise<number[]> {
  const challenge = await request<{ id: string; numbers: number[] }>('/games', postJson({ difficulty, count }))
  challengeIds.set(challenge.numbers, { id: challenge.id, idempotencyKey: crypto.randomUUID() })
  return challenge.numbers
}

export async function submitGame(
  numbers: number[],
  submittedAnswer: number,
  seconds: number,
  _difficulty: Difficulty,
): Promise<GameResult> {
  const challenge = challengeIds.get(numbers)
  if (!challenge) throw new Error('No active server challenge was found. Start a new challenge and try again.')
  const result = await request<GameResult>(`/games/${encodeURIComponent(challenge.id)}/submissions`, {
    method: 'POST',
    headers: { 'Idempotency-Key': challenge.idempotencyKey },
    body: JSON.stringify({ submittedAnswer, timeTaken: seconds }),
  })
  challengeIds.delete(numbers)
  return result
}

export async function getGameHistory(): Promise<GameHistory[]> {
  const response = await request<{ items: GameHistory[] }>('/me/game-history')
  return response.items
}

export async function getPlayerStats(id: string): Promise<PlayerProfile | null> {
  try {
    return await request<PlayerProfile>(`/users/${encodeURIComponent(id)}/stats`)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

export async function getPreferences(): Promise<Preferences> {
  return request<Preferences>('/me/preferences')
}

export async function updatePreferences(preferences: Preferences): Promise<Preferences> {
  return request<Preferences>('/me/preferences', { method: 'PATCH', body: JSON.stringify(preferences) })
}