import {useEffect,useState,type CSSProperties} from 'react'
import {Portrait,type PortraitMap} from './Portrait'
import './motion.css'
type Point = [number,number]
type ImageFile = string|null
type Theme = {size:Point; background:ImageFile; window:ImageFile; light:ImageFile; foreground:ImageFile; cup:Point; hostFocus:Point; shelfFocus:Point; host:string; lamp?:Point;rainArea?:number[]}
type Host = {body:ImageFile; eyesClosed:ImageFile; smile:ImageFile; arm:ImageFile; armPivot:Point;portrait?:PortraitMap}
async function json<T>(url:URL):Promise<T> {
  const response = await fetch(url)
  if (!response.ok) throw Error('원화 설정을 읽을 수 없습니다.')
  return response.json()
}
async function loadScene() {
  const root = new URL(import.meta.env.BASE_URL,location.href)
  const catalog = await json<{theme:string}>(new URL('cafe.json',root))
  const themeUrl = new URL(catalog.theme,root)
  const theme = await json<Theme>(themeUrl)
  const hostUrl = new URL(theme.host,root)
  const host = await json<Host>(hostUrl)
  return {theme,host,themeUrl,hostUrl}
}
export function Scene({view,still}:{view:string;still:boolean}) {
  const [assets,setAssets] = useState<Awaited<ReturnType<typeof loadScene>>>()
  const [error,setError] = useState(false)
  useEffect(()=>{loadScene().then(setAssets).catch(()=>setError(true))},[])
  if(error) return <small role="status">원화 파일을 열 수 없습니다.</small>
  if(!assets?.theme.background) return null
  const {theme,host,themeUrl,hostUrl} = assets
  const percent = (p:Point)=>p.map(n=>n+'%').join(' ')
  const style = {'--ratio':theme.size[0]/theme.size[1],'--focus':percent(view==='talk'?theme.hostFocus:theme.shelfFocus),'--pivot':percent(host.armPivot)} as CSSProperties
  function layer(file:ImageFile,name:string,root=themeUrl) {
    return file && <img alt="" draggable={false} className={name} src={new URL(file,root).href} onError={()=>setError(true)}/>
  }
  return <div aria-hidden="true" className={'scene '+(still?'still':'')} style={style}><div className={'canvas '+(['talk','shelf','read'].includes(view)?'zoom ':'')+(view==='talk'?'greeting':'')}>
    {layer(theme.background,'background')}
    {theme.background && host.portrait && <Portrait src={new URL(theme.background,themeUrl).href} map={host.portrait} greeting={view==='talk'} still={still}/>}
    {theme.lamp && <i className="halo" style={{left:theme.lamp[0]+'%',top:theme.lamp[1]+'%'}}/>}
    {theme.rainArea && <i className="rain" style={{left:theme.rainArea[0]+'%',top:theme.rainArea[1]+'%',width:theme.rainArea[2]+'%',height:theme.rainArea[3]+'%'}}/>}{layer(theme.window,'window')}{layer(theme.light,'light')}
    <div className="person">{layer(host.body,'body',hostUrl)}{layer(host.eyesClosed,'blink',hostUrl)}{layer(host.smile,'smile',hostUrl)}{layer(host.arm,'arm',hostUrl)}</div>
    {layer(theme.foreground,'foreground')}<div className="steam" style={{left:theme.cup[0]+'%',top:theme.cup[1]+'%'}}><i/><i/></div>
  </div></div>
}
