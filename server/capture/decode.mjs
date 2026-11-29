import { InputError } from '../http/error.mjs'
import { chunks } from '../audio/riff.mjs'
import { format } from '../audio/format.mjs'

// 采集盒模式打开双声道 PCM16：保留两路的原始整数码值，
// 左路是节目，右路是计数；同时给出浮点声道供谱图使用。
export function decodeCapture(base64) {
  if (typeof base64 !== 'string' || base64.length > 1600000 || base64.length % 4 ||
      !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw new InputError('音频数据应为有效的 Base64 PCM WAV。')
  const parts = chunks(Buffer.from(base64, 'base64'))
  const { channels, rate, align } = format(parts.get('fmt '))
  if (channels !== 2) throw new InputError('采集盒模式需要双声道 PCM16 录音。')
  const data = parts.get('data')
  const frames = data?.length / align
  if (!Number.isInteger(frames) || frames < 16 || frames > 6 * rate) {
    throw new InputError('音频需含 16 个以上完整采样帧，时长至多 6 秒。')
  }
  const left = new Int16Array(frames), right = new Int16Array(frames)
  const program = new Float64Array(frames), counter = new Float64Array(frames)
  for (let i = 0; i < frames; i++) {
    left[i] = data.readInt16LE(i * align)
    right[i] = data.readInt16LE(i * align + 2)
    program[i] = left[i] / 32768
    counter[i] = right[i] / 32768
  }
  return { rate, frames, left, right, audio: { tracks: [program, counter], rate, frames } }
}
