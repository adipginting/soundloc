import { getAuthToken, getDeviceId } from './client'

export interface MultiplayerMessage {
  type: string
  [key: string]: unknown
}

/** Thin wrapper around the multiplayer WebSocket with JSON messages. */
export class MultiplayerSocket {
  private socket: WebSocket | null = null
  private listeners = new Set<(message: MultiplayerMessage) => void>()
  private closeListeners = new Set<() => void>()
  private intentionalClose = false

  connect(name: string): Promise<void> {
    this.close()
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
    const params = new URLSearchParams({ name, deviceId: getDeviceId() })
    const token = getAuthToken()
    if (token) {
      params.set('token', token)
    }
    const url = `${protocol}://${window.location.host}/ws/game?${params.toString()}`

    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url)
      this.socket = socket
      socket.onopen = () => {
        this.intentionalClose = false
        resolve()
      }
      socket.onerror = () => reject(new Error('Could not connect to the multiplayer server'))
      socket.onclose = () => {
        const intentional = this.intentionalClose
        this.intentionalClose = false
        this.socket = null
        if (!intentional) {
          this.closeListeners.forEach((listener) => listener())
        }
      }
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data as string) as MultiplayerMessage
          this.listeners.forEach((listener) => listener(message))
        } catch {
          // ignore malformed frames
        }
      }
    })
  }

  isOpen(): boolean {
    return this.socket?.readyState === WebSocket.OPEN
  }

  send(message: Record<string, unknown>): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message))
    }
  }

  onMessage(listener: (message: MultiplayerMessage) => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  onClose(listener: () => void): () => void {
    this.closeListeners.add(listener)
    return () => this.closeListeners.delete(listener)
  }

  close(): void {
    this.intentionalClose = true
    this.socket?.close()
    this.socket = null
  }
}
