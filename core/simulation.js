import { BALANCE, COURT, DT, PLAYER, POINT, SERVE, SHOWN_CHARGE, SPLIT, STAMINA } from "./constants.js";
import { isInServiceCourt, isInSingles, opponentOf, serviceBoxSign, sideOfZ, signOf } from "./court.js";
import { canSplit, directionScale, fatigueScale, freshLegs } from "./footwork.js";
import { clamp, lerp } from "./math.js";
import { stepFlight } from "./physics.js";
import { nextGaussian, nextRandom } from "./rng.js";
import { winnerOf } from "./scoring.js";
import { autoShot, isAttack, resolveShot, SHOT_SPECS, solveShot, targetFor } from "./shots.js";
const SIDES = [
    "near",
    "far"
];
export function serveSpot(side, server, score) {
    const sign = signOf(side);
    const box = serviceBoxSign(score[server]);
    return {
        x: box * SERVE.standX * sign,
        z: (side === server ? SERVE.standZ : SERVE.receiveZ) * sign
    };
}
export const isShortServe = (shot)=>shot === "drop" || shot === "hairpin";
export function serveTarget(side, serverScore, shot, aimX, aimY) {
    const sign = signOf(side);
    const depth = isShortServe(shot) ? 2.3 : 5.9 + clamp(aimY, -1, 1) * 0.3;
    return {
        x: -serviceBoxSign(serverScore) * sign * 1.25 + clamp(aimX, -1, 1) * sign * 0.85,
        y: 0,
        z: -depth * sign
    };
}
const newPlayer = (spot, stamina = 1)=>({
        ...spot,
        vx: 0,
        vz: 0,
        swing: "idle",
        swingTime: 0,
        ...freshLegs(stamina)
    });
