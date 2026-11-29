import { encode } from '../audio/encode.mjs'

// 内置采集盒样例：左路持续音节目，右路 0–15 循环计数；
// 注入一次漏 2 帧、一次同帧多写 2 次，并夹带若干计数缺读帧。
export function demoCapture() {
  const rate = 16000, frames = rate * 2
  const dropAt = 8000, dropLength = 2
  const dupAt = 15000, dupExtra = 2
  const program = position => {
    const time = position / rate
    const gain = Math.min(1, time * 8, (2 - time) * 8)
    return gain * (.3 * Math.sin(2 * Math.PI * 220 * time) +
      .18 * Math.sin(2 * Math.PI * 330 * time + 1) + .1 * Math.sin(2 * Math.PI * 555 * time + 2))
  }
  const left = [], right = []
  for (let position = 0; position < frames; position++) {
    if (position >= dropAt && position < dropAt + dropLength) continue
    const sample = Math.max(-32768, Math.min(32767, Math.round(program(position) * 32768)))
    const code = (position % 16) * 2000 - 15000
    left.push(sample)
    right.push(code)
    if (position === dupAt) for (let k = 0; k < dupExtra; k++) { left.push(sample); right.push(code) }
  }
  for (const index of [5000, 12000, 20000, 25000]) right[index] = -32768
  const programTrack = Float64Array.from(left, value => value / 32768)
  const counterTrack = Float64Array.from(right, value => value / 32768)
  return { wav: encode({ tracks: [programTrack, counterTrack], rate, frames: left.length }).toString('base64'),
    expectedFrames: frames }
}
