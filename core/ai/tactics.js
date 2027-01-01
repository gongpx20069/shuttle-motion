import { PLAYER } from "../constants.js";
import { opponentOf, signOf } from "../court.js";
import { directionScale, fatigueScale } from "../footwork.js";
import { clamp } from "../math.js";
import { nextRandom } from "../rng.js";
import { isAttack, resolveShot, targetFor } from "../shots.js";
import { SHOT_TYPES } from "../types.js";
const FLIGHT_TIME = {
    smash: 0.5,
    push: 0.6,
    drive: 0.7,
    hairpin: 0.85,
    drop: 1,
    clear: 1.7,
    lob: 1.9
};
const AIMS = [
    -0.95,
    -0.5,
    0,
    0.5,
    0.95
];
function suitability(shot, contact) {
    const h = contact.y;
    const depth = Math.abs(contact.z);
    switch(shot){
        case "smash":
            return 0.32 + (h - 1.95) * 0.6 - Math.max(0, depth - 3.6) * 0.2;
        case "push":
            return 0.75 + clamp(h - 1.5, 0, 0.8) * 0.5;
        case "drive":
            return h > 2.3 ? -1.2 : 0.35 - Math.max(0, depth - 5) * 0.2;
        case "drop":
            return h < 1.3 ? -0.7 : 0.36 - Math.max(0, depth - 6) * 0.2;
        case "hairpin":
            return 0.55 - depth * 0.1;
        case "clear":
            return 0.32;
        case "lob":
            return 0.3 + clamp(1.3 - h, 0, 1) * 0.35;
    }
}
export function evaluateShots(state, side, contact, profile, recent = null) {
    const me = state.players[side];
    const rival = state.players[opponentOf(side)];
    const sign = signOf(side);
    const trouble = clamp(0.75 - me.balance, 0, 0.75) + clamp(0.45 - me.stamina, 0, 0.45) * 0.6;
    const weakness = 1 + (1 - rival.balance) * 0.5 + clamp(0.6 - rival.stamina, 0, 0.6) * 0.7;
    const options = [];
    for (const shot of SHOT_TYPES){
        if (resolveShot(shot, contact) !== shot) continue;
        const bias = isAttack(shot) ? -1 : shot === "clear" || shot === "lob" ? 1 : 0;
        const base = suitability(shot, contact) + bias * trouble - (shot === recent ? 0.05 + profile.tactics * 0.18 : 0);
        const shallow = shot === "drop" || shot === "hairpin" ? trouble * 0.6 : -Math.min(1, trouble * 1.8);
        for (const aimX of AIMS){
            const target = targetFor(side, shot, aimX, 0);
            const dx = target.x - rival.x;
            const dz = target.z - rival.z;
            const distance = Math.hypot(dx, dz);
            const pace = distance > 0 ? directionScale(-dx / distance * sign, dz / distance * sign) : 1;
            const run = distance - PLAYER.reach * 0.7;
            const momentum = -(rival.vx * dx + rival.vz * dz) * 0.015;
            const speed = PLAYER.maxSpeed * pace * fatigueScale(rival.stamina);
            const pressure = clamp((run / speed + 0.2 - FLIGHT_TIME[shot]) * 1.1 + momentum, -0.12, 1.2);
            const risk = Math.abs(aimX) * (0.12 + profile.aim * 0.9 + trouble * 0.9);
            const gain = pressure * profile.tactics * (pressure > 0 ? weakness : 1);
            options.push({
                shot,
                aimX,
                aimY: shallow,
                utility: base + gain - risk
            });
        }
    }
    return options;
}
export function pickShot(options, temperature, rng) {
    const fallback = {
        shot: "clear",
        aimX: 0,
        aimY: 0,
        utility: 0
    };
    const top = options.reduce((m, o)=>Math.max(m, o.utility), -Infinity);
    const weights = options.map((o)=>Math.exp((o.utility - top) / temperature));
    let roll = nextRandom(rng) * weights.reduce((a, b)=>a + b, 0);
    for(let i = 0; i < options.length; i++){
        roll -= weights[i] ?? 0;
        if (roll <= 0) return options[i] ?? fallback;
    }
    return options[options.length - 1] ?? fallback;
}
