import fs from 'node:fs/promises';
import path from 'node:path';
import type { PersistedRoomRecord } from '../rooms/roomTypes';
import type { Logger } from './logger';

export interface PersistenceAdapter {
  init(): Promise<void>;
  loadAll(): Promise<PersistedRoomRecord[]>;
  saveRoom(record: PersistedRoomRecord, immediate?: boolean): void;
  deleteRoom(roomCode: string): Promise<void>;
  flushAll(): Promise<void>;
}

export class FilePersistenceService implements PersistenceAdapter {
  private readonly roomsDir: string;
  private readonly enabled: boolean;
  private readonly logger: Logger;
  private readonly pendingTimers = new Map<string, NodeJS.Timeout>();
  private readonly pendingSnapshots = new Map<string, PersistedRoomRecord>();
  private readonly inFlightWrites = new Map<string, Promise<void>>();
  private readonly deletedRooms = new Set<string>();
  private writeSeq = 0;

  constructor(dataDir: string, enabled: boolean, logger: Logger) {
    this.roomsDir = path.join(dataDir, 'rooms');
    this.enabled = enabled;
    this.logger = logger;
  }

  async init(): Promise<void> {
    if (!this.enabled) return;
    await fs.mkdir(this.roomsDir, { recursive: true });
  }

  async loadAll(): Promise<PersistedRoomRecord[]> {
    if (!this.enabled) return [];
    try {
      await this.init();
      const entries = await fs.readdir(this.roomsDir);
      const records: PersistedRoomRecord[] = [];
      for (const file of entries) {
        if (!file.endsWith('.json')) continue;
        try {
          const raw = await fs.readFile(path.join(this.roomsDir, file), 'utf8');
          const parsed = JSON.parse(raw) as PersistedRoomRecord;
          if (parsed && typeof parsed.roomCode === 'string') {
            records.push(parsed);
          }
        } catch (err) {
          this.logger.warn('Failed to parse persisted room file; skipping', {
            file,
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }
      return records;
    } catch (err) {
      this.logger.error('Failed loading persisted rooms', {
        error: err instanceof Error ? err.message : String(err),
      });
      return [];
    }
  }

  saveRoom(record: PersistedRoomRecord, immediate = false): void {
    if (!this.enabled) return;
    const roomCode = record.roomCode.toUpperCase();
    this.deletedRooms.delete(roomCode);

    // Clone & strip transient IP data so IPs stay strictly in server memory
    const snapshot = this.sanitizeForDisk(structuredClone(record));
    this.pendingSnapshots.set(roomCode, snapshot);

    const existingTimer = this.pendingTimers.get(roomCode);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.pendingTimers.delete(roomCode);
    }

    if (immediate) {
      this.triggerWriteLoop(roomCode);
      return;
    }

    const timer = setTimeout(() => {
      this.pendingTimers.delete(roomCode);
      this.triggerWriteLoop(roomCode);
    }, 250);
    timer.unref();
    this.pendingTimers.set(roomCode, timer);
  }

  async deleteRoom(roomCode: string): Promise<void> {
    const code = roomCode.toUpperCase();
    this.deletedRooms.add(code);

    const existingTimer = this.pendingTimers.get(code);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.pendingTimers.delete(code);
    }
    this.pendingSnapshots.delete(code);

    // Wait for any in-flight write for this room to finish before unlinking
    const inFlight = this.inFlightWrites.get(code);
    if (inFlight) {
      await inFlight;
    }

    if (!this.enabled) return;

    const targetPath = this.getRoomPath(code);
    try {
      await fs.unlink(targetPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.logger.warn('Failed deleting room snapshot', {
          roomCode: code,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
  }

  async flushAll(): Promise<void> {
    for (const timer of this.pendingTimers.values()) {
      clearTimeout(timer);
    }
    this.pendingTimers.clear();

    if (!this.enabled) {
      this.pendingSnapshots.clear();
      return;
    }

    // Trigger serialized write loops for all queued rooms and await all in-flight writes
    while (this.pendingSnapshots.size > 0 || this.inFlightWrites.size > 0) {
      for (const roomCode of this.pendingSnapshots.keys()) {
        this.triggerWriteLoop(roomCode);
      }
      if (this.inFlightWrites.size > 0) {
        await Promise.all([...this.inFlightWrites.values()]);
      }
    }
  }

  private sanitizeForDisk(record: PersistedRoomRecord): PersistedRoomRecord {
    return {
      ...record,
      kickedIps: [],
      players: record.players.map((seat) => ({
        ...seat,
        clientIp: '',
      })),
    };
  }

  private triggerWriteLoop(roomCode: string): void {
    if (!this.enabled || this.deletedRooms.has(roomCode)) return;
    // Already writing this room: the active loop will pick up the newer snapshot automatically
    if (this.inFlightWrites.has(roomCode)) return;

    const run = (async () => {
      while (!this.deletedRooms.has(roomCode)) {
        const nextSnapshot = this.pendingSnapshots.get(roomCode);
        if (!nextSnapshot) break;
        // Remove BEFORE writing so any newer saveRoom() arriving mid-write stays queued
        this.pendingSnapshots.delete(roomCode);
        await this.writeSnapshotAtomic(roomCode, nextSnapshot);
      }
    })().finally(() => {
      this.inFlightWrites.delete(roomCode);
      // Edge-case guard: if a new snapshot arrived right before finally ran, start a fresh pass
      if (!this.deletedRooms.has(roomCode) && this.pendingSnapshots.has(roomCode)) {
        this.triggerWriteLoop(roomCode);
      }
    });

    this.inFlightWrites.set(roomCode, run);
  }

  private getRoomPath(roomCode: string): string {
    const safeCode = roomCode.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    return path.join(this.roomsDir, `${safeCode}.json`);
  }

  private async writeSnapshotAtomic(
    roomCode: string,
    snapshot: PersistedRoomRecord,
  ): Promise<void> {
    const targetPath = this.getRoomPath(roomCode);
    const tempPath = `${targetPath}.${process.pid}.${Date.now()}.${++this.writeSeq}.tmp`;
    try {
      await fs.mkdir(this.roomsDir, { recursive: true });
      await fs.writeFile(tempPath, JSON.stringify(snapshot), 'utf8');
      if (this.deletedRooms.has(roomCode)) {
        await fs.unlink(tempPath).catch(() => undefined);
        return;
      }
      await fs.rename(tempPath, targetPath);
    } catch (err) {
      this.logger.error('Failed writing room snapshot', {
        roomCode,
        error: err instanceof Error ? err.message : String(err),
      });
      await fs.unlink(tempPath).catch(() => undefined);
    }
  }
}
