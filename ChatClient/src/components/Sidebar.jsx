import { useState, useEffect, useRef, useCallback } from 'react'
import './Sidebar.css'

const TYPE_ICONS  = { 0: '💬', 1: '#', 2: '📢' }
const TYPE_LABELS = { 0: 'Direct', 1: 'Group', 2: 'Channel' }

// ── small helpers ────────────────────────────────────────
function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
      <line x1="12" y1="5" x2="12" y2="19" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
      <line x1="5"  y1="12" x2="19" y2="12" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/>
    </svg>
  )
}

// ── People picker modal ──────────────────────────────────
function PeoplePicker({ currentUserId, onSelect, onClose, onLoadUsers }) {
  const [users, setUsers]     = useState(null) // null = loading
  const [query, setQuery]     = useState('')
  const [busy, setBusy]       = useState(false)
  const inputRef              = useRef(null)

  useEffect(() => {
    onLoadUsers()
      .then(list => setUsers(list ?? []))
      .catch(() => setUsers([]))
    inputRef.current?.focus()
  }, [])

  const filtered = users
    ? users.filter(u =>
        u.id !== currentUserId &&
        u.name.toLowerCase().includes(query.toLowerCase())
      )
    : []

  const handleSelect = async (user) => {
    if (busy) return
    setBusy(true)
    try { await onSelect(user.id) } finally { setBusy(false) }
  }

  return (
    <div className="sidebar-modal-backdrop" onClick={onClose}>
      <div className="sidebar-modal" onClick={e => e.stopPropagation()}>
        <h3 className="modal-title">New Direct Message</h3>

        <input
          ref={inputRef}
          className="people-search"
          placeholder="Search people…"
          value={query}
          onChange={e => setQuery(e.target.value)}
        />

        <div className="people-list">
          {users === null && (
            <p className="people-loading">Loading…</p>
          )}
          {users !== null && filtered.length === 0 && (
            <p className="people-empty">
              {query ? 'No matches' : 'No other users online yet'}
            </p>
          )}
          {filtered.map(u => (
            <div
              key={u.id}
              className="people-item"
              onClick={() => handleSelect(u)}
              style={{ opacity: busy ? 0.5 : 1, pointerEvents: busy ? 'none' : 'auto' }}
            >
              <div className="people-avatar">{u.name[0]?.toUpperCase()}</div>
              <span className="people-name">{u.name}</span>
            </div>
          ))}
        </div>

        <div className="modal-actions">
          <button className="modal-btn cancel" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  )
}

// ── Group / Channel create modal ─────────────────────────
function CreateRoomModal({ type, onConfirm, onClose }) {
  const [name, setName] = useState('')
  const label = type === 1 ? 'Group' : 'Channel'

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!name.trim()) return
    onConfirm(name.trim(), type)
    onClose()
  }

  return (
    <div className="sidebar-modal-backdrop" onClick={onClose}>
      <div className="sidebar-modal" onClick={e => e.stopPropagation()}>
        <h3 className="modal-title">New {label}</h3>
        <form onSubmit={handleSubmit}>
          <input
            className="modal-input"
            placeholder={`${label} name`}
            value={name}
            onChange={e => setName(e.target.value)}
            autoFocus
          />
          <div className="modal-actions">
            <button type="button" className="modal-btn cancel" onClick={onClose}>Cancel</button>
            <button type="submit" className="modal-btn confirm">Create</button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Join by ID modal ─────────────────────────────────────
function JoinModal({ onConfirm, onClose }) {
  const [joinId, setJoinId] = useState('')

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!joinId.trim()) return
    onConfirm(joinId.trim())
    onClose()
  }

  return (
    <div className="sidebar-modal-backdrop" onClick={onClose}>
      <div className="sidebar-modal" onClick={e => e.stopPropagation()}>
        <h3 className="modal-title">Join room</h3>
        <form onSubmit={handleSubmit}>
          <input
            className="modal-input"
            placeholder="Paste room ID (GUID)"
            value={joinId}
            onChange={e => setJoinId(e.target.value)}
            autoFocus
            style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}
          />
          <div className="modal-actions">
            <button type="button" className="modal-btn cancel" onClick={onClose}>Cancel</button>
            <button type="submit" className="modal-btn confirm">Join</button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Sidebar ──────────────────────────────────────────────
