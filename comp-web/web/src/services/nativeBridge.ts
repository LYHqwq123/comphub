import { Capacitor, CapacitorHttp, SystemBars, SystemBarsStyle, registerPlugin } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { sanitizeHttpUrl } from '../utils/filters';

interface ProvincialSyncPluginInterface {
  openLoginAndSync(options?: { clearSession?: boolean }): Promise<{
    cancelled: boolean;
    payloadJson?: string;
  }>;
  clearProvincialSession(): Promise<void>;
}

const ProvincialSyncPlugin = registerPlugin<ProvincialSyncPluginInterface>('ProvincialSync');

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export interface HttpTextResult {
  status: number;
  text: string;
}

function normalizeHttpData(data: unknown): string {
  if (typeof data === 'string') return data;
  if (data === null || data === undefined) return '';
  return JSON.stringify(data);
}

export async function nativeGetText(
  url: string,
  options: { timeoutMs?: number; disableRedirects?: boolean; headers?: Record<string, string> } = {},
): Promise<HttpTextResult> {
  const timeoutMs = options.timeoutMs ?? 15_000;
  if (isNativeApp()) {
    const res = await CapacitorHttp.request({
      url,
      method: 'GET',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 CompHub/1.0',
        ...options.headers,
      },
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
      disableRedirects: options.disableRedirects ?? false,
      responseType: 'text',
    });
    return { status: res.status, text: normalizeHttpData(res.data) };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: options.headers,
      cache: 'no-store',
      signal: controller.signal,
      redirect: options.disableRedirects ? 'manual' : 'follow',
    });
    if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
      return { status: 302, text: '' };
    }
    return { status: res.status, text: await res.text() };
  } finally {
    clearTimeout(timer);
  }
}

export async function nativePostJson(
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
  timeoutMs = 60_000,
): Promise<HttpTextResult> {
  if (isNativeApp()) {
    const res = await CapacitorHttp.request({
      url,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      data: body,
      connectTimeout: Math.min(timeoutMs, 20_000),
      readTimeout: timeoutMs,
      responseType: 'text',
    });
    return { status: res.status, text: normalizeHttpData(res.data) };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return { status: res.status, text: await res.text() };
  } finally {
    clearTimeout(timer);
  }
}

export async function nativePutJson(
  url: string,
  body: unknown,
  headers: Record<string, string> = {},
  timeoutMs = 30_000,
): Promise<HttpTextResult> {
  if (isNativeApp()) {
    const res = await CapacitorHttp.request({
      url,
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      data: body,
      connectTimeout: Math.min(timeoutMs, 20_000),
      readTimeout: timeoutMs,
      responseType: 'text',
    });
    return { status: res.status, text: normalizeHttpData(res.data) };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    return { status: res.status, text: await res.text() };
  } finally {
    clearTimeout(timer);
  }
}

export function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToUtf8(base64: string): string {
  const cleaned = base64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export async function openProvincialLoginAndSync(options?: {
  clearSession?: boolean;
}): Promise<{ cancelled: boolean; payloadJson?: string }> {
  if (!isNativeApp()) {
    throw new Error('省赛内嵌登录同步仅支持在 Android 手机端使用');
  }
  return ProvincialSyncPlugin.openLoginAndSync({
    clearSession: Boolean(options?.clearSession),
  });
}

export async function clearProvincialLoginSession(): Promise<void> {
  if (!isNativeApp()) return;
  await ProvincialSyncPlugin.clearProvincialSession();
}

export async function openExternalUrl(rawUrl: string): Promise<void> {
  const safe = sanitizeHttpUrl(rawUrl);
  if (!safe) return;
  if (isNativeApp()) {
    try {
      await Browser.open({ url: safe, toolbarColor: '#23664D' });
      return;
    } catch {
      // Fallback to window.open if Custom Tabs is unavailable
    }
  }
  window.open(safe, '_blank', 'noopener,noreferrer');
}

export async function shareContent(payload: {
  title: string;
  text: string;
  url?: string;
}): Promise<'shared' | 'copied' | 'cancelled'> {
  if (isNativeApp()) {
    try {
      await Share.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
        dialogTitle: payload.title,
      });
      return 'shared';
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('cancel') || msg.includes('dismiss')) return 'cancelled';
    }
  } else if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: payload.title,
        text: payload.text,
        url: payload.url,
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
    }
  }

  const combined = payload.url && !payload.text.includes(payload.url)
    ? `${payload.text}\n${payload.url}`
    : payload.text;
  try {
    await navigator.clipboard.writeText(combined);
    return 'copied';
  } catch {
    return 'cancelled';
  }
}

export async function exportTextFile(
  filename: string,
  content: string,
  mimeType: string,
  shareTitle: string,
): Promise<'exported' | 'cancelled'> {
  if (isNativeApp()) {
    const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '-');
    await Filesystem.writeFile({
      path: safeName,
      data: content,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    const { uri } = await Filesystem.getUri({
      path: safeName,
      directory: Directory.Cache,
    });
    try {
      await Share.share({
        title: shareTitle,
        dialogTitle: shareTitle,
        url: uri,
      });
      return 'exported';
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('cancel') || msg.includes('dismiss')) return 'cancelled';
      throw err;
    }
  }

  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return 'exported';
}

export async function exportPngDataUrl(
  filename: string,
  pngDataUrl: string,
  shareTitle: string,
): Promise<'exported' | 'cancelled'> {
  const base64 = pngDataUrl.replace(/^data:image\/[^;]+;base64,/, '');
  const safeName = filename.replace(/[^a-zA-Z0-9._-]/g, '-');

  if (isNativeApp()) {
    await Filesystem.writeFile({
      path: safeName,
      data: base64,
      directory: Directory.Cache,
    });
    const { uri } = await Filesystem.getUri({
      path: safeName,
      directory: Directory.Cache,
    });
    try {
      await Share.share({
        title: shareTitle,
        dialogTitle: shareTitle,
        url: uri,
      });
      return 'exported';
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('cancel') || msg.includes('dismiss')) return 'cancelled';
      throw err;
    }
  }

  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'image/png' });

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File === 'function') {
    try {
      const file = new File([blob], safeName, { type: 'image/png' });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({ title: shareTitle, files: [file] });
        return 'exported';
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'cancelled';
    }
  }

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = safeName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return 'exported';
}

export async function syncSystemBars(dark: boolean): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await SystemBars.setStyle({
      style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
    });
  } catch {
    // Ignore on older Android WebView / devices without SystemBars support
  }
}

export function registerAndroidBackHandler(
  onBackHandled: () => boolean,
  onConfirmExitPrompt: () => void,
): () => void {
  if (!isNativeApp()) return () => {};
  let lastBackPressMs = 0;
  const handlePromise = CapApp.addListener('backButton', ({ canGoBack }) => {
    if (onBackHandled()) return;
    if (canGoBack && window.history.length > 1) {
      window.history.back();
      return;
    }
    const now = Date.now();
    if (now - lastBackPressMs < 2000) {
      void CapApp.exitApp();
    } else {
      lastBackPressMs = now;
      onConfirmExitPrompt();
    }
  });

  return () => {
    void handlePromise.then((handle) => handle.remove());
  };
}
