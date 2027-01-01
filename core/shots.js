import { DRAG, DT, GRAVITY } from "./constants.js";
import { netHeightAt, signOf } from "./court.js";
import { clamp, lerp } from "./math.js";
const FLATTEST = ()=>-40;
export const SHOT_SPECS = {
    smash: {
        depth: [
            3.4,
            4.5,
            5.6
        ],
        width: 2.2,
        netMargin: 0.1,
        maxSpeed: 78,
        minAngle: FLATTEST,
        risk: 1.2
    },
    clear: {
        depth: [
            5.4,
            5.95,
            6.3
        ],
        width: 2.1,
        netMargin: 0.5,
        maxSpeed: 90,
        minAngle: (h)=>lerp(50, 34, clamp((h - 1.4) / 1.1, 0, 1)),
        risk: 0.8
    },
    drop: {
        depth: [
            1.5,
            1.95,
            2.6
        ],
        width: 2.15,
        netMargin: 0.17,
        maxSpeed: 32,
        minAngle: ()=>-14,
        risk: 1
    },
    hairpin: {
        depth: [
            0.6,
            0.85,
            1.4
        ],
        width: 2,
        netMargin: 0.13,
        maxSpeed: 14,
        minAngle: FLATTEST,
        risk: 0.95
    },
    drive: {
        depth: [
            4.2,
            5.2,
            5.9
        ],
        width: 2.1,
        netMargin: 0.16,
        maxSpeed: 42,
        minAngle: ()=>-8,
        risk: 1.05
    },
    lob: {
        depth: [
            5.2,
            5.85,
            6.25
        ],
        width: 2.05,
        netMargin: 0.6,
        maxSpeed: 90,
        minAngle: ()=>56,
        risk: 0.75
    },
    push: {
        depth: [
            3,
            4.4,
            5.5
        ],
        width: 2.2,
        netMargin: 0.08,
        maxSpeed: 34,
        minAngle: FLATTEST,
        risk: 1.1
    }
};
export const isAttack = (shot)=>shot === "smash" || shot === "drive" || shot === "push";
export function autoShot(contact, balance = 1) {
    const depth = Math.abs(contact.z);
    if (balance < 0.45 && depth > 2.4) return resolveShot("clear", contact);
    if (contact.y >= 2) return depth > 5.5 ? "clear" : resolveShot("smash", contact);
    if (contact.y >= 1.3) return resolveShot("drive", contact);
    return depth < 2.5 ? "hairpin" : "lob";
}
export function resolveShot(wanted, contact) {
    const { y } = contact;
    const depth = Math.abs(contact.z);
    switch(wanted){
        case "smash":
            if (depth < 2.1 && y >= 1.3) return "push";
            if (y >= 1.95) return "smash";
            return y >= 1.05 ? "drive" : "lob";
        case "push":
        case "drive":
            if (y < (depth < 2.6 ? 1.3 : 0.95)) return "lob";
            return depth < 2.6 ? "push" : "drive";
        case "clear":
        case "lob":
            return y >= 1.6 ? "clear" : "lob";
        case "drop":
        case "hairpin":
            return depth < 2.6 && y < 1.9 ? "hairpin" : "drop";
    }
}
export function targetFor(side, shot, aimX, aimY) {
    const spec = SHOT_SPECS[shot];
    const [short, mid, long] = spec.depth;
    const y = clamp(aimY, -1, 1);
    const depth = y < 0 ? lerp(mid, short, -y) : lerp(mid, long, y);
    const sign = signOf(side);
    return {
        x: clamp(aimX, -1, 1) * spec.width * sign,
        y: 0,
        z: -depth * sign
    };
}
function flyArc(speed, angle, height, netDistance, stopAt) {
    let vs = speed * Math.cos(angle);
    let vy = speed * Math.sin(angle);
    let s = 0;
    let y = height;
    let netY = -1;
    for(let i = 0; i < 600; i++){
        const half = DRAG * Math.sqrt(vs * vs + vy * vy) * DT * 0.5;
        const ms = vs - half * vs;
        const my = vy - half * vy - GRAVITY * DT * 0.5;
        const k = DRAG * Math.sqrt(ms * ms + my * my) * DT;
        vs -= k * ms;
        vy -= k * my + GRAVITY * DT;
        const s0 = s;
        const y0 = y;
        s += ms * DT;
        y += my * DT;
        if (s0 < netDistance && s >= netDistance) netY = lerp(y0, y, (netDistance - s0) / (s - s0));
        if (y <= 0) return {
            range: lerp(s0, s, y0 / (y0 - y)),
            netY
        };
        if (s > stopAt) return {
            range: s,
            netY
        };
    }
    return {
        range: s,
        netY
    };
}
function solveSpeed(angle, height, netDistance, range) {
    let lo = 0.5;
    let hi = 120;
    if (flyArc(hi, angle, height, netDistance, range).range < range) return null;
    for(let i = 0; i < 16; i++){
        const mid = (lo + hi) / 2;
        if (flyArc(mid, angle, height, netDistance, range).range < range) lo = mid;
        else hi = mid;
    }
    return {
        speed: hi,
        netY: flyArc(hi, angle, height, netDistance, range + 0.01).netY
    };
}
const RAD = Math.PI / 180;
function lowestArc(minAngle, attempt) {
    const first = attempt(minAngle);
    if (first) return {
        ...first,
        angle: minAngle
    };
    let failed = minAngle;
    for(let deg = minAngle + 6; deg <= 86; deg += 6){
        const launch = attempt(deg);
        if (!launch) {
            failed = deg;
            continue;
        }
        let best = {
            ...launch,
            angle: deg
        };
        for(let i = 0; i < 6; i++){
            const mid = (failed + best.angle) / 2;
            const closer = attempt(mid);
            if (closer) best = {
                ...closer,
                angle: mid
            };
            else failed = mid;
        }
        return best;
    }
    return null;
}
export function solveShot(shot, from, target, power = 1, marginOffset = 0, minAngleDeg = SHOT_SPECS[shot].minAngle(from.y)) {
    const spec = SHOT_SPECS[shot];
    const dx = target.x - from.x;
    const dz = target.z - from.z;
    const full = Math.max(0.2, Math.hypot(dx, dz));
    const tNet = clamp(from.z / (from.z - target.z), 0, 1);
    const netDistance = full * tNet;
    const required = netHeightAt(from.x + dx * tNet) + spec.netMargin + marginOffset;
    const maxSpeed = spec.maxSpeed * lerp(0.55, 1, clamp(power, 0, 1.2));
    let solution = null;
    for(let keep = 1; keep > 0.05 && !solution; keep -= 0.15){
        const range = netDistance + (full - netDistance) * keep;
        solution = lowestArc(minAngleDeg, (deg)=>{
            const launch = solveSpeed(deg * RAD, from.y, netDistance, range);
            return launch && launch.netY >= required && launch.speed <= maxSpeed ? launch : null;
        });
    }
    const { speed, angle } = solution ?? {
        speed: maxSpeed,
        angle: 45
    };
    const horizontal = speed * Math.cos(angle * RAD) / full;
    return {
        x: dx * horizontal,
        y: speed * Math.sin(angle * RAD),
        z: dz * horizontal
    };
}
