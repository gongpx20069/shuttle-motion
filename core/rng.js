export function nextRandom(holder) {
    holder.rng = holder.rng + 0x6d2b79f5 | 0;
    let t = Math.imul(holder.rng ^ holder.rng >>> 15, 1 | holder.rng);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
export function nextGaussian(holder) {
    const u = Math.max(1e-9, nextRandom(holder));
    const v = nextRandom(holder);
    const n = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    return Math.max(-2.5, Math.min(2.5, n));
}
