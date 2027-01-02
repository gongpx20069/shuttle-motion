import {MatchSession} from "./core/session.js";
import {AiController} from "./core/ai/aiController.js";
import {HumanController, ASSIST} from "./core/humanController.js";
import {opponentOf, signOf} from "./core/court.js";
import {predictFlight} from "./core/physics.js";
import {TICK_RATE} from "./core/constants.js";
import {forecastFlight} from "./core/intercept.js";
import {baseSpot} from "./core/footwork.js";
import {autoSteps} from "./motion.js?v=motion3";

const swingLead = .55;

export const sides = ["near","far"];
export const shotNames = {smash:"杀球",clear:"高远",drop:"吊球",hairpin:"放网",drive:"平抽",lob:"挑球",push:"推球"};
const strokes = {挑球:"lob",平推:"drive",高远:"clear",杀球:"smash",吊球:"drop",轻放:"hairpin",勾对角:"hairpin"};
const reasons = {out:"出界",net:"下网","service-fault":"发球违例",winner:"落地"};
export const receiver = s => s.phase === "serve" ? s.server :
    s.phase === "rally" ? opponentOf(s.lastHitter) : null;

class MotionPlayer {
    constructor(side) {
        this.side = side;
        this.moveX = this.moveY = 0;
        this.shot = "auto";
        this.aim = {x:0,y:0};
        // Holding in the stock controller auto-swings. Preparation must never hit by itself.
        this.holding = false;
        this.controls = new HumanController(side,this,{...ASSIST.easy,autoMove:0,buffer:4});
    }
    consumeSwing() {
        const pressed = this.pressed;
        this.pressed = false;
        return !!pressed;
    }
    queue(gesture,direction,fromCamera=false) {
        if (this.queued) return false;
        this.controls.assist.buffer = fromCamera ? swingLead : 4;
        this.shot = strokes[gesture];
        this.aim.x = direction * signOf(this.side) * .82;
        this.pressed = true;
        this.queued = gesture;
        return true;
    }
    poll(state) {
        const input = this.controls.poll(state);
        if (state.phase !== "rally") return input;
        const receiving = receiver(state) === this.side;
        const forecast = this.controls.forecast;
        const target = !receiving ? baseSpot(this.side,state.lastShot,state.shuttle.pos.x) :
            forecast?.outBy>.25 ? null : forecast?.best?.point;
        Object.assign(input,autoSteps(state.players[this.side],target,signOf(this.side),receiving));
        if (receiving) {
            input.prepare = !!this.high || this.queued === "杀球" || input.prepare;
            if (this.queued === "勾对角" || this.queued === "轻放") {
                const x = this.controls.forecast?.best?.point.x ?? state.shuttle.pos.x;
                const target = this.queued === "勾对角" ? -Math.sign(x)*.92 : Math.max(-.9,Math.min(.9,x/2));
                input.aimX = target*signOf(this.side);
            }
        }
        return input;
    }
}

