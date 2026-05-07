import { useState, useEffect, useRef, useCallback } from 'react'
import MessageBubble from './MessageBubble'
import MessageInput from './MessageInput'
import './ChatWindow.css'

// ── Add Member picker ────────────────────────────────────
function AddMemberPicker({ roomId, currentMembers, onLoadUsers, onAdd, onClose }) {
  const [users, setUsers]   = useState(null)
  const [query, setQuery]   = useState('')
  const [busy, setBusy]     = useState(false)
  const [err, setErr]       = useState('')
  const inputRef            = useRef(null)

  const memberIds = new Set(currentMembers.map(m => m.value ?? m))

  useEffect(() => {
    onLoadUsers()
      .then(list => setUsers(list ?? []))
      .catch(() => setUsers([]))
    inputRef.current?.focus()
  }, [])

  const filtered = users
    ? users.filter(u => !memberIds.has(u.id) && u.name.toLowerCase().includes(query.toLowerCase()))
    : []

  const handleAdd = async (user) => {
    if (busy) return
    setBusy(true)
    setErr('')
    try {
      await onAdd(roomId, user.id)
      onClose()
    } catch (e) {
      setErr(e?.message || 'Failed to add member')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="picker-backdrop" onClick={onClose}>
      <div className="picker-modal" onClick={e => e.stopPropagation()}>
        <h3 className="picker-title">Add member</h3>

        <input
          ref={inputRef}
          className="picker-search"
          placeholder="Search people…"
          value={query}
          onChange={e => setQuery(e.target.value)}
        />

        <div className="picker-list">
          {users === null && <p className="picker-hint">Loading…</p>}
          {users !== null && filtered.length === 0 && (
            <p className="picker-hint">{query ? 'No matches' : 'All users are already members'}</p>
          )}
          {filtered.map(u => (
            <div
              key={u.id}
              className="picker-item"
              onClick={() => handleAdd(u)}
              style={{ opacity: busy ? 0.5 : 1, pointerEvents: busy ? 'none' : 'auto' }}
            >
              <div className="picker-avatar">{u.name[0]?.toUpperCase()}</div>
              <span className="picker-name">{u.name}</span>
            </div>
          ))}
        </div>

        {err && <p className="picker-error">{err}</p>}

        <div className="picker-actions">
          <button className="modal-btn cancel" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  )
}

// ── ChatWindow ───────────────────────────────────────────
export default function ChatWindow({
  room, messages, members, onlineMembers, typingUsers,
  currentUser, nameCache, onSendMessage, onSendFile, onNotifyTyping,
  onLoadUsers, onAddMember,
}) {
  const [showMembers,    setShowMembers]    = useState(false)
  const [showAddMember,  setShowAddMember]  = useState(false)
  const [copied,         setCopied]         = useState(false)
  const messagesEndRef = useRef(null)

  const roomId  = room?.id?.value ?? room?.id
  const canAdd  = room?.type === 1 || // Group
    (room?.type === 2 && (room?.ownerId?.value ?? room?.ownerId) === currentUser?.id) // Channel owner

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length])

  const copyId = useCallback(() => {
    navigator.clipboard.writeText(roomId ?? '')
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }, [roomId])

  if (!room) {
    return (
      <div className="chat-empty">
        <div className="chat-empty-icon">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"
              stroke="var(--text-muted)" strokeWidth="1.5" strokeLinejoin="round"/>
          </svg>
        </div>
        <h3 className="chat-empty-title">Select a room</h3>
        <p className="chat-empty-sub">Choose from the sidebar or create a new one</p>
      </div>
    )
  }

  const typeLabel   = { 0: 'Direct Chat', 1: 'Group', 2: 'Broadcast Channel' }[room.type] ?? 'Room'
  const onlineCount = onlineMembers.length
  const totalCount  = members.length

  return (
    <div className="chat-window">
      {/* Topbar */}
      <div className="chat-topbar">
        <div className="chat-topbar-left">
          <span className="chat-room-icon">
            {({ 0: '💬', 1: '#', 2: '📢' })[room.type] ?? '#'}
          </span>
          <div>
            <h2 className="chat-room-name">{room.name}</h2>
            <span className="chat-room-meta">{typeLabel}</span>
          </div>
        </div>

        <div className="chat-topbar-right">
          {/* Add member button — groups and channel owner only */}
          {canAdd && (
            <button
              className="chat-topbar-pill"
              onClick={() => setShowAddMember(true)}
              title="Add member"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                <circle cx="9" cy="7" r="4" stroke="currentColor" strokeWidth="2"/>
                <line x1="19" y1="8" x2="19" y2="14" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
                <line x1="22" y1="11" x2="16" y2="11" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
              </svg>
              Add member
            </button>
          )}

          <button className="chat-topbar-pill" onClick={copyId} title="Copy room ID">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
              <rect x="9" y="9" width="13" height="13" rx="2" stroke="currentColor" strokeWidth="2"/>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"
                stroke="currentColor" strokeWidth="2"/>
            </svg>
            {copied ? 'Copied!' : 'Copy ID'}
          </button>

          <button
            className={`chat-topbar-pill members-pill ${showMembers ? 'active' : ''}`}
            onClick={() => setShowMembers(v => !v)}
          >
            <span className="online-dot" />
            {onlineCount}/{totalCount} online
          </button>
        </div>
      </div>

      <div className="chat-body">
        {/* Messages */}
        <div className="chat-messages">
          {messages.length === 0 && (
            <div className="chat-no-messages">
              <p>No messages yet. Say hello! 👋</p>
            </div>
          )}

          {messages.map((msg, i) => {
            const msgId     = msg.id?.value ?? msg.id
            const prevMsg   = messages[i - 1]
            const prevSender = prevMsg?.senderId?.value ?? prevMsg?.senderId
            const thisSender = msg.senderId?.value ?? msg.senderId
            const grouped   = prevSender === thisSender &&
              Math.abs(new Date(msg.sentAt) - new Date(prevMsg?.sentAt)) < 60000

            return (
              <MessageBubble
                key={msgId ?? i}
                message={msg}
                isOwn={thisSender === currentUser.id}
                grouped={grouped}
                senderName={nameCache?.[thisSender] ?? thisSender}
              />
            )
          })}

          {typingUsers.length > 0 && (
            <div className="chat-typing">
              <div className="typing-dots"><span /><span /><span /></div>
              <span className="typing-text">
                {typingUsers.length === 1
                  ? `${nameCache?.[typingUsers[0]] ?? typingUsers[0]} is typing…`
                  : `${typingUsers.length} people are typing…`}
              </span>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Members panel */}
        {showMembers && (
          <div className="chat-members-panel">
            <div className="members-header">
              Members
              <span className="members-count">{totalCount}</span>
            </div>
            <div className="members-list">
              {members.map(m => {
                const uid         = m.value ?? m
                const isOnline    = onlineMembers.some(o => (o.value ?? o) === uid)
                const isOwner     = (room.ownerId?.value ?? room.ownerId) === uid
                const isYou       = uid === currentUser.id
                const displayName = nameCache?.[uid] ?? uid

                return (
                  <div key={uid} className="member-item">
                    <div className="member-avatar">
                      {displayName[0]?.toUpperCase()}
                      <span className="member-status" style={{
                        background: isOnline ? 'var(--online)' : 'var(--offline)'
                      }} />
                    </div>
                    <div className="member-info">
                      <span className="member-name">
                        {displayName}
                        {isYou   && <span className="member-tag you">you</span>}
                        {isOwner && <span className="member-tag owner">owner</span>}
                      </span>
                      <span className="member-status-text" style={{
                        color: isOnline ? 'var(--online)' : 'var(--text-muted)'
                      }}>
                        {isOnline ? 'Online' : 'Offline'}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <MessageInput
        room={room}
        currentUser={currentUser}
        onSend={onSendMessage}
        onFile={onSendFile}
        onTyping={onNotifyTyping}
      />

      {/* Add member picker */}
      {showAddMember && (
        <AddMemberPicker
          roomId={roomId}
          currentMembers={members}
          onLoadUsers={onLoadUsers}
          onAdd={onAddMember}
          onClose={() => setShowAddMember(false)}
        />
      )}
    </div>
  )
}
