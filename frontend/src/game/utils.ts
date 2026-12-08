import type { Difficulty } from '../api/types'

export function sumNumbers(numbers: number[]): number {
  return numbers.reduce((sum, number) => sum + number, 0)
}

export function generateChallenge(difficulty: Difficulty, count = 65, random: () => number = Math.random): number[] {
  const ranges: Record<Difficulty, [number, number, number]> = {
    easy: [1, 12, 0.12],
    medium: [2, 36, 0.38],
    hard: [5, 99, 0.48],
  }
  const [minimum, maximum, negativeChance] = ranges[difficulty]

  return Array.from({ length: count }, () => {
    const magnitude = minimum + Math.floor(random() * (maximum - minimum + 1))
    return random() < negativeChance ? -magnitude : magnitude
  })
}

export function calculateDifference(submittedAnswer: number, correctAnswer: number): number {
  return Math.abs(submittedAnswer - correctAnswer)
}

export function calculateAccuracy(submittedAnswer: number, correctAnswer: number): number {
  if (submittedAnswer === correctAnswer) return 100
  const difference = calculateDifference(submittedAnswer, correctAnswer)
  const scale = Math.max(Math.abs(correctAnswer), 10)
  return Math.max(0, Math.round(100 - (difference / scale) * 100))
}

export function calculateScore(difficulty: Difficulty, accuracy: number, seconds: number, count: number): number {
  const difficultyMultiplier = { easy: 1, medium: 1.35, hard: 1.7 }[difficulty]
  const speedBonus = Math.max(0, 180 - seconds * 2)
  return Math.round((accuracy * count * 0.25 + speedBonus) * difficultyMultiplier)
}

export function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  const remainder = seconds % 60
  return `${minutes}:${remainder.toString().padStart(2, '0')}`
}
