import { COURT, SHUTTLE_RADIUS } from "./constants.js";
export const opponentOf = (side)=>side === "near" ? "far" : "near";
export const signOf = (side)=>side === "near" ? 1 : -1;
export const sideOfZ = (z)=>z >= 0 ? "near" : "far";
export function netHeightAt(x) {
    const t = Math.min(1, Math.abs(x) / COURT.doublesHalf);
    return COURT.netCenter + (COURT.netPost - COURT.netCenter) * t * t;
}
export function isInSingles(p) {
    return Math.abs(p.x) <= COURT.singlesHalf + SHUTTLE_RADIUS && Math.abs(p.z) <= COURT.halfLength + SHUTTLE_RADIUS;
}
export const serviceBoxSign = (serverScore)=>serverScore % 2 === 0 ? 1 : -1;
export function isInServiceCourt(p, server, serverScore) {
    const targetX = -signOf(server) * serviceBoxSign(serverScore);
    const depth = -p.z * signOf(server);
    return p.x * targetX >= -SHUTTLE_RADIUS && Math.abs(p.x) <= COURT.singlesHalf + SHUTTLE_RADIUS && depth >= COURT.shortService - SHUTTLE_RADIUS && depth <= COURT.halfLength + SHUTTLE_RADIUS;
}
