import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as api from './mockApi'

const user = {
  id: 'user-1', username: 'TestPlayer', email: 'test-player@example.com', avatar: 'TP',
  totalPoints: 0, gamesPlayed: 0, bestScore: 0, averageAccuracy: 0, streak: 0,
}

function response(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response
}

describe('backend API adapter', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    vi.stubGlobal('fetch', fetchMock)
  })

  afterEach(() => vi.unstubAllGlobals())

  it('uses the cookie session for login and restores it from the backend', async () => {
    fetchMock.mockResolvedValueOnce(response(user)).mockResolvedValueOnce(response(user))

    expect(await api.login(user.email, 'test-password')).toMatchObject({ id: 'user-1' })
    expect(await api.getCurrentUser()).toMatchObject({ id: 'user-1' })
    expect(fetchMock.mock.calls[0][0]).toContain('/auth/login')
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: 'include', method: 'POST' })
    expect(fetchMock.mock.calls[1][0]).toContain('/auth/me')
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ credentials: 'include' })
  })

  it('returns null when the backend has no authenticated session', async () => {
    fetchMock.mockResolvedValueOnce(response({ code: 'UNAUTHORIZED', message: 'Authentication is required.' }, 401))
    await expect(api.getCurrentUser()).resolves.toBeNull()
  })

  it('surfaces machine-readable backend errors to the UI', async () => {
    fetchMock.mockResolvedValueOnce(response({ code: 'DUPLICATE_USERNAME', message: 'That username is already taken.' }, 409))
    await expect(api.signup('TestPlayer', 'new@example.com', 'secret1')).rejects.toThrow('That username is already taken.')
  })

  it('routes follow operations to the backend', async () => {
    fetchMock.mockResolvedValueOnce(response(null, 204))
      .mockResolvedValueOnce(response({ playerIds: ['u2'] }))
      .mockResolvedValueOnce(response(null, 204))

    await api.followPlayer('u2')
    await expect(api.getFollowing()).resolves.toEqual(['u2'])
    await api.unfollowPlayer('u2')
    expect(fetchMock.mock.calls.map(([url, init]) => [String(url), (init as RequestInit).method])).toEqual([
      ['http://localhost:8000/users/u2/follow', 'PUT'],
      ['http://localhost:8000/me/following', undefined],
      ['http://localhost:8000/users/u2/follow', 'DELETE'],
    ])
  })

  it('submits only the answer and time for a server-owned challenge', async () => {
    const numbers = Array.from({ length: 25 }, (_, index) => index)
    fetchMock.mockResolvedValueOnce(response({ id: 'challenge-1', numbers }))
      .mockResolvedValueOnce(response({
        submittedAnswer: 6, correctAnswer: 6, difference: 0, timeTaken: 20,
        accuracy: 100, pointsEarned: 200, rankAchieved: 1,
      }))

    const challengeNumbers = await api.startGame('easy', 25)
    await api.submitGame(challengeNumbers, 6, 20, 'easy')

    expect(fetchMock.mock.calls[0][0]).toContain('/games')
    const [submissionUrl, submissionInit] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(submissionUrl).toContain('/games/challenge-1/submissions')
    expect(JSON.parse(String(submissionInit.body))).toEqual({ submittedAnswer: 6, timeTaken: 20 })
    expect(new Headers(submissionInit.headers).has('Idempotency-Key')).toBe(true)
    expect(String(submissionInit.body)).not.toContain('numbers')
    expect(submissionInit).toMatchObject({ credentials: 'include' })
  })

  it('unwraps the OpenAPI leaderboard response', async () => {
    fetchMock.mockResolvedValueOnce(response({ period: 'global', entries: [{ id: 'user-1' }], pagination: {}, currentUserPosition: 1 }))
    await expect(api.getLeaderboard('global')).resolves.toEqual([{ id: 'user-1' }])
  })

  it('logs out through the backend session endpoint', async () => {
    fetchMock.mockResolvedValueOnce(response(null, 204))
    await api.logout()
    expect(fetchMock.mock.calls[0][0]).toContain('/auth/logout')
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: 'include', method: 'POST' })
  })

  it('builds a same-origin WebSocket URL when the API base is relative', async () => {
    vi.stubEnv('VITE_API_BASE_URL', '/api')
    vi.resetModules()
    const apiWithRelativeBase = await import('./backendApi')

    const socketUrl = new URL(apiWithRelativeBase.getLivePlayerSocketUrl('player 1'))
    expect(socketUrl.protocol).toBe('ws:')
    expect(socketUrl.pathname).toBe('/api/ws/live/players/player%201')
    expect(socketUrl.host).toBe(window.location.host)
  })
})
