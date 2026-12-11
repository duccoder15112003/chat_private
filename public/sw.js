// SPDX-License-Identifier: MIT
/* global self, clients */

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) {
    return;
  }

  let payload;
  try {
    payload = event.data.json();
  } catch {
    payload = {
      title: "Tin nhắn mới",
      body: event.data.text(),
      url: "/chat",
      tag: "chat-private",
    };
  }

  const title =
    typeof payload.title === "string" && payload.title.trim().length > 0
      ? payload.title
      : "Chat Private";
  const body =
    typeof payload.body === "string" && payload.body.trim().length > 0
      ? payload.body
      : "Bạn có thông báo mới";
  const tag =
    typeof payload.tag === "string" && payload.tag.trim().length > 0
      ? payload.tag
      : "chat-private";
  const targetUrl =
    typeof payload.url === "string" && payload.url.startsWith("/")
      ? payload.url
      : payload.threadId
        ? `/chat/${payload.threadId}`
        : "/chat";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      renotify: payload.kind === "call",
      requireInteraction: payload.kind === "call",
      data: {
        url: targetUrl,
        threadId: payload.threadId || null,
        kind: payload.kind || "message",
      },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const rawUrl =
    event.notification &&
    event.notification.data &&
    typeof event.notification.data.url === "string"
      ? event.notification.data.url
      : "/chat";
  const safePath = rawUrl.startsWith("/") && !rawUrl.startsWith("//") ? rawUrl : "/chat";
  const targetUrl = new URL(safePath, self.location.origin).href;

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin) && "focus" in client) {
            if ("navigate" in client && client.url !== targetUrl) {
              return client.navigate(targetUrl).then((navigated) => {
                return (navigated || client).focus();
              });
            }
            return client.focus();
          }
        }
        if (clients.openWindow) {
          return clients.openWindow(targetUrl);
        }
        return undefined;
      }),
  );
});
