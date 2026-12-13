export type Difficulty = 'easy' | 'medium' | 'hard'

export interface User {
  id: string
  username: string
  email: string
  avatar: string
  totalPoints: number
  gamesPlayed: number
  bestScore: number
  averageAccuracy: number
  streak: number
}

export type PublicUser = Omit<User, 'email'>

export interface PlayerProfile {
  user: PublicUser
  rank: number
  history: GameHistory[]
  isFollowing: boolean
}

export interface Preferences {
  matchNotifications: boolean
}

export interface GameHistory {
  id: string
  date: string
  score: number
  accuracy: number
  timeTaken: number
  difficulty: Difficulty
  correctAnswer: number
  submittedAnswer: number
}

export interface LeaderboardEntry {
  id: string
  username: string
  avatar: string
  totalPoints: number
  gamesPlayed: number
  bestScore: number
  accuracy: number
}

export interface ActivePlayer {
  id: string
  username: string
  avatar: string
  currentScore: number
  difficulty: Difficulty
  completed: number
  total: number
  elapsed: number
  status: 'Playing' | 'Completed'
  accuracy: number
}

export interface DashboardData {
  rank: number
  gamesPlayed: number
  bestScore: number
  averageAccuracy: number
  streak: number
  recentActivity: GameHistory[]
}

export interface GameResult {
  submittedAnswer: number
  correctAnswer: number
  difference: number
  timeTaken: number
  accuracy: number
  pointsEarned: number
  rankAchieved: number
}
