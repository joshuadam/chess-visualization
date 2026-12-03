import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'
import { gzipSync } from 'node:zlib'
import { loadGraph, sourceOptions } from './graph.js'
import { viewer, vendor, vendorFile, vendorLicense, vendorLicenseName } from './site.js'

const { values } = parseArgs({
  options: {
    output: { type: 'string', default: 'output' },
    port: { type: 'string', default: '4174' },
    host: { type: 'string', default: '127.0.0.1' },
    ...sourceOptions
  }
})

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm'
}

const graph = await loadGraph(resolve(values.output), values)
if (!graph?.nodes.length) {
  console.log(`No graph found in ${resolve(values.output)}. Run npm start first.`)
  process.exit(1)
}
const body = gzipSync(JSON.stringify(graph))
const openings = gzipSync(JSON.stringify(graph.openings))
const licenses = new Map(Object.keys(vendor).map(name => [vendorLicenseName(name), vendorLicense(name)]))

createServer(async (request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
  try {
    if (path === '/data/graph.json' || path === '/data/openings.json') {
      response.writeHead(200, { 'content-type': types['.json'], 'content-encoding': 'gzip' })
      return response.end(path === '/data/graph.json' ? body : openings)
    }
    const name = path.slice(8)
    const file = path.startsWith('/vendor/') ? vendorFile(name) ?? licenses.get(name) : viewerFile(path === '/' ? '/index.html' : path)
    if (!file) return notFound(response)
    const data = await readFile(file)
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' })
    response.end(data)
  } catch {
    notFound(response)
  }
}).listen(Number(values.port), values.host, () => {
  console.log(`${graph.nodes.length.toLocaleString('en-US')} positions from ${resolve(values.output)}`)
  console.log(`Open http://${values.host}:${values.port}`)
})

function viewerFile(path) {
  const file = resolve(viewer, `.${path}`)
  return file.startsWith(viewer + sep) ? file : null
}

function notFound(response) {
  response.writeHead(404, { 'content-type': 'text/plain' })
  response.end('Not found')
}
