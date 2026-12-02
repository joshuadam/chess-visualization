import { copyFile, cp, mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { loadGraph, sourceOptions } from './graph.js'
import { viewer, vendor, vendorFile, vendorLicense } from './site.js'

const { values } = parseArgs({
  options: {
    output: { type: 'string', default: 'output' },
    out: { type: 'string', default: 'site' },
    ...sourceOptions
  }
})

const out = resolve(values.out)
const graph = await loadGraph(resolve(values.output), values)
if (!graph.nodes.length) {
  console.log(`No notes found in ${resolve(values.output)}. Run npm start first.`)
  process.exit(1)
}

await cp(viewer, out, { recursive: true })
await mkdir(join(out, 'vendor'), { recursive: true })
await mkdir(join(out, 'data'), { recursive: true })
for (const name of Object.keys(vendor)) {
  await copyFile(vendorFile(name), join(out, 'vendor', name))
  await copyFile(vendorLicense(name), join(out, 'vendor', `${name.replace(/\.js$/, '')}.LICENSE.txt`))
}
await writeFile(join(out, 'data', 'graph.json'), JSON.stringify(graph))
console.log(`Wrote ${graph.nodes.length.toLocaleString('en-US')} positions and the viewer to ${out}`)
