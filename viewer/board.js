const files = 'abcdefgh'

export function createBoard(element, { onMove }) {
  let chess = null
  let last = null
  let flipped = false
  let picked = null
  let drag = null

  element.addEventListener('pointerdown', event => {
    if (event.button !== 0) return
    const square = squareAt(event.target)
    if (!square) return
    if (picked && square !== picked && targets().has(square)) return play(picked, square)
    const piece = chess.get(square)
    if (!piece || piece.color !== chess.turn()) {
      picked = null
      return render()
    }
    const again = picked === square
    picked = square
    render()
    const image = element.querySelector(`[data-square="${square}"] img`)
    drag = { square, again, image, ghost: null, x: event.clientX, y: event.clientY }
    addEventListener('pointermove', dragMove)
    addEventListener('pointerup', dragEnd, { once: true })
  })

  function dragMove(event) {
    if (!drag) return
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 4) return
      const size = element.getBoundingClientRect().width / 8
      drag.ghost = drag.image.cloneNode()
      drag.ghost.className = 'ghost'
      drag.ghost.style.width = `${size}px`
      drag.ghost.style.height = `${size}px`
      document.body.append(drag.ghost)
      drag.image.classList.add('lifted')
    }
    const size = drag.ghost.offsetWidth
    drag.ghost.style.left = `${event.clientX - size / 2}px`
    drag.ghost.style.top = `${event.clientY - size / 2}px`
  }

  function dragEnd(event) {
    removeEventListener('pointermove', dragMove)
    const current = drag
    drag = null
    if (!current) return
    current.ghost?.remove()
    current.image?.classList.remove('lifted')
    const square = squareAt(document.elementFromPoint(event.clientX, event.clientY))
    if (square && square !== current.square && targets().has(square)) return play(current.square, square)
    if (square === current.square && current.again && !current.ghost) picked = null
    render()
  }

  function squareAt(target) {
    return target?.closest?.('[data-square]')?.dataset.square ?? null
  }

  function targets() {
    if (!picked) return new Map()
    return new Map(chess.moves({ square: picked, verbose: true }).map(move => [move.to, move]))
  }

  function play(from, to) {
    const move = targets().get(to)
    picked = null
    onMove({ from, to, promotion: move?.promotion ? 'q' : undefined })
  }

  function render() {
    const board = chess.board()
    const moves = targets()
    const html = []
    for (let row = 0; row < 8; row++) {
      for (let column = 0; column < 8; column++) {
        const rank = flipped ? row : 7 - row
        const file = flipped ? 7 - column : column
        const square = files[file] + (rank + 1)
        const piece = board[7 - rank][file]
        const classes = ['square', (rank + file) % 2 ? 'light' : 'dark']
        if (last && (last.from === square || last.to === square)) classes.push('last')
        if (picked === square) classes.push('pick')
        if (moves.has(square)) classes.push('target')
        let inner = ''
        if (column === 0) inner += `<span class="coord rank">${rank + 1}</span>`
        if (row === 7) inner += `<span class="coord file">${files[file]}</span>`
        if (piece) inner += `<img src="pieces/${piece.color}${piece.type.toUpperCase()}.svg" alt="" draggable="false">`
        if (moves.has(square)) inner += `<span class="${piece || moves.get(square).flags.includes('e') ? 'hint-ring' : 'hint-dot'}"></span>`
        html.push(`<div class="${classes.join(' ')}" data-square="${square}">${inner}</div>`)
      }
    }
    element.innerHTML = html.join('')
  }

  return {
    set(game, move) {
      chess = game
      last = move
      picked = null
      render()
    },
    flip() {
      flipped = !flipped
      render()
    }
  }
}
