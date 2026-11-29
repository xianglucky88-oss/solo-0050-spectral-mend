// 归位搜索：把采集到的每一帧安置回应录时间轴上的位置。
//
// 步幅模型（第 i 步连接采集帧 i−1 与 i）：
//   步幅 1   正常推进；
//   步幅 0   同帧多写（两帧完全相同，同一位置的重复副本，连跑至多 3 步）；
//   步幅 2–4 漏采 1–3 帧（位置向前跳过）。
// 两次故障之间至少 48 帧正常（步幅 1）；首帧位置为 0、末帧位置为 应录帧数−1（首尾留存）。
// 计数已知的帧要求 位置 ≡ 计数 (mod 16)。
//
// 用动态规划统计与应录帧数相容的归位方案数（计数到 2 即停）：
//   0 套且任何帧数下都走不通  → invalid   计数无效
//   0 套但别的帧数能走通      → conflict  帧数冲突
//   恰好 1 套                 → unique    可唯一归位
//   2 套及以上                → ambiguous 位置证据不足
const SEP = 48
const MAX_EXTRA = 3
const MAX_DROP = 3
const STATE_LIMIT = 4000000

export function align(counts, identical, frames, expected) {
  const M = frames, target = expected - M
  const mod16 = value => ((value % 16) + 16) % 16
  const SPAN = 3 * Math.ceil(M / (SEP + 1)) + MAX_DROP + 1
  const keyOf = (d, sep, z) => ((d + SPAN) * (SEP + 1) + sep) * (MAX_EXTRA + 1) + z

  // 每个状态记录一条父链，供唯一解回溯；parent/stepTaken 以状态编号为下标。
  const parent = [-1], stepTaken = [-1]
  let current = new Map()
  if (counts[0] === null || counts[0] === 0) {
    current.set(keyOf(0, SEP, 0), { d: 0, sep: SEP, z: 0, mult: 1, id: 0 })
  }
  if (current.size === 0) return { status: 'invalid' }
  let totalStates = 1

  for (let i = 1; i < M; i++) {
    const count = counts[i]
    const next = new Map()
    const place = (d, sep, z, mult, fromId, step) => {
      const position = i + d
      if (position < 0) return
      if (count !== null && mod16(position) !== count) return
      const key = keyOf(d, sep, z)
      const existing = next.get(key)
      if (existing) existing.mult = Math.min(2, existing.mult + mult)
      else {
        const id = parent.length
        parent.push(fromId)
        stepTaken.push(step)
        next.set(key, { d, sep, z, mult, id })
        totalStates++
      }
    }
    for (const state of current.values()) {
      const { d, sep, z, mult, id } = state
      place(d, Math.min(SEP, sep + 1), 0, mult, id, 1)
      if (identical[i] && z < MAX_EXTRA && (z > 0 || sep >= SEP)) {
        place(d - 1, 0, z + 1, mult, id, 0)
      }
      if (z === 0 && sep >= SEP) {
        for (let step = 2; step <= MAX_DROP + 1; step++) place(d + step - 1, 0, 0, mult, id, step)
      }
    }
    if (next.size === 0) return { status: 'invalid' }
    if (totalStates > STATE_LIMIT) return { status: 'ambiguous' }
    current = next
  }

  let endId = -1, endMult = 0
  for (const state of current.values()) {
    if (state.d === target) {
      endMult = Math.min(2, endMult + state.mult)
      if (endId < 0) endId = state.id
    }
  }
  if (endMult === 0) return { status: 'conflict' }
  if (endMult > 1) return { status: 'ambiguous' }

  const steps = new Int8Array(M)
  let id = endId
  for (let frame = M - 1; frame >= 1; frame--) {
    steps[frame] = stepTaken[id]
    id = parent[id]
  }
  const positions = new Int32Array(M)
  for (let i = 1; i < M; i++) positions[i] = positions[i - 1] + steps[i]
  let dropped = 0, duplicated = 0, dropFaults = 0, dupFaults = 0, prevStep = 1
  for (let i = 1; i < M; i++) {
    const step = steps[i]
    if (step === 0) { duplicated++; if (prevStep !== 0) dupFaults++ }
    else if (step >= 2) { dropped += step - 1; dropFaults++ }
    prevStep = step
  }
  return { status: 'unique', positions, stats: { dropped, duplicated, dropFaults, dupFaults } }
}
