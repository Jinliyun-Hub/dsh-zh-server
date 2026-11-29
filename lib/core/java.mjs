/**
 * Java discovery and version matching. Java stays an external prerequisite: the plugin never
 * bundles or downloads a JRE. It reports what it found and what the pack needs.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { requiredJavaMajor, pathExistsSync } from './util.mjs'

const CACHE_MS = 5 * 60 * 1000
let cache = null

function exeName() {
  return process.platform === 'win32' ? 'java.exe' : 'java'
}

function candidateDirs() {
  const dirs = []
  const add = (value) => {
    if (value && pathExistsSync(value)) dirs.push(value)
  }
  if (process.platform === 'win32') {
    const programFiles = process.env.ProgramFiles || 'C:\\Program Files'
    const programFilesX86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
    const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming')
    add(path.join(programFiles, 'Java'))
    add(path.join(programFiles, 'Eclipse Adoptium'))
    add(path.join(programFiles, 'Eclipse Foundation'))
    add(path.join(programFiles, 'Microsoft'))
    add(path.join(programFiles, 'Amazon Corretto'))
    add(path.join(programFiles, 'Zulu'))
    add(path.join(programFiles, 'BellSoft'))
    add(path.join(programFiles, 'GraalVM'))
    add(path.join(programFiles, 'Semeru'))
    add(path.join(programFilesX86, 'Java'))
    add(path.join(localAppData, 'Programs', 'Eclipse Adoptium'))
    add(path.join(localAppData, 'Programs', 'Microsoft'))
    add(path.join(localAppData, 'Programs', 'Java'))
    add(path.join(localAppData, 'Java'))
    add(path.join(appData, '.minecraft', 'runtime'))
    add(path.join(appData, '.minecraft', 'jre'))
    add(path.join(appData, '.minecraft', 'java'))
    add(path.join(appData, '.hmcl', 'java'))
    add(path.join(appData, '.hmcl', 'jre'))
    add(path.join(appData, 'PrismLauncher', 'java'))
    add(path.join(appData, 'PCL'))
    add(path.join(appData, 'ATLauncher', 'runtimes'))
    add(path.join(os.homedir(), '.jdks'))
    add(path.join(os.homedir(), 'scoop', 'apps'))
  } else if (process.platform === 'darwin') {
    add('/Library/Java/JavaVirtualMachines')
    add('/System/Library/Java/JavaVirtualMachines')
    add(path.join(os.homedir(), 'Library', 'Java', 'JavaVirtualMachines'))
    add(path.join(os.homedir(), '.jdks'))
    add('/opt/homebrew/opt')
    add('/usr/local/opt')
  } else {
    add('/usr/lib/jvm')
    add('/usr/java')
    add('/opt/java')
    add('/opt/jdk')
    add(path.join(os.homedir(), '.jdks'))
    add(path.join(os.homedir(), '.sdkman', 'candidates', 'java'))
    add(path.join(os.homedir(), '.gradle', 'jdks'))
  }
  return [...new Set(dirs)]
}

function collectFromDir(root, maxDepth = 6, maxEntries = 4000) {
  const found = []
  const stack = [{ dir: root, depth: 0 }]
  let visited = 0
  while (stack.length > 0 && visited < maxEntries) {
    const { dir, depth } = stack.pop()
    visited += 1
    const direct = path.join(dir, exeName())
    if (pathExistsSync(direct)) found.push(direct)
    const nested = path.join(dir, 'bin', exeName())
    if (pathExistsSync(nested)) found.push(nested)
    if (depth >= maxDepth) continue
    let entries
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const lower = entry.name.toLowerCase()
      if (lower === 'cache' || lower === 'logs' || lower === 'assets' || lower === 'libraries' || lower === 'modules') continue
      stack.push({ dir: path.join(dir, entry.name), depth: depth + 1 })
    }
  }
  return found
}

function detectMajorFromRelease(javaExe) {
  try {
    const home = path.dirname(path.dirname(javaExe))
    const release = path.join(home, 'release')
    if (!pathExistsSync(release)) return 0
    const text = fs.readFileSync(release, 'utf8')
    const match = /JAVA_VERSION="?([0-9._]+)/.exec(text)
    if (!match) return 0
    const version = match[1]
    const legacy = /^1\.(\d+)/.exec(version)
    if (legacy) return Number(legacy[1])
    const modern = /^(\d+)/.exec(version)
    return modern ? Number(modern[1]) : 0
  } catch {
    return 0
  }
}

function runVersion(javaExe, timeoutMs = 8000) {
  return new Promise((resolve) => {
    let child
    try {
      child = spawn(javaExe, ['-version'], { windowsHide: true })
    } catch {
      resolve('')
      return
    }
    let output = ''
    const timer = setTimeout(() => {
      try { child.kill() } catch { /* ignore */ }
      resolve(output)
    }, timeoutMs)
    child.stdout?.on('data', (chunk) => { output += chunk.toString() })
    child.stderr?.on('data', (chunk) => { output += chunk.toString() })
    child.on('error', () => {
      clearTimeout(timer)
      resolve(output)
    })
    child.on('close', () => {
      clearTimeout(timer)
      resolve(output)
    })
  })
}

