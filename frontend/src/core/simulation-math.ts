export const clamp = (v: number, a = 0, b = 100) => Math.max(a, Math.min(b, v))
export const r1 = (v: number) => Math.round(v * 10) / 10
export const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)
