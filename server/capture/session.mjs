import { InputError } from '../http/error.mjs'
import { decodeCapture } from './decode.mjs'
import { parseCounts } from './counter.mjs'
import { align } from './align.mjs'
import { fillGaps } from './fill.mjs'
import { windowPlan } from '../spectrum/window.mjs'
import { columns } from '../spectrum/columns.mjs'
import { encode } from '../audio/encode.mjs'

export function openCapture(input) {
  const capture = decodeCapture(input?.wav)
  const plan = windowPlan(capture.frames, input.size)
  const { counts, invalid } = parseCounts(capture.right)
  let missing = 0
  for (const count of counts) if (count === null) missing++
  return { rate: capture.rate, frames: capture.frames, channels: 2,
    spectrum: columns(capture.audio, plan),
    counter: { missing, invalid: invalid.length } }
}

export function deliver(input) {
  const capture = decodeCapture(input?.wav)
  const expected = expectedFrames(input?.expectedFrames, capture.rate)
  const { counts, invalid } = parseCounts(capture.right)
  if (invalid.length) {
    throw new InputError('计数无效：右路含无法辨认的计数码，拒绝交付；原声仍可试听。')
  }
  const identical = new Uint8Array(capture.frames)
  for (let i = 1; i < capture.frames; i++) {
    identical[i] = capture.left[i] === capture.left[i - 1] && capture.right[i] === capture.right[i - 1] ? 1 : 0
  }
  const result = align(counts, identical, capture.frames, expected)
  if (result.status === 'invalid') {
    throw new InputError('计数无效：计数与故障约束相互矛盾，拒绝交付；原声仍可试听。')
  }
  if (result.status === 'conflict') {
    throw new InputError('帧数冲突：计数与故障范围凑不出应录帧数，拒绝交付；原声仍可试听。')
  }
  if (result.status === 'ambiguous') {
    throw new InputError('位置证据不足：存在改变原样点位置或缺口的另一种解释，拒绝交付；原声仍可试听。')
  }
  const { positions, stats } = result
  const program = new Float64Array(expected)
  const filled = new Uint8Array(expected)
  for (let i = 0; i < capture.frames; i++) {
    const position = positions[i]
    if (!filled[position]) {
      program[position] = capture.left[i] / 32768
      filled[position] = 1
    }
  }
  const gaps = fillGaps(program, filled)
  const recovered = { tracks: [program], rate: capture.rate, frames: expected }
  const plan = windowPlan(expected, input.size)
  return { wav: encode(recovered).toString('base64'), frames: expected, rate: capture.rate, channels: 1,
    spectrum: columns(recovered, plan), stats: { ...stats, gaps } }
}

function expectedFrames(value, rate) {
  const frames = Number(value)
  if (!Number.isInteger(frames) || frames < 16 || frames > 6 * rate) {
    throw new InputError('应录帧数应为 16 至 6 倍采样率之间的整数。')
  }
  return frames
}
