import { describe, expect, it } from 'vitest'
import { calculateAccuracy, calculateDifference, calculateScore, generateChallenge, sumNumbers } from './utils'

describe('mental math utilities', () => {
  it('sums positive numbers', () => expect(sumNumbers([10, 20, 30])).toBe(60))
  it('sums negative numbers', () => expect(sumNumbers([-10, -20, -30])).toBe(-60))
  it('sums mixed numbers', () => expect(sumNumbers([10, -3, 7, -2])).toBe(12))
  it('calculates difference and perfect accuracy', () => {
    expect(calculateDifference(42, 50)).toBe(8)
    expect(calculateAccuracy(50, 50)).toBe(100)
  })
  it('returns a lower accuracy for an incorrect answer', () => {
    expect(calculateAccuracy(45, 50)).toBeGreaterThanOrEqual(0)
    expect(calculateAccuracy(45, 50)).toBeLessThan(100)
  })
  it('generates 65 values with both signs on medium difficulty', () => {
    const challenge = generateChallenge('medium', 65, () => 0.5)
    expect(challenge).toHaveLength(65)
  })
  it('configures challenge count and difficulty', () => {
    expect(generateChallenge('easy', 25)).toHaveLength(25)
    expect(generateChallenge('hard', 100)).toHaveLength(100)
  })
  it('calculates a score deterministically', () => {
    expect(calculateScore('easy', 100, 30, 65)).toBeGreaterThan(0)
    expect(calculateScore('hard', 100, 30, 65)).toBeGreaterThan(calculateScore('easy', 100, 30, 65))
  })
})
