export interface FullscreenToggleResult {
  active: boolean;
  supported: boolean;
  blocked: boolean;
}

type FullscreenDoc = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenEl = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDoc;
  const el = document.documentElement as FullscreenEl | null;
  if (typeof doc.fullscreenEnabled === 'boolean') return doc.fullscreenEnabled;
  if (typeof doc.webkitFullscreenEnabled === 'boolean') return doc.webkitFullscreenEnabled;
  return Boolean(el && (typeof el.requestFullscreen === 'function' || typeof el.webkitRequestFullscreen === 'function'));
}

export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDoc;
  return Boolean(doc.fullscreenElement ?? doc.webkitFullscreenElement);
}

export async function exitFullscreenIfActive(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as FullscreenDoc;
  if (!isFullscreenActive()) return;
  try {
    if (typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
    } else if (typeof doc.webkitExitFullscreen === 'function') {
      await doc.webkitExitFullscreen();
    }
  } catch {
    // Ignore exit rejection
  }
}

export async function toggleFullscreen(): Promise<FullscreenToggleResult> {
  if (typeof document === 'undefined') {
    return { active: false, supported: false, blocked: false };
  }
  const supported = isFullscreenSupported();
  const doc = document as FullscreenDoc;
  const el = document.documentElement as FullscreenEl;

  if (isFullscreenActive()) {
    await exitFullscreenIfActive();
    window.dispatchEvent(new Event('resize'));
    return { active: isFullscreenActive(), supported, blocked: false };
  }

  if (!supported || !el) {
    return { active: false, supported: false, blocked: true };
  }

  try {
    if (typeof el.requestFullscreen === 'function') {
      await el.requestFullscreen({ navigationUI: 'hide' }).catch(() => el.requestFullscreen());
    } else if (typeof el.webkitRequestFullscreen === 'function') {
      await el.webkitRequestFullscreen();
    } else {
      return { active: false, supported: false, blocked: true };
    }
    window.dispatchEvent(new Event('resize'));
    return { active: isFullscreenActive(), supported: true, blocked: !isFullscreenActive() };
  } catch {
    return { active: false, supported, blocked: true };
  }
}

export function subscribeFullscreenChange(cb: (active: boolean) => void): () => void {
  if (typeof document === 'undefined') return () => {};
  const handler = () => {
    cb(isFullscreenActive());
    window.dispatchEvent(new Event('resize'));
  };
  document.addEventListener('fullscreenchange', handler);
  document.addEventListener('webkitfullscreenchange', handler);
  return () => {
    document.removeEventListener('fullscreenchange', handler);
    document.removeEventListener('webkitfullscreenchange', handler);
  };
}
