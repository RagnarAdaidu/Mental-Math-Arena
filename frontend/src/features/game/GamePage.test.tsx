import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { GamePage } from './GamePage'

const startGame = vi.fn()
const submitGame = vi.fn()

vi.mock('../../api/mockApi', () => ({
  startGame: (...args: unknown[]) => startGame(...args),
  submitGame: (...args: unknown[]) => submitGame(...args),
}))

function renderGame() {
  return render(<MemoryRouter><GamePage /></MemoryRouter>)
}

describe('game page interactions', () => {
  beforeEach(() => {
    startGame.mockReset()
    submitGame.mockReset()
    startGame.mockImplementation(async (_difficulty: string, count: number) => Array.from({ length: count }, (_, index) => index % 2 ? -2 : 3))
  })

  it('changes difficulty and regenerates the challenge', async () => {
    const user = userEvent.setup()
    renderGame()
    await screen.findByLabelText('Numbers to sum')

    await user.click(screen.getByRole('button', { name: 'hard' }))
    await waitFor(() => expect(startGame).toHaveBeenCalledWith('hard', 65))
    expect(screen.getByRole('button', { name: 'hard' })).toHaveClass('active')
  })

  it('changes the number count and renders that many numbers', async () => {
    const user = userEvent.setup()
    renderGame()
    await screen.findByLabelText('Numbers to sum')

    await user.selectOptions(screen.getByRole('combobox', { name: 'Numbers' }), '25')
    await waitFor(() => expect(startGame).toHaveBeenCalledWith('medium', 25))
    expect(screen.getByLabelText('Numbers to sum').children).toHaveLength(25)
  })

  it('shows numeric answer validation', async () => {
    const user = userEvent.setup()
    renderGame()
    await screen.findByLabelText('Numbers to sum')

    await user.click(screen.getByRole('button', { name: 'Submit answer' }))
    expect(await screen.findByText('Enter a valid numeric answer.')).toBeInTheDocument()
  })

  it('prevents duplicate submission and renders the result', async () => {
    let resolveSubmission!: (value: unknown) => void
    submitGame.mockImplementation(() => new Promise((resolve) => { resolveSubmission = resolve }))

    const user = userEvent.setup()
    renderGame()
    await screen.findByLabelText('Numbers to sum')

    await user.type(screen.getByLabelText('Your final sum'), '25')
    const form = screen.getByRole('button', { name: 'Submit answer' }).closest('form')
    expect(form).not.toBeNull()

    fireEvent.submit(form as HTMLFormElement)
    fireEvent.submit(form as HTMLFormElement)
    expect(submitGame).toHaveBeenCalledTimes(1)

    resolveSubmission({ submittedAnswer: 25, correctAnswer: 25, difference: 0, timeTaken: 4, accuracy: 100, pointsEarned: 600, rankAchieved: 1 })
    expect(await screen.findByRole('heading', { name: 'Perfect sum!' })).toBeInTheDocument()
  })
})
