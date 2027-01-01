import { COURT, PLAYER } from "./constants.js";
import { fatigueScale } from "./footwork.js";
import { isInServiceCourt, isInSingles, sideOfZ } from "./court.js";
import { predictFlight } from "./physics.js";
export function forecastFlight(state, side, speedScale = 1) {
    const path = predictFlight(state.shuttle, 4, 2);
    const landing = path[path.length - 1] ?? {
        ...state.shuttle.pos,
        t: 0
    };
    const isServe = state.rallyHits === 1;
    const inCourt = isServe ? isInServiceCourt(landing, state.lastHitter, state.score[state.lastHitter]) : isInSingles(landing);
    const outBy = Math.max(Math.abs(landing.x) - COURT.singlesHalf, Math.abs(landing.z) - COURT.halfLength);
    const p = state.players[side];
    const maxSpeed = PLAYER.maxSpeed * speedScale * fatigueScale(p.stamina) * 0.95;
    const comfort = PLAYER.reach * PLAYER.sweetRatio * 0.8;
    let best = null;
    let bestValue = -Infinity;
    for (const point of path){
        if (sideOfZ(point.z) !== side || Math.abs(point.z) < 0.12) continue;
        if (point.y > 2.65 || point.y < 0.3) continue;
        const distance = Math.max(0, Math.hypot(point.x - p.x, point.z - p.z) - comfort);
        const needed = distance / maxSpeed + (distance > 0.1 ? 0.1 : 0);
        const slack = point.t - needed;
        const reachable = slack >= 0;
        const value = reachable ? point.y - point.t * 0.55 : -10 + slack * 4;
        if (value > bestValue) {
            bestValue = value;
            best = {
                point: {
                    x: point.x,
                    y: point.y,
                    z: point.z
                },
                time: point.t,
                reachable
            };
        }
    }
    return {
        landing,
        landingTime: landing.t,
        out: !inCourt,
        outBy,
        best
    };
}
