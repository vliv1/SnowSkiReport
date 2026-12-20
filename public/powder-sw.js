// Notification delivery only. Never intercept requests or cache private data.
self.addEventListener('push', event => {
  const message = event.data?.json()
  event.waitUntil(self.registration.showNotification(message?.title || 'Carvebound powder alert', {
    body: message?.body || 'Check Mountain Pulse for recent snowfall.',
    data: {resort: message?.resort || ''},
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = new URL('/', self.location.origin)
  url.searchParams.set('pulse', event.notification.data?.resort || '')
  event.waitUntil(self.clients.openWindow(url.href))
})
