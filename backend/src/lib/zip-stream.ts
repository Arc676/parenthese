import { crc32 } from 'node:zlib'

export type ZipEntry = { name: string; size: number; read: () => Promise<Buffer> }

const UTF8_NAMES = 0x0800
const MAX_32 = 0xffffffff
const MAX_16 = 0xffff

const nameBytes = (entry: ZipEntry) => Buffer.byteLength(entry.name, 'utf8')
const localSize = (entry: ZipEntry) => 30 + nameBytes(entry) + entry.size
const centralSize = (entry: ZipEntry, offset: number) => 46 + nameBytes(entry) + (offset >= MAX_32 ? 12 : 0)

const needsZip64 = (count: number, centralOffset: number, centralLength: number) =>
  count >= MAX_16 || centralOffset >= MAX_32 || centralLength >= MAX_32

export function zipSize(entries: ZipEntry[]): number {
  let offset = 0
  let central = 0
  for (const entry of entries) {
    central += centralSize(entry, offset)
    offset += localSize(entry)
  }
  return offset + central + (needsZip64(entries.length, offset, central) ? 76 : 0) + 22
}

function dosDateTime(date: Date): { time: number; day: number } {
  return {
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
    day: ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
  }
}

// Sans compression : les photos, vidéos et sons le sont déjà, et la taille connue d'avance donne une barre de progression
export async function* zipStream(entries: ZipEntry[], date = new Date()): AsyncGenerator<Buffer> {
  const { time, day } = dosDateTime(date)
  const central: Buffer[] = []
  let offset = 0

  for (const entry of entries) {
    const content = await entry.read()
    if (content.length !== entry.size) throw new Error('zip_entry_size_changed')
    const name = Buffer.from(entry.name, 'utf8')
    const crc = crc32(content)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(UTF8_NAMES, 6)
    local.writeUInt16LE(time, 10)
    local.writeUInt16LE(day, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(entry.size, 18)
    local.writeUInt32LE(entry.size, 22)
    local.writeUInt16LE(name.length, 26)

    const far = offset >= MAX_32
    const header = Buffer.alloc(46)
    header.writeUInt32LE(0x02014b50, 0)
    header.writeUInt16LE(far ? 45 : 20, 4)
    header.writeUInt16LE(far ? 45 : 20, 6)
    header.writeUInt16LE(UTF8_NAMES, 8)
    header.writeUInt16LE(time, 12)
    header.writeUInt16LE(day, 14)
    header.writeUInt32LE(crc, 16)
    header.writeUInt32LE(entry.size, 20)
    header.writeUInt32LE(entry.size, 24)
    header.writeUInt16LE(name.length, 28)
    header.writeUInt16LE(far ? 12 : 0, 30)
    header.writeUInt32LE(far ? MAX_32 : offset, 42)
    central.push(header, name)
    if (far) {
      const extra = Buffer.alloc(12)
      extra.writeUInt16LE(1, 0)
      extra.writeUInt16LE(8, 2)
      extra.writeBigUInt64LE(BigInt(offset), 4)
      central.push(extra)
    }

    offset += localSize(entry)
    yield Buffer.concat([local, name])
    yield content
  }

  const directory = Buffer.concat(central)
  yield directory

  const zip64 = needsZip64(entries.length, offset, directory.length)
  if (zip64) {
    const end64 = Buffer.alloc(76)
    end64.writeUInt32LE(0x06064b50, 0)
    end64.writeBigUInt64LE(44n, 4)
    end64.writeUInt16LE(45, 12)
    end64.writeUInt16LE(45, 14)
    end64.writeBigUInt64LE(BigInt(entries.length), 24)
    end64.writeBigUInt64LE(BigInt(entries.length), 32)
    end64.writeBigUInt64LE(BigInt(directory.length), 40)
    end64.writeBigUInt64LE(BigInt(offset), 48)
    end64.writeUInt32LE(0x07064b50, 56)
    end64.writeBigUInt64LE(BigInt(offset + directory.length), 64)
    end64.writeUInt32LE(1, 72)
    yield end64
  }

  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(zip64 ? MAX_16 : entries.length, 8)
  end.writeUInt16LE(zip64 ? MAX_16 : entries.length, 10)
  end.writeUInt32LE(zip64 ? MAX_32 : directory.length, 12)
  end.writeUInt32LE(zip64 ? MAX_32 : offset, 16)
  yield end
}
