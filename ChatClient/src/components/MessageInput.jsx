import { useState, useRef, useCallback } from 'react'
import './MessageInput.css'

const MAX_FILE_SIZE = 5 * 1024 * 1024 // 5MB

export default function MessageInput({ room, currentUser, onSend, onFile, onTyping }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const fileRef = useRef(null)
  const typingRef = useRef(null)

  const roomType = room?.type
  const ownerId  = room?.ownerId?.value ?? room?.ownerId
  const isBroadcastAndNotOwner = roomType === 2 && ownerId !== currentUser?.id

  const handleTextChange = useCallback((e) => {
    setText(e.target.value)
    setError('')

    // Debounce typing event
    clearTimeout(typingRef.current)
    typingRef.current = setTimeout(() => onTyping?.(), 1000)
    onTyping?.()
  }, [onTyping])

  const handleKeyDown = useCallback((e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }, [text])  // eslint-disable-line

  const handleSend = useCallback(async () => {
    const content = text.trim()
    if (!content || sending) return
    if (isBroadcastAndNotOwner) {
      setError('Only the channel owner can post here')
      return
    }

    setSending(true)
    try {
      await onSend(content)
      setText('')
    } catch (err) {
      setError(err.message || 'Failed to send')
    } finally {
      setSending(false)
    }
  }, [text, sending, isBroadcastAndNotOwner, onSend])

  const handleFile = useCallback(async (file) => {
    if (!file) return
    if (file.size > MAX_FILE_SIZE) {
      setError(`File too large. Max 5MB.`)
      return
    }
    if (isBroadcastAndNotOwner) {
      setError('Only the channel owner can post here')
      return
    }
    setError('')
    try {
      await onFile(file)
    } catch (err) {
      setError(err.message || 'Failed to send file')
    }
  }, [isBroadcastAndNotOwner, onFile])

  const handleFileInput = (e) => {
    handleFile(e.target.files?.[0])
    e.target.value = ''
  }

  const handleDrop = useCallback((e) => {
    e.preventDefault()
    handleFile(e.dataTransfer.files?.[0])
  }, [handleFile])

  const placeholder = isBroadcastAndNotOwner
    ? 'You cannot post in this channel'
    : 'Message ' + (room?.name ?? '')

  return (
    <div
      className="input-root"
      onDragOver={e => e.preventDefault()}
      onDrop={handleDrop}
    >
      {error && (
        <div className="input-error">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2"/>
            <line x1="12" y1="8" x2="12" y2="12" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
            <line x1="12" y1="16" x2="12.01" y2="16" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          </svg>
          {error}
        </div>
      )}

      <div className="input-bar">
        {/* File button */}
        <button
          className="input-icon-btn"
          title="Attach file"
          onClick={() => fileRef.current?.click()}
          disabled={isBroadcastAndNotOwner}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"
              stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>
        <input
          ref={fileRef}
          type="file"
          className="sr-only"
          onChange={handleFileInput}
        />

        {/* Text input */}
        <textarea
          className="input-textarea"
          placeholder={placeholder}
          value={text}
          onChange={handleTextChange}
          onKeyDown={handleKeyDown}
          disabled={isBroadcastAndNotOwner || sending}
          rows={1}
        />

        {/* Send button */}
        <button
          className={`input-send-btn ${text.trim() ? 'active' : ''}`}
          onClick={handleSend}
          disabled={!text.trim() || sending || isBroadcastAndNotOwner}
          title="Send (Enter)"
        >
          {sending ? (
            <span className="input-spinner" />
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
              <line x1="22" y1="2" x2="11" y2="13" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              <polygon points="22 2 15 22 11 13 2 9 22 2" fill="currentColor" opacity="0.9"/>
            </svg>
          )}
        </button>
      </div>
    </div>
  )
}
