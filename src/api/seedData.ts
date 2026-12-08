import type { ActivePlayer, LeaderboardEntry, User } from './types'

export const seedUsers: User[] = [
  { id: 'demo', username: 'NovaMind', email: 'demo@mindsprint.com', password: 'demo123', avatar: 'NM', totalPoints: 18420, gamesPlayed: 86, bestScore: 982, averageAccuracy: 94, streak: 12 },
  { id: 'u2', username: 'CipherFox', email: 'cipher@example.com', password: 'demo123', avatar: 'CF', totalPoints: 17640, gamesPlayed: 79, bestScore: 956, averageAccuracy: 92, streak: 8 },
  { id: 'u3', username: 'VectorVee', email: 'vector@example.com', password: 'demo123', avatar: 'VV', totalPoints: 16980, gamesPlayed: 72, bestScore: 943, averageAccuracy: 91, streak: 10 },
  { id: 'u4', username: 'PrimePilot', email: 'prime@example.com', password: 'demo123', avatar: 'PP', totalPoints: 15820, gamesPlayed: 68, bestScore: 928, averageAccuracy: 90, streak: 6 },
  { id: 'u5', username: 'SumSurfer', email: 'sum@example.com', password: 'demo123', avatar: 'SS', totalPoints: 14950, gamesPlayed: 65, bestScore: 915, averageAccuracy: 89, streak: 7 },
  { id: 'u6', username: 'MathMaverick', email: 'maverick@example.com', password: 'demo123', avatar: 'MM', totalPoints: 14120, gamesPlayed: 61, bestScore: 901, averageAccuracy: 88, streak: 5 },
  { id: 'u7', username: 'DigitDrift', email: 'digit@example.com', password: 'demo123', avatar: 'DD', totalPoints: 13740, gamesPlayed: 58, bestScore: 890, averageAccuracy: 87, streak: 9 },
  { id: 'u8', username: 'AlgoAce', email: 'algo@example.com', password: 'demo123', avatar: 'AA', totalPoints: 12980, gamesPlayed: 54, bestScore: 876, averageAccuracy: 86, streak: 4 },
  { id: 'u9', username: 'NeonNerd', email: 'neon@example.com', password: 'demo123', avatar: 'NN', totalPoints: 11820, gamesPlayed: 49, bestScore: 860, averageAccuracy: 85, streak: 3 },
  { id: 'u10', username: 'QuickQuartz', email: 'quartz@example.com', password: 'demo123', avatar: 'QQ', totalPoints: 10960, gamesPlayed: 46, bestScore: 848, averageAccuracy: 84, streak: 6 },
  { id: 'u11', username: 'BinaryBee', email: 'binary@example.com', password: 'demo123', avatar: 'BB', totalPoints: 10340, gamesPlayed: 43, bestScore: 835, averageAccuracy: 83, streak: 2 },
  { id: 'u12', username: 'DecimalDash', email: 'decimal@example.com', password: 'demo123', avatar: 'DX', totalPoints: 9780, gamesPlayed: 40, bestScore: 824, averageAccuracy: 82, streak: 5 },
  { id: 'u13', username: 'RatioRacer', email: 'ratio@example.com', password: 'demo123', avatar: 'RR', totalPoints: 8640, gamesPlayed: 37, bestScore: 812, averageAccuracy: 81, streak: 3 },
  { id: 'u14', username: 'LogicLynx', email: 'logic@example.com', password: 'demo123', avatar: 'LL', totalPoints: 7920, gamesPlayed: 34, bestScore: 798, averageAccuracy: 80, streak: 4 },
  { id: 'u15', username: 'FactorFox', email: 'factor@example.com', password: 'demo123', avatar: 'FF', totalPoints: 7180, gamesPlayed: 31, bestScore: 784, averageAccuracy: 79, streak: 2 },
  { id: 'u16', username: 'RootRover', email: 'root@example.com', password: 'demo123', avatar: 'RO', totalPoints: 6420, gamesPlayed: 28, bestScore: 770, averageAccuracy: 78, streak: 3 },
  { id: 'u17', username: 'TallyTiger', email: 'tally@example.com', password: 'demo123', avatar: 'TT', totalPoints: 5810, gamesPlayed: 25, bestScore: 756, averageAccuracy: 77, streak: 1 },
  { id: 'u18', username: 'ExponentEdge', email: 'exponent@example.com', password: 'demo123', avatar: 'EE', totalPoints: 5240, gamesPlayed: 22, bestScore: 742, averageAccuracy: 76, streak: 2 },
]

export const seedLeaderboard: LeaderboardEntry[] = seedUsers.map((user) => ({
  id: user.id,
  username: user.username,
  avatar: user.avatar,
  totalPoints: user.totalPoints,
  gamesPlayed: user.gamesPlayed,
  bestScore: user.bestScore,
  accuracy: user.averageAccuracy,
}))

export const seedActivePlayers: ActivePlayer[] = seedUsers.slice(1, 10).map((user, index) => ({
  id: user.id,
  username: user.username,
  avatar: user.avatar,
  currentScore: 420 + index * 73,
  difficulty: (['easy', 'medium', 'hard'] as const)[index % 3],
  completed: 18 + index * 6,
  total: 65,
  elapsed: 24 + index * 11,
  status: 'Playing',
  accuracy: 82 + index,
}))
