import {directorySnapshot,directoryStatements} from './directory.mjs'
import {generateVAPIDKeys} from 'web-push'
import {readFile} from 'node:fs/promises'
import {neon} from '@neondatabase/serverless'

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is missing. No changes made.')
  process.exitCode = 1
} else {
  try {
    const sql = neon(process.env.DATABASE_URL, {fetchOptions: {signal: AbortSignal.timeout(20000)}})
    const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8')
    // The checked-in schema contains only simple CREATE TABLE statements.
    const statements = schema.split(';').filter(statement => statement.trim())
    const keys = generateVAPIDKeys()
    const directory = await directorySnapshot()
    await sql.transaction([
      ...statements.map(statement => sql.query(statement)),
      ...directoryStatements(sql,directory),
      sql`INSERT INTO powder_identity (public_key, private_key)
          VALUES (${keys.publicKey}, ${keys.privateKey}) ON CONFLICT (singleton) DO NOTHING`,
    ])
    console.log('Carvebound tables ready. Imported',directory.rows.length,'directory entries for',directory.asOf)
  } catch {
    console.error('Schema setup failed. Check connectivity and CREATE permission in Neon.')
    process.exitCode = 1
  }
}
