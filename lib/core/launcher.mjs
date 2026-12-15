/**
 * Generate a root `server.jar` for loaders whose launch is script/args based.
 *
 * Modern Forge / NeoForge installers do not create a runnable root jar. Hosting
 * panels that only start `java -jar server.jar` need a small adapter; the
 * embedded class (Java 8 bytecode) forwards to run.sh/run.bat or the plugin's
 * start script. The adapter contains no game code and reads only local files.
 */
import fsp from 'node:fs/promises'
import path from 'node:path'
import { ensureDir, pathExists } from './util.mjs'

const LAUNCHER_CLASS = Buffer.from('yv66vgAAADQAywoAAgADBwAEDAAFAAYBABBqYXZhL2xhbmcvT2JqZWN0AQAGPGluaXQ+AQADKClWBwAIAQAMamF2YS9pby9GaWxlBwAKAQAVZHNoL3poL1NlcnZlckxhdW5jaGVyCgAMAA0HAA4MAA8AEAEAD2phdmEvbGFuZy9DbGFzcwEAE2dldFByb3RlY3Rpb25Eb21haW4BACIoKUxqYXZhL3NlY3VyaXR5L1Byb3RlY3Rpb25Eb21haW47CgASABMHABQMABUAFgEAHmphdmEvc2VjdXJpdHkvUHJvdGVjdGlvbkRvbWFpbgEADWdldENvZGVTb3VyY2UBABwoKUxqYXZhL3NlY3VyaXR5L0NvZGVTb3VyY2U7CgAYABkHABoMABsAHAEAGGphdmEvc2VjdXJpdHkvQ29kZVNvdXJjZQEAC2dldExvY2F0aW9uAQAQKClMamF2YS9uZXQvVVJMOwoAHgAfBwAgDAAhACIBAAxqYXZhL25ldC9VUkwBAAV0b1VSSQEAECgpTGphdmEvbmV0L1VSSTsKAAcAJAwABQAlAQARKExqYXZhL25ldC9VUkk7KVYKAAcAJwwAKAApAQANZ2V0UGFyZW50RmlsZQEAECgpTGphdmEvaW8vRmlsZTsIACsBAAEuCgAHAC0MAAUALgEAFShMamF2YS9sYW5nL1N0cmluZzspVggAMAEAB29zLm5hbWUIADIBAAAKADQANQcANgwANwA4AQAQamF2YS9sYW5nL1N5c3RlbQEAC2dldFByb3BlcnR5AQA4KExqYXZhL2xhbmcvU3RyaW5nO0xqYXZhL2xhbmcvU3RyaW5nOylMamF2YS9sYW5nL1N0cmluZzsKADoAOwcAPAwAPQA+AQAQamF2YS9sYW5nL1N0cmluZwEAC3RvTG93ZXJDYXNlAQAUKClMamF2YS9sYW5nL1N0cmluZzsIAEABAAN3aW4KADoAQgwAQwBEAQAIY29udGFpbnMBABsoTGphdmEvbGFuZy9DaGFyU2VxdWVuY2U7KVoHAEYBABNqYXZhL3V0aWwvQXJyYXlMaXN0CgBFAAMIAEkBAAdydW4uYmF0CABLAQAGcnVuLnNoCgAHAE0MAAUATgEAIyhMamF2YS9pby9GaWxlO0xqYXZhL2xhbmcvU3RyaW5nOylWCgAHAFAMAFEAUgEABmlzRmlsZQEAAygpWggAVAEACXN0YXJ0LmJhdAgAVgEACHN0YXJ0LnNoCABYAQADY21kCwBaAFsHAFwMAF0AXgEADmphdmEvdXRpbC9MaXN0AQADYWRkAQAVKExqYXZhL2xhbmcvT2JqZWN0OylaCABgAQACL2MKAAcAYgwAYwA+AQAHZ2V0TmFtZQgAZQEAAnNoCABnAQAFbm9ndWkIAGkBAAlqYXZhLmhvbWUKADQAawwANwBsAQAmKExqYXZhL2xhbmcvU3RyaW5nOylMamF2YS9sYW5nL1N0cmluZzsIAG4BAANiaW4KAAcAcAwABQBxAQAnKExqYXZhL2xhbmcvU3RyaW5nO0xqYXZhL2xhbmcvU3RyaW5nOylWCABzAQAIamF2YS5leGUIAHUBAARqYXZhCgAHAHcMAHgAPgEAB2dldFBhdGgIAHoBABF1c2VyX2p2bV9hcmdzLnR4dAcAfAEAF2phdmEvbGFuZy9TdHJpbmdCdWlsZGVyCgB7AAMIAH8BAAFACgB7AIEMAIIAgwEABmFwcGVuZAEALShMamF2YS9sYW5nL1N0cmluZzspTGphdmEvbGFuZy9TdHJpbmdCdWlsZGVyOwoAewCFDACGAD4BAAh0b1N0cmluZwoACQCIDACJAIoBAAhmaW5kQXJncwEAHyhMamF2YS9pby9GaWxlO1opTGphdmEvaW8vRmlsZTsJADQAjAwAjQCOAQADZXJyAQAVTGphdmEvaW8vUHJpbnRTdHJlYW07CACQAQA0c2VydmVyLmphcjogcnVuLnNoIC8gcnVuLmJhdCAvIEZvcmdlIGFyZ3Mgbm90IGZvdW5kLgoAkgCTBwCUDACVAC4BABNqYXZhL2lvL1ByaW50U3RyZWFtAQAHcHJpbnRsbgoANACXDACYAJkBAARleGl0AQAEKEkpVgcAmwEAGGphdmEvbGFuZy9Qcm9jZXNzQnVpbGRlcgoAmgCdDAAFAJ4BABMoTGphdmEvdXRpbC9MaXN0OylWCgCaAKAMAKEAogEACWRpcmVjdG9yeQEAKihMamF2YS9pby9GaWxlOylMamF2YS9sYW5nL1Byb2Nlc3NCdWlsZGVyOwoAmgCkDAClAKYBAAlpbmhlcml0SU8BABwoKUxqYXZhL2xhbmcvUHJvY2Vzc0J1aWxkZXI7CgCaAKgMAKkAqgEABXN0YXJ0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', 'base64')
const MANIFEST = Buffer.from('Manifest-Version: 1.0\r\nMain-Class: dsh.zh.ServerLauncher\r\n\r\n', 'utf8')

