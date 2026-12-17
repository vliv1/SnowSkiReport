import {useEffect, useState} from 'react'
import type {PowderRules} from './storms'

async function sync(subscription:PushSubscription, rules:PowderRules, method:'POST'|'DELETE') {
  const response = await fetch('/api/push', {
    method, headers:{'Content-Type':'application/json'},
    body:JSON.stringify({subscription,rules,zone:Intl.DateTimeFormat().resolvedOptions().timeZone}),
    signal:AbortSignal.timeout(18000),
  })
  if (!response.ok) throw Error('Sync failed')
}

export function usePowderPush(rules:PowderRules, demo:boolean) {
  const supported = !demo && window.isSecureContext && 'Notification' in window &&
    'serviceWorker' in navigator && 'PushManager' in window
  const [subscription, setSubscription] = useState<PushSubscription|null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [retry, setRetry] = useState(0)
  const settings = JSON.stringify(rules)

  useEffect(() => {
    if (!supported || Notification.permission !== 'granted') return
    navigator.serviceWorker.getRegistration('/').then(r=>r?.pushManager.getSubscription())
      .then(sub=>{if (sub) setSubscription(sub)})
      .catch(()=>setMessage('Could not check this device’s notification settings.'))
  }, [supported])

  useEffect(() => {
    if (!subscription) return
    let active = true
    const timer = setTimeout(async () => {
      setBusy(true)
      try {
        await sync(subscription,JSON.parse(settings),'POST')
        if (active) setMessage('')
      } catch {
        if (active) setMessage('Push settings did not sync. Previous rules may still apply.')
      } finally {
        if (active) setBusy(false)
      }
    }, 400)
    return () => {active=false; clearTimeout(timer)}
  }, [subscription, settings, retry])

  async function toggle() {
    setBusy(true)
    setMessage('')
    try {
      if (subscription) {
        await sync(subscription,{},'DELETE')
        await subscription.unsubscribe()
        setSubscription(null)
        return
      }
      const permission = await Notification.requestPermission()
      if (permission !== 'granted') {
        setMessage('Notifications are off. Allow them in your browser settings to enable push.')
        return
      }
      const response = await fetch('/api/push',{signal:AbortSignal.timeout(18000)})
      if (!response.ok) throw Error('Push not configured')
      const {key} = await response.json()
      await navigator.serviceWorker.register('/powder-sw.js')
      const registration = await navigator.serviceWorker.ready
      const sub = await registration.pushManager.getSubscription() ??
        await registration.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:key})
      setSubscription(sub)
    } catch {
      setMessage(subscription ? 'Could not disable push. Retry or block notifications in your browser.' :
        'Push unavailable on this device. Pulse alerts still work while the app is open.')
    } finally {
      setBusy(false)
    }
  }
  return {supported,enabled:!!subscription,busy,message,toggle,retry:()=>setRetry(n=>n+1)}
}
