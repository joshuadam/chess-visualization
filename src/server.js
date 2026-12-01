import { createServer } from 'node:http'
import { readdir, readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { gzipSync } from 'node:zlib'
import { Positions } from './board.js'
import { positionKey } from './tree.js'

const { values } = parseArgs({
  options: {
    output: { type: 'string', default: 'output' },
    port: { type: 'string', default: '4174' },
    host: { type: 'string', default: '127.0.0.1' }
  }
})

const project = fileURLToPath(new URL('..', import.meta.url))
const viewer = join(project, 'viewer')
const modules = join(project, 'node_modules')
const vendor = {
  'chess.js': 'chess.js/dist/esm/chess.js',
  'd3-force.js': 'd3-force/dist/d3-force.mjs',
  'd3-dispatch.js': 'd3-dispatch/dist/d3-dispatch.mjs',
  'd3-quadtree.js': 'd3-quadtree/dist/d3-quadtree.mjs',
  'd3-timer.js': 'd3-timer/dist/d3-timer.mjs'
}
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8'
}

const graph = await loadVault(resolve(values.output))
if (!graph.nodes.length) {
  console.log(`No notes found in ${resolve(values.output)}. Run npm start first.`)
  process.exit(1)
}
const body = gzipSync(JSON.stringify(graph))

createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
  try {
    if (path === '/api/graph') {
      response.writeHead(200, { 'content-type': types['.json'], 'content-encoding': 'gzip' })
      return response.end(body)
    }
    const file = path.startsWith('/vendor/') ? vendorFile(path.slice(8)) : viewerFile(path === '/' ? '/index.html' : path)
    if (!file) return notFound(response)
    const data = await readFile(file)
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' })
    response.end(data)
  } catch {
    notFound(response)
  }
}).listen(Number(values.port), values.host, () => {
  console.log(`${graph.nodes.length.toLocaleString('en-US')} positions from ${resolve(values.output)}`)
  console.log(`Open http://${values.host}:${values.port}`)
})

function vendorFile(name) {
  return vendor[name] ? join(modules, vendor[name]) : null
}

function viewerFile(path) {
  const file = resolve(viewer, `.${path}`)
  return file.startsWith(viewer + sep) ? file : null
}

function notFound(response) {
  response.writeHead(404, { 'content-type': 'text/plain' })
  response.end('Not found')
}

async function loadVault(dir) {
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
  return { nodes, links, openings: await loadOpenings() }
}

async function loadOpenings() {
  const rows = (await readFile(join(project, 'data', 'openings.tsv'), 'utf8')).split(/\r?\n/).slice(1).map(row => row.split('\t')).filter(row => row[2])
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
