import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import * as api from '../../api/mockApi'
import { useAuth } from '../auth/AuthContext'

export function SettingsPage() {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState(true)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.getPreferences()
      .then((preferences) => setNotifications(preferences.matchNotifications))
      .catch((requestError) => setError(requestError instanceof Error ? requestError.message : 'Could not load preferences.'))
  }, [])

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const preferences = await api.updatePreferences({ matchNotifications: notifications })
      setNotifications(preferences.matchNotifications)
      setSaved(true)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Could not save preferences.')
    } finally {
      setSaving(false)
    }
  }

  return <div className="page"><header className="page-header"><div><p className="eyebrow">Preferences</p><h1>Settings</h1></div></header><section className="settings-list"><div className="settings-row"><div><strong>Match notifications</strong><span>Receive alerts when followed players start a challenge.</span></div><button className={`toggle ${notifications ? 'active' : ''}`} aria-label="Toggle notifications" aria-pressed={notifications} onClick={() => { setNotifications((value) => !value); setSaved(false) }}><span/></button></div><div className="settings-row"><div><strong>Display name</strong><span>{user?.username}</span></div></div><div className="settings-row"><div><strong>Preferences</strong><span>Save your notification settings.</span></div><button className="secondary-button" disabled={saving} onClick={() => void save()}>{saving ? 'Saving...' : 'Save'}</button></div>{error && <div className="alert error">{error}</div>}{saved && <div className="alert success"><Check size={16}/> Settings saved.</div>}</section></div>
}
