import { syncServerClock } from '../hooks/useTurnTimer';

export interface PublicAppConfig {
  matchmakingEnabled: boolean;
}

export const DEFAULT_PUBLIC_CONFIG: PublicAppConfig = {
  matchmakingEnabled: true,
};

export async function fetchPublicConfig(): Promise<PublicAppConfig> {
  try {
    const res = await fetch('/api/public-config', { credentials: 'include' });
    if (!res.ok) return DEFAULT_PUBLIC_CONFIG;
    const body = (await res.json()) as {
      ok?: boolean;
      matchmakingEnabled?: boolean;
      serverNow?: number;
    };
    if (!body.ok) return DEFAULT_PUBLIC_CONFIG;
    if (typeof body.serverNow === 'number') {
      syncServerClock(body.serverNow);
    }
    return {
      matchmakingEnabled: body.matchmakingEnabled ?? true,
    };
  } catch {
    return DEFAULT_PUBLIC_CONFIG;
  }
}
