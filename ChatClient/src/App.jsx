import { useState, useEffect } from 'react'
import Login from './components/Login'
import Sidebar from './components/Sidebar'
import ChatWindow from './components/ChatWindow'
import { useChat } from './hooks/useChat'
import { STORAGE_KEYS } from './constants'
import './App.css'

export default function App() {
  const chat = useChat()
  const [connecting, setConnecting] = useState(false)

  // Auto-reconnect if the user has a saved identity in localStorage.
  useEffect(() => {
    const name = localStorage.getItem(STORAGE_KEYS.NAME_KEY)
    if (name && chat.connectionState === 'disconnected' && !chat.currentUser) {
      setConnecting(true)
      chat.connect(name).finally(() => setConnecting(false))
    }
  // Run once on mount only.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleConnect = async (displayName) => {
    setConnecting(true)
    try {
      await chat.connect(displayName)
    } catch {
      // error shown inside Login
    } finally {
      setConnecting(false)
    }
  }

  if (chat.connectionState === 'disconnected' || !chat.currentUser) {
    // Show a plain loader while auto-reconnect is in progress so the user
    // doesn't see a flash of the login form on page refresh.
    if (connecting) {
      return (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--bg-base)' }}>
          <span className="login-spinner" style={{ width: 32, height: 32 }} />
        </div>
      )
    }
    return (
      <Login
        onConnect={handleConnect}
        error={chat.error}
        loading={connecting}
      />
    )
  }

  return (
    <div className="app-layout">
      <Sidebar
        currentUser={chat.currentUser}
        rooms={chat.rooms}
        activeRoom={chat.activeRoom}
        connectionState={chat.connectionState}
        onSelect={chat.selectRoom}
        onCreateRoom={chat.createRoom}
        onJoinRoom={chat.joinRoom}
        onLeaveRoom={chat.leaveRoom}
        onDisconnect={chat.disconnect}
        onOpenDirect={chat.openDirect}
        onLoadUsers={chat.getUsers}
      />
      <ChatWindow
        room={chat.activeRoom}
        messages={chat.activeMessages}
        members={chat.activeMembers}
        onlineMembers={chat.activeOnline}
        typingUsers={chat.activeTyping}
        currentUser={chat.currentUser}
        nameCache={chat.nameCache}
        onSendMessage={chat.sendMessage}
        onSendFile={chat.sendFile}
        onNotifyTyping={chat.notifyTyping}
        onLoadUsers={chat.getUsers}
        onAddMember={chat.addMember}
      />
    </div>
  )
}
