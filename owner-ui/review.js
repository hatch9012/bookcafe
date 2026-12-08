import { initial, respond, reviewExport } from '/mock.js'
const mockModel = '무료 Mock'
let mockContext = initial()
const byId = (id) => document.getElementById(id)
const text = (id, value) => {
  byId(id).textContent = value
}
function element(tag, value = '', className = '') {
  const el = document.createElement(tag)
  el.textContent = value
  el.className = className
  return el
}
const storage = 'bookcafe.owner.records.v1'
const usd = (n) => '$' + Number(n).toFixed(6)
let state,
  model = 'gpt-6-luna',
  character = 'CHAR-001',
  session = crypto.randomUUID(),
  turns = [],
  quote = null,
  busy = false,
  archived = false
function message(value) {
  text('notice', value)
}
function records() {
  return JSON.parse(localStorage.getItem(storage) || '[]')
}
async function api(path, body) {
  const res = await fetch(
    path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : { cache: 'no-store' },
  )
  const value = await res.json()
  if (!res.ok) throw Error(value.error || '연결 오류')
  return value
}
function invalidate() {
  quote = null
  text('quoteText', '')
}
function controls() {
  const blocked = busy || !byId('switch').hidden
  const free = model === mockModel
  const allowed = free ||
    state?.enabled &&
    state.allowed.includes(model) &&
    state.usedCalls < state.totalCalls &&
    state.availableUsd > 0
  byId('submit').disabled =
    blocked || archived || !allowed || !byId('input').value.trim()
  byId('submit').textContent = free ? '무료 메시지 보내기' : state && !state.enabled ? '실제 전송은 예산 승인 후 열립니다' : quote
    ? '견적 확인 · 실제 메시지 전송'
    : '보내기 전 견적 확인'
  byId('input').disabled = blocked || archived
  for (const id of ['model', 'character', 'new', 'load', 'save', 'export'])
    byId(id).disabled = blocked
  if (state) {
    text(
      'status',
      archived
        ? '저장된 검수 기록 · 읽기 모드'
        : free ? '무료 Mock 대화 · 기기 내 응답 및 자동 기록' : !state.enabled
          ? '실제 LLM 검수 · 예산 승인 대기'
          : allowed
            ? '실제 LLM 검수 · 직접 전송 가능'
            : '선택 모델 승인 또는 잔여 예산이 필요합니다.',
    )
    text(
      'meter',
      (free ? '무료 Mock · 실제 API 0회' : state.versions.prompt) +
        ' · ' +
        state.versions.algorithm +
        ' · ' +
        state.usedCalls +
        '/' +
        state.totalCalls +
        '회 · 단계 사용/예약 ' +
        usd(state.usedUsd) +
        ' · 승인 잔액 ' +
        usd(state.availableUsd),
    )
  }
}
function summary() {
  if (!turns.length) return '대화가 쌓이면 턴 수, 질문이 포함된 답변, 검수 표시와 응답 시간을 볼 수 있어요.'
  const questions = turns.filter(t => /[?？]/.test(t.message)).length
  const flagged = turns.filter(t => t.flag).length
  const elapsed = Math.round(turns.reduce((total,t) => total + t.elapsed, 0) / turns.length)
  return [turns.length + '턴', '물음표 포함 응답 ' + questions + '개', '문제 표시 ' + flagged + '개', '평균 응답 ' + elapsed + 'ms'].join(' · ')
}
function report() {
  return [summary(), ...turns.map((t, i) => [
    (i + 1) + '턴 · ' + t.model + ' · ' + t.versions.prompt,
    '사용자: ' + t.input, 'AI: ' + t.message,
    [t.type, t.strategy_id, ...t.skill_ids].join(' · '),
    '입력 ' + t.usage.input + ' / 출력 ' + t.usage.output + ' / 캐시 ' + t.usage.cached + '토큰 · ' + t.elapsed + 'ms',
    t.flag ? '문제 응답으로 표시' : '', t.note ? '검수 의견: ' + t.note : ''
  ].filter(Boolean).join('\n'))].join('\n\n')
}
function updateSummary() {
  text('summary', summary())
  byId('copy').disabled = !turns.length
  byId('report').hidden = true
}
byId('copy').onclick = async () => {
  const value = report()
  try {
    await navigator.clipboard.writeText(value)
    message('원문과 분석을 복사했습니다.')
  } catch {
    const field = byId('report')
    field.value = value
    field.hidden = false
    field.focus()
    field.select()
    message('선택된 기록을 길게 눌러 복사하세요.')
  }
}
function draw() {
  updateSummary()
  const chat = byId('chat')
  chat.replaceChildren()
  for (const turn of turns) {
    const section = element('section', '', 'turn')
    section.append(element('p', turn.input, 'own'), element('p', turn.message))
    const info = element('details')
    info.append(
      element('summary', '응답 정보 · ' + turn.model),
      element(
        'p',
        turn.character +
          ' · ' +
          turn.versions.prompt +
          ' · ' +
          turn.elapsed +
          'ms · 입력 ' +
          turn.usage.input +
          ' / 출력 ' +
          turn.usage.output +
          ' / 캐시 ' +
          turn.usage.cached +
          '토큰 · ' +
          (turn.usage.unresolved
            ? '정산 대기, 예약 상한 ' + usd(turn.usage.hold / 1e6)
            : '사용량 기반 비용 ' + usd(turn.usage.usd)),
        'metrics',
      ),
      element(
        'p',
        [turn.type, ...turn.policies, turn.strategy_id, ...turn.skill_ids].join(
          ' · ',
        ),
      ),
      element(
        'p',
        '서버 지침 ' +
          turn.strategy.id +
          ' · ' +
          turn.strategy.skills.join(', '),
      ),
    )
    if(turn.audit) {
      info.append(element('p', turn.audit.version + ' · ' + turn.audit.engagement + ' · ' + turn.audit.reason),
        element('p','모델 원분류 ' + turn.audit.reportedCT + ' · ' + (turn.audit.findings.join(' · ') || '자동 감지된 불일치 없음')))
    }
    const feedback = element('details')
    feedback.open = !!turn.flag
    const flag = element('input')
    flag.type = 'checkbox'
    flag.checked = !!turn.flag
    flag.onchange = () => { turn.flag = flag.checked; saveRecord(); updateSummary() }
    const label = element('label', '문제 응답 표시')
    label.prepend(flag)
    const note = element('textarea')
    note.value = turn.note || ''
    note.setAttribute('aria-label', '검수 의견')
    note.oninput = () => { turn.note = note.value; saveRecord(); updateSummary() }
    feedback.append(element('summary', '검수 의견'), label, note)
    section.append(info, feedback)
    chat.append(section)
  }
  if (!turns.length)
    chat.append(
      element(
        'p',
        '어서 오세요. 일상 이야기를 나누거나 주인의 생각을 물어보세요.',
      ),
    )
}
function reset() {
  mockContext = initial()
  session = crypto.randomUUID()
  turns = []
  archived = false
  invalidate()
  byId('input').value = ''
  byId('history').replaceChildren()
  draw()
  controls()
}
function discard() {
  return (
    !turns.length ||
    window.confirm(
      '현재 화면의 대화를 닫을까요? 필요한 기록은 먼저 저장하세요.',
    )
  )
}
byId('new').onclick = () => {
  if (discard()) reset()
}
byId('input').oninput = () => {
  invalidate()
  controls()
}
byId('model').onchange = () => {
  invalidate()
  if (turns.length) {
    byId('carry').disabled = archived || model === mockModel || byId('model').value === mockModel
    byId('switch').hidden = false
  } else model = byId('model').value
  controls()
}
for (const id of ['carry', 'fresh', 'cancel'])
  byId(id).onclick = () => {
    if (id === 'fresh' && !discard()) return
    if (id === 'cancel') byId('model').value = model
    else model = byId('model').value
    byId('switch').hidden = true
    if (id === 'fresh') reset()
    controls()
  }
