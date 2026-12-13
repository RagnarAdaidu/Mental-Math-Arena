import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LeaderboardPage } from './leaderboard/LeaderboardPage'
import { WatchingPage, SpectatorPage } from './watching/WatchingPage'
import { ProfilePage } from './profile/ProfilePage'
import { SettingsPage } from './profile/SettingsPage'
import type { ActivePlayer } from '../api/types'

const apiMocks = vi.hoisted(() => ({
  getLeaderboard: vi.fn(),
  getFollowing: vi.fn(),
  followPlayer: vi.fn(),
  unfollowPlayer: vi.fn(),
  getActivePlayers: vi.fn(),
  getPlayerStats: vi.fn(),
  getLivePlayerSocketUrl: vi.fn(),
  getPreferences: vi.fn(),
  updatePreferences: vi.fn(),
}))

vi.mock('../api/mockApi', () => apiMocks)
vi.mock('./auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'demo', username: 'NovaMind', avatar: 'NM', totalPoints: 18420 } }),
}))

const entries = [
  { id: 'demo', username: 'NovaMind', avatar: 'NM', totalPoints: 18420, gamesPlayed: 86, bestScore: 982, accuracy: 94 },
  { id: 'u2', username: 'CipherFox', avatar: 'CF', totalPoints: 17640, gamesPlayed: 79, bestScore: 956, accuracy: 92 },
]

const activePlayers = [
  { id: 'u2', username: 'CipherFox', avatar: 'CF', currentScore: 493, difficulty: 'medium' as const, completed: 18, total: 65, elapsed: 35, status: 'Playing' as const, accuracy: 83 },
  { id: 'u3', username: 'VectorVee', avatar: 'VV', currentScore: 566, difficulty: 'hard' as const, completed: 24, total: 65, elapsed: 46, status: 'Playing' as const, accuracy: 84 },
]

class MockWebSocket {
  static instances: MockWebSocket[] = []
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: ((event: Event) => void) | null = null
  close = vi.fn()
  readonly url: string

  constructor(url: string) {
    this.url = url
    MockWebSocket.instances.push(this)
  }

  emit(payload: ActivePlayer, sequence = 1) {
    this.onmessage?.({ data: JSON.stringify({ type: 'snapshot', sequence, payload }) } as MessageEvent)
  }
}

describe('leaderboard, following, profile, and settings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    apiMocks.getLeaderboard.mockResolvedValue(entries)
    apiMocks.getFollowing.mockResolvedValue([])
    apiMocks.followPlayer.mockResolvedValue(undefined)
    apiMocks.unfollowPlayer.mockResolvedValue(undefined)
    apiMocks.getActivePlayers.mockResolvedValue(activePlayers)
    apiMocks.getLivePlayerSocketUrl.mockReturnValue('ws://localhost:8000/ws/live/players/u2')
    apiMocks.getPreferences.mockResolvedValue({ matchNotifications: true })
    apiMocks.updatePreferences.mockImplementation(async (preferences) => preferences)
    MockWebSocket.instances = []
  })

  it('searches players and highlights the current user', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><LeaderboardPage /></MemoryRouter>)
    expect(await screen.findByText('NovaMind')).toBeInTheDocument()

    await user.type(screen.getByRole('textbox', { name: 'Search players' }), 'cipher')
    expect(screen.getByText('CipherFox')).toBeInTheDocument()
    expect(screen.queryByText('NovaMind')).not.toBeInTheDocument()

    await user.clear(screen.getByRole('textbox', { name: 'Search players' }))
    expect(document.querySelector('.table-row.current')).toHaveTextContent('NovaMind')
  })

  it('switches leaderboard periods', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><LeaderboardPage /></MemoryRouter>)
    await screen.findByText('NovaMind')

    await user.click(screen.getByRole('button', { name: 'daily' }))
    await waitFor(() => expect(apiMocks.getLeaderboard).toHaveBeenCalledWith('daily'))
  })

  it('follows a player and filters followed players', async () => {
    const user = userEvent.setup()
    apiMocks.getFollowing.mockResolvedValueOnce([]).mockResolvedValue(['u2'])
    render(<MemoryRouter><WatchingPage /></MemoryRouter>)

    expect(await screen.findByText('CipherFox')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Follow player' })[0])
    await waitFor(() => expect(apiMocks.followPlayer).toHaveBeenCalledWith('u2'))

    await user.click(screen.getByRole('button', { name: 'Following' }))
    expect(screen.getByText('CipherFox')).toBeInTheDocument()
    expect(screen.queryByText('VectorVee')).not.toBeInTheDocument()
  })

  it('renders a profile and allows follow/unfollow', async () => {
    const user = userEvent.setup()
    apiMocks.getPlayerStats.mockResolvedValue({
      user: { id: 'u2', username: 'CipherFox', avatar: 'CF', totalPoints: 17640, gamesPlayed: 79, bestScore: 956, averageAccuracy: 92, streak: 8 },
      history: [],
    })
    apiMocks.getFollowing.mockResolvedValue([])

    render(<MemoryRouter initialEntries={['/profile/u2']}><Routes><Route path="/profile/:id" element={<ProfilePage />} /></Routes></MemoryRouter>)
    expect(await screen.findByRole('heading', { name: 'CipherFox' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Follow' }))
    await waitFor(() => expect(apiMocks.followPlayer).toHaveBeenCalledWith('u2'))
    expect(screen.getByRole('button', { name: 'Following' })).toBeInTheDocument()
  })

  it('toggles notification settings and saves', async () => {
    const user = userEvent.setup()
    render(<MemoryRouter><SettingsPage /></MemoryRouter>)

    const toggle = screen.getByRole('button', { name: 'Toggle notifications' })
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'false')

    await user.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(apiMocks.updatePreferences).toHaveBeenCalledWith({ matchNotifications: false }))
    expect(screen.getByText('Settings saved.')).toBeInTheDocument()
  })

  it('uses server snapshots and completion events in spectator mode', async () => {
    vi.stubGlobal('WebSocket', MockWebSocket)

    const view = render(<MemoryRouter initialEntries={['/watch/u2']}><Routes><Route path="/watch/:id" element={<SpectatorPage />} /></Routes></MemoryRouter>)
    await waitFor(() => expect(MockWebSocket.instances).toHaveLength(1))
    await act(async () => MockWebSocket.instances[0].emit(activePlayers[0]))
    expect(await screen.findByRole('heading', { name: 'CipherFox' })).toBeInTheDocument()

    await act(async () => {
      MockWebSocket.instances[0].emit({ ...activePlayers[0], currentScore: 900, completed: 65, status: 'Completed' }, 2)
      MockWebSocket.instances[0].emit({ ...activePlayers[0], currentScore: 1 }, 1)
    })
    expect(screen.getByText('Challenge complete')).toBeInTheDocument()
    expect(screen.getByText('Final score: 900')).toBeInTheDocument()
    view.unmount()
    expect(MockWebSocket.instances[0].close).toHaveBeenCalled()
  })
})
