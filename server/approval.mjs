import { models, purposes } from './provider.mjs'
export function validatePlan(p) {
  if (
    !p ||
    typeof p.id !== 'string' ||
    !p.id.match(/^[a-z0-9-]{1,64}$/) ||
    !Number.isFinite(p.usd) ||
    p.usd <= 0 ||
    p.usd > 0.50
  )
    return false
  const list = (v, check) => Array.isArray(v) && v.length > 0 && v.every(check)
  const cap = (v, max) => Number.isSafeInteger(v) && v > 0 && v <= max
  return (
    list(p.models, (m) => Object.hasOwn(models, m)) &&
    list(p.purposes, (k) => Object.hasOwn(purposes, k)) &&
    list(
      p.cases,
      (id) => id === 'free' || /^TC-(0[1-9]|[12][0-9]|3[0-3])$/.test(id),
    ) &&
    cap(p.callsPerModel, 200) &&
    cap(p.calls, 800) &&
    cap(p.inputTokens, 24000) &&
    cap(p.outputTokens, 1500)
  )
}
