import { register } from 'node:module'

const hookSource = `
import { existsSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'

export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('$lib/')) {
    const target = new URL('../src/lib/' + specifier.slice(5) + '.ts', import.meta.url)
    return nextResolve(target.href, context)
  }
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !specifier.endsWith('.ts') && !specifier.endsWith('.js') && !specifier.endsWith('.mjs')) {
    const parentPath = fileURLToPath(context.parentURL)
    const candidate = new URL(specifier + '.ts', pathToFileURL(parentPath))
    if (existsSync(fileURLToPath(candidate))) {
      return nextResolve(candidate.href, context)
    }
  }
  return nextResolve(specifier, context)
}
`

register('data:text/javascript,' + encodeURIComponent(hookSource))
