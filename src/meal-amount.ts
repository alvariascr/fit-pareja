export function validAmount(value: string) {
  if (/^\d+(?:[.,]\d+)?$/.test(value)) {
    const amount = Number(value.replace(',', '.'))
    return amount > 0 && amount <= 100000
  }
  const fraction = value.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/)
  if (!fraction || Number(fraction[3]) === 0) return false
  const amount = Number(fraction[1] ?? 0) + Number(fraction[2]) / Number(fraction[3])
  return amount > 0 && amount <= 100000
}
