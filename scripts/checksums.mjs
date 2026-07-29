import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'

const directory = path.resolve('dist')
const artifacts = (await fs.readdir(directory)).filter((name) =>
  name.endsWith('.AppImage') || name.endsWith('.pkg.tar.zst') || name.endsWith('.deb') || name.endsWith('.rpm')
)
const lines = await Promise.all(artifacts.map(async (name) => {
  const digest = createHash('sha256').update(await fs.readFile(path.join(directory, name))).digest('hex')
  return `${digest}  ${name}`
}))
await fs.writeFile(path.join(directory, 'SHA256SUMS'), `${lines.join('\n')}\n`)
