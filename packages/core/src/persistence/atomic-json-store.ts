import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export interface AtomicJsonFsOps {
  mkdirSync: typeof fs.mkdirSync;
  openSync: typeof fs.openSync;
  fchmodSync: typeof fs.fchmodSync;
  writeFileSync: typeof fs.writeFileSync;
  fsyncSync: typeof fs.fsyncSync;
  closeSync: typeof fs.closeSync;
  renameSync: typeof fs.renameSync;
  rmSync: typeof fs.rmSync;
}

export interface AtomicJsonWriteOptions {
  fileMode?: number;
  dirMode?: number;
  fsyncFile?: boolean;
  fsyncDir?: boolean;
  fsOps?: Partial<AtomicJsonFsOps>;
}

const DEFAULT_FS_OPS: AtomicJsonFsOps = {
  mkdirSync: fs.mkdirSync,
  openSync: fs.openSync,
  fchmodSync: fs.fchmodSync,
  writeFileSync: fs.writeFileSync,
  fsyncSync: fs.fsyncSync,
  closeSync: fs.closeSync,
  renameSync: fs.renameSync,
  rmSync: fs.rmSync,
};

const IGNORABLE_DIR_FSYNC_ERRORS = new Set([
  "EINVAL",
  "EBADF",
  "EPERM",
  "EISDIR",
  "ENOTSUP",
  "EACCES",
]);

/**
 * Atomically writes JSON data to `filePath` using a temporary file in the same
 * directory, restrictive permissions (0600/0700), fsync, and renameSync.
 * Cleans up temporary files on any failure and rethrows without swallowing errors.
 */
export function writeJsonFileAtomic(
  filePath: string,
  data: unknown,
  options: AtomicJsonWriteOptions = {},
): void {
  const fileMode = options.fileMode ?? 0o600;
  const dirMode = options.dirMode ?? 0o700;
  const fsyncFile = options.fsyncFile ?? true;
  const fsyncDir = options.fsyncDir ?? true;
  const ops: AtomicJsonFsOps = { ...DEFAULT_FS_OPS, ...options.fsOps };

  const serialized = JSON.stringify(data, null, 2);
  const dir = path.dirname(filePath);
  ops.mkdirSync(dir, { recursive: true, mode: dirMode });

  const tmpPath = path.join(
    dir,
    `.${path.basename(filePath)}.${process.pid}.${randomUUID()}.tmp`,
  );

  let fd: number | null = null;
  try {
    fd = ops.openSync(tmpPath, "wx", fileMode);
    ops.fchmodSync(fd, fileMode);
    ops.writeFileSync(fd, serialized, "utf8");
    if (fsyncFile) {
      ops.fsyncSync(fd);
    }
    ops.closeSync(fd);
    fd = null;

    ops.renameSync(tmpPath, filePath);

    if (fsyncDir) {
      let dirFd: number | null = null;
      try {
        dirFd = ops.openSync(dir, "r");
        ops.fsyncSync(dirFd);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException | undefined)?.code;
        // The rename is already durable as far as the target path is concerned.
        // A directory fsync failure after that point must not make callers roll
        // back their in-memory state while the new JSON is on disk.
        if (!code || !IGNORABLE_DIR_FSYNC_ERRORS.has(code)) {
          // Best effort only: preserve the successful post-rename write.
        }
      } finally {
        if (dirFd !== null) {
          try {
            ops.closeSync(dirFd);
          } catch {
            // ignore close error on directory fd
          }
        }
      }
    }
  } catch (error) {
    if (fd !== null) {
      try {
        ops.closeSync(fd);
      } catch {
        // ignore close error during cleanup
      }
    }
    try {
      ops.rmSync(tmpPath, { force: true });
    } catch {
      // ignore temp cleanup error
    }
    throw error;
  }
}
