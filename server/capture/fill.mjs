// 缺口插补：确认的缺口（单次至多漏 3 帧）用自回归外推补齐，
// 前后各取一段已归位的节目样本拟合线性预测模型，分别向缺口内
// 前向、后向延续，再按余弦权重过渡，使各持续音的幅度与相位都接得上。
const CONTEXT = 45
const ORDER = 24

// Burg 法估计线性预测系数：直接从数据估计反射系数，不加窗、
// 滤波器稳定，短数据段上外推持续音的幅度与相位最准。
function burg(segment, order) {
  const n = segment.length
  const forward = Float64Array.from(segment), backward = Float64Array.from(segment)
  const a = new Float64Array(order + 1)
  a[0] = 1
  let used = 0
  for (let m = 1; m <= order; m++) {
    let num = 0, den = 0
    for (let i = m; i < n; i++) {
      num += forward[i] * backward[i - 1]
      den += forward[i] * forward[i] + backward[i - 1] * backward[i - 1]
    }
    if (den <= 1e-20) break
    const k = -2 * num / den
    const prev = Float64Array.from(a)
    a[m] = k
    for (let j = 1; j < m; j++) a[j] = prev[j] + k * prev[m - j]
    used = m
    const f0 = Float64Array.from(forward), b0 = Float64Array.from(backward)
    for (let i = m; i < n; i++) {
      forward[i] = f0[i] + k * b0[i - 1]
      backward[i] = b0[i - 1] + k * f0[i]
    }
  }
  return { coeffs: a, order: used }
}

function extrapolate(segment, order, count) {
  const model = burg(segment, order)
  if (!model.order) return null
  const { coeffs, order: used } = model
  const history = Array.from(segment)
  const out = new Float64Array(count)
  for (let k = 0; k < count; k++) {
    let value = 0
    for (let j = 1; j <= used; j++) value -= coeffs[j] * history[history.length - j]
    out[k] = value
    history.push(value)
  }
  return out
}

function fillGap(program, a, b) {
  const gap = b - a + 1
  const before = Math.min(a, CONTEXT)
  const after = Math.min(program.length - 1 - b, CONTEXT)
  const forward = before >= 2
    ? extrapolate(program.subarray(a - before, a), Math.min(ORDER, before - 1), gap) : null
  const backward = after >= 2
    ? extrapolate(Array.from(program.subarray(b + 1, b + 1 + after)).reverse(), Math.min(ORDER, after - 1), gap) : null
  for (let k = 0; k < gap; k++) {
    const t = (k + 1) / (gap + 1)
    const wForward = .5 * (1 + Math.cos(Math.PI * t))
    let value
    if (forward && backward) value = wForward * forward[k] + (1 - wForward) * backward[gap - 1 - k]
    else if (forward) value = forward[k]
    else if (backward) value = backward[gap - 1 - k]
    else {
      const head = a > 0 ? program[a - 1] : 0
      const tail = b + 1 < program.length ? program[b + 1] : 0
      value = head + (tail - head) * t
    }
    program[a + k] = value
  }
}

export function fillGaps(program, filled) {
  let gaps = 0, i = 0
  while (i < program.length) {
    if (filled[i]) { i++; continue }
    let end = i
    while (end + 1 < program.length && !filled[end + 1]) end++
    fillGap(program, i, end)
    gaps++
    i = end + 1
  }
  return gaps
}
