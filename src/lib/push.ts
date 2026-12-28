function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) {
    output[i] = raw.charCodeAt(i);
  }
  return output;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  const iosStandalone = Boolean(
    (navigator as Navigator & { standalone?: boolean }).standalone
  );
  const displayStandalone = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  return iosStandalone || displayStandalone;
}

export function isIosDevice(): boolean {
  if (typeof window === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isIosNeedsInstall(): boolean {
  return isIosDevice() && !isStandalonePwa();
}

export async function subscribeToPush(): Promise<PushSubscriptionJSON> {
  if (!isPushSupported()) {
    throw new Error(
      "Push notifications aren't supported in this browser. Install Sutra as a PWA or use Calendar below."
    );
  }

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (!publicKey) {
    throw new Error(
      "Web Push is not configured yet (missing NEXT_PUBLIC_VAPID_PUBLIC_KEY). Use Calendar below meanwhile."
    );
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(
      "Notification permission was denied. Allow notifications in browser settings or use Calendar below."
    );
  }

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  return subscription.toJSON();
}

export async function schedulePushReminder(params: {
  title: string;
  body?: string;
  noteId?: string;
  fireAtMs: number;
  previousMessageId?: string;
}): Promise<{ messageId: string }> {
  const subscription = await subscribeToPush();

  const res = await fetch("/api/reminders/schedule", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      subscription,
      title: params.title,
      body: params.body,
      noteId: params.noteId,
      fireAtMs: params.fireAtMs,
      previousMessageId: params.previousMessageId,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    messageId?: string;
    error?: string;
  };
  if (!res.ok || !data.messageId) {
    throw new Error(data.error || "Failed to schedule push notification.");
  }

  return { messageId: data.messageId };
}

export async function cancelPushReminder(messageId?: string): Promise<void> {
  if (!messageId) return;
  try {
    await fetch("/api/reminders/schedule", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId }),
    });
  } catch {
    // Best-effort cancellation
  }
}
