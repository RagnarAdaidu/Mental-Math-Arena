import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { AuthPage } from './features/auth/AuthPage'
import { AuthProvider, useAuth } from './features/auth/AuthContext'
import { AppLayout } from './components/layout/AppLayout'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { GamePage } from './features/game/GamePage'
import { LeaderboardPage } from './features/leaderboard/LeaderboardPage'
import { WatchingPage, SpectatorPage } from './features/watching/WatchingPage'
import { ProfilePage } from './features/profile/ProfilePage'
import { SettingsPage } from './features/profile/SettingsPage'

function ProtectedRoutes() {
  const { user, loading } = useAuth()
  if (loading) return <div className="loading-state full">Loading MindSprint...</div>
  if (!user) return <Navigate to="/login" replace />
  return <AppLayout />
}

function AuthRoutes() {
  const { user, loading } = useAuth()
  if (loading) return <div className="loading-state full">Loading MindSprint...</div>
  if (user) return <Navigate to="/" replace />
  return <Outlet />
}

export default function App() {
  return <AuthProvider><BrowserRouter><Routes>
    <Route element={<AuthRoutes />}><Route path="/login" element={<AuthPage mode="login" />} /><Route path="/signup" element={<AuthPage mode="signup" />} /></Route>
    <Route element={<ProtectedRoutes />}>
      <Route index element={<DashboardPage />} />
      <Route path="/play" element={<GamePage />} />
      <Route path="/leaderboard" element={<LeaderboardPage />} />
      <Route path="/watch" element={<WatchingPage />} />
      <Route path="/watch/:id" element={<SpectatorPage />} />
      <Route path="/following" element={<WatchingPage onlyInitially />} />
      <Route path="/profile" element={<ProfilePage />} />
      <Route path="/profile/:id" element={<ProfilePage />} />
      <Route path="/settings" element={<SettingsPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></BrowserRouter></AuthProvider>
}
