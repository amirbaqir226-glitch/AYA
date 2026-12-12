import { useEffect, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';
import {
  ChatMessage,
  ChatSession,
  GeneratedProject,
  UserPreferences,
  WorkspaceTask,
} from '../types/aya';

const OFFLINE_BUNDLE_CACHE = 'aya-offline-bundle-v1';
const OFFLINE_SNAPSHOT_KEY = 'aya_offline_snapshot_v1';
const OFFLINE_SYNC_TIME_KEY = 'aya_offline_downloaded_at';

export interface OfflineDataSnapshot {
  preferences: UserPreferences;
  sessions: ChatSession[];
  messagesByChat: Record<string, ChatMessage[]>;
  tasks: WorkspaceTask[];
  projects: GeneratedProject[];
  savedAtMs: number;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let swRegistered = false;

export function ensureServiceWorkerRegistered(): void {
  if (swRegistered || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  swRegistered = true;
  try {
    registerSW({ immediate: true });
  } catch {
    // Ignore registration error in unsupported contexts
  }
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    ensureServiceWorkerRegistered();

    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}

export function saveOfflineSnapshot(snapshot: OfflineDataSnapshot): void {
  try {
    localStorage.setItem(OFFLINE_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // Handle quota gracefully by trimming older project HTML if needed
    try {
      const compact: OfflineDataSnapshot = {
        ...snapshot,
        projects: snapshot.projects.slice(0, 8),
      };
      localStorage.setItem(OFFLINE_SNAPSHOT_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage full
    }
  }
}

export function loadOfflineSnapshot(): OfflineDataSnapshot | null {
  try {
    const raw = localStorage.getItem(OFFLINE_SNAPSHOT_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OfflineDataSnapshot;
  } catch {
    return null;
  }
}

export function getOfflineDownloadedAt(): number | null {
  try {
    const raw = localStorage.getItem(OFFLINE_SYNC_TIME_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export async function downloadSiteForOffline(snapshot: OfflineDataSnapshot): Promise<{
  cachedAssets: number;
  downloadedAtMs: number;
}> {
  ensureServiceWorkerRegistered();
  saveOfflineSnapshot(snapshot);

  const assetUrls = new Set<string>([
    '/',
    '/index.html',
    '/manifest.webmanifest',
    '/icon.svg',
    '/pwa-192x192.png',
    '/pwa-512x512.png',
    '/pwa-maskable-512x512.png',
    '/apple-touch-icon.png',
    '/favicon.ico',
  ]);

  if (typeof document !== 'undefined') {
    document.querySelectorAll('script[src], link[href]').forEach((el) => {
      const url = el.getAttribute('src') || el.getAttribute('href');
      if (url && url.startsWith('/')) {
        assetUrls.add(url);
      }
    });
  }

  let cachedAssets = 0;
  if (typeof caches !== 'undefined') {
    const cache = await caches.open(OFFLINE_BUNDLE_CACHE);
    const urls = Array.from(assetUrls);
    await Promise.all(
      urls.map(async (url) => {
        try {
          const req = new Request(url, { cache: 'reload' });
          const res = await fetch(req);
          if (res.ok) {
            await cache.put(url, res.clone());
            cachedAssets += 1;
          }
        } catch {
          // Skip unavailable dev-only asset
        }
      })
    );
  }

  const downloadedAtMs = Date.now();
  try {
    localStorage.setItem(OFFLINE_SYNC_TIME_KEY, String(downloadedAtMs));
  } catch {
    // Ignore storage limit
  }

  return { cachedAssets, downloadedAtMs };
}
