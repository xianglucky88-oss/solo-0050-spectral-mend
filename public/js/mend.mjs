import { request } from './request.mjs'
import { download } from './download.mjs'
import { fromFile, wavBlob } from './wave-asset.mjs'
import { spectrogram } from './spectrogram.mjs'
import { selection } from './selection.mjs'
import { overlays } from './overlays.mjs'
import { fields, regionFrom, showRegions } from './regions.mjs'
import { showAudio, showMetrics } from './readouts.mjs'

export function initMend({ q, listen, active }) {
  const form = q('#mend-form')
  let source, view, applied, regions = [], busy = false
  const note = text => { q('#status').textContent = text }
  const size = () => Number(form.elements.size.value)

  function mark() {
    overlays(q('#mask'), regions, view.spectrum.duration, view.rate)
    showRegions(q('#regions'), regions, index => {
      if (busy) return
      regions = regions.filter((_, i) => i !== index)
      invalidate()
      mark()
    })
  }

  function show(which, keepPosition) {
    const value = which === 'result' ? applied : { ...view, wav: source }
    if (!value) return
    spectrogram(q('#plot'), value.spectrum)
    listen(value.wav, keepPosition)
    q('#original').setAttribute('aria-pressed', String(which === 'source'))
    q('#result').setAttribute('aria-pressed', String(which === 'result'))
  }

  function invalidate() {
    const hadOutput = applied !== undefined
    applied = undefined
    for (const id of ['#result','#export']) q(id).disabled = true
    showMetrics(q('#metrics'), null)
    if (hadOutput) show('source', true)
    note('选区已更新，可生成修复结果。')
  }

  async function load(wav, preferred, keepRegions = false) {
    const checked = await request('inspect', { wav, size: size() })
    source = wav
    view = checked
    if (!keepRegions) regions = preferred ? [preferred] : []
    applied = undefined
    for (const id of ['#result','#export']) q(id).disabled = true
    for (const id of ['#original','#apply','#add']) q(id).disabled = false
    showAudio(view)
    show('source', keepRegions)
    showMetrics(q('#metrics'), null)
    if (!keepRegions) fields(form, preferred ?? { start: 0, end: view.spectrum.duration, low: 0, high: view.rate / 2, db: 18 })
    mark()
    note('已打开原声。可拖选谱图，也可输入精确选区。')
  }

  async function run(task) {
    if (busy) return
    busy = true
    q('main').setAttribute('aria-busy', 'true')
    try { await task() } catch (error) { note(error.message) }
    finally { busy = false; q('main').setAttribute('aria-busy', 'false') }
  }

  const demo = () => run(async () => {
    const sample = await request('demo')
    await load(sample.wav, sample.region)
  })

  form.elements.size.onchange = () => { if (source && active()) run(() => load(source, null, true)) }
  selection(q('#mask'), () => active() && view && !busy ? { duration: view.spectrum.duration, rate: view.rate } : null,
    region => fields(form, region))
  form.onsubmit = event => {
    event.preventDefault()
    if (busy || !active()) return
    try {
      if (regions.length === 8) throw new Error('最多保留 8 个选区。')
      regions = [...regions, regionFrom(form, view.spectrum.duration, view.rate / 2)]
      invalidate()
      mark()
    } catch (error) { note(error.message) }
  }
  q('#apply').onclick = () => {
    if (!active()) return
    run(async () => {
      applied = await request('repair', { wav: source, size: size(), regions })
      q('#result').disabled = q('#export').disabled = false
      show('result', true)
      showMetrics(q('#metrics'), applied)
      note('修复已生成，可切换对听并下载。')
    })
  }

  return {
    demo,
    openFile(file) { run(async () => load(await fromFile(file))) },
    showSource() { show('source', true) },
    showResult() { show('result', true) },
    export() { if (applied) download(wavBlob(applied.wav), 'restored-take.wav') },
    activate() { if (source) { showAudio(view); show(applied ? 'result' : 'source', true); mark() } else demo() }
  }
}
