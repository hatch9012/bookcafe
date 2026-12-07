import { DatabaseSync } from 'node:sqlite'
// 예산은 USD 백만분의 일 단위로 올림한다. 합성 응답 아카이브는 저장소 외부의 검수자 전용 파일이다.
export function ledger(path, globalLimit, userLimit) {
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS calls(id TEXT PRIMARY KEY,actor TEXT,model TEXT,purpose TEXT,amount INTEGER,status TEXT,usage TEXT,elapsed INTEGER,stage TEXT);
 CREATE TABLE IF NOT EXISTS archive(actor TEXT, fingerprint TEXT, receipt TEXT, raw TEXT, PRIMARY KEY(actor,fingerprint));`)
  if (
    !db
      .prepare('PRAGMA table_info(calls)')
      .all()
      .some((r) => r.name === 'stage')
  )
    db.exec("ALTER TABLE calls ADD COLUMN stage TEXT DEFAULT 'legacy'")
  if (
    !db
      .prepare('PRAGMA table_info(calls)')
      .all()
      .some((r) => r.name === 'created')
  ) {
    // 이전 기록은 시각을 알 수 없어 마이그레이션 시점의 사용량으로 보수적으로 잡는다.
    db.exec('BEGIN IMMEDIATE')
    try {
      db.exec('ALTER TABLE calls ADD COLUMN created INTEGER NOT NULL DEFAULT 0')
      db.prepare('UPDATE calls SET created=? WHERE created=0').run(Date.now())
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  const month = db.prepare(
    'SELECT COALESCE(SUM(amount),0) AS n FROM calls WHERE created>=?',
  )
  const recent = db.prepare(
    'SELECT COUNT(*) AS n FROM calls WHERE model=? AND created>?',
  )
  const sum = db.prepare('SELECT COALESCE(SUM(amount),0) AS n FROM calls')
  const own = db.prepare(
    'SELECT COALESCE(SUM(amount),0) AS n FROM calls WHERE actor=?',
  )
  const staged = db.prepare(
    'SELECT COALESCE(SUM(amount),0) AS n,COUNT(*) AS count FROM calls WHERE stage=?',
  )
  function limits(actor, stage = 'local', stageLimit = globalLimit) {
    const now = new Date()
    const spent = sum.get().n
    const monthly = month.get(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    ).n
    return {
      spent,
      monthly,
      stageCalls: staged.get(stage).count,
      stageSpent: staged.get(stage).n,
      monthlyRemaining: Math.max(0, 1e6 - monthly),
      remaining: Math.min(
        1e6 - monthly,
        Math.min(globalLimit, 5e6) - spent,
        userLimit - own.get(actor).n,
        stageLimit - staged.get(stage).n,
      ),
      globalLimit,
      userLimit,
    }
  }
  return {
    limits,
    close: () => db.close(),
    read: (actor, fp) => {
      const row = db
        .prepare('SELECT receipt FROM archive WHERE actor=? AND fingerprint=?')
        .get(actor, fp)
      return row ? JSON.parse(row.receipt) : null
    },
    reserve(
      id,
      actor,
      model,
      purpose,
      amount,
      turnLimit,
      stage = 'local',
      stageLimit = globalLimit,
      totalCalls = turnLimit,
    ) {
      db.exec('BEGIN IMMEDIATE')
      try {
        if (db.prepare("SELECT 1 FROM calls WHERE status='unknown'").get())
          throw Error('미확인 비용 정산이 필요합니다.')
        if (db.prepare('SELECT 1 FROM calls WHERE id=?').get(id))
          throw Error('이미 처리한 요청입니다.')
        if (db.prepare("SELECT 1 FROM calls WHERE status='pending'").get())
          throw Error('진행 중인 요청이 있습니다.')
        if (recent.get(model, Date.now() - 60_000).n >= 3)
          throw Error('모델별 분당 3회 한도입니다.')
        if (
          !Number.isSafeInteger(turnLimit) ||
          turnLimit < 1 ||
          db
            .prepare('SELECT COUNT(*) n FROM calls WHERE model=? AND stage=?')
            .get(model, stage).n >= turnLimit ||
          staged.get(stage).count >= totalCalls
        )
          throw Error('승인 호출 한도입니다.')
        if (
          amount <= 0 ||
          !Number.isSafeInteger(amount) ||
          amount >= limits(actor, stage, stageLimit).remaining
        )
          throw Error('승인된 예산 또는 사용자 한도를 넘습니다.')
        db.prepare(
          "INSERT INTO calls(id,actor,model,purpose,amount,status,elapsed,stage,created) VALUES (?,?,?,?,?,'pending',0,?,?)",
        ).run(id, actor, model, purpose, amount, stage, Date.now())
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
    },
    settle(id, usage, elapsed) {
      db.prepare(
        "UPDATE calls SET amount=?,status=?,usage=?,elapsed=? WHERE id=? AND status='pending'",
      ).run(
        usage.hold,
        usage.unresolved ? 'unknown' : 'settled',
        JSON.stringify(usage),
        elapsed,
        id,
      )
    },
    archive(actor, fp, receipt, raw) {
      db.prepare('INSERT OR IGNORE INTO archive VALUES (?,?,?,?)').run(
        actor,
        fp,
        JSON.stringify(receipt),
        JSON.stringify(raw),
      )
    },
    uncertain(id) {
      db.prepare(
        "UPDATE calls SET status='unknown' WHERE id=? AND status='pending'",
      ).run(id)
    },
  }
}