const CRC_TABLE = new Uint32Array(256)
for (let index = 0; index < 256; index += 1) {
  let value = index
  for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xEDB88320 ^ (value >>> 1) : value >>> 1
  CRC_TABLE[index] = value >>> 0
}

function crc32(buffer) {
  let value = 0xFFFFFFFF
  for (const byte of buffer) value = CRC_TABLE[(value ^ byte) & 0xFF] ^ (value >>> 8)
  return (value ^ 0xFFFFFFFF) >>> 0
}

function zipStore(entries) {
  const locals = []
  const centrals = []
  let offset = 0
  const time = 0
  const date = 0x21 // 1980-01-01; many zip readers reject a zero DOS date.
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8')
    const data = entry.data
    const crc = crc32(data)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034B50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0, 6)
    local.writeUInt16LE(0, 8)
    local.writeUInt16LE(time, 10)
    local.writeUInt16LE(date, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(data.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    locals.push(local, name, data)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014B50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0, 8)
    central.writeUInt16LE(0, 10)
    central.writeUInt16LE(time, 12)
    central.writeUInt16LE(date, 14)
    central.writeUInt32LE(crc, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(data.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centrals.push(central, name)
    offset += local.length + name.length + data.length
  }
  const centralSize = centrals.reduce((sum, part) => sum + part.length, 0)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054B50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralSize, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)
  return Buffer.concat([...locals, ...centrals, end])
}

/** Build the in-memory adapter jar (exposed for tests). */
export function buildLauncherJar() {
  return zipStore([
    { name: 'META-INF/MANIFEST.MF', data: MANIFEST },
    { name: 'dsh/zh/ServerLauncher.class', data: LAUNCHER_CLASS },
  ])
}

/**
 * Make `<dest>/server.jar` usable by panels that force `java -jar server.jar`.
 * Vanilla already has a real jar; Forge/NeoForge get the adapter; Fabric/Quilt
 * launch jars are copied. An existing server.jar is never overwritten.
 */
export async function ensureServerJar(dest, options = {}) {
  const loader = String(options.loader || '').toLowerCase()
  const target = path.join(dest, 'server.jar')
  if (loader === 'forge' || loader === 'neoforge') {
    // The installer leaves the downloaded vanilla server.jar at the root. Hosting
    // panels that run `java -jar server.jar` must get the adapter instead, or they
    // would start vanilla Minecraft without Forge/NeoForge.
    await ensureDir(dest)
    await fsp.writeFile(target, buildLauncherJar())
    return { created: true, path: target, kind: 'launcher' }
  }
  if (await pathExists(target)) return { created: false, path: target, kind: 'existing' }
  if (loader === 'fabric' || loader === 'quilt') {
    const launch = path.join(dest, loader === 'fabric' ? 'fabric-server-launch.jar' : 'quilt-server-launch.jar')
    if (!(await pathExists(launch))) return { created: false, path: target, kind: 'missing-launcher' }
    await ensureDir(dest)
    await fsp.copyFile(launch, target)
    return { created: true, path: target, kind: 'copy' }
  }
  if (loader === 'forge' || loader === 'neoforge') {
    await ensureDir(dest)
    await fsp.writeFile(target, buildLauncherJar())
    return { created: true, path: target, kind: 'launcher' }
  }
  return { created: false, path: target, kind: 'none' }
}
