import { zodToJsonSchema } from 'zod-to-json-schema'
import { SiteConfigSchema } from './schema'
import { writeFileSync } from 'fs'
import path from 'path'

const schema = zodToJsonSchema(SiteConfigSchema, 'SiteConfig')

const outputPath = path.resolve(process.cwd(), 'site-schema.json')

writeFileSync(outputPath, JSON.stringify(schema, null, 2))

console.log(`✅ schema generated → ${outputPath}`)