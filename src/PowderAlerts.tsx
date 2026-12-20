import {BellRing, Bookmark} from 'lucide-react'
import type {Rule} from './journal'
import type {usePowderPush} from './usePowderPush'
import {thresholds, type PowderRules} from './storms'

interface Props {
  inAppOnly:boolean
  name:string
  saved:boolean
  save:()=>void
  rule:Rule
  change:(patch:Partial<Rule>)=>void
  rules:PowderRules
  push:ReturnType<typeof usePowderPush>
}

export function PowderAlerts({inAppOnly,name,saved,save,rule,change,rules,push}:Props) {
  const count = Object.keys(rules).length
  return <article className="powder-alerts">
    <div className="tag flex items-center gap-2"><BellRing size={17}/>Powder alerts</div>
    <h3>{name}</h3>
    {!saved ? <>
      <p>Save this resort to get alerts for fresh snow and incoming storms.</p>
      <button className="location my-4" onClick={save}><Bookmark/>Add to My Mountains</button>
    </> : <>
      <p>Alert me when snowfall reaches</p>
      <div className="powder-settings">
        {(['past','upcoming'] as const).map(field=>
          <label key={field}>{field==='past'?'Past 24h · Modeled':'Next 24h · Forecast'}
            <select value={rule[field]??0} onChange={e=>change({[field]:Number(e.target.value)})}>
              {thresholds.map(n=><option key={n} value={n}>{n?n+'″ or more':'Off'}</option>)}
            </select>
          </label>)}
      </div>
      <label className="flex gap-2 items-center">
        <input type="checkbox" checked={rule.quiet} onChange={e=>change({quiet:e.target.checked})}/>
        Quiet hours · 10 PM–7 AM
      </label>
      <small>Pulse checks while open. A new alert requires a drop below the threshold first.</small>
    </>}
    {inAppOnly ? <div className="push-settings">
      <p>In-app alerts only</p><small>Keep Carvebound open for this mountain. Background notifications cover the original featured resorts.</small>
    </div> : <div className="push-settings">
      <p>{count ? count+' mountain'+(count===1?'':'s')+' with alerts' : 'No powder alerts set'}</p>
      {push.supported ? <>
        <button className="location" disabled={push.busy || (!count && !push.enabled)} onClick={push.toggle}>
          {push.busy?'Updating…':push.enabled?'Turn off browser push':'Enable browser push'}
        </button>
        <small>Optional background alerts use your device subscription, enabled powder rules and time zone. Delivery depends on hourly server checks.</small>
        {push.message && <p role="status">{push.message}
          {push.enabled && <button className="underline ml-2" onClick={push.retry}>Retry sync</button>}</p>}
      </> : <small>Browser push is unavailable here. Use Pulse while the app is open.</small>}
    </div>}
  </article>
}