export default function Sidebar({
  currentUser, rooms, activeRoom, connectionState,
  onSelect, onCreateRoom, onJoinRoom, onLeaveRoom, onDisconnect, onOpenDirect, onLoadUsers,
}) {
  // modal: null | 'direct' | 'group' | 'channel' | 'join'
  const [modal, setModal]           = useState(null)
  const [dropdownOpen, setDropdown] = useState(false)
  const dropdownRef                 = useRef(null)

  // Close dropdown when clicking outside
  useEffect(() => {
    const handler = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target))
        setDropdown(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const openModal = (type) => { setModal(type); setDropdown(false) }

  const handleDirect = useCallback(async (otherUserId) => {
    await onOpenDirect(otherUserId)
    setModal(null)
  }, [onOpenDirect])

  const handleCreate = useCallback(async (name, type) => {
    await onCreateRoom(name, type)
  }, [onCreateRoom])

  const stateColor = {
    connected:    'var(--online)',
    reconnecting: 'var(--typing)',
    connecting:   'var(--typing)',
    disconnected: 'var(--offline)',
  }[connectionState] ?? 'var(--offline)'

  return (
    <aside className="sidebar">
      {/* ── User header ── */}
      <div className="sidebar-header">
        <div className="sidebar-user">
          <div className="sidebar-avatar">
            {currentUser?.name?.[0]?.toUpperCase() ?? '?'}
            <span className="sidebar-status-dot" style={{ background: stateColor }} />
          </div>
          <div className="sidebar-user-info">
            <span className="sidebar-username">{currentUser?.name}</span>
            <span className="sidebar-conn" style={{ color: stateColor }}>
              {connectionState}
            </span>
          </div>
        </div>
        <button className="sidebar-icon-btn danger-btn" title="Disconnect" onClick={onDisconnect}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
      </div>

      {/* ── Toolbar ── */}
      <div className="sidebar-toolbar">
        {/* Join by ID */}
        <button className="sidebar-join-btn" onClick={() => openModal('join')}>
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
            <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          Join by ID
        </button>

        {/* Compose ("+") with dropdown */}
        <div className="sidebar-compose-wrap" ref={dropdownRef}>
          <button
            className="sidebar-compose-btn"
            title="New conversation"
            onClick={() => setDropdown(v => !v)}
          >
            <PlusIcon />
          </button>

          {dropdownOpen && (
            <div className="compose-dropdown">
              <button className="compose-dropdown-item" onClick={() => openModal('direct')}>
                <span className="item-icon">💬</span> New Direct
              </button>
              <button className="compose-dropdown-item" onClick={() => openModal('group')}>
                <span className="item-icon">#</span> New Group
              </button>
              <button className="compose-dropdown-item" onClick={() => openModal('channel')}>
                <span className="item-icon">📢</span> New Channel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Room list ── */}
      <div className="sidebar-section-label">Conversations</div>
      <nav className="sidebar-rooms">
        {rooms.length === 0 && (
          <div className="sidebar-empty">No conversations yet.<br/>Start or join one.</div>
        )}
        {rooms.map(room => {
          const roomId   = room.id?.value ?? room.id
          const activeId = activeRoom?.id?.value ?? activeRoom?.id
          const isActive = roomId === activeId

          return (
            <button
              key={roomId}
              className={`sidebar-room ${isActive ? 'active' : ''}`}
              onClick={() => onSelect(room)}
            >
              <span className="sidebar-room-icon">{TYPE_ICONS[room.type] ?? '#'}</span>
              <span className="sidebar-room-name">{room.name}</span>
              <span className="sidebar-room-type">{TYPE_LABELS[room.type]}</span>
              {isActive && (
                <button
                  className="sidebar-leave-btn"
                  title="Leave"
                  onClick={e => { e.stopPropagation(); onLeaveRoom(room) }}
                >×</button>
              )}
            </button>
          )
        })}
      </nav>

      {/* ── Modals ── */}
      {modal === 'direct' && (
        <PeoplePicker
          currentUserId={currentUser?.id}
          onSelect={handleDirect}
          onClose={() => setModal(null)}
          onLoadUsers={onLoadUsers}
        />
      )}
      {modal === 'group' && (
        <CreateRoomModal
          type={1}
          onConfirm={handleCreate}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'channel' && (
        <CreateRoomModal
          type={2}
          onConfirm={handleCreate}
          onClose={() => setModal(null)}
        />
      )}
      {modal === 'join' && (
        <JoinModal
          onConfirm={onJoinRoom}
          onClose={() => setModal(null)}
        />
      )}
    </aside>
  )
}
