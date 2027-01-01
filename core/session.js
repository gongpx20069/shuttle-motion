import { DT } from "./constants.js";
import { Simulation } from "./simulation.js";
const MAX_STEPS = 12;
export class MatchSession {
    controllers;
    sim;
    previous;
    alpha = 0;
    accumulator = 0;
    constructor(rules, seed, controllers, firstServer = "near"){
        this.controllers = controllers;
        this.sim = new Simulation(rules, seed, firstServer);
        const { near, far } = this.sim.state.players;
        this.previous = {
            shuttle: {
                ...this.sim.state.shuttle.pos
            },
            near: {
                x: near.x,
                z: near.z
            },
            far: {
                x: far.x,
                z: far.z
            }
        };
    }
    get state() {
        return this.sim.state;
    }
    advance(seconds, onEvent) {
        this.accumulator = Math.min(this.accumulator + seconds, DT * MAX_STEPS);
        while(this.accumulator >= DT){
            this.accumulator -= DT;
            this.tick(onEvent);
        }
        this.alpha = this.accumulator / DT;
    }
    tick(onEvent) {
        const { state } = this.sim;
        Object.assign(this.previous.shuttle, state.shuttle.pos);
        for (const side of [
            "near",
            "far"
        ]){
            this.previous[side].x = state.players[side].x;
            this.previous[side].z = state.players[side].z;
        }
        const inputs = {
            near: this.controllers.near.poll(state),
            far: this.controllers.far.poll(state)
        };
        for (const event of this.sim.step(inputs))onEvent(event);
    }
}
