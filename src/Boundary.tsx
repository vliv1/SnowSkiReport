import {Component, type ReactNode} from 'react'

const reloadKey='carvebound.chunkReload'

// A failed dynamic import almost always means the app was redeployed while this tab was
// open, so the lazy chunk filenames it remembers no longer exist on the server. Detect
// that case so we can quietly reload into the current build instead of white-screening.
function isChunkError(e:unknown){
  const m=(e instanceof Error?e.message:String(e))||''
  return /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk|error loading dynamically imported/i.test(m)
}

type Props={children:ReactNode}
type State={error:Error|null}

export class Boundary extends Component<Props,State>{
  state:State={error:null}
  static getDerivedStateFromError(error:Error){return {error}}
  componentDidCatch(error:Error){
    // On a stale-chunk failure, reload once to pull the fresh build. The sessionStorage
    // guard means a genuinely broken chunk shows the fallback below instead of looping.
    if(isChunkError(error)){
      try{
        if(!sessionStorage.getItem(reloadKey)){
          sessionStorage.setItem(reloadKey,'1')
          location.reload()
        }
      }catch{location.reload()}
    }
  }
  render(){
    const {error}=this.state
    if(!error) return this.props.children
    const chunk=isChunkError(error)
    return <div className="boundary" role="alert">
      <strong>{chunk?'A new version is ready':'Something went wrong'}</strong>
      <p>{chunk
        ?'Carvebound was updated while this page was open. Reload to pick up the latest version.'
        :'This part of the app ran into an unexpected error. Reloading usually clears it.'}</p>
      <button className="primary" onClick={()=>{
        try{sessionStorage.removeItem(reloadKey)}catch{/* ignore */}
        location.reload()
      }}>Reload Carvebound</button>
    </div>
  }
}
