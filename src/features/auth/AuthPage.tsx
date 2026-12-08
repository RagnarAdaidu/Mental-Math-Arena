import { useState, type FormEvent } from 'react'
import { Eye, EyeOff, Zap } from 'lucide-react'
import { useAuth } from './AuthContext'

export function AuthPage({ mode }: { mode: 'login' | 'signup' }) {
  const { login, signup } = useAuth()
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const next: Record<string, string> = {}
    if (mode === 'signup' && !username.trim()) next.username = 'Username is required.'
    if (!email.trim()) next.email = 'Email is required.'
    else if (!/^\S+@\S+\.\S+$/.test(email)) next.email = 'Enter a valid email address.'
    if (!password) next.password = 'Password is required.'
    if (mode === 'signup' && password && password.length < 6) next.password = 'Use at least 6 characters.'
    if (mode === 'signup' && password !== confirm) next.confirm = 'Passwords do not match.'
    setErrors(next)
    if (Object.keys(next).length) return

    setLoading(true)
    try {
      if (mode === 'login') await login(email, password)
      else await signup(username, email, password)
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : 'Something went wrong.' })
    } finally { setLoading(false) }
  }

  const demoLogin = async () => {
    setLoading(true)
    setErrors({})
    try { await login('demo@mindsprint.com', 'demo123') } catch (error) { setErrors({ form: error instanceof Error ? error.message : 'Could not login.' }) } finally { setLoading(false) }
  }

  return <div className="auth-page">
    <div className="auth-brand"><span className="brand-mark large"><Zap size={22}/></span><div><strong>MindSprint</strong><small>Mental Math Arena</small></div></div>
    <form className="auth-card" onSubmit={submit}>
      <div className="auth-heading"><span>{mode === 'login' ? 'Welcome back' : 'Create your account'}</span><h1>{mode === 'login' ? 'Enter the arena' : 'Join MindSprint'}</h1></div>
      {errors.form && <div className="alert error" role="alert">{errors.form}</div>}
      {mode === 'signup' && <label>Username<input value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Choose a username"/> {errors.username && <small className="field-error">{errors.username}</small>}</label>}
      <label>Email address<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com"/> {errors.email && <small className="field-error">{errors.email}</small>}</label>
      <label>Password<div className="password-input"><input type={showPassword ? 'text' : 'password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your password"/><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>{errors.password && <small className="field-error">{errors.password}</small>}</label>
      {mode === 'signup' && <label>Confirm password<div className="password-input"><input type={showPassword ? 'text' : 'password'} value={confirm} onChange={(event) => setConfirm(event.target.value)} placeholder="Repeat password"/><button type="button" aria-label="Toggle password visibility" onClick={() => setShowPassword((value) => !value)}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>{errors.confirm && <small className="field-error">{errors.confirm}</small>}</label>}
      <button className="primary-button wide" type="submit" disabled={loading}>{loading ? 'Please wait...' : mode === 'login' ? 'Log in' : 'Create account'}</button>
      {mode === 'login' && <button className="demo-button" type="button" onClick={demoLogin} disabled={loading}>Try demo account</button>}
      <p className="auth-switch">{mode === 'login' ? 'New to the arena?' : 'Already have an account?'} <a href={mode === 'login' ? '/signup' : '/login'}>{mode === 'login' ? 'Create account' : 'Log in'}</a></p>
    </form>
  </div>
}
