import { useState, useEffect, useCallback, useRef } from 'react'
import * as chat from '../services/chat'
import { STORAGE_KEYS } from '../constants'

const { ID_KEY, NAME_KEY } = STORAGE_KEYS

// Server URL from build-time env. Empty = same-origin (works in docker-compose + vite dev proxy).
const SERVER_URL = import.meta.env.VITE_SERVER_URL ?? ''

function getOrCreateUserId() {
  let id = localStorage.getItem(ID_KEY)
  if (!id) {
    id = (crypto.randomUUID?.() ?? `u_${Math.random().toString(36).slice(2)}_${Date.now()}`)
    localStorage.setItem(ID_KEY, id)
  }
  return id
}

// ── base64 <-> bytes ─────────────────────────────────────
// SignalR's JSON protocol (de)serializes byte[] as a base64 string,
// not as a number array. So we must send base64 and decode base64 on receive.
function bytesToBase64(bytes) {
  let bin = ''
  // chunk to avoid stack-blowing apply() on big files
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(bin)
}

export function useChat() {
  const [connectionState, setConnectionState] = useState('disconnected') // disconnected|connecting|connected|reconnecting
  const [currentUser, setCurrentUser]   = useState(null)   // { id, name }
  const [rooms, setRooms]               = useState([])
  const [activeRoom, setActiveRoom]     = useState(null)
  const [messages, setMessages]         = useState({})
  const [members, setMembers]           = useState({})
  const [onlineMembers, setOnlineMembers] = useState({})
  const [typingUsers, setTypingUsers]   = useState({})
  const [nameCache, setNameCache]       = useState({})    // userId -> display name
  const [error, setError]               = useState(null)

  const typingTimers      = useRef({})
  const nameRequests      = useRef(new Set())
  const refreshMembersRef = useRef(null) // stable ref updated after refreshMembers is declared

  // ── helpers ──────────────────────────────────────────────
  const addMessage = useCallback((msg) => {
    const roomId = msg.chatId?.value ?? msg.chatId
    setMessages(prev => {
      const list = prev[roomId] ?? []
      const msgId = msg.id?.value ?? msg.id
      // dedupe by id (echo + history can overlap on reconnect)
      if (msgId && list.some(m => (m.id?.value ?? m.id) === msgId)) return prev
      return { ...prev, [roomId]: [...list, msg] }
    })
  }, [])

  const clearTyping = useCallback((roomId, userId) => {
    const key = `${roomId}:${userId}`
    clearTimeout(typingTimers.current[key])
    setTypingUsers(prev => {
      const set = new Set(prev[roomId] ?? [])
      set.delete(userId)
      return { ...prev, [roomId]: set }
    })
  }, [])

  const setTyping = useCallback((roomId, userId) => {
    const key = `${roomId}:${userId}`
    clearTimeout(typingTimers.current[key])
    setTypingUsers(prev => {
      const set = new Set(prev[roomId] ?? [])
      set.add(userId)
      return { ...prev, [roomId]: set }
    })
    typingTimers.current[key] = setTimeout(() => clearTyping(roomId, userId), 3000)
  }, [clearTyping])

  // Lazily resolve a userId -> display name (cached). Safe to call many times.
  const resolveName = useCallback(async (userId) => {
    if (!userId) return
    if (nameCache[userId] !== undefined) return
    if (nameRequests.current.has(userId)) return
    nameRequests.current.add(userId)
    try {
      const name = await chat.getUserName(userId)
      setNameCache(prev => ({ ...prev, [userId]: name || userId }))
    } catch {
      setNameCache(prev => ({ ...prev, [userId]: userId }))
    } finally {
      nameRequests.current.delete(userId)
    }
  }, [nameCache])

  // ── connect / disconnect ─────────────────────────────────
  const connect = useCallback(async (displayName) => {
    setConnectionState('connecting')
    setError(null)
    try {
      const userId = getOrCreateUserId()
      localStorage.setItem(NAME_KEY, displayName)

      await chat.connect(SERVER_URL, userId, displayName)
      // Display name is passed in the connection query — server registers it immediately.
      // No need for a separate SetDisplayName hub call.

      setCurrentUser({ id: userId, name: displayName })
      setNameCache(prev => ({ ...prev, [userId]: displayName }))
      setRooms([]) // clear before loading fresh list

      // Restore the user's rooms from server-side persistent state.
      try {
        const myRooms = await chat.getMyRooms()
        if (myRooms?.length) {
          setRooms(prev => {
            const seen = new Set(prev.map(r => r.id?.value ?? r.id))
            const fresh = myRooms.filter(r => !seen.has(r.id?.value ?? r.id))
            return [...prev, ...fresh]
          })
        }
      } catch (e) {
        console.warn('Failed to load rooms on connect:', e)
      }

      setConnectionState('connected')
    } catch (err) {
      setConnectionState('disconnected')
      setError(err.message || 'Connection failed')
      throw err
    }
  }, [])

  const disconnect = useCallback(async () => {
    await chat.disconnect()
    setConnectionState('disconnected')
    setCurrentUser(null)
    setRooms([])
    setActiveRoom(null)
    setMessages({})
    setMembers({})
    setOnlineMembers({})
    setNameCache({})
    // Keep ID and name in localStorage — same browser = same identity on next visit.
    // NAME_KEY is intentionally preserved so the login form pre-fills the display name.
  }, [])

  // ── event listeners ──────────────────────────────────────
  useEffect(() => {
    const off = [
      chat.on('message', msg => {
        addMessage(msg)
        const roomId = msg.chatId?.value ?? msg.chatId
        const senderId = msg.senderId?.value ?? msg.senderId
        clearTyping(roomId, senderId)
        resolveName(senderId)
      }),

      chat.on('joined', room => {
        const roomId = room.id?.value ?? room.id
        setRooms(prev => prev.find(r => (r.id?.value ?? r.id) === roomId) ? prev : [...prev, room])
      }),

      chat.on('left', chatId => {
        const roomId = chatId?.value ?? chatId
        setRooms(prev => prev.filter(r => (r.id?.value ?? r.id) !== roomId))
        setActiveRoom(prev => (prev?.id?.value ?? prev?.id) === roomId ? null : prev)
      }),

      chat.on('typing', ({ chatId, userId }) => {
        const roomId = chatId?.value ?? chatId
        const uid    = userId?.value  ?? userId
        if (uid !== currentUser?.id) {
          setTyping(roomId, uid)
          resolveName(uid)
        }
      }),

      chat.on('deleted', ({ chatId, messageId }) => {
        const roomId = chatId?.value ?? chatId
        const mid    = messageId?.value ?? messageId
        setMessages(prev => ({
          ...prev,
          [roomId]: (prev[roomId] ?? []).filter(m => (m.id?.value ?? m.id) !== mid)
        }))
      }),

      chat.on('roomUpdated', async chatId => {
        const roomId = chatId?.value ?? chatId
        if (refreshMembersRef.current) await refreshMembersRef.current(roomId)
      }),
      chat.on('reconnecting', () => setConnectionState('reconnecting')),
      chat.on('reconnected',  () => setConnectionState('connected')),
      chat.on('closed',       () => setConnectionState('disconnected')),
    ]
    return () => off.forEach(fn => fn())
  }, [addMessage, clearTyping, setTyping, currentUser, resolveName])

  // ── actions ──────────────────────────────────────────────
  // IMPORTANT: declare refreshMembers and resolveName first —
  // other callbacks depend on them and const/useCallback has TDZ in prod bundles.

  const refreshMembers = useCallback(async (roomId) => {
    const [all, online] = await Promise.all([
      chat.getMembers(roomId),
      chat.getOnlineMembers(roomId),
    ])
    setMembers(prev => ({ ...prev, [roomId]: all }))
    setOnlineMembers(prev => ({ ...prev, [roomId]: online }))
    all.forEach(m => resolveName(m.value ?? m))
  }, [resolveName])

  // Keep the ref in sync so event handlers declared before refreshMembers can call it
  // without creating a circular dependency or TDZ in the production bundle.
  refreshMembersRef.current = refreshMembers

  const getUsers = useCallback(() => chat.getUsers(), [])

  const createRoom = useCallback(async (name, type) => {
    const room = await chat.createRoom(name, type)
    setRooms(prev => [...prev, room])
    setActiveRoom(room)
    return room
  }, [])

  const joinRoom = useCallback(async (roomId) => {
    await chat.joinRoom(roomId)
    const room = await chat.getRoomInfo(roomId)
    setRooms(prev => prev.find(r => (r.id?.value ?? r.id) === roomId) ? prev : [...prev, room])
    setActiveRoom(room)

    const history = await chat.getHistory(roomId, 50)
    setMessages(prev => ({ ...prev, [roomId]: history }))
    history.forEach(m => resolveName(m.senderId?.value ?? m.senderId))

    await refreshMembers(roomId)
    return room
  }, [refreshMembers, resolveName])

  const leaveRoom = useCallback(async (room) => {
    const roomId = room.id?.value ?? room.id
    await chat.leaveRoom(roomId)
    setRooms(prev => prev.filter(r => (r.id?.value ?? r.id) !== roomId))
    if ((activeRoom?.id?.value ?? activeRoom?.id) === roomId) setActiveRoom(null)
  }, [activeRoom])

  const selectRoom = useCallback(async (room) => {
    setActiveRoom(room)
    const roomId = room.id?.value ?? room.id

    if (!messages[roomId]) {
      const history = await chat.getHistory(roomId, 50)
      setMessages(prev => ({ ...prev, [roomId]: history }))
      history.forEach(m => resolveName(m.senderId?.value ?? m.senderId))
    }
    await refreshMembers(roomId)
  }, [messages, refreshMembers, resolveName])

  const openDirect = useCallback(async (otherUserId) => {
    const room = await chat.createDirectRoom(otherUserId)
    const roomId = room.id?.value ?? room.id
    setRooms(prev => prev.find(r => (r.id?.value ?? r.id) === roomId) ? prev : [...prev, room])
    setActiveRoom(room)

    if (!messages[roomId]) {
      const history = await chat.getHistory(roomId, 50)
      setMessages(prev => ({ ...prev, [roomId]: history }))
      history.forEach(m => resolveName(m.senderId?.value ?? m.senderId))
    }
    await refreshMembers(roomId)
    return room
  }, [messages, refreshMembers, resolveName])

  const addMember = useCallback(async (roomId, userId) => {
    await chat.addMember(roomId, userId)
  }, [])

  const sendMessage = useCallback(async (content) => {
    if (!activeRoom) return
    const roomId = activeRoom.id?.value ?? activeRoom.id
    await chat.sendMessage(roomId, content)
  }, [activeRoom])

  const sendFile = useCallback(async (file) => {
    if (!activeRoom) return
    const roomId = activeRoom.id?.value ?? activeRoom.id
    const buffer = await file.arrayBuffer()
    const data = bytesToBase64(new Uint8Array(buffer))
    const attachment = {
      name: file.name,
      contentType: file.type || 'application/octet-stream',
      size: file.size,
      data,
    }
    await chat.sendFile(roomId, attachment)
  }, [activeRoom])

  const notifyTyping = useCallback(() => {
    if (!activeRoom) return
    const roomId = activeRoom.id?.value ?? activeRoom.id
    chat.sendTyping(roomId)
  }, [activeRoom])

  const activeRoomId = activeRoom?.id?.value ?? activeRoom?.id
  const activeMessages = messages[activeRoomId] ?? []
  const activeMembers  = members[activeRoomId]  ?? []
  const activeOnline   = onlineMembers[activeRoomId] ?? []
  const activeTyping   = [...(typingUsers[activeRoomId] ?? [])]

  return {
    connectionState, currentUser, rooms, activeRoom, error,
    activeMessages, activeMembers, activeOnline, activeTyping,
    nameCache,
    connect, disconnect,
    createRoom, joinRoom, leaveRoom, selectRoom, openDirect, getUsers, addMember,
    sendMessage, sendFile, notifyTyping,
    refreshMembers,
  }
}
