// Reads games from the public APIs of Lichess and Chess.com, straight from the browser. Both send CORS headers.

export const speeds = {
  lichess: { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Classical', daily: 'Correspondence' },
  chesscom: { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', daily: 'Daily' }
}

const lichessPerfs = { bullet: ['ultraBullet', 'bullet'], blitz: ['blitz'], rapid: ['rapid'], classical: ['classical'], daily: ['correspondence'] }

// Lichess streams the games as PGN, newest first. Without a token it sends about 20 games a second.
export async function fetchLichess(username, { max, speeds: chosen, signal, onProgress }) {
  const url = new URL(`https://lichess.org/api/games/user/${encodeURIComponent(username)}`)
  url.searchParams.set('max', max)
  url.searchParams.set('perfType', chosen.flatMap(speed => lichessPerfs[speed]).join(','))
  url.searchParams.set('clocks', 'false')
  url.searchParams.set('evals', 'false')
  url.searchParams.set('opening', 'false')
  const response = await request(url, { headers: { Accept: 'application/x-chess-pgn' }, signal }, 'Lichess')
  if (response.status === 404) throw new Error(`Lichess has no player called “${username}”.`)
  check(response, 'Lichess')
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  let count = 0
  let from = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    text += decoder.decode(value, { stream: true })
    for (let at = text.indexOf('[Event ', from); at >= 0; at = text.indexOf('[Event ', at + 1)) {
      count++
      from = at + 1
    }
    onProgress?.(`Fetching games from Lichess… ${count} of ${max}`)
  }
  return text + decoder.decode()
}

// Chess.com keeps games in one archive per month. Read the months newest first until there are enough games.
export async function fetchChessCom(username, { max, speeds: chosen, signal, onProgress }) {
  const name = username.trim().toLowerCase()
  const response = await request(`https://api.chess.com/pub/player/${encodeURIComponent(name)}/games/archives`, { signal }, 'Chess.com')
  if (response.status === 404) throw new Error(`Chess.com has no player called “${username}”.`)
  check(response, 'Chess.com')
  const { archives = [] } = await response.json()
  const pgns = []
  for (const url of [...archives].reverse()) {
    const [year, month] = url.split('/').slice(-2)
    const when = new Date(Date.UTC(Number(year), Number(month) - 1)).toLocaleString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    onProgress?.(`Reading ${when} from Chess.com… ${pgns.length} of ${max} games`)
    const archive = await request(url, { signal }, 'Chess.com')
    check(archive, 'Chess.com')
    const { games = [] } = await archive.json()
    const list = games
      .filter(game => game.rules === 'chess' && game.pgn && chosen.includes(game.time_class))
      .sort((a, b) => b.end_time - a.end_time)
    for (const game of list) {
      if (pgns.length >= max) break
      pgns.push(game.pgn)
    }
    if (pgns.length >= max) break
  }
  return pgns.join('\n\n')
}

async function request(url, init, site) {
  try {
    return await fetch(url, init)
  } catch (error) {
    if (error.name === 'AbortError') throw error
    throw new Error(`Could not reach ${site}. Check your connection and try again.`)
  }
}

function check(response, site) {
  if (response.status === 429) throw new Error(`${site} asks to slow down. Wait a minute and try again.`)
  if (!response.ok) throw new Error(`${site} answered with error ${response.status}. Try again later.`)
}
