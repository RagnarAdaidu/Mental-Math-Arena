import { NavLink, Outlet } from 'react-router-dom'
import { LayoutDashboard, Play, Trophy, Radio, UserRound, Settings, LogOut, Users } from 'lucide-react'
import { useAuth } from '../../features/auth/AuthContext'

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/play', label: 'Play', icon: Play },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/watch', label: 'Watch', icon: Radio },
  { to: '/following', label: 'Following', icon: Users },
  { to: '/profile', label: 'Profile', icon: UserRound },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function AppLayout() {
  const { user, logout } = useAuth()

  return <div className="app-shell">
    <aside className="sidebar">
      <NavLink to="/" className="brand"><span className="brand-mark">MS</span><span>MindSprint</span></NavLink>
      <nav className="side-nav" aria-label="Main navigation">
        {navItems.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}><Icon size={19}/><span>{label}</span></NavLink>)}
      </nav>
      <div className="sidebar-footer">
        <div className="mini-profile"><div className="avatar">{user?.avatar}</div><div><strong>{user?.username}</strong><small>{user?.totalPoints.toLocaleString()} pts</small></div></div>
        <button className="nav-item logout" onClick={() => void logout()}><LogOut size={19}/><span>Logout</span></button>
      </div>
    </aside>
    <main className="main-content"><Outlet /></main>
  </div>
}
