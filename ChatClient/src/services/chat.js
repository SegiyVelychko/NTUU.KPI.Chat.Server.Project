import * as signalR from '@microsoft/signalr'

let connection = null
const listeners = {}

function emit(event, ...args) {
  ;(listeners[event] || []).forEach(fn => fn(...args))
}

export function on(event, fn) {
  if (!listeners[event]) listeners[event] = []
  listeners[event].push(fn)
  return () => {
    listeners[event] = listeners[event].filter(f => f !== fn)
  }
}

export async function connect(serverUrl, userId, displayName) {
  if (connection) await disconnect()

  connection = new signalR.HubConnectionBuilder()
    .withUrl(`${serverUrl}/chat?userId=${encodeURIComponent(userId)}&displayName=${encodeURIComponent(displayName)}`)
    .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
    .configureLogging(signalR.LogLevel.Warning)
    .build()

  connection.on('MessageReceived',   msg  => emit('message', msg))
  connection.on('UserStatusChanged', (uid, status) => emit('status', { userId: uid, status }))
  connection.on('ChatRoomUpdated',   cid  => emit('roomUpdated', cid))
  connection.on('JoinedChatRoom',    room => emit('joined', room))
  connection.on('LeftChatRoom',      cid  => emit('left', cid))
  connection.on('UserTyping',        (cid, uid) => emit('typing', { chatId: cid, userId: uid }))
  connection.on('MessageDeleted',    (cid, mid) => emit('deleted', { chatId: cid, messageId: mid }))

  connection.onreconnecting(() => emit('reconnecting'))
  connection.onreconnected(() => emit('reconnected'))
  connection.onclose(err => emit('closed', err))

  await connection.start()

  // Heartbeat every 8s — keeps the Orleans ObserverManager subscription alive
  // (server-side expiration window is 5 min, so 8s gives plenty of headroom).
  const hb = setInterval(async () => {
    if (connection?.state === signalR.HubConnectionState.Connected) {
      try { await connection.invoke('Heartbeat') } catch {}
    }
  }, 8000)

  connection._heartbeatInterval = hb
  return connection
}

export async function disconnect() {
  if (!connection) return
  clearInterval(connection._heartbeatInterval)
  await connection.stop()
  connection = null
}

export function isConnected() {
  return connection?.state === signalR.HubConnectionState.Connected
}

// Chat actions
export const createRoom = (name, type) =>
  connection.invoke('CreateRoom', name, type)

export const joinRoom = (chatId) =>
  connection.invoke('JoinRoom', chatId)

export const leaveRoom = (chatId) =>
  connection.invoke('LeaveRoom', chatId)

export const sendMessage = (chatId, content) =>
  connection.invoke('SendMessage', chatId, content)

export const sendFile = (chatId, attachment) =>
  connection.invoke('SendFile', chatId, attachment)

export const sendLink = (chatId, link) =>
  connection.invoke('SendLink', chatId, link)

export const sendTyping = (chatId) =>
  connection.invoke('SendTyping', chatId).catch(() => {})

export const getHistory = (chatId, count = 50) =>
  connection.invoke('GetHistory', chatId, count)

export const getMembers = (chatId) =>
  connection.invoke('GetMembers', chatId)

export const getOnlineMembers = (chatId) =>
  connection.invoke('GetOnlineMembers', chatId)

export const getRoomInfo = (chatId) =>
  connection.invoke('GetRoomInfo', chatId)

export const getUsers = () =>
  connection.invoke('GetUsers')

export const createDirectRoom = (otherUserId) =>
  connection.invoke('CreateDirectRoom', otherUserId)

export const addMember = (chatId, userId) =>
  connection.invoke('AddMember', chatId, userId)

export const getMyRooms = () =>
  connection.invoke('GetMyRooms')

export const setDisplayName = (name) =>
  connection.invoke('SetDisplayName', name)

export const getUserName = (userId) =>
  connection.invoke('GetUserName', userId)

// ChatType enum (mirrors C# enum)
export const ChatType = { Direct: 0, Group: 1, Broadcast: 2 }
