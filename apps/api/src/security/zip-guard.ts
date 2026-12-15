import { createWriteStream, lstatSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join, normalize, resolve, sep } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createInflateRaw } from "node:zlib";

export interface ZipSafetyLimits {
  maxEntries: number;
  maxTotalUncompressedBytes: number;
  maxSingleFileBytes: number;
  maxCompressionRatio: number;
}

export const DEFAULT_ZIP_SAFETY_LIMITS: ZipSafetyLimits = {
  maxEntries: 500,
  maxTotalUncompressedBytes: 150 * 1024 * 1024, // 150 MB
  maxSingleFileBytes: 50 * 1024 * 1024, // 50 MB
  maxCompressionRatio: 100,
};

export interface ZipEntryInspection {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
  isSymlink: boolean;
}

export class ZipValidationError extends Error {
  statusCode: number;
  code: string;
  constructor(message: string, code: string, statusCode = 400) {
    super(message);
    this.name = "ZipValidationError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

/**
 * Parses ZIP Central Directory entries directly from a Buffer without executing
 * external processes, enabling safe pre-extraction validation against Zip Slip,
 * symlinks, excessive entry counts, and zip bombs.
 */
export function inspectZipBuffer(buffer: Buffer): ZipEntryInspection[] {
  // Locate End of Central Directory (EOCD) signature 0x06054b50 from the end
  const minEocdSize = 22;
  const maxCommentSize = 65535;
  if (buffer.length < minEocdSize) {
    throw new ZipValidationError(
      "Arquivo ZIP inválido ou truncado",
      "ZIP_INVALID",
    );
  }

  const searchStart = Math.max(0, buffer.length - minEocdSize - maxCommentSize);
  let eocdOffset = -1;
  for (let i = buffer.length - minEocdSize; i >= searchStart; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new ZipValidationError(
      "Arquivo ZIP inválido (assinatura ausente)",
      "ZIP_INVALID",
    );
  }

  const totalEntries = buffer.readUInt16LE(eocdOffset + 10);
  const centralDirSize = buffer.readUInt32LE(eocdOffset + 12);
  const centralDirOffset = buffer.readUInt32LE(eocdOffset + 16);

  if (
    totalEntries === 0xffff ||
    centralDirSize === 0xffffffff ||
    centralDirOffset === 0xffffffff
  ) {
    throw new ZipValidationError(
      "Formato ZIP64 não suportado",
      "ZIP64_UNSUPPORTED",
    );
  }

  if (centralDirOffset + centralDirSize > eocdOffset) {
    throw new ZipValidationError(
      "Diretório central do ZIP corrompido",
      "ZIP_CORRUPT",
    );
  }

  const entries: ZipEntryInspection[] = [];
  let offset = centralDirOffset;
  const endOffset = centralDirOffset + centralDirSize;

  while (offset < endOffset) {
    if (offset + 46 > endOffset || buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new ZipValidationError(
        "Entrada do diretório central ZIP inválida",
        "ZIP_CORRUPT",
      );
    }
    const versionMadeBy = buffer.readUInt16LE(offset + 4);
    const compressionMethod = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const fileNameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const externalAttr = buffer.readUInt32LE(offset + 38);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);

    const nameStart = offset + 46;
    const nameEnd = nameStart + fileNameLength;
    if (nameEnd > buffer.length) {
      throw new ZipValidationError(
        "Nome de arquivo ZIP truncado",
        "ZIP_CORRUPT",
      );
    }
    const name = buffer.subarray(nameStart, nameEnd).toString("utf8");

    // UNIX symlink mode (0120000 = 0xA000) in upper 16 bits of external attributes
    const isUnix = versionMadeBy >> 8 === 3;
    const unixMode = (externalAttr >>> 16) & 0xf000;
    const isSymlink = isUnix && unixMode === 0xa000;

    entries.push({
      name,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
      isSymlink,
    });

    offset = nameEnd + extraLength + commentLength;
  }

  if (offset !== endOffset || entries.length !== totalEntries) {
    throw new ZipValidationError(
      "Inconsistência estrutural detectada no diretório central do ZIP",
      "ZIP_CORRUPT",
    );
  }

  return entries;
}

export function validateZipBuffer(
  buffer: Buffer,
  extractRootDir: string,
  limits: ZipSafetyLimits = DEFAULT_ZIP_SAFETY_LIMITS,
): ZipEntryInspection[] {
  const entries = inspectZipBuffer(buffer);
  if (entries.length === 0) {
    throw new ZipValidationError("Arquivo ZIP vazio", "ZIP_EMPTY");
  }
  if (entries.length > limits.maxEntries) {
    throw new ZipValidationError(
      `Arquivo ZIP excede o limite máximo de ${limits.maxEntries} arquivos`,
      "ZIP_TOO_MANY_ENTRIES",
      413,
    );
  }

  const canonicalRoot = resolve(extractRootDir);
  let totalUncompressed = 0;

  for (const entry of entries) {
    if (entry.isSymlink) {
      throw new ZipValidationError(
        `Links simbólicos não são permitidos no pacote: ${entry.name}`,
        "ZIP_SYMLINK_FORBIDDEN",
        400,
      );
    }

    if (
      entry.name.includes("\0") ||
      entry.name.includes("\\") ||
      entry.name.startsWith("/") ||
      /^[a-zA-Z]:/.test(entry.name)
    ) {
      throw new ZipValidationError(
        `Caminho inválido no arquivo ZIP: ${entry.name}`,
        "ZIP_SLIP_DETECTED",
        400,
      );
    }

    const normalized = normalize(entry.name);
    if (
      normalized === ".." ||
      normalized.startsWith(`..${sep}`) ||
      normalized.includes(`${sep}..${sep}`) ||
      normalized.endsWith(`${sep}..`)
    ) {
      throw new ZipValidationError(
        `Tentativa de path traversal detectada no ZIP: ${entry.name}`,
        "ZIP_SLIP_DETECTED",
        400,
      );
    }

    const targetPath = resolve(canonicalRoot, entry.name);
    if (
      targetPath !== canonicalRoot &&
      !targetPath.startsWith(`${canonicalRoot}${sep}`)
    ) {
      throw new ZipValidationError(
        `Caminho fora do diretório permitido no ZIP: ${entry.name}`,
        "ZIP_SLIP_DETECTED",
        400,
      );
    }

    if (entry.uncompressedSize > limits.maxSingleFileBytes) {
      throw new ZipValidationError(
        `Arquivo interno excede o tamanho máximo permitido: ${entry.name}`,
        "ZIP_ENTRY_TOO_LARGE",
        413,
      );
    }

    totalUncompressed += entry.uncompressedSize;
    if (totalUncompressed > limits.maxTotalUncompressedBytes) {
      throw new ZipValidationError(
        "Tamanho total descomprimido do ZIP excede o limite permitido",
        "ZIP_BOMB_DETECTED",
        413,
      );
    }

    if (
      entry.uncompressedSize > 1024 * 1024 &&
      entry.compressedSize > 0 &&
      entry.uncompressedSize / entry.compressedSize > limits.maxCompressionRatio
    ) {
      throw new ZipValidationError(
        "Taxa de compressão suspeita (possível zip bomb) detectada",
        "ZIP_BOMB_DETECTED",
        413,
      );
    }
  }

  return entries;
}

/**
 * Post-extraction recursive check ensuring no symlinks or escaped paths exist.
 */
export function assertExtractedTreeSafe(
  rootDir: string,
  limits: ZipSafetyLimits = DEFAULT_ZIP_SAFETY_LIMITS,
): void {
  const canonicalRoot = resolve(rootDir);
  let totalFiles = 0;
  let totalBytes = 0;
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      const st = lstatSync(full);
      if (st.isSymbolicLink()) {
        throw new ZipValidationError(
          `Link simbólico rejeitado após extração: ${entry.name}`,
          "ZIP_SYMLINK_FORBIDDEN",
          400,
        );
      }
      const resolved = resolve(full);
      if (!resolved.startsWith(`${canonicalRoot}${sep}`)) {
        throw new ZipValidationError(
          `Caminho escapou do diretório de extração: ${entry.name}`,
          "ZIP_SLIP_DETECTED",
          400,
        );
      }
      if (st.isDirectory()) {
        walk(full);
      } else {
        totalFiles += 1;
        totalBytes += st.size;
        if (totalFiles > limits.maxEntries) {
          throw new ZipValidationError(
            `Extração excedeu o limite máximo de ${limits.maxEntries} arquivos`,
            "ZIP_TOO_MANY_ENTRIES",
            413,
          );
        }
        if (
          st.size > limits.maxSingleFileBytes ||
          totalBytes > limits.maxTotalUncompressedBytes
        ) {
          throw new ZipValidationError(
            "Tamanho real extraído excedeu o limite permitido",
            "ZIP_BOMB_DETECTED",
            413,
          );
        }
      }
    }
  };
  walk(canonicalRoot);
}