byId('character').onchange = () => {
  if (!discard()) {
    byId('character').value = character
    return
  }
  character = byId('character').value
  reset()
}
byId('compose').onsubmit = async (event) => {
  event.preventDefault()
  if (byId('submit').disabled || busy) return
  const input = byId('input').value.trim()
  busy = true
  controls()
  message('')
  try {
    if (model === mockModel) {
      const start = performance.now()
      const result = respond(input, mockContext, character)
      mockContext = result.state
      turns.push({
        model, character, input, message: result.message, type: result.type,
        strategy: result.strategy, strategy_id: result.strategy.id, skill_ids: result.strategy.skills,
        policies: [result.policy], versions: result.versions,
        elapsed: Math.round(performance.now() - start),
        usage: {input: 0, output: 0, cached: 0, usd: 0},
        at: new Date().toISOString(), flag: false, note: ''
      })
      saveRecord()
      byId('input').value = ''
      draw()
    } else if (!quote) {
      quote = await api('/quote', {
        model,
        character,
        session,
        input,
        requestId: crypto.randomUUID(),
        previousTurns: turns.length,
      })
      text(
        'quoteText',
        '이번 1회 예약 상한 ' +
          usd(quote.maxUsd) +
          ' · 승인 잔액 ' +
          usd(quote.remainingUsd),
      )
    } else {
      message('메시지를 전송했습니다. 주인의 답변을 기다리는 중입니다…')
      byId('notice').scrollIntoView({block:'nearest'})
      const value = await api('/send', { quote: quote.quote })
      turns.push({
        ...value.result,
        input,
        character,
        at: new Date().toISOString(),
        flag: false,
        note: '',
      })
      saveRecord()
      message('답변이 도착했습니다.')
      state = value.status
      byId('input').value = ''
      invalidate()
      draw()
      byId('chat').lastElementChild?.scrollIntoView({block:'start'})
    }
  } catch (error) {
    invalidate()
    message(error.message)
    byId('notice').scrollIntoView({block:'center'})
    try {
      state = await api('/state')
    } catch {}
  } finally {
    busy = false
    controls()
  }
}
function snapshot() {
  return { session, character, model, at: new Date().toISOString(), turns }
}
function saveRecord(notify = false) {
  try {
    const list = records().filter((r) => r.session !== session)
    localStorage.setItem(storage, JSON.stringify([snapshot(), ...list]))
    if (notify) message('대화 원문과 의견을 이 기기에 저장했습니다.')
  } catch {
    message('저장 공간을 확인하거나 JSON으로 내보내세요.')
  }
}
byId('save').onclick = () => saveRecord(true)
byId('load').onclick = () => {
  try {
    const list = records(),
      history = byId('history')
    history.replaceChildren()
    if (!list.length) message('저장된 기록이 없습니다.')
    list.forEach((r) => {
      const button = element(
        'button',
        r.at.slice(0, 16) + ' · ' + r.turns.length + '턴',
      )
      button.onclick = () => {
        if (!discard()) return
        session = r.session
        turns = r.turns
        character = r.character
        model = r.model
        archived = true
        invalidate()
        byId('character').value = character
        byId('model').value = model
        byId('input').value = ''
        history.replaceChildren()
        draw()
        controls()
      }
      history.append(button)
    })
  } catch {
    message('이 기기의 기록을 열 수 없습니다.')
  }
}
byId('export').onclick = () => {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(snapshot(), null, 2)], {
      type: 'application/json',
    }),
  )
  const a = element('a')
  a.href = url
  a.download = 'bookcafe-review-' + session + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}
