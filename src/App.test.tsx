import { beforeEach, describe, expect, it } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'

beforeEach(() => { localStorage.clear(); window.history.pushState({}, '', '/login') })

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
})
