import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'

import YAML from 'yaml'

import { ClipRepository } from '../clip/clipRepository.js'
import type { Db } from '../config/db.js'
import type { Properties } from '../config/properties.js'
import type { FastifyBaseLogger } from 'fastify'

interface ManifestClip {
  audioFile?: string
  title?: string
  description?: string
  lat?: number
  lon?: number
  placeName?: string
  country?: string
  author?: string
  license?: string
  sourceUrl?: string
  durationSeconds?: number
}

interface ManifestFile {
  clips?: ManifestClip[]
}

/** Reads the clip manifest and upserts one clip per entry. */
export async function importManifest(db: Db, properties: Properties, log: FastifyBaseLogger): Promise<void> {
  const manifestPath = path.resolve(properties.manifest)
  if (!existsSync(manifestPath)) {
    log.warn({ manifestPath }, 'Manifest not found — skipping import.')
    return
  }

  const mediaDir = path.resolve(properties.mediaDir)
  const manifest = YAML.parse(readFileSync(manifestPath, 'utf8')) as ManifestFile | null
  const entries = manifest?.clips ?? []
  const repo = new ClipRepository(db)

  let created = 0
  let updated = 0
  let index = 0
  for (const entry of entries) {
    index++
    validate(entry, index)
    const audio = path.resolve(mediaDir, entry.audioFile as string)
    if (!existsSync(audio)) {
      throw new Error(`Manifest entry ${index} references missing audio file: ${audio}`)
    }
    const result = await repo.upsertByAudioFile({
      audioFile: entry.audioFile as string,
      title: entry.title as string,
      description: entry.description ?? null,
      latitude: entry.lat as number,
      longitude: entry.lon as number,
      placeName: entry.placeName ?? null,
      country: entry.country ?? null,
      author: entry.author ?? null,
      license: entry.license ?? null,
      sourceUrl: entry.sourceUrl ?? null,
      durationSeconds: entry.durationSeconds ?? null,
    })
    if (result.created) created++
    else updated++
  }
  log.info({ created, updated, manifestPath, mediaDir }, 'Clip import finished')
}

function validate(entry: ManifestClip, index: number): void {
  if (!entry.audioFile || entry.audioFile.trim() === '') {
    throw new Error(`Manifest entry ${index} is missing 'audioFile'`)
  }
  if (!entry.title || entry.title.trim() === '') {
    throw new Error(`Manifest entry ${index} is missing 'title'`)
  }
  if (entry.lat === undefined || entry.lat === null || entry.lon === undefined || entry.lon === null) {
    throw new Error(`Manifest entry ${index} is missing 'lat'/'lon'`)
  }
  if (entry.lat < -90 || entry.lat > 90 || entry.lon < -180 || entry.lon > 180) {
    throw new Error(`Manifest entry ${index} has out-of-range coordinates`)
  }
}