try {
  state = await api('/state')
  if (!state.enabled) model = mockModel
  for (const id of [mockModel, ...state.models]) {
    const opt = element(
      'option',
      id + (id === mockModel || state.allowed.includes(id) ? '' : ' · 별도 승인'),
    )
    opt.value = id
    byId('model').append(opt)
  }
  byId('model').value = model
  draw()
  controls()
} catch (error) {
  message(error.message)
}

byId('auditFile').onchange = async event => {
  const view = byId('auditResult')
  view.replaceChildren()
  try {
    const file = event.target.files[0]
    if (!file) return
    if (file.size > 5_000_000) throw Error()
    const rows = reviewExport(JSON.parse(await file.text()))
    view.append(element('p', rows.length+'턴 · ENG@1 재분석'))
    for (const {input,message,audit} of rows) {
      const row = element('article','','turn')
      row.append(element('p', input,'own'), element('p',message),
        element('p', audit.proposed+' 제안 / '+(audit.reportedDS||'기록 없음')+' 보고 · '+audit.reportedCT),
        element('p',audit.reason), element('p',audit.findings.join(' · ')||'자동 감지된 불일치 없음'))
      view.append(row)
    }
  } catch { view.textContent='검수실에서 내보낸 대화 JSON 파일을 확인해 주세요.' }
}
