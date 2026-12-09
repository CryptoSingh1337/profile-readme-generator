import path from 'node:path'
import { ConfigError, loadConfig } from './config.ts'
import { demoInput } from './demo-data.ts'
import { fetchCardInput, renderCards, writeCards } from './generate.ts'
import { WakaTimeError } from './wakatime.ts'

async function main(): Promise<void> {
  const config = loadConfig()

  let input
  if (config.demo) {
    input = demoInput()
  } else if (config.apiKey) {
    input = await fetchCardInput(config.apiKey)
  } else {
    throw new ConfigError('Missing WakaTime API key.')
  }

  const files = await writeCards(renderCards(input, config), config.outputDir, config.preview)
  console.log(`Wrote ${files.length} files${config.demo ? ' from demo data' : ''}:`)
  for (const file of files) console.log(`  ${path.relative(process.cwd(), file)}`)
}

try {
  await main()
} catch (error) {
  const expected = error instanceof ConfigError || error instanceof WakaTimeError
  const message = expected ? (error as Error).message : String((error as Error)?.stack ?? error)
  // In GitHub Actions, this shows up as an error annotation on the run.
  console.error(process.env['GITHUB_ACTIONS'] === 'true' ? `::error title=WakaTime SVG cards::${message}` : message)
  process.exitCode = 1
}
