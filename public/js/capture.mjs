import { request } from './request.mjs'
import { download } from './download.mjs'
import { fromFile, wavBlob } from './wave-asset.mjs'
import { spectrogram } from './spectrogram.mjs'
import { overlays } from './overlays.mjs'
import { showAudio } from './readouts.mjs'

// 采集盒归位：打开双声道 PCM16，录入应录帧数后归位出件。
// 原件与归位结果都可试听；拒绝交付时原声保持可听。
export function initCapture({ q, listen, active }) {
  const form = q('#capture-form')
  let source, view, result, busy = false
  const note = text => { q('#capture-status').textContent = text }
  const readout = text => { q('#capture-readout').textContent = text }

  function showSource(keepPosition = true) {
    if (!view) return
    spectrogram(q('#plot'), view.spectrum)
    listen(source, keepPosition)
    q('#original').setAttribute('aria-pressed', 'true')
    q('#result').setAttribute('aria-pressed', 'false')
    showAudio(view)
  }

  function showResult(keepPosition = true) {
    if (!result) return
    spectrogram(q('#plot'), result.spectrum)
    listen(result.wav, keepPosition)
    q('#original').setAttribute('aria-pressed', 'false')
    q('#result').setAttribute('aria-pressed', 'true')
    showAudio(result)
  }

  async function run(task) {
    if (busy) return
    busy = true
    q('main').setAttribute('aria-busy', 'true')
    try { await task() } catch (error) { note(error.message) }
    finally { busy = false; q('main').setAttribute('aria-busy', 'false') }
  }

  async function open(wav, expected) {
    const checked = await request('capture/open', { wav, size: 512 })
    source = wav
    view = checked
    result = undefined
    q('#result').disabled = q('#export').disabled = true
    q('#original').disabled = false
    q('#deliver').disabled = false
    if (expected !== undefined) form.elements.expected.value = expected
    showSource(false)
    const { missing, invalid } = checked.counter
    readout(`计数缺读 ${missing} 帧` + (invalid ? `，无法辨认 ${invalid} 帧` : ''))
    note(invalid ? '原件可试听；右路含无法辨认的计数码，归位将被拒绝。' : '已按采集盒模式打开原件，可试听；录入应录帧数后归位出件。')
  }

  async function deliver() {
    const expected = Number(form.elements.expected.value)
    const out = await request('capture/deliver', { wav: source, size: 512, expectedFrames: expected })
    result = out
    q('#result').disabled = q('#export').disabled = false
    showResult(true)
    const s = out.stats
    readout(`漏采 ${s.dropped} 帧（${s.dropFaults} 处），多写 ${s.duplicated} 帧（${s.dupFaults} 处），补缺口 ${s.gaps} 处`)
    note('归位完成：谱图按恢复后的时轴显示，可切换对听并下载单声道 PCM16。')
  }

  form.onsubmit = event => {
    event.preventDefault()
    if (busy || !active()) return
    run(deliver)
  }
  form.elements.expected.oninput = () => {
    if (!active() || result === undefined) return
    result = undefined
    q('#result').disabled = q('#export').disabled = true
    showSource(true)
    note('应录帧数已更新，请重新归位出件。')
  }
  q('#capture-demo').onclick = () => {
    if (!active()) return
    run(async () => {
      const sample = await request('capture/demo')
      await open(sample.wav, sample.expectedFrames)
    })
  }

  return {
    openFile(file) { run(async () => open(await fromFile(file))) },
    showSource,
    showResult() { showResult(true) },
    export() { if (result) download(wavBlob(result.wav), 'realigned-take.wav') },
    activate() {
      overlays(q('#mask'), [], 1, 1)
      if (view) result ? showResult(true) : showSource(true)
      else q('#capture-demo').click()
    }
  }
}
