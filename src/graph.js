import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { Positions } from './board.js'
import { positionKey } from './tree.js'

export const sourceOptions = {
  'source': { type: 'string' },
  'source-url': { type: 'string' },
  'source-note': { type: 'string' }
}

export async function loadGraph(dir, values = {}) {
  const files = (await readdir(dir)).filter(file => file.endsWith('.md'))
  const notes = await Promise.all(files.map(async file => parseNote(file.slice(0, -3), await readFile(join(dir, file), 'utf8'))))
  const nodes = notes.filter(note => note.fen).sort((a, b) => b.games - a.games)
  const index = new Map(nodes.map((node, i) => [node.name, i]))
  const keys = new Map(nodes.map((node, i) => [positionKey(node.fen), i]))
  const positions = new Positions(nodes.length)
  const links = []
  nodes.forEach((node, i) => {
    node.parent = i ? 0 : -1
    for (let ply = 0; ply < node.line.length - 1; ply++) {
      if (!positions.play(i, node.line[ply])) break
      const found = keys.get(positions.key(i))
      if (found !== undefined && found !== i) node.parent = found
    }
    node.depth = node.line.length
    for (const move of node.next) {
      const target = index.get(move.target)
      if (target !== undefined) links.push([i, target, move.games, move.san])
    }
    delete node.name
    delete node.next
  })
  const meta = {
    positions: nodes.length,
    games: nodes[0]?.games ?? 0,
    plies: Math.max(0, ...nodes.map(node => node.depth)),
    source: values.source ?? '',
    sourceUrl: values['source-url'] ?? '',
    sourceNote: values['source-note'] ?? ''
  }
  return { meta, nodes, links, openings: await loadOpenings() }
}

async function loadOpenings() {
  const file = new URL('../data/openings.tsv', import.meta.url)
  const rows = (await readFile(file, 'utf8')).split(/\r?\n/).slice(1).map(row => row.split('\t')).filter(row => row[2])
  const positions = new Positions(rows.length)
  const openings = {}
  rows.forEach(([eco, name, pgn], i) => {
    const moves = pgn.split(/\s+/).filter(token => token && !/^\d+\.+$/.test(token))
    if (moves.every(san => positions.play(i, san))) openings[positions.key(i)] = [eco, name]
  })
  return openings
}

function parseNote(name, text) {
  const [, front = '', body = ''] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text.replaceAll('\r', '')) ?? []
  const meta = {}
  let list = null
  for (const line of front.split('\n')) {
    const item = /^\s+-\s+(.*)$/.exec(line)
    if (item && list) {
      list.push(value(item[1]))
      continue
    }
    const pair = /^(\w+):\s*(.*)$/.exec(line)
    if (!pair) continue
    list = pair[2] ? null : []
    meta[pair[1]] = list ?? value(pair[2])
  }
  const line = /^(?:Most played|Example) move order: (.*)$/m.exec(body)?.[1] ?? ''
  const next = [...body.split('## Previous positions')[0].matchAll(/^\| \[\[(.+?)\\\|(.+?)\]\] \| ([\d,]+) \|/gm)]
  return {
    name,
    fen: meta.fen,
    games: meta.games ?? 0,
    white: meta.white ?? 0,
    draws: meta.draws ?? 0,
    black: meta.black ?? 0,
    eco: meta.eco ?? '',
    opening: meta.opening ?? '',
    named: (meta.aliases ?? []).some(alias => alias !== 'Starting position'),
    line: line.split(/\s+/).filter(token => token && !/^\d+\.+$/.test(token)),
    next: next.map(match => ({ target: match[1], san: match[2].replace(/^\d+\.+\s*/, ''), games: Number(match[3].replaceAll(',', '')) }))
  }
}

function value(text) {
  if (text.startsWith('"')) return JSON.parse(text)
  return text !== '' && Number.isFinite(Number(text)) ? Number(text) : text
}
