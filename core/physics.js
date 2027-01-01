import { COURT, DRAG, DT, GRAVITY } from "./constants.js";
import { netHeightAt } from "./court.js";
export function integrate(body, dt = DT) {
    const { pos, vel } = body;
    const { x, y, z } = vel;
    const half = DRAG * Math.sqrt(x * x + y * y + z * z) * dt * 0.5;
    const mx = x - half * x;
    const my = y - half * y - GRAVITY * dt * 0.5;
    const mz = z - half * z;
    const k = DRAG * Math.sqrt(mx * mx + my * my + mz * mz) * dt;
    vel.x = x - k * mx;
    vel.y = y - k * my - GRAVITY * dt;
    vel.z = z - k * mz;
    pos.x += mx * dt;
    pos.y += my * dt;
    pos.z += mz * dt;
}
const NONE = {
    kind: "none"
};
const FLOOR = {
    kind: "floor"
};
const CORD = 0.035;
export function stepFlight(body, dt = DT) {
    const { pos, vel } = body;
    const px = pos.x;
    const py = pos.y;
    const pz = pos.z;
    integrate(body, dt);
    if (pz > 0 !== pos.z > 0) {
        const t = pz / (pz - pos.z);
        const x = px + (pos.x - px) * t;
        const y = py + (pos.y - py) * t;
        const top = netHeightAt(x);
        if (Math.abs(x) <= COURT.doublesHalf && y < top && y > 0) {
            const contact = {
                kind: "net",
                pos: {
                    x,
                    y,
                    z: 0
                },
                cord: y > top - CORD
            };
            if (contact.cord) {
                pos.x = x;
                pos.y = top + 0.01;
                pos.z = Math.sign(vel.z) * 0.02;
                vel.x *= 0.25;
                vel.y = 0.5;
                vel.z = Math.sign(vel.z) * Math.min(1.1, Math.abs(vel.z) * 0.14);
            } else {
                pos.x = x;
                pos.y = y;
                pos.z = -Math.sign(vel.z) * 0.05;
                vel.x *= 0.1;
                vel.y *= 0.1;
                vel.z *= -0.04;
            }
            return contact;
        }
    }
    if (pos.y <= 0) {
        const t = py > pos.y ? py / (py - pos.y) : 1;
        pos.x = px + (pos.x - px) * t;
        pos.z = pz + (pos.z - pz) * t;
        pos.y = 0;
        return FLOOR;
    }
    return NONE;
}
export function predictFlight(start, maxSeconds = 4, every = 1) {
    const body = {
        pos: {
            ...start.pos
        },
        vel: {
            ...start.vel
        }
    };
    const path = [
        {
            ...body.pos,
            t: 0
        }
    ];
    const steps = Math.ceil(maxSeconds / DT);
    for(let i = 1; i <= steps; i++){
        const contact = stepFlight(body);
        if (i % every === 0 || contact.kind === "floor") path.push({
            ...body.pos,
            t: i * DT
        });
        if (contact.kind === "floor") break;
    }
    return path;
}
