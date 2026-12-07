import prices from '../client/src/domain/models.json' with { type: 'json' }
// 월간 활성 사용자 1인의 합성 이용량. 정식 계측이 쌓이면 빈도와 토큰을 교체한다.
export const workload = [
  ['일반 대화', 20, 1500, 200],
  ['긴 대화', 4, 3300, 240],
  ['요약·기억', 1, 2200, 300],
  ['책 원고', 0.2, 3200, 650],
  ['이야기 카드', 1, 500, 100],
  ['오늘의 책갈피', 2, 720, 100],
  ['별도 안전 검사', 0.5, 450, 80],
]
const fx = 1500,
  vat = 1.1,
  retry = 1.02
const cost = (rate, i, o) => (rate.input * i + rate.output * o) / 1e6
export function perUser(rate) {
  return (
    workload.reduce((a, [, n, i, o]) => a + n * cost(rate, i, o), 0) *
    fx *
    vat *
    retry
  )
}
console.log(
  '월 예상 원가(원). 열 순서:',
  Object.keys(prices.models).join(' / '),
)
for (const n of [500, 1000, 3000, 5000, 10000])
  console.log(
    n,
    ...Object.values(prices.models).map((rate) =>
      Math.round(n * perUser(rate)),
    ),
  )
console.log(
  '모델별 10턴 계획액(USD, 입력 2천·출력 300/턴):',
  Object.values(prices.models).map((r) => 10 * cost(r, 2000, 300)),
)
