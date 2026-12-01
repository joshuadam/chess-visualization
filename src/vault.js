import { mkdir, readdir, rm, writeFile, readFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { Chess } from 'chess.js'
import { parseMoves } from './pgn.js'
import { positionKey, startFen } from './tree.js'

const families = { A: 0x4e79a7, B: 0xf28e2b, C: 0xe15759, D: 0x76b7b2, E: 0x59a14f }

export async function loadOpenings() {
  const text = await readFile(new URL('../data/openings.tsv', import.meta.url), 'utf8')
  const board = new Chess()
  const openings = new Map()
  for (const line of text.split(/\r?\n/).slice(1)) {
    const [eco, name, pgn] = line.split('\t')
    if (!pgn) continue
    board.reset()
    for (const san of parseMoves(pgn, 100)) board.move(san)
    openings.set(positionKey(board.fen()), { eco, name })
  }
  return openings
}

export function describe(order, openings) {
  const board = new Chess()
  const used = new Set()
  for (const node of order) {
    node.named = openings.get(node.key)
    if (node.via) {
      node.line = [node.parent.line, moveLabel(node.parent.fen, node.via.san, true)].filter(Boolean).join(' ')
      node.opening = node.named ?? node.parent.opening
    } else if (node.path) {
      const line = []
      board.load(startFen)
      for (const san of node.path) {
        const fen = board.fen()
        line.push(moveLabel(fen, board.move(san).san, true))
        node.opening = openings.get(positionKey(board.fen())) ?? node.opening
      }
      node.line = line.join(' ')
    } else {
      node.line = ''
    }
    const base = node.key.replaceAll('/', '-')
    node.name = base
    for (let i = 2; used.has(node.name.toLowerCase()); i++) node.name = `${base} (${i})`
    used.add(node.name.toLowerCase())
    board.load(node.fen)
    node.board = board.ascii()
    for (const move of node.moves) {
      move.san = board.move(move.san).san
      board.undo()
    }
  }
}

function moveLabel(fen, san, short) {
  const [, side, , , , number] = fen.split(' ')
  if (side === 'w') return `${number}. ${san}`
  return short ? san : `${number}... ${san}`
}

export async function writeVault(dir, order) {
  await mkdir(dir, { recursive: true })
  for (const entry of await readdir(dir)) {
    if (entry !== '.obsidian' && entry !== '.gitkeep') await rm(join(dir, entry), { recursive: true, force: true })
  }
  for (let i = 0; i < order.length; i += 64) {
    await Promise.all(order.slice(i, i + 64).map(node => writeFile(join(dir, `${node.name}.md`), note(node))))
  }
  await writeGraph(dir)
}

const number = n => n.toLocaleString('en-US')

const percent = (n, total) => `${total ? Math.round((n / total) * 100) : 0}%`

const results = ([white, draws, black]) => {
  const total = white + draws + black
  return `${percent(white, total)} | ${percent(draws, total)} | ${percent(black, total)}`
}

function note(node) {
  const [white, draws, black] = node.results
  const decided = white + draws + black
  const aliases = [node.parent ? null : 'Starting position', node.named?.name].filter(Boolean)
  const lines = [
    '---',
    `fen: ${JSON.stringify(node.fen)}`,
    `games: ${node.games}`,
    `white: ${white}`,
    `draws: ${draws}`,
    `black: ${black}`
  ]
  if (node.opening) lines.push(`eco: ${node.opening.eco}`, `opening: ${JSON.stringify(node.opening.name)}`, `tags:`, `  - eco/${node.opening.eco[0]}`)
  if (aliases.length) lines.push('aliases:', ...aliases.map(alias => `  - ${JSON.stringify(alias)}`))
  lines.push('---', '')
  if (node.opening) lines.push(`**${node.opening.eco} ${node.opening.name}**`, '')
  lines.push('```', node.board.trimEnd(), '```', '')
  lines.push(`${number(node.games)} games · White ${percent(white, decided)} · Draw ${percent(draws, decided)} · Black ${percent(black, decided)}`, '')
  if (node.line) lines.push(`${node.via ? 'Most played' : 'Example'} move order: ${node.line}`, '')
  lines.push(`[Analyse on Lichess](https://lichess.org/analysis/${node.fen.replaceAll(' ', '_')})`, '')
  if (node.moves.length) {
    lines.push('## Next positions', '', '| Move | Games | Played | White | Draw | Black |', '| --- | ---: | ---: | ---: | ---: | ---: |')
    for (const move of node.moves) {
      lines.push(`| [[${move.node.name}\\|${moveLabel(node.fen, move.san)}]] | ${number(move.games)} | ${percent(move.games, node.games)} | ${results(move.node.results)} |`)
    }
    lines.push('')
  }
  if (node.from.length) {
    lines.push('## Previous positions', '', '| Position | Move | Games |', '| --- | --- | ---: |')
    for (const { move, node: from } of node.from) {
      lines.push(`| [[${from.name}\\|${from.line || 'Starting position'}]] | ${moveLabel(from.fen, move.san)} | ${number(move.games)} |`)
    }
    lines.push('')
  }
  return lines.join('\n')
}

async function writeGraph(dir) {
  const file = join(dir, '.obsidian', 'graph.json')
  if (existsSync(file)) return
  const colorGroups = [
    { query: 'tag:#eco/A', color: { a: 1, rgb: families.A } },
    { query: 'tag:#eco/B', color: { a: 1, rgb: families.B } },
    { query: 'tag:#eco/C', color: { a: 1, rgb: families.C } },
    { query: 'tag:#eco/D', color: { a: 1, rgb: families.D } },
    { query: 'tag:#eco/E', color: { a: 1, rgb: families.E } }
  ]
  const graph = {
    'collapse-filter': true,
    search: '',
    showTags: false,
    showAttachments: false,
    hideUnresolved: true,
    showOrphans: false,
    'collapse-color-groups': false,
    colorGroups,
    'collapse-display': true,
    showArrow: true,
    textFadeMultiplier: 0,
    nodeSizeMultiplier: 1,
    lineSizeMultiplier: 1,
    'collapse-forces': true,
    centerStrength: 0.5,
    repelStrength: 10,
    linkStrength: 1,
    linkDistance: 30,
    scale: 1,
    close: false
  }
  await mkdir(join(dir, '.obsidian'), { recursive: true })
  await writeFile(file, JSON.stringify(graph, null, 2))
}
