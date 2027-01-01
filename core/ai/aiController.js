import { DT, PLAYER, SHOWN_CHARGE } from "../constants.js";
import { opponentOf, signOf } from "../court.js";
import { baseSpot } from "../footwork.js";
import { forecastFlight } from "../intercept.js";
import { clamp } from "../math.js";
import { nextGaussian, nextRandom } from "../rng.js";
import { isAttack } from "../shots.js";
import { IDLE_INPUT } from "../types.js";
import { AI_PROFILES } from "./profiles.js";
import { evaluateShots, pickShot } from "./tactics.js";
const DECIDE = 0.46;
const FOOLED = 0.2;
export class AiController {
    side;
    mode = "home";
    profile;
    rng;
    seenHits = 0;
    timer = 0;
    forecast = null;
    swingAt = 0;
    choice = null;
    preparing = false;
    recent = null;
    shown = 0;
    doubt = 0;
    input = {
        ...IDLE_INPUT
    };
    constructor(side, difficulty, seed){
        this.side = side;
        this.profile = typeof difficulty === "string" ? AI_PROFILES[difficulty] : difficulty;
        this.rng = {
            rng: seed | 0
        };
    }
    poll(state) {
        const input = this.input;
        input.swing = false;
        input.prepare = false;
        input.moveX = 0;
        input.moveY = 0;
        this.timer -= DT;
        if (state.phase === "serve") {
            this.pollServe(state);
            return input;
        }
        if (state.phase !== "rally") {
            this.mode = "home";
            this.seenHits = 0;
            return input;
        }
        if (state.rallyHits !== this.seenHits) {
            this.seenHits = state.rallyHits;
            if (state.lastHitter === this.side) this.mode = "home";
            else {
                this.mode = "react";
                this.timer = this.profile.reaction * (0.8 + nextRandom(this.rng) * 0.4) * (state.rallyHits === 1 ? 0.7 : 1);
                this.readRival(state);
            }
            this.shown = 0;
        } else if (state.lastHitter === this.side) this.shown = state.players[opponentOf(this.side)].charge;
        switch(this.mode){
            case "react":
                if (this.timer <= 0) this.plan(state);
                break;
            case "chase":
                this.chase(state);
                break;
            case "swing":
                if (state.players[this.side].swing === "idle") this.plan(state);
                break;
            case "home":
                this.moveToward(state, this.homeSpot(state), this.profile.recovery);
                break;
            case "leave":
            case "serve":
                break;
        }
        return input;
    }
    pollServe(state) {
        if (state.server !== this.side) {
            this.mode = "home";
            return;
        }
        if (this.mode !== "serve") {
            this.mode = "serve";
            this.timer = 0.75 + nextRandom(this.rng) * 0.5;
            this.input.shot = nextRandom(this.rng) < 0.35 ? "drop" : "clear";
            this.input.aimX = nextGaussian(this.rng) * 0.35;
            this.input.aimY = 0;
        }
        if (this.timer <= 0) {
            this.input.swing = true;
            this.timer = 1;
        }
    }
    plan(state) {
        const forecast = forecastFlight(state, this.side, this.profile.speed);
        this.forecast = forecast;
        const seenOutBy = forecast.outBy + nextGaussian(this.rng) * this.profile.judge;
        if (forecast.out && seenOutBy > 0.12) {
            this.mode = "leave";
            return;
        }
        if (!forecast.best) {
            this.mode = "home";
            return;
        }
        this.mode = "chase";
        this.choice = null;
        this.timer = forecast.best.time;
        this.swingAt = PLAYER.windup + 0.03 + nextGaussian(this.rng) * this.profile.timing;
    }
    chase(state) {
        const best = this.forecast?.best;
        if (!best) return;
        const p = state.players[this.side];
        const distance = Math.hypot(best.point.x - p.x, best.point.z - p.z);
        const pace = distance / Math.max(0.1, this.timer - 0.3) / (PLAYER.maxSpeed * this.profile.speed);
        this.moveToward(state, best.point, clamp(pace * 1.2, 0.6, 1), PLAYER.reach * 0.3);
        const settled = distance < PLAYER.reach * 0.6;
        if (!this.choice && settled && this.timer <= DECIDE) this.decideShot(state, best.point);
        this.input.prepare = this.choice !== null && this.preparing;
        if (this.timer <= this.swingAt) {
            if (!this.choice) this.decideShot(state, best.point);
            this.input.swing = true;
            this.mode = "swing";
        }
    }
    decideShot(state, contact) {
        const choice = pickShot(evaluateShots(state, this.side, contact, this.profile, this.recent), this.profile.temperature, this.rng);
        this.choice = choice;
        this.recent = choice.shot;
        const me = state.players[this.side];
        const able = me.balance > 0.6 && me.stamina > 0.3;
        this.preparing = able && nextRandom(this.rng) < (isAttack(choice.shot) ? this.profile.show : this.profile.feint);
        this.input.shot = choice.shot;
        this.input.aimX = clamp(choice.aimX + nextGaussian(this.rng) * this.profile.aim, -1.25, 1.25);
        this.input.aimY = clamp(choice.aimY + nextGaussian(this.rng) * this.profile.aim, -1, 1.2);
        this.input.power = this.profile.power;
    }
    readRival(state) {
        if (this.shown < SHOWN_CHARGE) return;
        if (isAttack(state.lastShot)) {
            this.timer += FOOLED * 0.3 * this.doubt;
            this.doubt = Math.max(0, this.doubt - 0.15);
        } else {
            this.timer += FOOLED * (1 - this.doubt);
            this.doubt = Math.min(this.profile.wary, this.doubt + 0.3);
        }
    }
    homeSpot(state) {
        const base = baseSpot(this.side, state.lastShot, state.shuttle.pos.x);
        if (this.shown > 0.3) base.z += 0.55 * (1 - this.doubt) * signOf(this.side);
        return base;
    }
    moveToward(state, target, effort, stopWithin = 0.12) {
        const p = state.players[this.side];
        const dx = target.x - p.x;
        const dz = target.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < stopWithin) return;
        const scale = this.profile.speed * effort * Math.min(1, dist / 0.35) / dist;
        const sign = signOf(this.side);
        this.input.moveX = dx * scale * sign;
        this.input.moveY = -dz * scale * sign;
    }
}
