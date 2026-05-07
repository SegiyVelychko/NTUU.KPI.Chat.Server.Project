// Storage keys for localStorage — extracted to avoid circular imports
// when Login.jsx needs these constants but shouldn't import the full useChat hook.
export const STORAGE_KEYS = {
  ID_KEY:   'chat.userId',
  NAME_KEY: 'chat.displayName',
}
