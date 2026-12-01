import { Chess } from 'chess.js'
import { createGraph } from './graph.js'
import { createBoard } from './board.js'

const families = {
  A: 'Flank openings',
  B: 'Semi-open games',
  C: 'Open games and French',
  D: 'Closed games',
  E: 'Indian defences'
}

const $ = id => document.getElementById(id)
const number = n => n.toLocaleString('en-US')
const percent = (n, total) => `${total ? Math.round((n / total) * 100) : 0}%`
const keyOf = fen => fen.split(' ', 4).join(' ')
const escape = text => text.replace(/[&<>"]/g, c => `&${{ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot' }[c]};`)

const data = await (await fetch('/api/graph')).json()
const nodes = data.nodes
const edges = data.links.map(([source, target, games, san]) => ({ source: nodes[source], target: nodes[target], games, san }))
const byKey = new Map()
for (const node of nodes) {
  node.parent = node.parent >= 0 ? nodes[node.parent] : null
  node.family = families[node.eco[0]] ? node.eco[0] : ''
  node.label = node.depth ? label(node.depth, node.line.at(-1)) : 'Start'
  node.out = []
  node.in = []
  byKey.set(keyOf(node.fen), node)
}
for (const edge of edges) {
  edge.source.out.push(edge)
  edge.target.in.push(edge)
}
for (const node of nodes) {
  node.out.sort((a, b) => b.games - a.games)
  node.in.sort((a, b) => b.games - a.games)
}

const chess = new Chess()
const state = { moves: [], node: nodes[0], path: [nodes[0]] }
const board = createBoard($('board'), { onMove: move => play(move) })
const graph = createGraph($('graph'), { nodes, edges }, { onPick: node => goTo(node.line), onHover: tooltip })

$('summary').textContent = `${number(nodes.length)} positions · ${number(nodes[0].games)} games`
$('legend').innerHTML = Object.entries(families)
  .map(([letter, name]) => `<li><span class="dot" style="background: var(--eco-${letter.toLowerCase()})"></span><b>${letter}</b>${name}</li>`)
  .join('')

$('fit').addEventListener('click', () => graph.fit())
$('back').addEventListener('click', back)
$('forward').addEventListener('click', forward)
$('start').addEventListener('click', () => goTo([]))
$('flip').addEventListener('click', () => board.flip())
$('line').addEventListener('click', event => {
  const ply = event.target.closest('button')?.dataset.ply
  if (ply) goTo(state.moves.slice(0, Number(ply)))
})
for (const id of ['next', 'previous']) {
  const list = $(id)
  list.addEventListener('click', event => {
    const row = event.target.closest('li[data-index]')
    if (!row) return
    const edge = (id === 'next' ? state.node.out : state.node.in)[row.dataset.index]
    if (id === 'next') play(edge.san)
    else goTo(edge.source.line)
  })
  list.addEventListener('pointerover', event => {
    const row = event.target.closest('li[data-index]')
    const edge = row && (id === 'next' ? state.node.out : state.node.in)[row.dataset.index]
    graph.highlight(edge ? (id === 'next' ? edge.target : edge.source) : null)
  })
  list.addEventListener('pointerleave', () => graph.highlight(null))
}

addEventListener('keydown', event => {
  if (event.target.closest('input, textarea') || event.ctrlKey || event.metaKey || event.altKey) return
  if (event.key === 'ArrowLeft') back()
  else if (event.key === 'ArrowRight') forward()
  else if (event.key === 'Home') goTo([])
  else if (event.key === 'f') board.flip()
  else return
  event.preventDefault()
})

setupSearch()
addEventListener('hashchange', fromHash)
fromHash()

function fromHash() {
  const moves = decodeURIComponent(location.hash.slice(1)).split(',').filter(Boolean)
  if (moves.join() !== state.moves.join() || !moves.length) goTo(moves)
}

function label(depth, san) {
  return depth % 2 ? `${(depth + 1) / 2}. ${san}` : `${depth / 2}… ${san}`
}

function goTo(moves) {
  chess.reset()
  const played = []
  for (const san of moves) {
    try {
      played.push(chess.move(san).san)
    } catch {
      break
    }
  }
  update(played)
}

function play(move) {
  try {
    const done = chess.move(move)
    update([...state.moves, done.san])
  } catch {
    board.set(chess, chess.history({ verbose: true }).at(-1))
  }
}

function back() {
  if (state.moves.length) goTo(state.moves.slice(0, -1))
}

function forward() {
  const edge = state.node?.out[0]
  if (edge) play(edge.san)
}

function update(moves) {
  const replay = new Chess()
  const path = [nodes[0]]
  let opening = null
  for (const san of moves) {
    replay.move(san)
    const key = keyOf(replay.fen())
    const node = byKey.get(key)
    if (node) path.push(node)
    if (data.openings[key]) opening = data.openings[key]
  }
  state.moves = moves
  state.node = byKey.get(keyOf(chess.fen())) ?? null
  state.path = path
  state.opening = opening
  history.replaceState(null, '', moves.length ? `#${moves.join(',')}` : location.pathname)
  graph.focus(state.node, path)
  render()
}

function render() {
  const node = state.node
  const [eco, name] = node?.opening ? [node.eco, node.opening] : state.opening ?? ['', '']
  $('title').textContent = name || 'Starting position'
  $('title').title = name
  $('eco').hidden = !eco
  $('eco').textContent = eco
  board.set(chess, chess.history({ verbose: true }).at(-1))
  $('status').textContent = node ? '' : 'Not in the graph'
  $('back').disabled = !state.moves.length
  $('forward').disabled = !node?.out.length
  renderLine()
  renderResults(node)
  renderNext(node)
  renderPrevious(node)
}

function renderLine() {
  const items = []
  state.moves.forEach((san, i) => {
    if (i % 2 === 0) items.push(`<li class="num">${i / 2 + 1}.</li>`)
    items.push(`<li><button type="button" data-ply="${i + 1}" class="${i === state.moves.length - 1 ? 'current' : ''}">${escape(san)}</button></li>`)
  })
  $('line').innerHTML = items.join('') || '<li class="empty">Make a move on the board or click a position in the graph.</li>'
}

function renderResults(node) {
  $('games').textContent = node ? `${number(node.games)} games` : ''
  if (!node) {
    $('results-body').innerHTML = '<p class="note">This position is not one of the positions in the graph.</p>'
    return
  }
  const total = node.white + node.draws + node.black
  $('results-body').innerHTML = `${bar(node)}
    <ul class="facts">
      <li><i style="background: var(--result-white)"></i>White <b>${percent(node.white, total)}</b></li>
      <li><i style="background: var(--result-draw)"></i>Draw <b>${percent(node.draws, total)}</b></li>
      <li><i style="background: var(--result-black)"></i>Black <b>${percent(node.black, total)}</b></li>
    </ul>`
}

function bar(node) {
  const total = node.white + node.draws + node.black || 1
  return `<div class="bar"><span class="w" style="width: ${(node.white / total) * 100}%"></span><span class="d" style="width: ${(node.draws / total) * 100}%"></span><span class="b" style="width: ${(node.black / total) * 100}%"></span></div>`
}

function renderNext(node) {
  const list = node?.out ?? []
  $('next-caption').textContent = list.length ? `${list.length} in the graph` : ''
  $('next').innerHTML = list.length
    ? list.map((edge, i) => `<li data-index="${i}" title="${escape(edge.target.opening)}">
        <span class="move">${escape(label(state.moves.length + 1, edge.san))}</span>
        <span class="share">${bar(edge.target)}</span>
        <span class="count">${number(edge.games)} · ${percent(edge.games, node.games)}</span>
      </li>`).join('')
    : `<li class="empty">${node ? 'No position after this one is in the graph.' : 'Go back to a position in the graph to see its moves.'}</li>`
}

function renderPrevious(node) {
  const list = node?.in ?? []
  $('previous-caption').textContent = list.length > 1 ? `${list.length} move orders` : ''
  $('previous').innerHTML = list.length
    ? list.map((edge, i) => `<li data-index="${i}" title="${escape(edge.source.line.join(' '))}">
        <span class="move">${escape(label(edge.source.depth + 1, edge.san))}</span>
        <span class="from">after ${escape(edge.source.depth ? lineText(edge.source.line) : 'the start')}</span>
        <span class="count">${number(edge.games)}</span>
      </li>`).join('')
    : `<li class="empty">${node?.depth === 0 ? 'This is the starting position.' : 'No earlier position in the graph leads here.'}</li>`
}

function lineText(moves) {
  return moves.map((san, i) => (i % 2 ? san : `${i / 2 + 1}. ${san}`)).join(' ')
}

function tooltip(node, event) {
  const tip = $('tooltip')
  if (!node || !event) {
    tip.hidden = true
    return
  }
  const total = node.white + node.draws + node.black
  tip.innerHTML = `<div class="head"><b>${escape(node.label)}</b><span>${escape(node.opening || 'Starting position')}</span></div>
    <div>${escape(lineText(node.line)) || 'No moves yet'}</div>
    <div>${number(node.games)} games · White ${percent(node.white, total)} · Draw ${percent(node.draws, total)} · Black ${percent(node.black, total)}</div>`
  tip.hidden = false
  const x = Math.min(event.clientX + 14, innerWidth - tip.offsetWidth - 8)
  const y = event.clientY + 16 + tip.offsetHeight > innerHeight ? event.clientY - tip.offsetHeight - 12 : event.clientY + 16
  tip.style.left = `${x}px`
  tip.style.top = `${y}px`
}

function setupSearch() {
  const input = $('search')
  const results = $('results')
  const named = nodes.filter(node => node.named)
  let matches = []
  let active = 0

  const show = () => {
    results.innerHTML = matches.length
      ? matches.map((node, i) => `<li data-index="${i}" class="${i === active ? 'active' : ''}">
          <span class="name">${escape(node.opening)}</span><span class="pill">${escape(node.eco)}</span>
          <span class="meta">${escape(lineText(node.line))} · ${number(node.games)} games</span>
        </li>`).join('')
      : '<li class="none">No opening with that name in the graph</li>'
    results.hidden = false
  }

  const choose = node => {
    input.value = ''
    results.hidden = true
    input.blur()
    goTo(node.line)
  }

  input.addEventListener('input', () => {
    const query = input.value.trim().toLowerCase()
    if (!query) {
      results.hidden = true
      return
    }
    matches = named.filter(node => node.opening.toLowerCase().includes(query) || node.eco.toLowerCase() === query).slice(0, 10)
    active = 0
    show()
  })

  input.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      input.value = ''
      results.hidden = true
      input.blur()
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!matches.length) return
      active = (active + (event.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length
      show()
    } else if (event.key === 'Enter' && matches[active]) {
      choose(matches[active])
    }
  })

  results.addEventListener('pointerdown', event => {
    const row = event.target.closest('li[data-index]')
    if (row) choose(matches[row.dataset.index])
  })

  input.addEventListener('blur', () => setTimeout(() => { results.hidden = true }, 100))
}
