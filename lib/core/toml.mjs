/**
 * Focused TOML subset for `META-INF/mods.toml` / `META-INF/neoforge.mods.toml`.
 * Handles comments, quoted/literal/multiline strings, numbers, booleans, arrays,
 * inline tables, `[table]` and `[[array.table]]`. Enough for mod metadata, not a full TOML parser.
 */

function stripComment(line) {
  let quote = null
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i]
    if (quote) {
      if (char === '\\' && quote === '"') { i += 1; continue }
      if (char === quote) quote = null
      continue
    }
    if (char === '"' || char === "'") { quote = char; continue }
    if (char === '#') return line.slice(0, i)
  }
  return line
}

function unescapeBasic(text) {
  return text.replace(/\\(u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|["\\bfnrt])/g, (all, code) => {
    switch (code[0]) {
      case 'u': return String.fromCharCode(parseInt(code.slice(1), 16))
      case 'U': return String.fromCodePoint(parseInt(code.slice(1), 16))
      case 'b': return '\b'
      case 'f': return '\f'
      case 'n': return '\n'
      case 'r': return '\r'
      case 't': return '\t'
      default: return code
    }
  })
}

function splitTopLevel(text, separator) {
  const parts = []
  let depth = 0
  let quote = null
  let start = 0
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    if (quote) {
      if (char === '\\' && quote === '"') { i += 1; continue }
      if (char === quote) quote = null
      continue
    }
    if (char === '"' || char === "'") { quote = char; continue }
    if (char === '[' || char === '{') depth += 1
    else if (char === ']' || char === '}') depth -= 1
    else if (char === separator && depth === 0) {
      parts.push(text.slice(start, i))
      start = i + 1
    }
  }
  parts.push(text.slice(start))
  return parts
}

export function parseTomlValue(raw) {
  const text = raw.trim()
  if (text.length === 0) return ''
  if (text.startsWith('"""') && text.endsWith('"""') && text.length >= 6) {
    return unescapeBasic(text.slice(3, -3)).replace(/^\n/, '')
  }
  if (text.startsWith("'''") && text.endsWith("'''") && text.length >= 6) {
    return text.slice(3, -3).replace(/^\n/, '')
  }
  if (text.startsWith('"') && text.endsWith('"')) return unescapeBasic(text.slice(1, -1))
  if (text.startsWith("'") && text.endsWith("'")) return text.slice(1, -1)
  if (text.startsWith('[') && text.endsWith(']')) {
    const body = text.slice(1, -1).trim()
    if (body.length === 0) return []
    return splitTopLevel(body, ',').map((part) => part.trim()).filter((part) => part.length > 0).map((part) => parseTomlValue(part))
  }
  if (text.startsWith('{') && text.endsWith('}')) {
    const result = {}
    const body = text.slice(1, -1).trim()
    if (body.length === 0) return result
    for (const part of splitTopLevel(body, ',')) {
      const index = part.indexOf('=')
      if (index < 0) continue
      result[part.slice(0, index).trim()] = parseTomlValue(part.slice(index + 1))
    }
    return result
  }
  if (text === 'true') return true
  if (text === 'false') return false
  if (/^[+-]?\d+$/.test(text)) return Number(text)
  if (/^[+-]?\d*\.\d+([eE][+-]?\d+)?$/.test(text)) return Number(text)
  // Dates and unknown forms stay as text; mod metadata rarely needs them.
  return text
}

function assign(root, keys, arrayTable) {
  let node = root
  for (let i = 0; i < keys.length - 1; i += 1) {
    const key = keys[i]
    if (Array.isArray(node[key])) {
      node = node[key][node[key].length - 1]
      continue
    }
    if (typeof node[key] !== 'object' || node[key] === null) node[key] = {}
    node = node[key]
  }
  const last = keys[keys.length - 1]
  if (arrayTable) {
    if (!Array.isArray(node[last])) node[last] = []
    const next = {}
    node[last].push(next)
    return next
  }
  if (typeof node[last] !== 'object' || node[last] === null) node[last] = {}
  return node[last]
}

function parseKeyPath(text) {
  return splitTopLevel(text, '.').map((part) => {
    const key = part.trim()
    if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) return key.slice(1, -1)
    return key
  }).filter((key) => key.length > 0)
}

export function parseToml(text) {
  const root = {}
  let current = root
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n')
  let index = 0
  while (index < lines.length) {
    const line = stripComment(lines[index]).trim()
    index += 1
    if (line.length === 0) continue
    if (line.startsWith('[[') && line.endsWith(']]')) {
      const keys = parseKeyPath(line.slice(2, -2))
      current = assign(root, keys, true)
      continue
    }
    if (line.startsWith('[') && line.endsWith(']')) {
      const keys = parseKeyPath(line.slice(1, -1))
      current = assign(root, keys, false)
      continue
    }
    const equal = line.indexOf('=')
    if (equal < 0) continue
    const keys = parseKeyPath(line.slice(0, equal))
    if (keys.length === 0) continue
    let valueText = line.slice(equal + 1).trim()
    // Multiline arrays / strings: keep consuming until brackets/quotes balance.
    if ((valueText.startsWith('[') && !balanced(valueText)) || valueText.startsWith('"""') || valueText.startsWith("'''")) {
      while (index < lines.length && !balanced(valueText)) {
        valueText += '\n' + lines[index]
        index += 1
      }
    }
    const value = parseTomlValue(valueText)
    if (keys.length === 1) current[keys[0]] = value
    else {
      let node = current
      for (let i = 0; i < keys.length - 1; i += 1) {
        const key = keys[i]
        if (typeof node[key] !== 'object' || node[key] === null) node[key] = {}
        node = node[key]
      }
      node[keys[keys.length - 1]] = value
    }
  }
  return root
}

function balanced(text) {
  let depth = 0
  let quote = null
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    if (quote) {
      if (char === '\\' && quote === '"') { i += 1; continue }
      if (char === quote) quote = null
      continue
    }
    if (char === '"' || char === "'") {
      if (text.startsWith('"""', i) || text.startsWith("'''", i)) {
        const triple = text.slice(i, i + 3)
        const close = text.indexOf(triple, i + 3)
        if (close < 0) return false
        i = close + 2
        continue
      }
      quote = char
      continue
    }
    if (char === '[') depth += 1
    else if (char === ']') depth -= 1
  }
  return depth <= 0 && quote === null
}
