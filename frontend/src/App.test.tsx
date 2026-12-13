import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

const { apiMocks, session } = vi.hoisted(() => ({
  session: { user: null as null | { id: string; username: string; email: string; avatar: string; totalPoints: number; gamesPlayed: number; bestScore: number; averageAccuracy: number; streak: number } },
  apiMocks: {
    getCurrentUser: vi.fn(),
    login: vi.fn(),
    signup: vi.fn(),
    logout: vi.fn(),
    getDashboard: vi.fn(),
  },
}))

vi.mock('./api/mockApi', () => apiMocks)

const demoUser = {
  id: 'demo', username: 'NovaMind', email: 'demo@mindsprint.com', avatar: 'NM',
  totalPoints: 18420, gamesPlayed: 86, bestScore: 982, averageAccuracy: 94, streak: 12,
}

beforeEach(() => {
  vi.clearAllMocks()
  session.user = null
  window.history.pushState({}, '', '/login')
  apiMocks.getCurrentUser.mockImplementation(async () => session.user)
  apiMocks.login.mockImplementation(async () => {
    session.user = demoUser
    return demoUser
  })
  apiMocks.signup.mockImplementation(async (username: string, email: string) => {
    const user = { ...demoUser, id: 'new-user', username, email, totalPoints: 0, gamesPlayed: 0, bestScore: 0, averageAccuracy: 0, streak: 0 }
    session.user = user
    return user
  })
  apiMocks.logout.mockImplementation(async () => { session.user = null })
  apiMocks.getDashboard.mockResolvedValue({ rank: 1, gamesPlayed: 0, bestScore: 0, averageAccuracy: 0, streak: 0, recentActivity: [] })
})

describe('application routes and authentication', () => {
  it('logs in through the demo account and renders the dashboard', async () => {
    render(<App />)
    const user = userEvent.setup()
    await screen.findByRole('heading', { name: 'Enter the arena' })
    await user.click(screen.getByRole('button', { name: 'Try demo account' }))
    expect(await screen.findByRole('heading', { name: /Welcome back, NovaMind/ })).toBeInTheDocument()
  })

  it('redirects unauthenticated users to login', async () => {
    window.history.pushState({}, '', '/leaderboard')
    render(<App />)
    await waitFor(() => expect(window.location.pathname).toBe('/login'))
  })

  it('renders protected dashboard and can log out', async () => {
    render(<App />)
    const user = userEvent.setup()
    await screen.findByRole('heading', { name: 'Enter the arena' })
    await user.click(screen.getByRole('button', { name: 'Try demo account' }))
    await screen.findByRole('heading', { name: /Welcome back, NovaMind/ })
    await user.click(screen.getByRole('button', { name: 'Logout' }))
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Enter the arena' })).toBeInTheDocument())
  })

  it('validates and submits the signup form', async () => {
    window.history.pushState({}, '', '/signup')
    render(<App />)
    const user = userEvent.setup()

    await screen.findByRole('heading', { name: 'Join MindSprint' })
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Username is required.')).toBeInTheDocument()
    expect(screen.getByText('Email is required.')).toBeInTheDocument()

    await user.type(screen.getByPlaceholderText('Choose a username'), 'TestPlayer')
    await user.type(screen.getByPlaceholderText('you@example.com'), 'test@example.com')
    await user.type(screen.getByPlaceholderText('Your password'), 'secret1')
    await user.type(screen.getByPlaceholderText('Repeat password'), 'secret2')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Passwords do not match.')).toBeInTheDocument()

    await user.clear(screen.getByPlaceholderText('Repeat password'))
    await user.type(screen.getByPlaceholderText('Repeat password'), 'secret1')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('heading', { name: /Welcome back, TestPlayer/ })).toBeInTheDocument()
  })

  it('persists the authenticated session across remount', async () => {
    const firstApp = render(<App />)
    const user = userEvent.setup()
    await screen.findByRole('heading', { name: 'Enter the arena' })
    await user.click(screen.getByRole('button', { name: 'Try demo account' }))
    await screen.findByRole('heading', { name: /Welcome back, NovaMind/ })

    expect(screen.getByRole('heading', { name: /Welcome back, NovaMind/ })).toBeInTheDocument()

    firstApp.unmount()
    render(<App />)
    expect(await screen.findByRole('heading', { name: /Welcome back, NovaMind/ })).toBeInTheDocument()
  })
})
