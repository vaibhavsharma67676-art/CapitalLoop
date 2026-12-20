import type { ClientToServerEvents, ServerToClientEvents } from '@capitalloop/shared';
import { io, type Socket } from 'socket.io-client';

export type TypedClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socketInstance: TypedClientSocket | null = null;

/**
 * Returns normalized backend origin (no trailing slash) when VITE_SERVER_URL is set,
 * or empty string for local Vite dev proxy.
 */
export function getServerBaseUrl(): string {
  const raw = (import.meta.env.VITE_SERVER_URL as string | undefined) ?? '';
  return raw.trim().replace(/\/+$/, '');
}

export function getSocket(): TypedClientSocket {
  if (!socketInstance) {
    const baseUrl = getServerBaseUrl();
    const serverUrl = baseUrl || undefined;
    socketInstance = io(serverUrl, {
      transports: ['websocket', 'polling'],
      withCredentials: false,
      autoConnect: true,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 800,
      reconnectionDelayMax: 5000,
    });
  }
  return socketInstance;
}
