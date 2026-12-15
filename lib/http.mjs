/**
 * HTTP endpoints under `/zh-server` for the panel. Same-origin only, guarded by the Host
 * connection trust check. Every response is JSON; conversion logs stay in files.
 */
import { ZhError } from './core/util.mjs'

const PREFIX = '/zh-server'

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readJson(req, maxBytes = 8 * 1024 * 1024) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBytes) throw new ZhError('PAYLOAD_TOO_LARGE', '请求内容过大')
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new ZhError('BAD_JSON', '请求内容不是合法 JSON')
  }
}

function unwrap(error) {
  if (error instanceof ZhError) {
    return { status: 400, body: { ok: false, error: { code: error.code, message: error.message, detail: error.detail || null } } }
  }
  const message = error?.message || String(error)
  const code = error?.code && typeof error.code === 'string' ? error.code : 'INTERNAL_ERROR'
  return { status: 500, body: { ok: false, error: { code, message } } }
}

export function createHandler(ctx, service) {
  return async function handle(req, res) {
    let url
    try {
      url = new URL(req.url || '/', 'http://localhost')
    } catch {
      sendJson(res, 400, { ok: false, error: { code: 'BAD_URL', message: '地址不合法' } })
      return
    }
    if (!url.pathname.startsWith(PREFIX)) {
      sendJson(res, 404, { ok: false, error: { code: 'NOT_FOUND', message: '接口不存在' } })
      return
    }
    const connection = ctx.get('connection')
    let rejection = null
    try {
      if (typeof connection?.requestRejection === 'function') {
        // DSH <= 0.2 connection API.
        rejection = connection.requestRejection({ headers: req.headers })
      } else if (typeof connection?.admit === 'function') {
        // DSH >= 0.3 replaced requestRejection with admit(request): { peer } | { rejection }.
        const scheme = req.socket?.encrypted ? 'https' : 'http'
        const admission = connection.admit({
          headers: req.headers,
          method: req.method,
          url: `${scheme}://${req.headers?.host || 'localhost'}${req.url || '/'}`,
          socket: req.socket ? { destroyed: req.socket.destroyed } : undefined,
        })
        if (admission?.rejection) rejection = admission.rejection
        else if (!admission?.peer) rejection = 403
      } else if (process.env.DSH_DESKTOP !== '1') {
        // Without a connection service we cannot verify the caller; refuse rather than expose file access.
        rejection = 403
      }
    } catch {
      rejection = 403
    }
    if (rejection) {
      sendJson(res, typeof rejection === 'number' ? rejection : 403, { ok: false, error: { code: 'UNAUTHORIZED', message: '未授权的请求' } })
      return
    }

    const route = url.pathname.slice(PREFIX.length).replace(/\/+$/, '') || '/'
    try {
      if (req.method === 'GET' && route === '/state') {
        sendJson(res, 200, { ok: true, data: await service.state() })
        return
      }
      if (req.method === 'GET' && route === '/job') {
        const snapshot = service.jobSnapshot(url.searchParams.get('id') || '')
        if (!snapshot) throw new ZhError('JOB_NOT_FOUND', '找不到这个转换任务')
        sendJson(res, 200, { ok: true, data: snapshot })
        return
      }
      if (req.method === 'GET' && route === '/report') {
        sendJson(res, 200, { ok: true, data: await service.readReport(url.searchParams.get('id') || '') })
        return
      }
      if (req.method === 'GET' && route === '/library') {
        sendJson(res, 200, { ok: true, data: service.library() })
        return
      }
      if (req.method !== 'POST') {
        sendJson(res, 405, { ok: false, error: { code: 'METHOD_NOT_ALLOWED', message: '不支持这个请求方法' } })
        return
      }

      if (route === '/upload') {
        const saved = await service.saveUpload(req, url.searchParams.get('name') || 'pack.zip')
        sendJson(res, 200, { ok: true, data: saved })
        return
      }

      const body = await readJson(req, route === '/probe' ? 64 * 1024 * 1024 : 4 * 1024 * 1024)
      switch (route) {
        case '/analyze': {
          const analysis = await service.analyze(body.source, { force: body.force === true })
          sendJson(res, 200, { ok: true, data: service.summaryOf(analysis) })
          return
        }
        case '/preview': {
          sendJson(res, 200, { ok: true, data: await service.preview(body) })
          return
        }
        case '/convert': {
          sendJson(res, 200, { ok: true, data: await service.startConvert(body) })
          return
        }
        case '/cancel': {
          sendJson(res, 200, { ok: true, data: service.cancelJob(body.id) })
          return
        }
        case '/open': {
          sendJson(res, 200, { ok: true, data: await service.openTarget(body.path) })
          return
        }
        case '/library': {
          if (body.action === 'save') {
            const saved = await service.saveLibrary(body.rules || [])
            sendJson(res, 200, { ok: true, data: saved })
            return
          }
          if (body.action === 'reset') {
            sendJson(res, 200, { ok: true, data: await service.resetLibrary() })
            return
          }
          if (body.action === 'import') {
            const rules = service.importRules(body.text || body.rules || [])
            const saved = await service.saveLibrary(rules)
            sendJson(res, 200, { ok: true, data: saved })
            return
          }
          throw new ZhError('BAD_ACTION', '未知的移除库操作')
        }
        case '/probe': {
          sendJson(res, 200, { ok: true, data: { items: await service.probeJars(body.items || []) } })
          return
        }
        case '/scan': {
          sendJson(res, 200, { ok: true, data: { items: await service.scanJarFolder(body.dir, { limit: body.limit }) } })
          return
        }
        case '/ai': {
          sendJson(res, 200, { ok: true, data: await service.aiSuggest(body.source) })
          return
        }
        case '/review-loader': {
          sendJson(res, 200, { ok: true, data: await service.reviewLoader(body.source) })
          return
        }
        default:
          throw new ZhError('NOT_FOUND', `接口不存在：${route}`)
      }
    } catch (error) {
      const { status, body: payload } = unwrap(error)
      sendJson(res, status, payload)
    }
  }
}