async function detectMajor(javaExe) {
  const fromRelease = detectMajorFromRelease(javaExe)
  if (fromRelease > 0) return fromRelease
  const output = await runVersion(javaExe)
  const match = /version "(\d+)(?:\.(\d+))?/.exec(output)
  if (!match) return 0
  const major = Number(match[1])
  if (major === 1 && match[2]) return Number(match[2])
  return major
}

export async function findJavas(options = {}) {
  const { force = false } = options
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return cache.value
  const seen = new Set()
  const candidates = []
  const push = (javaExe, source) => {
    if (!javaExe) return
    const resolved = path.resolve(javaExe)
    if (seen.has(resolved.toLowerCase())) return
    if (!pathExistsSync(resolved)) return
    seen.add(resolved.toLowerCase())
    candidates.push({ path: resolved, source })
  }
  if (process.env.JAVA_HOME) push(path.join(process.env.JAVA_HOME, 'bin', exeName()), 'JAVA_HOME')
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    if (!dir.trim()) continue
    push(path.join(dir.trim(), exeName()), 'PATH')
  }
  if (process.platform === 'darwin' && pathExistsSync('/usr/libexec/java_home')) {
    push('/usr/bin/java', '系统 java')
  }
  for (const dir of candidateDirs()) {
    for (const javaExe of collectFromDir(dir)) push(javaExe, dir)
  }
  const list = []
  for (const candidate of candidates.slice(0, 60)) {
    const major = await detectMajor(candidate.path)
    if (major <= 0) continue
    list.push({ path: candidate.path, major, source: candidate.source })
  }
  list.sort((a, b) => b.major - a.major)
  const value = list
  cache = { at: Date.now(), value }
  return value
}

export function selectBest(list, required) {
  if (!Array.isArray(list) || list.length === 0) return null
  const exact = list.find((item) => item.major === required)
  if (exact) return exact
  const higher = list.filter((item) => item.major > required).sort((a, b) => a.major - b.major)[0]
  if (higher) return higher
  return list[0]
}

/**
 * Resolve the Java to use and describe the situation for the panel/tool.
 * `requested` may be an explicit java.exe path.
 */
export async function resolveJava(requestedPath, mcVersion, options = {}) {
  const required = requiredJavaMajor(mcVersion)
  const list = await findJavas(options)
  if (requestedPath) {
    const resolved = path.resolve(requestedPath)
    const known = list.find((item) => item.path.toLowerCase() === resolved.toLowerCase())
    if (known) return { required, java: known, list, note: '' }
    if (pathExistsSync(resolved)) {
      const major = await detectMajor(resolved)
      if (major > 0) return { required, java: { path: resolved, major, source: '手动指定' }, list, note: '' }
    }
    return { required, java: null, list, note: `指定的 Java 不存在或无法运行：${requestedPath}` }
  }
  const java = selectBest(list, required)
  if (!java) {
    return {
      required,
      java: null,
      list,
      note: `没有找到可用的 Java。请安装 JDK ${required}（推荐 Temurin）后重试；也可以手动指定 java.exe。`,
    }
  }
  const note = java.major < required ? `Java ${java.major} 低于该版本建议的 Java ${required}，服务端可能启动失败。` : ''
  return { required, java, list, note }
}

export function clearJavaCache() {
  cache = null
}
