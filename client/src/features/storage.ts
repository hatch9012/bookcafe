export function readLocal(key:string) {
  try { return localStorage.getItem('bookcafe.'+key) ?? '' } catch { return '' }
}
export function writeLocal(key:string,value:string) {
  try { localStorage.setItem('bookcafe.'+key,value); return true } catch { return false }
}
