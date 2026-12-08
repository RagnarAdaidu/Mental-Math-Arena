import { useState } from 'react'
import { Check } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'

export function SettingsPage() {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState(true)
  const [saved, setSaved] = useState(false)

  return <div className="page"><header className="page-header"><div><p className="eyebrow">Preferences</p><h1>Settings</h1></div></header><section className="settings-list"><div className="settings-row"><div><strong>Match notifications</strong><span>Receive alerts when followed players start a challenge.</span></div><button className={`toggle ${notifications ? 'active' : ''}`} aria-label="Toggle notifications" aria-pressed={notifications} onClick={() => setNotifications((value) => !value)}><span/></button></div><div className="settings-row"><div><strong>Display name</strong><span>{user?.username}</span></div><button className="secondary-button" onClick={() => setSaved(true)}>Save</button></div>{saved && <div className="alert success"><Check size={16}/> Settings saved.</div>}</section></div>
}
