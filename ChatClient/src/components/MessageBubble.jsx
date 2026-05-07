import { useMemo } from 'react'
import './MessageBubble.css'

const MessageType = { Text: 0, File: 1, Image: 2, Audio: 3, Video: 4, Link: 5 }

function formatTime(iso) {
  const d = new Date(iso)
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes/1024).toFixed(1)} KB`
  return `${(bytes/(1024*1024)).toFixed(1)} MB`
}

// SignalR's JSON protocol serializes byte[] as a base64 string.
// `attachment.data` arrives as a string here, NOT as an array of numbers.
function base64ToBytes(b64) {
  if (!b64) return new Uint8Array()
  // If for any reason an old payload comes through as a number array, fall back.
  if (Array.isArray(b64)) return new Uint8Array(b64)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function makeBlobUrl(attachment) {
  const bytes = base64ToBytes(attachment.data)
  const blob = new Blob([bytes], { type: attachment.contentType })
  return URL.createObjectURL(blob)
}

function downloadFile(attachment) {
  const url = makeBlobUrl(attachment)
  const a = document.createElement('a')
  a.href = url
  a.download = attachment.name
  a.click()
  // Revoke after a tick — some browsers cancel the download otherwise.
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default function MessageBubble({ message, isOwn, grouped, senderName }) {
  const senderId = message.senderId?.value ?? message.senderId
  const time     = formatTime(message.sentAt)
  const att      = message.attachment
  const link     = message.link
  const display  = senderName ?? senderId

  // Memoize the image URL so we don't allocate a new blob on every render.
  // The URL is intentionally not revoked: the message lives for the session,
  // and revoking would break the <img src>.
  const imageUrl = useMemo(
    () => (att && message.type === MessageType.Image) ? makeBlobUrl(att) : null,
    [att, message.type]
  )

  const typeIcon = {
    [MessageType.Image]: '🖼️',
    [MessageType.Audio]: '🎵',
    [MessageType.Video]: '🎬',
    [MessageType.File]:  '📎',
  }[message.type] ?? '📎'

  return (
    <div className={`bubble-row ${isOwn ? 'own' : 'other'} ${grouped ? 'grouped' : ''}`}>
      {!isOwn && !grouped && (
        <div className="bubble-avatar">{display?.[0]?.toUpperCase()}</div>
      )}
      {!isOwn && grouped && <div className="bubble-avatar-spacer" />}

      <div className="bubble-content">
        {!grouped && (
          <div className="bubble-meta">
            {!isOwn && <span className="bubble-sender">{display}</span>}
            <span className="bubble-time">{time}</span>
          </div>
        )}

        <div className={`bubble ${isOwn ? 'bubble-own' : 'bubble-other'}`}>
          {/* Text message */}
          {!att && !link && (
            <p className="bubble-text">{message.content}</p>
          )}

          {/* Image */}
          {att && message.type === MessageType.Image && (
            <div className="bubble-image-wrap">
              <img
                className="bubble-image"
                src={imageUrl}
                alt={att.name}
                onClick={() => downloadFile(att)}
              />
              <span className="bubble-image-name">{att.name}</span>
            </div>
          )}

          {/* File / Audio / Video */}
          {att && message.type !== MessageType.Image && (
            <button className="bubble-file" onClick={() => downloadFile(att)}>
              <span className="bubble-file-icon">{typeIcon}</span>
              <div className="bubble-file-info">
                <span className="bubble-file-name">{att.name}</span>
                <span className="bubble-file-size">{formatSize(att.size)}</span>
              </div>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" className="bubble-file-dl">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"
                  stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
              </svg>
            </button>
          )}

          {/* Link */}
          {link && (
            <a className="bubble-link" href={link.url} target="_blank" rel="noreferrer">
              <span className="bubble-link-icon">🔗</span>
              <div className="bubble-link-info">
                {link.title && <span className="bubble-link-title">{link.title}</span>}
                <span className="bubble-link-url">{link.url}</span>
              </div>
            </a>
          )}
        </div>

        {grouped && (
          <span className="bubble-time-inline">{time}</span>
        )}
      </div>
    </div>
  )
}
