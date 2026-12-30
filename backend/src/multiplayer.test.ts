import { beforeEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'

import { clean, integrationTest, seedClips } from './test/it.js'

const ctx = integrationTest()

class CollectingSocket {
  private readonly queue: any[] = []
  private readonly waiters: Array<{ type: string; resolve: (message: any) => void }> = []
  private readonly socket: WebSocket
  readonly opened: Promise<void>

  constructor(url: string) {
    this.socket = new WebSocket(url)
    this.opened = new Promise((resolve, reject) => {
      this.socket.once('open', () => resolve())
      this.socket.once('error', reject)
    })
    this.socket.on('message', (data) => {
      const message = JSON.parse(data.toString())
      const index = this.waiters.findIndex((waiter) => waiter.type === message.type)
      if (index >= 0) {
        const [waiter] = this.waiters.splice(index, 1)
        waiter.resolve(message)
      } else {
        this.queue.push(message)
      }
    })
  }

  send(message: Record<string, unknown>): void {
    this.socket.send(JSON.stringify(message))
  }

  await(type: string, timeoutMs = 8000): Promise<any> {
    const index = this.queue.findIndex((message) => message.type === type)
    if (index >= 0) return Promise.resolve(this.queue.splice(index, 1)[0])
    return new Promise((resolve, reject) => {
      const waiter = { type, resolve: (message: any) => { clearTimeout(timer); resolve(message) } }
      const timer = setTimeout(() => {
        const i = this.waiters.indexOf(waiter)
        if (i >= 0) this.waiters.splice(i, 1)
        reject(new Error(`Timed out waiting for message: ${type}`))
      }, timeoutMs)
      this.waiters.push(waiter)
    })
  }

  close(): void {
    this.socket.close()
  }
}

async function connect(name: string): Promise<CollectingSocket> {
  const url = `${ctx.baseUrl.replace('http://', 'ws://')}/ws/game?name=${name}&deviceId=dev-${name}`
  const socket = new CollectingSocket(url)
  await socket.opened
  return socket
}

async function startGame(host: CollectingSocket, guest: CollectingSocket, hostName: string, guestName: string) {
  host.send({ type: 'create', name: hostName })
  await host.await('welcome')
  const code = (await host.await('room')).code as string
  guest.send({ type: 'join', code, name: guestName })
  await guest.await('welcome')
  await guest.await('room')
  await host.await('room')
  host.send({ type: 'start' })
  return code
}

describe('multiplayer', () => {
  beforeEach(async () => {
    await clean(ctx.db)
  })

  it('lets two players play a revealed round', async () => {
    await seedClips(ctx.db, 6)
    const ada = await connect('Ada')
    const bob = await connect('Bob')
    try {
      const code = await startGame(ada, bob, 'Ada', 'Bob')
      const round = await ada.await('round')
      expect(code).not.toBe('')
      expect(round.clip).not.toHaveProperty('latitude')
      expect(round.clip.audioUrl.startsWith('/media/')).toBe(true)

      ada.send({ type: 'guess', roundIndex: 0, lat: 0, lon: 0 })
      bob.send({ type: 'guess', roundIndex: 0, lat: 10, lon: 10 })

      expect((await ada.await('reveal')).results).toHaveLength(2)
      expect(typeof (await bob.await('reveal')).actual.lat).toBe('number')
    } finally {
      ada.close()
      bob.close()
    }
  })

  it('returns an error when joining an unknown room', async () => {
    const cleo = await connect('Cleo')
    try {
      cleo.send({ type: 'join', code: 'ZZZZ', name: 'Cleo' })
      expect((await cleo.await('error')).message).not.toBe('')
    } finally {
      cleo.close()
    }
  })

  it('resumes an in-progress game on rejoin', async () => {
    await seedClips(ctx.db, 6)
    const ada = await connect('Ada')
    const bob = await connect('Bob')
    let adaAgain: CollectingSocket | null = null
    try {
      ada.send({ type: 'create', name: 'Ada' })
      const welcome = await ada.await('welcome')
      const token = welcome.reconnectToken as string
      const playerId = welcome.playerId as string
      const code = (await ada.await('room')).code as string

      bob.send({ type: 'join', code, name: 'Bob' })
      await bob.await('welcome')
      await bob.await('room')
      await ada.await('room')

      ada.send({ type: 'start' })
      await ada.await('round')
      await bob.await('round')
      ada.close()

      adaAgain = await connect('Ada')
      adaAgain.send({ type: 'rejoin', code, token })
      expect((await adaAgain.await('welcome')).playerId).toBe(playerId)
      await adaAgain.await('room')
      expect((await adaAgain.await('round')).roundIndex).toBe(0)

      adaAgain.send({ type: 'guess', roundIndex: 0, lat: 0, lon: 0 })
      bob.send({ type: 'guess', roundIndex: 0, lat: 10, lon: 10 })
      expect((await adaAgain.await('reveal')).results).toHaveLength(2)
      expect((await bob.await('reveal')).results).toHaveLength(2)
    } finally {
      adaAgain?.close()
      bob.close()
    }
  })

  it('lets the host rematch after a game', async () => {
    await seedClips(ctx.db, 6)
    const ada = await connect('Ada')
    const bob = await connect('Bob')
    try {
      await startGame(ada, bob, 'Ada', 'Bob')
      const totalRounds = (await ada.await('round')).totalRounds as number
      await bob.await('round')

      for (let round = 0; round < totalRounds; round++) {
        ada.send({ type: 'guess', roundIndex: round, lat: 0, lon: 0 })
        bob.send({ type: 'guess', roundIndex: round, lat: 10, lon: 10 })
        await ada.await('reveal')
        await bob.await('reveal')
        ada.send({ type: 'next' })
        bob.send({ type: 'next' })
        if (round + 1 < totalRounds) {
          await ada.await('round')
          await bob.await('round')
        } else {
          await ada.await('finished')
          await bob.await('finished')
        }
      }

      ada.send({ type: 'rematch' })
      await ada.await('room')
      expect((await ada.await('round')).roundIndex).toBe(0)
      expect((await bob.await('round')).roundIndex).toBe(0)
    } finally {
      ada.close()
      bob.close()
    }
  })
})