/**
 * Safely extracts a validated ZIP buffer directly in Node.js while enforcing
 * real-time streaming byte limits (single-file and total uncompressed bytes)
 * during decompression, neutralizing forged Central Directory size headers.
 */
export async function extractZipSafely(
  buffer: Buffer,
  extractRootDir: string,
  limits: ZipSafetyLimits = DEFAULT_ZIP_SAFETY_LIMITS,
): Promise<ZipEntryInspection[]> {
  const entries = validateZipBuffer(buffer, extractRootDir, limits);
  const canonicalRoot = resolve(extractRootDir);
  mkdirSync(canonicalRoot, { recursive: true });

  let totalWritten = 0;

  for (const entry of entries) {
    const targetPath = resolve(canonicalRoot, entry.name);
    if (
      targetPath !== canonicalRoot &&
      !targetPath.startsWith(`${canonicalRoot}${sep}`)
    ) {
      throw new ZipValidationError(
        `Caminho fora do diretório permitido no ZIP: ${entry.name}`,
        "ZIP_SLIP_DETECTED",
        400,
      );
    }

    if (entry.name.endsWith("/")) {
      mkdirSync(targetPath, { recursive: true });
      continue;
    }

    const lfh = entry.localHeaderOffset;
    if (lfh + 30 > buffer.length || buffer.readUInt32LE(lfh) !== 0x04034b50) {
      throw new ZipValidationError(
        `Cabeçalho local ZIP inválido para: ${entry.name}`,
        "ZIP_CORRUPT",
        400,
      );
    }
    const lfhNameLen = buffer.readUInt16LE(lfh + 26);
    const lfhExtraLen = buffer.readUInt16LE(lfh + 28);
    const dataStart = lfh + 30 + lfhNameLen + lfhExtraLen;
    const dataEnd = dataStart + entry.compressedSize;
    if (dataEnd > buffer.length) {
      throw new ZipValidationError(
        `Dados comprimidos truncados no ZIP: ${entry.name}`,
        "ZIP_CORRUPT",
        400,
      );
    }

    const compressedSlice = buffer.subarray(dataStart, dataEnd);
    mkdirSync(dirname(targetPath), { recursive: true });

    let fileWritten = 0;
    const byteGuard = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        fileWritten += chunk.length;
        totalWritten += chunk.length;
        if (fileWritten > limits.maxSingleFileBytes) {
          callback(
            new ZipValidationError(
              `Arquivo interno excedeu o tamanho máximo durante extração: ${entry.name}`,
              "ZIP_ENTRY_TOO_LARGE",
              413,
            ),
          );
          return;
        }
        if (totalWritten > limits.maxTotalUncompressedBytes) {
          callback(
            new ZipValidationError(
              "Tamanho total extraído excedeu o limite permitido durante descompressão",
              "ZIP_BOMB_DETECTED",
              413,
            ),
          );
          return;
        }
        callback(null, chunk);
      },
    });

    if (entry.compressionMethod === 0) {
      await pipeline(
        Readable.from([compressedSlice]),
        byteGuard,
        createWriteStream(targetPath, { mode: 0o600 }),
      );
    } else if (entry.compressionMethod === 8) {
      await pipeline(
        Readable.from([compressedSlice]),
        createInflateRaw(),
        byteGuard,
        createWriteStream(targetPath, { mode: 0o600 }),
      );
    } else {
      throw new ZipValidationError(
        `Método de compressão ZIP não suportado (${entry.compressionMethod}) em: ${entry.name}`,
        "ZIP_UNSUPPORTED_METHOD",
        400,
      );
    }
  }

  assertExtractedTreeSafe(canonicalRoot, limits);
  return entries;
}
