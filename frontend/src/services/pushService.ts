// frontend/src/services/pushService.ts
import { API_BASE } from '../config/env';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 8000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function getReadyServiceWorker(timeoutMs = 5000): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (!window.isSecureContext) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (!existing) return null;
    const readyPromise = navigator.serviceWorker.ready;
    const timeoutPromise = new Promise<null>(resolve =>
      setTimeout(() => resolve(null), timeoutMs)
    );
    return await Promise.race([readyPromise, timeoutPromise]);
  } catch {
    return null;
  }
}

export const pushService = {
  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      window.isSecureContext &&
      'serviceWorker' in navigator &&
      'PushManager' in window &&
      'Notification' in window
    );
  },

  getPermission(): NotificationPermission | null {
    if (typeof window === 'undefined' || !('Notification' in window)) return null;
    return Notification.permission;
  },

  async getVapidPublicKey(): Promise<string | null> {
    try {
      const res = await fetchWithTimeout(`${API_BASE}/push/vapid-public-key`);
      if (!res.ok) return null;
      const data = await res.json();
      if (data?.success && typeof data.publicKey === 'string' && data.publicKey.trim()) {
        return data.publicKey.trim();
      }
      return null;
    } catch {
      return null;
    }
  },

  async askPermission(): Promise<NotificationPermission> {
    if (!('Notification' in window)) return 'denied';
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    return await Notification.requestPermission();
  },

  async isSubscribed(): Promise<boolean> {
    if (!this.isSupported()) return false;
    try {
      const reg = await getReadyServiceWorker();
      if (!reg) return false;
      const sub = await reg.pushManager.getSubscription();
      return !!sub;
    } catch {
      return false;
    }
  },

  /**
   * Subscribe Web Push — allows both guests and logged-in users without hanging UI
   */
  async subscribe(): Promise<boolean> {
    if (!this.isSupported()) {
      return false;
    }

    try {
      const perm = await this.askPermission();
      if (perm !== 'granted') {
        return false;
      }

      const registration = await getReadyServiceWorker();
      if (!registration) {
        return false;
      }

      let subscription = await registration.pushManager.getSubscription();

      if (!subscription) {
        const vapidPublicKey = await this.getVapidPublicKey();
        if (!vapidPublicKey) {
          console.warn('⚠️ Không lấy được VAPID public key');
          return false;
        }

        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const token = localStorage.getItem('access_token');
      const res = await fetchWithTimeout(`${API_BASE}/push/subscribe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ subscription: subscription.toJSON() }),
      });

      if (!res.ok) {
        return false;
      }

      const data = await res.json();
      return Boolean(data?.success);
    } catch (err) {
      console.warn('⚠️ Lỗi đăng ký push:', err);
      return false;
    }
  },

  async unsubscribe(): Promise<boolean> {
    try {
      const registration = await getReadyServiceWorker();
      if (!registration) return true;
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) return true;

      const endpoint = subscription.endpoint;
      await subscription.unsubscribe();

      const token = localStorage.getItem('access_token');
      await fetchWithTimeout(`${API_BASE}/push/unsubscribe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ endpoint }),
      });

      return true;
    } catch (err) {
      console.warn('⚠️ Lỗi hủy push:', err);
      return false;
    }
  },

  async testPush(endpoint?: string): Promise<{ success: boolean; sent?: number; message?: string }> {
    try {
      const token = localStorage.getItem('access_token');
      const res = await fetchWithTimeout(`${API_BASE}/push/test`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ endpoint }),
      });
      if (!res.ok) {
        return { success: false, message: `HTTP ${res.status}` };
      }
      return await res.json();
    } catch (err: any) {
      return { success: false, message: err?.message || 'Lỗi kết nối' };
    }
  },
};
