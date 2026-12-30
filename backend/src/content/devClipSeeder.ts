import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import { ClipRepository } from '../clip/clipRepository.js'
import type { Db } from '../config/db.js'
import type { Properties } from '../config/properties.js'
import type { FastifyBaseLogger } from 'fastify'

interface Seed {
  file: string
  title: string
  description: string
  lat: number
  lon: number
  place: string
  country: string
  seconds: number
  baseFreq: number
  modFreq: number
  noise: number
}

const SAMPLE_RATE = 22050
const AUTHOR = 'SoundLoc dev generator'
const LICENSE = 'CC0 1.0'

const SEEDS: Seed[] = [
  { file: 'dev-01-lofoten.wav', title: 'Coastal wind over a rocky shore', description: 'Steady wind, breaking waves and distant calls.', lat: 68.15, lon: 13.61, place: 'Lofoten', country: 'Norway', seconds: 14, baseFreq: 92, modFreq: 0.11, noise: 0.85 },
  { file: 'dev-02-bangkok.wav', title: 'Bustling street market', description: 'Vendors calling over crowd noise and scooters.', lat: 13.75, lon: 100.5, place: 'Bangkok', country: 'Thailand', seconds: 14, baseFreq: 210, modFreq: 0.9, noise: 0.6 },
  { file: 'dev-03-amazon.wav', title: 'Dawn chorus in the rainforest', description: 'Dense insects and birds under a light drizzle.', lat: -3.47, lon: -62.27, place: 'Amazonas', country: 'Brazil', seconds: 14, baseFreq: 430, modFreq: 2.3, noise: 0.5 },
  { file: 'dev-04-calais.wav', title: 'Harbour bells', description: 'Bells and gulls over a working port.', lat: 51.05, lon: 1.85, place: 'Calais', country: 'France', seconds: 14, baseFreq: 330, modFreq: 0.35, noise: 0.4 },
  { file: 'dev-05-sahara.wav', title: 'Desert wind', description: 'A low, dry drone and shifting sand.', lat: 23.42, lon: 25, place: 'Western Desert', country: 'Egypt', seconds: 14, baseFreq: 60, modFreq: 0.07, noise: 0.9 },
  { file: 'dev-06-tokyo.wav', title: 'City crossing at night', description: 'Rain on pavement and a distant train.', lat: 35.68, lon: 139.69, place: 'Tokyo', country: 'Japan', seconds: 14, baseFreq: 150, modFreq: 1.7, noise: 0.7 },
  { file: 'dev-07-patagonia.wav', title: 'Patagonian gusts', description: 'Sharp wind across open steppe.', lat: -50, lon: -73, place: 'Patagonia', country: 'Argentina', seconds: 14, baseFreq: 78, modFreq: 0.19, noise: 0.95 },
  { file: 'dev-08-reykjavik.wav', title: 'Geothermal vent', description: 'Low rumble, hissing steam and wind.', lat: 64.13, lon: -21.9, place: 'Reykjavík', country: 'Iceland', seconds: 14, baseFreq: 120, modFreq: 0.05, noise: 0.8 },
]

/**
 * Generates short synthetic WAV ambiences and seeds one clip per file, so a
 * fresh checkout is immediately playable. Safe to re-run; only writes missing files.
 */
export async function seedDevClips(db: Db, properties: Properties, log: FastifyBaseLogger): Promise<void> {
  const mediaDir = path.resolve(properties.mediaDir)
  mkdirSync(mediaDir, { recursive: true })
  const repo = new ClipRepository(db)

  let filesCreated = 0
  let clipsCreated = 0
  for (const seed of SEEDS) {
    const file = path.join(mediaDir, seed.file)
    if (!existsSync(file)) {
      writeFileSync(file, writeWav(synthesize(seed)))
      filesCreated++
    }
    const result = await repo.upsertByAudioFile({
      audioFile: seed.file,
      title: seed.title,
      description: seed.description,
      latitude: seed.lat,
      longitude: seed.lon,
      placeName: seed.place,
      country: seed.country,
      author: AUTHOR,
      license: LICENSE,
      sourceUrl: null,
      durationSeconds: seed.seconds,
    })
    if (result.created) clipsCreated++
  }
  log.info(
    { filesCreated, clipsCreated, total: SEEDS.length, mediaDir },
    'Dev seed ready',
  )
}

function synthesize(seed: Seed): Buffer {
  const totalSamples = SAMPLE_RATE * seed.seconds
  const pcm = Buffer.alloc(totalSamples * 2)
  let state = javaStringHash(seed.file) || 1
  const nextDouble = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
  let lowpass = 0
  let phase = 0
  for (let i = 0; i < totalSamples; i++) {
    const t = i / SAMPLE_RATE
    const white = nextDouble() * 2 - 1
    lowpass += 0.02 * (white - lowpass)
    const modulation = 0.62 + 0.38 * Math.sin(2 * Math.PI * seed.modFreq * t + 1.7)
    phase += (2 * Math.PI * (seed.baseFreq + 10 * Math.sin(2 * Math.PI * seed.modFreq * 0.5 * t))) / SAMPLE_RATE
    const tone = Math.sin(phase) * 0.35 + Math.sin(phase * 1.5) * 0.12
    const value = Math.tanh((lowpass * seed.noise + tone) * modulation * 0.7)
    const sample = Math.trunc(value * 32767 * 0.55)
    pcm.writeInt16LE(sample, i * 2)
  }
  return pcm
}

function javaStringHash(value: string): number {
  let hash = 0
  for (let i = 0; i < value.length; i++) {
    hash = (Math.imul(31, hash) + value.charCodeAt(i)) | 0
  }
  return hash
}

function writeWav(pcm: Buffer): Buffer {
  const byteRate = SAMPLE_RATE * 2
  const header = Buffer.alloc(44)
  header.write('RIFF', 0, 'ascii')
  header.writeUInt32LE(36 + pcm.length, 4)
  header.write('WAVE', 8, 'ascii')
  header.write('fmt ', 12, 'ascii')
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20) // PCM
  header.writeUInt16LE(1, 22) // mono
  header.writeUInt32LE(SAMPLE_RATE, 24)
  header.writeUInt32LE(byteRate, 28)
  header.writeUInt16LE(2, 32) // block align
  header.writeUInt16LE(16, 34) // bits per sample
  header.write('data', 36, 'ascii')
  header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}
