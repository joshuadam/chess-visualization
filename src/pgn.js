import { createReadStream } from 'node:fs'
import { createInterface } from 'node:readline'

const tagLine = /^\[(\w+)\s+"(.*)"\]$/
const endings = new Set(['1-0', '0-1', '1/2-1/2', '½-½', '*'])
const outcomes = { '1-0': 0, '1/2-1/2': 1, '½-½': 1, '0-1': 2 }
const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

export async function* readGames(file) {
  const lines = createInterface({ input: createReadStream(file, 'utf8'), crlfDelay: Infinity })
  let tags = {}
  let text = []
  for await (const raw of lines) {
    const line = raw.trim()
    const tag = line.startsWith('[') && tagLine.exec(line)
    if (tag) {
      if (text.length) {
        yield { tags, text: text.join('\n') }
        tags = {}
        text = []
      }
      tags[tag[1]] = tag[2]
    } else if (line) {
      text.push(line)
    }
  }
  if (text.length) yield { tags, text: text.join('\n') }
}

export function isStandard(tags) {
  const variant = (tags.Variant ?? 'standard').toLowerCase()
  if (variant !== 'standard' && variant !== 'chess') return false
  return !tags.FEN || tags.FEN === startFen
}

export function outcome(tags) {
  return outcomes[tags.Result] ?? 3
}

export function parseMoves(text, limit) {
  const moves = []
  let depth = 0
  let start = -1
  for (let i = 0; i <= text.length; i++) {
    const c = text[i]
    if (c !== undefined && c !== ' ' && c !== '\n' && c !== '\t' && c !== '{' && c !== '(' && c !== ')' && c !== ';') {
      if (start < 0) start = i
      continue
    }
    if (start >= 0) {
      if (depth === 0) {
        const move = cleanMove(text.slice(start, i))
        if (move === null) return moves
        if (move) {
          moves.push(move)
          if (moves.length === limit) return moves
        }
      }
      start = -1
    }
    if (c === '{' || c === ';') {
      const end = text.indexOf(c === '{' ? '}' : '\n', i)
      if (end < 0) return moves
      i = end
    } else if (c === '(') {
      depth++
    } else if (c === ')') {
      depth = Math.max(0, depth - 1)
    }
  }
  return moves
}

function cleanMove(token) {
  if (endings.has(token)) return null
  const move = token
    .replace(/^\d+\.+/, '')
    .replace(/[+#!?]+$/, '')
    .replace(/^0-0-0$/, 'O-O-O')
    .replace(/^0-0$/, 'O-O')
  if (!move || move[0] === '$') return ''
  if (move === '--' || move === 'Z0') return null
  return move
}
