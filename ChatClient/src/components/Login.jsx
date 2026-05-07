import { useState } from 'react'
import { STORAGE_KEYS } from '../constants'
import './Login.css'

export default function Login({ onConnect, error, loading }) {
  const [username, setUsername] = useState(
    () => localStorage.getItem(STORAGE_KEYS.NAME_KEY) ?? ''
  )

  const handleSubmit = (e) => {
    e.preventDefault()
    const name = username.trim() || `user_${Math.random().toString(36).slice(2, 8)}`
    onConnect(name)
  }

  return (
    <div className="login-root">
      <div className="login-glow" />
      <div className="login-card">
        <div className="login-logo">
          <div className="login-logo-icon">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
                fill="var(--accent)" opacity="0.9"/>
            </svg>
          </div>
          <span className="login-logo-text">KPI Chat</span>
        </div>

        <h1 className="login-title">Welcome back</h1>
        <p className="login-subtitle">Connect to your distributed chat system</p>

        <form className="login-form" onSubmit={handleSubmit}>
          <div className="login-field">
            <label className="login-label">Display name</label>
            <input
              className="login-input"
              type="text"
              placeholder="How others will see you"
              value={username}
              onChange={e => setUsername(e.target.value)}
              autoFocus
              autoComplete="off"
            />
          </div>

          {error && (
            <div className="login-error">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
                <line x1="12" y1="8" x2="12" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                <line x1="12" y1="16" x2="12.01" y2="16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              {error}
            </div>
          )}

          <button className="login-btn" type="submit" disabled={loading}>
            {loading ? (
              <span className="login-spinner" />
            ) : (
              <>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"
                    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
                Connect
              </>
            )}
          </button>
        </form>

        <p className="login-hint">
          Built on Orleans Virtual Actors + SignalR
        </p>
      </div>
    </div>
  )
}
