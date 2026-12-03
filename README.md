# Chess Visualization

![425,573 master games as one graph of opening positions](docs/graph.png)

Turn a pile of chess games into an [Obsidian](https://obsidian.md) vault. Every position from the openings becomes a note. Each note has its FEN, a board, statistics and a link to every position that was played next. Open the vault's graph view to see the whole opening landscape of your games, or of master chess. You can also explore it in the browser, or publish it as a static website.

## Usage

Requires Node.js 18 or newer.

```
npm install
npm start
```

1. Put one or more `.pgn` files in `input/`.
2. Run `npm start`.
3. In Obsidian, choose **Open folder as vault** and select `output/`.
4. Open the graph view.

## Getting games

- **Chess.com**: open your game archive (`https://www.chess.com/games/archive`), select games and click download. Or download one month at a time from `https://api.chess.com/pub/player/<username>/games/<year>/<month>/pgn`.
- **Lichess**: open `https://lichess.org/api/games/user/<username>` in your browser to download all your games.
- **Master games**: any PGN database works. The [Lichess broadcast database](https://database.lichess.org/#broadcasts) has over a million games from official over-the-board tournaments under a license that allows you to publish what you make from it (CC BY-SA 4.0). Big databases load faster when the games are cut to their first moves.

Variant games (Chess960, From Position and similar) are skipped.

## Options

```
npm start -- --plies 20 --min-games 2 --max-notes 5000
```

| Option | Default | Description |
| --- | --- | --- |
| `--plies` | `20` | How deep to go, in half-moves. 20 plies = 10 moves. |
| `--min-games` | `2` | Skip positions that occur in fewer games. |
| `--max-notes` | `5000` | Keep only the most played positions. Obsidian's graph view gets slow above about 20,000 notes. |
| `--input` | `input` | Folder with `.pgn` files. |
| `--output` | `output` | Folder for the vault. Notes in it are replaced on every run. |

Big databases work too. 1.4 million games take about 30 seconds and 400 MB of memory.

## Output

One note is one position. The file name is the position's FEN without the move counters, with `/` replaced by `-`:

```
output/
  rnbqkbnr-pppppppp-8-8-8-8-PPPPPPPP-RNBQKBNR w KQkq -.md
  rnbqkbnr-pppppppp-8-8-4P3-8-PPPP1PPP-RNBQKBNR b KQkq -.md
  ...
```

Every game is followed for `--plies` half-moves. The game count of a position is the number of games that reached it, by any move order. Different move orders that reach the same position lead to the same note, so the graph shows where move orders meet. A position can be popular even when every move order that leads to it is rare. Such a note has no previous positions.

A note contains:

- the FEN, game count and results as properties
- the opening name and ECO code, from the [Lichess opening list](https://github.com/lichess-org/chess-openings)
- a board diagram, a move order that reaches the position and a link to the Lichess analysis board
- **Next positions**: every move played from the position, linking to the position it leads to
- **Previous positions**: every position that leads here, with the move that was played

The starting position and every named opening have an alias, so you can search for "Starting position" or "Sicilian Defense: Najdorf Variation" in the quick switcher.

Obsidian treats file names without regard to case. If two FENs differ only in case, the less played one gets ` (2)` at the end of its name.

On the first run, the vault gets a graph view setting with arrows and one color per opening family: A flank openings, B semi-open games, C open games and the French, D closed games, E Indian defences.

## Viewer

You can also explore the vault in the browser, without Obsidian:

```
npm run view
```

Then open `http://127.0.0.1:4174`. The page reads the notes in `output/`, so run `npm start` first.

- The graph starts from the starting position in the middle and fans out move by move. Node size is the number of games, color is the opening family.
- Click a position to see its board, results, next moves and the positions that lead to it. The path from the start is drawn in the graph.
- Play moves on the board by clicking or dragging. If the position is in the graph, the graph follows. If not, the board keeps going so you can find your way back.
- Search openings by name or ECO code, for example "Najdorf" or "C42".
- Scroll to zoom, drag the background to move and drag a position to pull it around. Use ← and → to step back or play the most played move, and F to flip the board.
- The address bar keeps the current moves, so a link opens the same position.
- The theme follows the system setting. The button in the header switches between system, light and dark.

![The viewer with the Nimzo-Indian Defense selected](docs/viewer.png)

### Your games

Click **Your games** in the header (`/games.html`) to make the graph from your own games, without the command line:

- Enter your Lichess or Chess.com username, or drop a PGN file. Lichess sends your latest games at once. Chess.com keeps games per month, so the page reads the months newest first until it has enough games. When Chess.com asks to slow down (429), the page waits 2, 5 and 10 seconds and tries again. If the site still refuses, or blocks the request, the error offers to import the games read so far and opens the PGN file tab with the download help.
- Every position from the first moves of your games is a node and every move is an edge. **Both**, the default, shows all your games in one graph. **White** and **Black** show only the games where you had that color. Only your own moves are judged; your opponents' moves stay gray.
- Stockfish 19 (the small, single-threaded WebAssembly build) checks every position in Web Workers and colors your moves: best, good, inaccuracy, mistake or blunder. A move is judged by how much it lowers your chance to win, with the thresholds Lichess uses. The graph shows up at once and fills with color while Stockfish works. Each worker keeps one processor thread busy, so the page starts with a quarter of the threads. The box at the top right has a pause button and a slider from 1 to one thread fewer than the processor has; a change takes effect at once. **Hide positions reached once**, under that box, leaves the positions of a single game out of the drawing, which makes big graphs cleaner and faster to draw. The layout and the side panel do not change, and the line to the selected position is always drawn.
- The board shows Stockfish's best move as a green arrow, and your inaccuracies, mistakes and blunders from that position as arrows in their colors. **Next moves** shows the judgement of each of your moves and the best move if you never played it. **Your moves** shows how your moves in the first moves of your games split into best, good, inaccuracy, mistake and blunder, and in how many games you made a mistake or a blunder. **Your most common mistakes** lists the mistakes you made most often; the ?!, ? and ?? buttons show or hide inaccuracies, mistakes and blunders. Point at one to see the position with both arrows; click it to go there.
- The imported games are not stored, so a reload starts empty. The evaluations stay in the browser, in IndexedDB, so positions analyzed before come back at once.

| Option | Default | Description |
| --- | --- | --- |
| `--output` | `output` | Folder with the notes. |
| `--port` | `4174` | Port of the web server. |
| `--source` | | Name of the source of the games, shown under About. |
| `--source-url` | | Link for the source. |
| `--source-note` | | One sentence about the games, shown under the source. |

```
npm run view -- --port 8080
```

Options in the address of the page:

| Option | Description |
| --- | --- |
| `embed` | Show only the graph, without the header and the side panel. |
| `legend=off` | Hide the color legend. |
| `theme=light` or `theme=dark` | Use this theme instead of the system setting. |
| `still` | Lay out the graph at once, without animation. |
| `zoom=3` | Zoom in on the selected position. The number is relative to the whole graph. |
| `#e4,c5,Nf3` | Select the position after these moves. |

## Static website

`npm run export` writes the viewer, its libraries and the data to one folder of static files. Put that folder on any static host, such as Cloudflare Workers, GitHub Pages or Netlify. It needs no server code.

```
npm run export -- --out site --source "Lichess broadcasts" --source-url https://database.lichess.org/#broadcasts
```

It takes the same `--output` and `--source` options as `npm run view`. The data file of 5,000 positions is about 2 MB, or about 400 KB compressed. The export also writes `data/openings.json` (the opening names for Your games) and the Stockfish engine, `vendor/stockfish.js` and `vendor/stockfish.wasm` (1.8 MB).

## License

MIT. Opening names come from [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0). The chess pieces in `viewer/pieces` are by [Colin M.L. Burnett](https://commons.wikimedia.org/wiki/User:Cburnett) ([CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)). The viewer uses [chess.js](https://github.com/jhlywa/chess.js) (BSD 2-Clause) and [d3-force](https://d3js.org/d3-force) (ISC). Your games uses [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL 3.0), which runs as a separate program in a Web Worker. `npm run export` copies their licenses next to them.

This is an independent project. It is not affiliated with or endorsed by Lichess or Chess.com. Your games reads games through their public APIs.

The pictures in `docs/` show 425,573 over-the-board games from the [Lichess broadcast database](https://database.lichess.org/#broadcasts) (CC BY-SA 4.0), 2020 to 2026, where both players are rated 2000 or higher.
