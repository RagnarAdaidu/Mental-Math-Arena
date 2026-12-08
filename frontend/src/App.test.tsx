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
