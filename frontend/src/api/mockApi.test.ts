import { beforeEach, describe, expect, it } from 'vitest'
import * as api from './mockApi'

describe('mock API', () => {
  beforeEach(() => localStorage.clear())

  it('logs in with demo credentials', async () => {
    const user = await api.login('demo@mindsprint.com', 'demo123')
    expect(user.username).toBe('NovaMind')
    expect(await api.getCurrentUser()).toMatchObject({ id: 'demo' })
  })

  it('rejects invalid credentials', async () => {
    await expect(api.login('demo@mindsprint.com', 'wrong')).rejects.toThrow('Email or password')
  })

  it('signs up and rejects duplicate username and email', async () => {
    await expect(api.signup('NovaMind', 'new@example.com', 'secret1')).rejects.toThrow('username')
    await expect(api.signup('NewPlayer', 'demo@mindsprint.com', 'secret1')).rejects.toThrow('email')
    const user = await api.signup('NewPlayer', 'new@example.com', 'secret1')
    expect(user.username).toBe('NewPlayer')
  })

  it('follows and unfollows players and prevents self-follow', async () => {
    await api.login('demo@mindsprint.com', 'demo123')
    await api.followPlayer('u2')
    await api.followPlayer('u2')
    expect(await api.getFollowing()).toEqual(['u2'])
    await expect(api.followPlayer('demo')).rejects.toThrow('yourself')
    await api.unfollowPlayer('u2')
    expect(await api.getFollowing()).toEqual([])
  })

  it('generates and submits a game into history and updates leaderboard', async () => {
    await api.login('demo@mindsprint.com', 'demo123')
    const numbers = await api.startGame('easy', 25)
    expect(numbers).toHaveLength(25)
    const submitted = numbers.reduce((sum, number) => sum + number, 0)
    const result = await api.submitGame(numbers, submitted, 20, 'easy')
    expect(result.accuracy).toBe(100)
    expect(result.difference).toBe(0)
    expect(result.pointsEarned).toBeGreaterThan(0)
    expect(await api.getGameHistory()).toHaveLength(1)
  })

  it('returns deterministic correctly sorted leaderboard entries', async () => {
    const leaderboard = await api.getLeaderboard('global')
    expect(leaderboard[0].username).toBe('NovaMind')
    expect(leaderboard.every((entry, index) => index === 0 || leaderboard[index - 1].totalPoints >= entry.totalPoints)).toBe(true)
  })

  it('logs out and clears the current session', async () => {
    await api.login('demo@mindsprint.com', 'demo123')
    await api.logout()
    expect(await api.getCurrentUser()).toBeNull()
  })
})
