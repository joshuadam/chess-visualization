import { readdir } from 'node:fs/promises'
import { join, extname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { loadGames, buildTree } from './tree.js'
import { loadOpenings, describe, writeVault } from './vault.js'

const { values } = parseArgs({
  options: {
    input: { type: 'string', default: 'input' },
    output: { type: 'string', default: 'output' },
    plies: { type: 'string', default: '20' },
    'min-games': { type: 'string', default: '2' },
    'max-notes': { type: 'string', default: '5000' }
  }
})

const input = resolve(values.input)
const output = resolve(values.output)
const plies = Number(values.plies)
const minGames = Number(values['min-games'])
const maxNotes = Number(values['max-notes'])

const files = (await readdir(input)).filter(file => extname(file).toLowerCase() === '.pgn').map(file => join(input, file))
if (!files.length) {
  console.log(`No .pgn files found in ${input}`)
  process.exit(1)
}

const started = Date.now()
const games = await loadGames(files, plies)
console.log(`Loaded ${games.count.toLocaleString('en-US')} games, skipped ${games.skipped.toLocaleString('en-US')}`)
if (!games.count) process.exit(1)
const order = buildTree(games, { minGames, maxNotes })
describe(order, await loadOpenings())
await writeVault(output, order)
console.log(`Wrote ${order.length.toLocaleString('en-US')} notes to ${output} in ${((Date.now() - started) / 1000).toFixed(1)}s`)
