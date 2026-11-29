/**
 * dsh-zh-server Host half: registers the two agent tools and the panel's HTTP endpoints.
 * Everything runs locally; only `removalMode=ai` talks to the configured model.
 */
import { createService } from './service.mjs'
import { createTools } from './tools.mjs'
import { createHandler } from './http.mjs'
import { ensureLibraryFile } from './core/remove-lib.mjs'

export const name = 'dsh-zh-server'
export const inject = ['tools', 'webServer']

export function apply(ctx) {
  const service = createService(ctx)

  ctx.effect(() => () => service.dispose(), 'dsh-zh-server: dispose conversions')

  for (const tool of createTools(service)) {
    ctx.effect(() => ctx.tools.register(tool), `dsh-zh-server: tool ${tool.name}`)
  }

  const webServer = ctx.get('webServer')
  if (webServer) {
    const handler = createHandler(ctx, service)
    ctx.effect(
      () => webServer.register({ kind: 'prefix', path: '/zh-server', handler }),
      'dsh-zh-server: /zh-server routes',
    )
  }

  // Materialize the seeded removal library once, so the user can edit a real file.
  ensureLibraryFile().catch(() => {})
}