export class Match {
    constructor(duel, difficulty="normal", seed=Math.floor(Math.random()*2147483647)) {
        this.duel = duel;
        this.names = {near:"P1",far:duel ? "P2" : "电脑"};
        this.players = {near:new MotionPlayer("near"),far:duel ? new MotionPlayer("far") : null};
        this.session = new MatchSession({target:7,cap:7},seed,{
            near:this.players.near, far:this.players.far ?? new AiController("far",difficulty,seed+1)
        });
        this.lastHit = "";
        this.events = [];
    }
    get state() { return this.session.state; }
    approach(side) {
        if (this.state.phase !== "rally" || side !== receiver(this.state)) return null;
        const human = this.players[side];
        if (human) return human.controls.forecast?.best;
        // The CPU keeps its own decision clock. Only predict its pose, never its inputs.
        const plan = this.cpuContact;
        return plan && {point:plan.point,time:(plan.tick-this.state.tick)/TICK_RATE};
    }
    atNet(i) {
        const side = sides[i];
        const point = this.players[side]?.controls.forecast?.best?.point;
        return receiver(this.state) === side && !!point && Math.abs(point.z)<2.6 && point.y<1.9 && Math.abs(point.x)>.35;
    }
    get cue() {
        const s = this.state;
        if (s.phase === "over") return `${this.names[s.winner]} 获胜 · 再来一局`;
        if (s.phase === "point") return `${this.names[s.lastPoint.winner]} 得分 · ${reasons[s.lastPoint.reason]}`;
        const side = receiver(s);
        const queued = this.players[side]?.queued;
        return `${this.names[side]} ${queued ? "已接收 · "+queued : s.phase === "serve" ? "发球" : "接球"}`;
    }
    get motionCue() {
        const side = receiver(this.state);
        if (this.state.phase!=="rally" || !this.players[side] || this.players[side].queued) return "";
        const time = this.approach(side)?.time;
        return `${this.names[side]} · ${time<=swingLead ? "现在挥拍" : "自动走位，先架拍"}`;
    }
    input(i,gesture,direction=0,fromCamera=false) {
        const side = sides[i];
        const player = this.players[side];
        const s = this.state;
        if (!player || !strokes[gesture]) return "当前模式不支持";
        if (gesture === "勾对角" && !this.atNet(i)) return "需在网前侧区接低球";
        if (receiver(s) !== side) {
            // A single-player stroke just before the computer hits belongs to the next ball.
            if (!fromCamera && !this.duel && i === 0 && receiver(s) === "far") {
                this.early = {gesture,direction,tick:s.tick};
                return "等待电脑出球";
            }
            return "未轮到你";
        }
        if (fromCamera && s.phase==="rally" && !player.queued) {
            const time = this.approach(side)?.time;
            if (time===undefined || time>swingLead) return "太早，请重新架拍";
        }
        return player.queue(gesture,direction,fromCamera) ? "已接收" : "本拍已锁定";
    }
    advance(dt) {
        this.events.length = 0;
        this.session.advance(dt,event => {
            this.events.push(event);
            if (event.kind === "hit") {
                if (!this.duel && event.side==="near") {
                    const best = forecastFlight(this.state,"far").best;
                    this.cpuContact = best && {point:best.point,tick:this.state.tick+best.time*TICK_RATE};
                }
                const player = this.players[event.side];
                const intent = player?.queued;
                let actual = event.serve ? (event.shot === "lob" ? "长发球" : "短发球") :
                    (event.jump && event.shot === "smash" ? "跳杀" : shotNames[event.shot]);
                if (!event.serve && event.shot === "hairpin") {
                    const landing = predictFlight(this.state.shuttle,4,2).at(-1);
                    if (landing && landing.z*event.pos.z<0 && landing.x*event.pos.x<0 &&
                        Math.abs(landing.x-event.pos.x)>1.35) actual = "勾对角";
                }
                event.actual = actual;
                const change = intent && actual !== intent ? `${intent} → ` : "";
                this.lastHit = `${this.names[event.side]} · ${change}${actual} · ${event.pos.y.toFixed(2)} 米`;
                if (player) player.queued = null;
                if (event.side === "far" && this.early && this.state.tick-this.early.tick <= .35*TICK_RATE) {
                    this.players.near.queue(this.early.gesture,this.early.direction);
                }
                this.early = null;
            }
            if (event.kind === "point" || event.kind === "over") {
                const missed = this.players[opponentOf(event.result?.lastHitter ?? this.state.lastHitter)];
                if (event.kind === "point" && missed?.queued && event.result.reason === "winner") {
                    this.lastHit = `${this.names[missed.side]} · 已接收${missed.queued}，未赶上击球点`;
                }
                this.early = null;
                for (const player of Object.values(this.players)) {
                    if (player) player.queued = player.pressed = null;
                }
            }
        });
    }
}