export class Simulation {
    rules;
    state;
    constructor(rules, seed, firstServer = "near"){
        this.rules = rules;
        const score = {
            near: 0,
            far: 0
        };
        this.state = {
            tick: 0,
            rng: seed | 0,
            phase: "serve",
            phaseTime: 0,
            score,
            server: firstServer,
            players: {
                near: newPlayer(serveSpot("near", firstServer, score)),
                far: newPlayer(serveSpot("far", firstServer, score))
            },
            shuttle: {
                pos: {
                    x: 0,
                    y: 0,
                    z: 0
                },
                vel: {
                    x: 0,
                    y: 0,
                    z: 0
                },
                mode: "held"
            },
            lastHitter: firstServer,
            lastShot: "clear",
            rallyHits: 0,
            touchedNet: false,
            lastPoint: null,
            winner: null
        };
        this.holdShuttle();
    }
    snapshot() {
        return structuredClone(this.state);
    }
    restore(snapshot) {
        this.state = structuredClone(snapshot);
    }
    step(inputs) {
        const events = [];
        const s = this.state;
        s.tick++;
        s.phaseTime += DT;
        switch(s.phase){
            case "serve":
                this.stepServe(inputs, events);
                break;
            case "rally":
                this.stepRally(inputs, events);
                break;
            case "point":
                this.stepPoint(events);
                break;
            case "over":
                for (const side of SIDES)this.movePlayer(side, 0, 0, 0);
                this.settleShuttle(events);
                break;
        }
        return events;
    }
    stepServe(inputs, events) {
        const s = this.state;
        const server = s.players[s.server];
        this.holdShuttle();
        this.advanceSwing(s.server, inputs[s.server], s.phaseTime >= SERVE.minWait, events);
        if (server.swing !== "active") return;
        const input = inputs[s.server];
        const short = isShortServe(input.shot);
        const shot = short ? "hairpin" : "lob";
        const wobble = 0.09;
        const target = serveTarget(s.server, s.score[s.server], input.shot, input.aimX, input.aimY);
        target.x += nextGaussian(s) * wobble;
        target.z += nextGaussian(s) * wobble;
        const vel = solveShot(shot, s.shuttle.pos, target, 1, 0, short ? 8 : 52);
        this.launch(s.server, vel, {
            shot,
            quality: 1,
            serve: true,
            feint: false,
            jump: false
        }, events);
        s.phase = "rally";
        s.phaseTime = 0;
    }
    holdShuttle() {
        const s = this.state;
        const p = s.players[s.server];
        const sign = signOf(s.server);
        s.shuttle.mode = "held";
        s.shuttle.pos = {
            x: p.x - SERVE.handX * sign,
            y: SERVE.height,
            z: p.z - SERVE.handZ * sign
        };
        s.shuttle.vel = {
            x: 0,
            y: 0,
            z: 0
        };
    }
    stepRally(inputs, events) {
        const s = this.state;
        for (const side of SIDES){
            const input = inputs[side];
            this.updateCharge(side, input);
            this.advanceSwing(side, input, true, events);
            this.moveByInput(side, input);
            this.updateBody(side);
        }
        const receiver = opponentOf(s.lastHitter);
        if (this.tryContact(receiver, inputs[receiver], events)) return;
        const speed = Math.hypot(s.shuttle.vel.x, s.shuttle.vel.y, s.shuttle.vel.z);
        const contact = stepFlight(s.shuttle);
        if (contact.kind === "net") {
            s.touchedNet = true;
            events.push({
                kind: "net",
                pos: contact.pos,
                cord: contact.cord
            });
        } else if (contact.kind === "floor") {
            s.shuttle.mode = "grounded";
            events.push({
                kind: "land",
                pos: {
                    ...s.shuttle.pos
                },
                speed
            });
            this.judgeLanding(events);
        }
    }
    judgeLanding(events) {
        const s = this.state;
        const landing = {
            ...s.shuttle.pos
        };
        const hitter = s.lastHitter;
        const other = opponentOf(hitter);
        const isServe = s.rallyHits === 1;
        let winner;
        let reason;
        if (sideOfZ(landing.z) === hitter) {
            winner = other;
            reason = "net";
        } else if (isServe && !isInServiceCourt(landing, hitter, s.score[hitter])) {
            winner = other;
            reason = "service-fault";
        } else if (!isInSingles(landing)) {
            winner = other;
            reason = "out";
        } else {
            winner = hitter;
            reason = "winner";
        }
        s.score[winner]++;
        s.lastPoint = {
            winner,
            reason,
            landing,
            lastHitter: hitter,
            lastShot: s.lastShot,
            rallyHits: s.rallyHits
        };
        events.push({
            kind: "point",
            result: s.lastPoint,
            score: {
                ...s.score
            }
        });
        s.phaseTime = 0;
        const matchWinner = winnerOf(s.score, this.rules);
        if (matchWinner) {
            s.phase = "over";
            s.winner = matchWinner;
            events.push({
                kind: "over",
                winner: matchWinner,
                score: {
                    ...s.score
                }
            });
        } else {
            s.phase = "point";
            s.server = winner;
        }
    }
    stepPoint(events) {
        const s = this.state;
        let arrived = true;
        for (const side of SIDES){
            const p = s.players[side];
            p.swing = "idle";
            p.charge = 0;
            p.burst = 0;
            this.setFoot(p, "ready");
            if (s.phaseTime < POINT.freeze) {
                this.movePlayer(side, 0, 0, 0);
                arrived = false;
                continue;
            }
            const spot = serveSpot(side, s.server, s.score);
            const dx = spot.x - p.x;
            const dz = spot.z - p.z;
            const dist = Math.hypot(dx, dz);
            const speed = Math.min(POINT.walkSpeed, dist * 5);
            this.movePlayer(side, dist > 0 ? dx / dist : 0, dist > 0 ? dz / dist : 0, speed);
            if (dist > 0.06) arrived = false;
        }
        if (arrived && s.phaseTime >= POINT.minDuration) {
            for (const side of SIDES){
                const stamina = Math.min(1, s.players[side].stamina + STAMINA.betweenPoints);
                s.players[side] = newPlayer(serveSpot(side, s.server, s.score), stamina);
            }
            s.phase = "serve";
            s.phaseTime = 0;
            s.rallyHits = 0;
            s.touchedNet = false;
            s.lastHitter = s.server;
            this.holdShuttle();
            events.push({
                kind: "serve-ready",
                server: s.server
            });
        }
    }
    settleShuttle(events) {
        if (this.state.shuttle.mode !== "flying") return;
        const contact = stepFlight(this.state.shuttle);
        if (contact.kind === "floor") {
            this.state.shuttle.mode = "grounded";
            events.push({
                kind: "land",
                pos: {
                    ...this.state.shuttle.pos
                },
                speed: 0
            });
        }
    }
    advanceSwing(side, input, canStart, events) {
        const p = this.state.players[side];
        p.swingTime += DT;
        if (p.swing === "idle") {
            if (input.swing && canStart) {
                p.swing = "windup";
                p.swingTime = 0;
                p.recovery = PLAYER.recovery;
                if (this.state.phase === "rally") this.chooseFinish(side, input);
                events.push({
                    kind: "swing",
                    side
                });
            }
        } else if (p.swing === "windup" && p.swingTime >= PLAYER.windup) {
            p.swing = "active";
            p.swingTime = 0;
        } else if (p.swing === "active" && p.swingTime >= PLAYER.active) {
            p.swing = "recovery";
            p.swingTime = 0;
            p.recovery += PLAYER.whiffRecovery - PLAYER.recovery;
            p.charge = 0;
        } else if (p.swing === "recovery" && p.swingTime >= p.recovery) {
            p.swing = "idle";
            p.swingTime = 0;
        }
    }
    chooseFinish(side, input) {
        const s = this.state;
        const p = s.players[side];
        const { pos, vel } = s.shuttle;
        if (s.lastHitter === side || sideOfZ(pos.z) !== side) return;
        const lead = PLAYER.windup;
        const height = pos.y + vel.y * lead;
        const wantsSmash = input.shot === "smash" || input.shot === "auto";
        if (wantsSmash && p.charge >= SHOWN_CHARGE && height > 2.2 && Math.abs(pos.z) > 2 && p.stamina > STAMINA.jump) {
            this.setFoot(p, "jump");
            p.recovery += PLAYER.jumpRecovery;
            p.stamina -= STAMINA.jump;
            return;
        }
        const reach = Math.hypot(pos.x + vel.x * lead - p.x, pos.z + vel.z * lead - p.z);
        if (reach > PLAYER.reach * PLAYER.sweetRatio && height < 2) {
            this.setFoot(p, "lunge");
            p.recovery += PLAYER.lungeRecovery * clamp(reach / PLAYER.lungeRange, 0, 1);
            p.stamina = Math.max(0, p.stamina - STAMINA.lunge);
        }
    }
    updateCharge(side, input) {
        const s = this.state;
        const p = s.players[side];
        if (s.lastHitter === side) p.charge = 0;
        else if (p.swing === "idle") {
            p.charge = clamp(p.charge + (input.prepare ? DT / PLAYER.chargeTime : -DT * 4), 0, 1);
        }
    }
    setFoot(p, foot) {
        if (p.foot === foot) return;
        p.foot = foot;
        p.footTime = 0;
    }
    updateBody(side) {
        const s = this.state;
        const p = s.players[side];
        const speed = Math.hypot(p.vx, p.vz);
        const effort = speed / PLAYER.maxSpeed;
        p.footTime += DT;
        p.burst = Math.max(0, p.burst - DT);
        p.stamina = clamp(p.stamina + (effort < 0.2 ? STAMINA.rest : -STAMINA.run * effort * effort) * DT, 0, 1);
        p.balance = clamp(p.balance + lerp(BALANCE.settled, BALANCE.running, clamp(effort * 1.2, 0, 1)) * DT, 0, 1);
        if (p.swing !== "idle" && (p.foot === "lunge" || p.foot === "jump")) return;
        if (p.foot === "split" && p.footTime < SPLIT.duration) return;
        if (speed < 0.5) this.setFoot(p, "ready");
        else this.setFoot(p, s.lastHitter === side ? "recover" : "move");
    }
    moveByInput(side, input) {
        const s = this.state;
        const p = s.players[side];
        const sign = signOf(side);
        const len = Math.max(1, Math.hypot(input.moveX, input.moveY));
        const right = input.moveX / len;
        const forward = input.moveY / len;
        let dirX = right * sign;
        let dirZ = -forward * sign;
        let speed = PLAYER.maxSpeed * fatigueScale(p.stamina) * directionScale(right, forward);
        if (p.swing === "recovery") speed *= PLAYER.recoverySpeedScale;
        else if (p.charge > 0.2) speed *= PLAYER.chargeSpeedScale;
        if ((p.swing === "windup" || p.swing === "active") && s.lastHitter !== side) {
            const dx = s.shuttle.pos.x - p.x;
            const dz = s.shuttle.pos.z - p.z;
            const dist = Math.hypot(dx, dz);
            if (sideOfZ(s.shuttle.pos.z) === side && dist > PLAYER.reach * PLAYER.sweetRatio && dist < PLAYER.lungeRange) {
                dirX = dx / dist;
                dirZ = dz / dist;
                speed = PLAYER.lungeSpeed * lerp(0.85, 1, fatigueScale(p.stamina));
            }
        }
        let accel = p.burst > 0 ? PLAYER.burstAccel : PLAYER.accel;
        if (p.foot === "split" && p.footTime < SPLIT.hop) accel *= 0.3;
        else if (Math.hypot(p.vx, p.vz) > PLAYER.chasseSpeed) accel *= PLAYER.crossAccel;
        accel *= lerp(0.6, 1, p.balance);
        this.movePlayer(side, dirX, dirZ, speed, accel);
    }
    movePlayer(side, dirX, dirZ, speed, accel = PLAYER.accel) {
        const p = this.state.players[side];
        const sign = signOf(side);
        const dvx = dirX * speed - p.vx;
        const dvz = dirZ * speed - p.vz;
        const dv = Math.hypot(dvx, dvz);
        const k = dv > 0 ? Math.min(1, accel * DT / dv) : 0;
        p.vx += dvx * k;
        p.vz += dvz * k;
        const limitX = COURT.singlesHalf + PLAYER.sideMargin;
        const x = clamp(p.x + p.vx * DT, -limitX, limitX);
        const depth = clamp((p.z + p.vz * DT) * sign, PLAYER.minNetDistance, COURT.halfLength + PLAYER.backMargin);
        p.vx = (x - p.x) / DT;
        p.vz = (depth * sign - p.z) / DT;
        p.x = x;
        p.z = depth * sign;
    }
    tryContact(side, input, events) {
        const s = this.state;
        const p = s.players[side];
        if (p.swing !== "active") return false;
        const { pos, vel } = s.shuttle;
        if (sideOfZ(pos.z) !== side || pos.y < PLAYER.minHeight || pos.y > (p.foot === "jump" ? PLAYER.jumpHeight : PLAYER.maxHeight)) {
            return false;
        }
        const dx = pos.x - p.x;
        const dz = pos.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist > PLAYER.reach) return false;
        const approaching = dx * (vel.x - p.vx) + dz * (vel.z - p.vz) < 0;
        const canWait = p.swingTime < PLAYER.active - DT * 2 && pos.y > 0.5;
        if (dist > PLAYER.reach * PLAYER.sweetRatio && approaching && canWait) return false;
        const jump = p.foot === "jump";
        const shot = input.shot === "auto" ? autoShot(pos, p.balance) : resolveShot(input.shot, pos);
        const feint = p.charge >= SHOWN_CHARGE && !isAttack(shot);
        const contact = this.contactQuality(p, dist, pos.y, Math.hypot(vel.x, vel.y, vel.z));
        const quality = clamp(contact.quality - (feint ? 0.1 : 0) - (jump ? 0.06 : 0), 0.05, 1);
        const extend = shot === "smash" ? p.charge * 0.65 : 0;
        const target = targetFor(side, shot, input.aimX, input.aimY + extend);
        const spread = lerp(1.35, 0.1, quality) * SHOT_SPECS[shot].risk;
        target.x += nextGaussian(s) * spread;
        target.z += nextGaussian(s) * spread;
        const sign = signOf(side);
        if (-target.z * sign < 0.35) target.z = -0.35 * sign;
        const marginError = nextGaussian(s) * lerp(0.3, 0.02, quality) * SHOT_SPECS[shot].risk;
        const drive = isAttack(shot) ? lerp(0.88, 1.12, p.charge) : 1;
        const power = clamp(input.power, 0, 1) * drive * lerp(0.7, 1, quality) * lerp(0.85, 1, nextRandom(s));
        const velocity = solveShot(shot, pos, target, power, marginError);
        p.balance = clamp(p.balance - contact.strain - (jump ? 0.15 : 0), 0, 1);
        this.launch(side, velocity, {
            shot,
            quality,
            serve: false,
            feint,
            jump
        }, events);
        return true;
    }
    contactQuality(p, dist, height, incoming) {
        const sweet = PLAYER.reach * PLAYER.sweetRatio;
        const stretch = clamp((dist - sweet) / (PLAYER.reach - sweet), 0, 1);
        const early = clamp((p.swingTime - 0.05) / (PLAYER.active - 0.05), 0, 1);
        const low = clamp((0.6 - height) / 0.5, 0, 1);
        const rushed = clamp((incoming - 7) / 9, 0, 1);
        const running = clamp(Math.hypot(p.vx, p.vz) / PLAYER.lungeSpeed, 0, 1);
        const tired = clamp((STAMINA.tiredBelow - p.stamina) / STAMINA.tiredBelow, 0, 1);
        const loss = 0.45 * stretch + 0.3 * early + 0.2 * low + 0.45 * rushed + 0.15 * running + 0.25 * tired + 0.5 * (1 - p.balance);
        const strain = 0.45 * stretch + 0.35 * low + 0.35 * rushed + 0.5 * running + (p.foot === "lunge" ? 0.15 : 0);
        return {
            quality: 1 - loss,
            strain
        };
    }
    launch(side, vel, hit, events) {
        const s = this.state;
        const p = s.players[side];
        const receiver = s.players[opponentOf(side)];
        s.shuttle.vel = vel;
        s.shuttle.mode = "flying";
        s.lastHitter = side;
        s.lastShot = hit.shot;
        s.rallyHits++;
        s.touchedNet = false;
        p.swing = "recovery";
        p.swingTime = 0;
        p.charge = 0;
        const split = !hit.feint && canSplit(receiver);
        receiver.burst = split ? PLAYER.burst : 0;
        if (split) {
            receiver.foot = "split";
            receiver.footTime = 0;
        }
        events.push({
            kind: "hit",
            side,
            ...hit,
            pos: {
                ...s.shuttle.pos
            },
            speed: Math.hypot(vel.x, vel.y, vel.z),
            split
        });
    }
}
