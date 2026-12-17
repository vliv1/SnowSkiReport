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
    await sql.transaction([
      ...statements.map(statement => sql.query(statement)),
      sql`INSERT INTO powder_identity (public_key, private_key)
          VALUES (${keys.publicKey}, ${keys.privateKey}) ON CONFLICT (singleton) DO NOTHING`,
    ])
    console.log('SlopeSync tables ready. Existing data preserved.')
  } catch {
    console.error('Schema setup failed. Check connectivity and CREATE permission in Neon.')
    process.exitCode = 1
  }
}
