import { COURT, PLAYER, SPLIT, STAMINA } from "./constants.js";
import { signOf } from "./court.js";
import { clamp, lerp } from "./math.js";
export function zoneOf(side, player, target) {
    const depth = Math.abs(target.z);
    return {
        depth: depth < 2.5 ? "front" : depth > 4.7 ? "rear" : "mid",
        hand: (target.x - player.x) * signOf(side) >= -0.15 ? "forehand" : "backhand"
    };
}
export function patternFor(zone, distance, contactHeight) {
    const far = distance > 1.7;
    if (zone.depth !== "rear") return {
        step: far ? "cross" : "chasse",
        finish: "lunge"
    };
    const overhead = contactHeight > 1.7;
    if (zone.hand === "backhand") return {
        step: "pivot",
        finish: overhead ? "jump" : "reach"
    };
    return {
        step: far ? "cross" : "chasse",
        finish: overhead ? "jump" : "lunge"
    };
}
export const fatigueScale = (stamina)=>lerp(STAMINA.slowest, 1, clamp(stamina / STAMINA.tiredBelow, 0, 1));
export function directionScale(right, forward) {
    const back = Math.max(0, -forward);
    return 1 - 0.07 * back - 0.12 * back * Math.max(0, -right);
}
export const canSplit = (p)=>p.swing === "idle" && p.balance >= SPLIT.minBalance && Math.hypot(p.vx, p.vz) <= SPLIT.maxSpeed;
export function baseSpot(side, lastShot, shuttleX) {
    let depth = COURT.halfLength * 0.52;
    if (lastShot === "hairpin") depth = COURT.halfLength * 0.41;
    else if (lastShot === "drop" || lastShot === "push") depth = COURT.halfLength * 0.46;
    return {
        x: clamp(shuttleX * 0.18, -0.4, 0.4),
        z: depth * signOf(side)
    };
}
export const freshLegs = (stamina = 1)=>({
        recovery: PLAYER.recovery,
        foot: "ready",
        footTime: 0,
        burst: 0,
        balance: 1,
        stamina,
        charge: 0
    });
