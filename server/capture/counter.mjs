// 右路计数：码值 = 计数 × 2000 − 15000，计数在 0 到 15 之间循环。
// −32768 只表示这一帧计数缺读；其余无法辨认的码值属于计数无效。
export function parseCounts(right) {
  const counts = new Array(right.length)
  const invalid = []
  for (let i = 0; i < right.length; i++) {
    const code = right[i]
    if (code === -32768) { counts[i] = null; continue }
    const count = (code + 15000) / 2000
    if (Number.isInteger(count) && count >= 0 && count < 16) counts[i] = count
    else { counts[i] = null; invalid.push(i) }
  }
  return { counts, invalid }
}
