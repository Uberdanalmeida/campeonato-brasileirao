import './load-env.js'
import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { fetchCompetitionData } from './football-data.js'

const rootDirectory = resolve(fileURLToPath(new URL('..', import.meta.url)))
const distributionDirectory = resolve(rootDirectory, 'dist')
const port = Number(process.env.PORT || 3001)
const season = process.env.FOOTBALL_DATA_SEASON || '2027'
const refreshIntervalMs = 5 * 60 * 1000
const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
}

let cachedData = null
let lastError = null
let refreshInProgress = null

async function refreshData() {
  if (refreshInProgress) return refreshInProgress

  refreshInProgress = (async () => {
    try {
      cachedData = await fetchCompetitionData({
        token: process.env.FOOTBALL_DATA_TOKEN,
        season,
      })
      lastError = null
      console.info(`Dados do Brasileirão atualizados às ${cachedData.updatedAt}.`)
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'Falha inesperada ao consultar a fonte de dados.'
      console.error(`Não foi possível atualizar os dados do Brasileirão: ${lastError}`)
    } finally {
      refreshInProgress = null
    }
  })()

  return refreshInProgress
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json; charset=utf-8',
  })
  response.end(JSON.stringify(body))
}

async function serveStaticFile(response, requestPath) {
  let decodedPath
  try {
    decodedPath = decodeURIComponent(requestPath)
  } catch {
    sendJson(response, 400, { error: 'Caminho inválido.' })
    return
  }

  const filePath = resolve(distributionDirectory, `.${decodedPath}`)
  if (filePath !== distributionDirectory && !filePath.startsWith(`${distributionDirectory}${sep}`)) {
    sendJson(response, 404, { error: 'Arquivo não encontrado.' })
    return
  }

  let resolvedFilePath = filePath
  try {
    const fileStats = await stat(resolvedFilePath)
    if (fileStats.isDirectory()) resolvedFilePath = resolve(resolvedFilePath, 'index.html')
    const content = await readFile(resolvedFilePath)
    response.writeHead(200, {
      'Cache-Control': 'no-cache',
      'Content-Type': contentTypes[extname(resolvedFilePath)] || 'application/octet-stream',
    })
    response.end(content)
  } catch (error) {
    if (error?.code !== 'ENOENT' && error?.code !== 'EISDIR') {
      console.error('Falha ao servir arquivo estático:', error)
      sendJson(response, 500, { error: 'Falha ao servir a aplicação.' })
      return
    }

    if (decodedPath.startsWith('/assets/')) {
      sendJson(response, 404, { error: 'Arquivo não encontrado.' })
      return
    }

    if (decodedPath !== '/') {
      await serveStaticFile(response, '/')
      return
    }

    sendJson(response, 503, { error: 'Aplicação não compilada. Execute npm run build.' })
  }
}

const server = createServer(async (request, response) => {
  const requestUrl = new URL(request.url || '/', 'http://localhost')

  if (request.method !== 'GET') {
    sendJson(response, 405, { error: 'Método não permitido.' })
    return
  }

  if (requestUrl.pathname === '/api/health') {
    sendJson(response, 200, {
      status: 'ok',
      configured: Boolean(process.env.FOOTBALL_DATA_TOKEN),
      updatedAt: cachedData?.updatedAt ?? null,
      stale: Boolean(cachedData && lastError),
    })
    return
  }

  if (requestUrl.pathname === '/api/data') {
    if (!cachedData) {
      sendJson(response, 503, { error: lastError || 'Os dados do campeonato ainda não estão disponíveis.' })
      return
    }

    sendJson(response, 200, {
      ...cachedData,
      stale: Boolean(lastError),
      warning: lastError,
    })
    return
  }

  if (requestUrl.pathname.startsWith('/api/')) {
    sendJson(response, 404, { error: 'Endpoint não encontrado.' })
    return
  }

  await serveStaticFile(response, requestUrl.pathname)
})

const refreshTimer = setInterval(() => void refreshData(), refreshIntervalMs)
void refreshData()

server.listen(port, '0.0.0.0', () => {
  console.info(`Aplicação disponível na porta ${port}. Temporada configurada: ${season}.`)
})

function shutDown() {
  clearInterval(refreshTimer)
  server.close(() => process.exit(0))
}

process.on('SIGINT', shutDown)
process.on('SIGTERM', shutDown)
