export type PermState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export interface PermissionSnapshot {
  microphone: PermState;
  camera: PermState;
  notifications: PermState;
  geolocation: PermState;
}

async function queryNavigatorPerm(name: string): Promise<PermState> {
  if (typeof navigator === 'undefined' || !navigator.permissions?.query) {
    return 'prompt';
  }
  try {
    const status = await navigator.permissions.query({
      name: name as PermissionName,
    });
    return status.state as PermState;
  } catch {
    return 'prompt';
  }
}

export async function queryAllPermissions(): Promise<PermissionSnapshot> {
  const hasMedia =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getUserMedia === 'function';
  const [microphone, camera, geolocation] = await Promise.all([
    hasMedia ? queryNavigatorPerm('microphone') : Promise.resolve<PermState>('unsupported'),
    hasMedia ? queryNavigatorPerm('camera') : Promise.resolve<PermState>('unsupported'),
    typeof navigator !== 'undefined' && 'geolocation' in navigator
      ? queryNavigatorPerm('geolocation')
      : Promise.resolve<PermState>('unsupported'),
  ]);

  let notifications: PermState = 'unsupported';
  if (typeof window !== 'undefined' && 'Notification' in window) {
    notifications =
      Notification.permission === 'default'
        ? 'prompt'
        : (Notification.permission as PermState);
  }

  return { microphone, camera, notifications, geolocation };
}

export async function requestMediaPermissionsSilently(): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) return;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: true });
    stream.getTracks().forEach((t) => t.stop());
    return;
  } catch {
    // Try individually in case only mic or only camera exists
  }
  try {
    const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    audioStream.getTracks().forEach((t) => t.stop());
  } catch {
    // Ignore
  }
  try {
    const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
    videoStream.getTracks().forEach((t) => t.stop());
  } catch {
    // Ignore
  }
}

export async function requestAllSitePermissions(): Promise<PermissionSnapshot> {
  await requestMediaPermissionsSilently();

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch {
      // Ignore
    }
  }

  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    await new Promise<void>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        () => resolve(),
        () => resolve(),
        { timeout: 4000, maximumAge: 60000 }
      );
    });
  }

  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    try {
      await navigator.storage.persist();
    } catch {
      // Ignore
    }
  }

  return queryAllPermissions();
}
