import { DT, PLAYER, SERVE } from "./constants.js";
import { signOf } from "./court.js";
import { baseSpot } from "./footwork.js";
import { forecastFlight } from "./intercept.js";
import { clamp } from "./math.js";
import { IDLE_INPUT } from "./types.js";
export const ASSIST = {
    easy: {
        autoMove: 0.95,
        steer: 0.35,
        buffer: 0.6
    },
    normal: {
        autoMove: 0.75,
        steer: 0.25,
        buffer: 0.32
    },
    hard: {
        autoMove: 0.45,
        steer: 0.1,
        buffer: 0.16
    }
};
const DEAD_ZONE = 0.18;
const REFRESH_TICKS = 10;
const AIM_WINDOW = 0.45;
const HOLD_LATE = 0.07;
export class HumanController {
    side;
    intent;
    assist;
    forecast = null;
    forecastHit = -1;
    refresh = 0;
    buffered = 0;
    latched = false;
    spent = false;
    input = {
        ...IDLE_INPUT
    };
    constructor(side, intent, assist){
        this.side = side;
        this.intent = intent;
        this.assist = assist;
    }
    poll(state) {
        const { input, intent } = this;
        let pressed = intent.consumeSwing();
        if (this.spent && (pressed || !intent.holding)) {
            pressed = false;
            this.spent = false;
        }
        input.moveX = intent.moveX;
        input.moveY = intent.moveY;
        input.aimX = clamp(intent.aim ? intent.aim.x : intent.moveX * 1.05, -1, 1);
        input.aimY = clamp(intent.aim ? intent.aim.y : intent.moveY, -1, 1);
        input.shot = intent.holding || this.spent ? "smash" : intent.shot;
        input.swing = false;
        input.prepare = false;
        const incoming = state.phase === "rally" && state.lastHitter !== this.side;
        this.updateForecast(state, incoming);
        if (state.phase === "serve") {
            if (pressed) this.buffered = 1;
            input.swing = this.buffered > 0 && state.phaseTime >= SERVE.minWait;
            return input;
        }
        if (state.phase !== "rally") {
            this.buffered = 0;
            this.latched = false;
            return input;
        }
        if (state.rallyHits === 1 && !incoming) this.buffered = 0;
        const charge = state.players[this.side].charge;
        if (pressed) {
            this.buffered = this.assist.buffer + DT;
            this.latched = charge > 0;
        }
        if (this.buffered > 0) {
            this.buffered -= DT;
            if (this.shouldSwingNow(state, incoming) || this.buffered <= 0) {
                input.swing = true;
                this.buffered = 0;
            }
        } else if (intent.holding && !this.spent && this.holdExpired()) {
            input.swing = true;
            this.spent = true;
            input.shot = "smash";
        }
        input.prepare = incoming && (intent.holding && !this.spent || this.latched && this.buffered > 0 || input.swing);
        this.applyMoveAssist(state, incoming);
        return input;
    }
    holdExpired() {
        const best = this.forecast?.best;
        return !!best && !this.forecast?.out && best.time <= PLAYER.windup - HOLD_LATE;
    }
    updateForecast(state, incoming) {
        if (!incoming) {
            this.forecast = null;
            this.forecastHit = -1;
            return;
        }
        const best = this.forecast?.best;
        const locked = this.forecastHit === state.rallyHits && best && Math.abs(best.time) < 0.12;
        if (!locked && (this.forecastHit !== state.rallyHits || --this.refresh <= 0)) {
            this.forecastHit = state.rallyHits;
            this.refresh = REFRESH_TICKS;
            this.forecast = forecastFlight(state, this.side);
        } else if (best) best.time -= DT;
    }
    shouldSwingNow(state, incoming) {
        if (!incoming) return false;
        const { pos } = state.shuttle;
        const p = state.players[this.side];
        const lead = PLAYER.windup + 0.04;
        const best = this.forecast?.best;
        if (!best || best.time <= lead) return true;
        const x = pos.x + state.shuttle.vel.x * lead;
        const y = pos.y + state.shuttle.vel.y * lead;
        const z = pos.z + state.shuttle.vel.z * lead;
        const near = Math.hypot(x - p.x, z - p.z) < PLAYER.reach * 0.8;
        return near && y < PLAYER.maxHeight && z * signOf(this.side) > 0;
    }
    applyMoveAssist(state, incoming) {
        const { input, assist } = this;
        const p = state.players[this.side];
        const sign = signOf(this.side);
        const manual = Math.hypot(input.moveX, input.moveY);
        const idle = manual < DEAD_ZONE;
        let { x: goalX, z: goalZ } = baseSpot(this.side, state.lastShot, state.shuttle.pos.x);
        let strength = idle ? assist.autoMove * 0.7 : 0;
        if (incoming) {
            const best = this.forecast?.best;
            if (!best || (this.forecast?.outBy ?? 0) > 0.25) return;
            goalX = best.point.x;
            goalZ = best.point.z;
            strength = idle ? assist.autoMove : assist.steer;
        }
        const dx = goalX - p.x;
        const dz = goalZ - p.z;
        const dist = Math.hypot(dx, dz);
        if (incoming && !idle && (this.forecast?.best?.time ?? Infinity) < AIM_WINDOW) {
            if (dist < 0.1) {
                input.moveX = input.moveY = 0;
                return;
            }
            const toX = dx / dist * sign;
            const toY = -dz / dist * sign;
            const chasing = input.moveX * toX + input.moveY * toY > 0.3;
            const pull = (chasing ? 1 : Math.max(0.6, assist.autoMove)) * Math.min(1, dist / 0.4);
            input.moveX = toX * pull;
            input.moveY = toY * pull;
            return;
        }
        if (dist < 0.3) return;
        const pull = strength * Math.min(1, dist / 0.7);
        const x = (idle ? 0 : input.moveX) + dx / dist * sign * pull;
        const y = (idle ? 0 : input.moveY) - dz / dist * sign * pull;
        const len = Math.max(1, Math.hypot(x, y));
        input.moveX = x / len;
        input.moveY = y / len;
    }
}
