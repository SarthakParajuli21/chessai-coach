import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Plugin } from 'vite'

/**
 * Adds a service worker that stores the whole build, so the app opens without a connection. Every
 * file is listed by name, and the cache is named after their contents, so each build replaces the
 * last one as a whole.
 */
export function offline(): Plugin {
  let publicDir = ''
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      publicDir = config.publicDir
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const files = Object.values(bundle)
          .map((file) => ({
            name: file.fileName,
            content: file.type === 'chunk' ? file.code : file.source,
          }))
          .concat(
            readdirSync(publicDir).map((name) => ({
              name,
              content: readFileSync(join(publicDir, name)),
            })),
          )
          .sort((a, b) => a.name.localeCompare(b.name))
        const hash = createHash('sha256')
        for (const { name, content } of files) hash.update(name).update(content)
        const template = readFileSync(join(import.meta.dirname, 'service-worker.js'), 'utf8')
        this.emitFile({
          type: 'asset',
          fileName: 'sw.js',
          source: template
            .replace('__VERSION__', hash.digest('hex').slice(0, 12))
            .replace("['__FILES__']", JSON.stringify(files.map(({ name }) => name))),
        })
      },
    },
  }
}
