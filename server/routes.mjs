import { readJson } from './http/read-json.mjs'
import { InputError } from './http/error.mjs'
import { demo } from './audio/demo.mjs'
import { inspect, repair } from './repair/session.mjs'
import { openCapture, deliver } from './capture/session.mjs'
import { demoCapture } from './capture/demo.mjs'

export async function route(request, operation) {
  if (operation === 'demo' && request.method === 'GET') return { body: demo() }
  if (operation === 'capture/demo' && request.method === 'GET') return { body: demoCapture() }
  if (['inspect','repair','capture/open','capture/deliver'].includes(operation) && request.method === 'POST') {
    const input = await readJson(request, 1700000)
    if (operation === 'capture/open') return { body: openCapture(input) }
    if (operation === 'capture/deliver') return { body: deliver(input) }
    return { body: operation === 'inspect' ? inspect(input) : repair(input) }
  }
  throw new InputError('找不到音频工作台入口。', 404)
}
