import { buildApp } from './app.js'
import { createPool, runMigrations } from './config/db.js'
import { loadProperties } from './config/properties.js'
import { seedDevClips } from './content/devClipSeeder.js'
import { importManifest } from './content/manifestImporter.js'

async function main(): Promise<void> {
  const properties = loadProperties()
  const db = createPool(properties)

  const applied = await runMigrations(db)
  const app = await buildApp({ properties, db })
  app.log.info({ applied }, 'Migrations checked')

  if (properties.importer.enabled) {
    await importManifest(db, properties, app.log)
  }
  if (properties.devSeed.enabled) {
    await seedDevClips(db, properties, app.log)
  }

  await app.listen({ port: properties.port, host: properties.host })
  app.log.info({ port: properties.port }, 'SoundLoc API started')
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
