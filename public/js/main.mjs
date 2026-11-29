import { audition } from './audition.mjs'
import { initMend } from './mend.mjs'
import { initCapture } from './capture.mjs'

const q = selector => document.querySelector(selector)
const listen = audition(q('audio'))
let mode = 'mend'

const mend = initMend({ q, listen, active: () => mode === 'mend' })
const capture = initCapture({ q, listen, active: () => mode === 'capture' })
const controller = () => mode === 'mend' ? mend : capture

q('#file').onchange = event => {
  const file = event.target.files[0]
  event.target.value = ''
  if (file) controller().openFile(file)
}
q('#demo').onclick = () => mend.demo()
q('#original').onclick = () => controller().showSource()
q('#result').onclick = () => controller().showResult()
q('#export').onclick = () => controller().export()

function setMode(next) {
  mode = next
  q('#mode-mend').setAttribute('aria-pressed', String(next === 'mend'))
  q('#mode-capture').setAttribute('aria-pressed', String(next === 'capture'))
  q('#mend-panel').hidden = next !== 'mend'
  q('#capture-panel').hidden = next !== 'capture'
  q('#demo').hidden = next !== 'mend'
  q('#original').textContent = next === 'mend' ? '原声' : '原件'
  q('#result').textContent = next === 'mend' ? '修复' : '归位'
  controller().activate()
}
q('#mode-mend').onclick = () => setMode('mend')
q('#mode-capture').onclick = () => setMode('capture')
setMode('mend')
