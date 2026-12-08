import {useState} from 'react'
import {reviewExport,auditTurn} from '../domain/engagement.mjs'

type ReviewRow = {input:string;message:string;audit:ReturnType<typeof auditTurn>}
export default function EngagementReview(){
  const [rows,setRows]=useState<ReviewRow[]>([])
  const [notice,setNotice]=useState('')
  return <details><summary>기존 검수 JSON · 무료 참여 상태 분석</summary>
    <p>개인 검수실에서 내보낸 대화를 이 브라우저에서만 읽습니다. 표시된 판정은 새 알고리즘으로 다시 분석한 결과입니다.</p>
    <input aria-label="검수 JSON 열기" type="file" accept=".json,application/json" onChange={async event=>{
      const file=event.target.files?.[0]
      if(!file)return
      setRows([]); setNotice('')
      try {
        if(file.size>5_000_000)throw Error()
        const report=reviewExport(JSON.parse(await file.text()))
        setRows(report);setNotice(report.length+'턴 분석')
      }catch{setNotice('검수실에서 내보낸 대화 JSON 파일을 확인해 주세요.')}
    }}/><p role="status">{notice}</p>{rows.map((r,i)=><article key={i}><p>{i+1}턴 · {r.input}</p><p>{r.message}</p><p>{r.audit.engagement} · 제안 {r.audit.proposed} · 모델 보고 {r.audit.reportedDS||'기록 없음'} / {r.audit.reportedCT}</p><p>{r.audit.reason}</p><p>{r.audit.findings.join(' · ')||'자동 감지된 불일치 없음'}</p></article>)}
  </details>
}
