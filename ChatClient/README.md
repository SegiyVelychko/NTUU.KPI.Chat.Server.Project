# NTUU KPI Chat — Web Client

React + Vite frontend for the distributed Orleans/SignalR chat server.

## Stack

- **React 18** + Vite
- **@microsoft/signalr** — WebSocket transport
- **DM Sans** + **JetBrains Mono** — typography
- No extra UI libraries — pure CSS with CSS variables

## Quick start

```bash
npm install
npm run dev
```

Opens at http://localhost:3000.
The Vite dev proxy forwards `/chat` → `http://localhost:5000` (WebSocket).

## Production build

```bash
npm run build
# Serve dist/ with any static host, nginx, or:
npm run preview
```

## Config

Edit `vite.config.js` → `server.proxy.target` to point at your server URL.

For production builds set the server URL directly in the Login screen
(or hardcode it in `src/services/chat.js`).

## Features

- Login with username + server URL
- Create rooms: Direct / Group / Broadcast channel
- Join rooms by ID (copy with one click from topbar)
- Real-time messaging via SignalR
- Offline message delivery on reconnect (handled server-side)
- File upload & download (≤ 5MB)
- Link sharing
- Typing indicators
- Online/offline member list
- Heartbeat keepalive (15s interval)
- Auto-reconnect with exponential backoff
