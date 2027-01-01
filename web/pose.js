import {MathUtils, Vector3} from "./three.module.min.js";

const {clamp,lerp,damp,smoothstep} = MathUtils;
const v = (x,y,z) => new Vector3(x,y,z);

// Work in player space: -Z faces the net. The hitting side is +X until mirrored.
export class StrokePose {
    turn = 0;
    load = 0;
    reach = 0;
    net = 0;
    lift = 0;
    age = Infinity;
    speed = 0;
    stride = 0;
    look = 0;
    split = 0;
    serve = 0;
    feet = [null,null];
    constructor(far) {
        this.sign = far ? -1 : 1;
    }
    update(p,ball,dt,hit,left,high,approach,serving,committed) {
        const hand = left ? -1 : 1;
        this.age += dt;
        if (hit) {
            this.hit = hit;
            this.age = 0;
        }
        const finish = this.hit?.shot==="hairpin" ? .28 : .46;
        const following = this.age < finish;
        const follow = 1-smoothstep(this.age,finish*.42,finish);
        const active = p.swing==="windup" || p.swing==="active";
        const contact = following ? this.hit.pos : approach?.point ?? ball;
        const time = active ? Math.max(0,.06-p.swingTime)*(p.swing==="windup" ? 1 : 0) : approach?.time ?? Infinity;
        const overhead = contact.y>1.82 && !serving;
        const attacking = !!approach && overhead && time<1.35;
        const start = !following && !serving && (high || attacking || (p.charge>.12 && overhead));
        // Transfer weight before the shoulder uncoils; keep the elbow back until the last part.
        const remaining = committed || active ? time : Infinity;
        const hips = following ? 1 : 1-smoothstep(remaining,.065,.25);
        const shoulders = following ? 1 : 1-smoothstep(remaining,.015,.18);
        const step = following ? 1 : 1-smoothstep(remaining,0,.21);
        const forward = following ? smoothstep(this.age,0,.16)*follow : 0;
        this.turn = damp(this.turn,start ? 1 : 0,start ? 12 : 8,dt);
        this.load = damp(this.load,start && !active ? 1 : 0,14,dt);
        this.speed = damp(this.speed,Math.min(1,Math.hypot(p.vx,p.vz)/4),16,dt);
        this.stride += dt*this.speed*19;
        this.split = damp(this.split,p.foot==="split" ? 1 : 0,23,dt);
        this.serve = damp(this.serve,serving && !active ? 1 : 0,18,dt);
        const low = !serving && contact.y<1.65 && Math.abs(contact.z)<2.8;
        const lunging = low && (following ? !this.hit.serve : (active || !!approach));
        this.net = damp(this.net,lunging ? (following ? follow : 1-smoothstep(time,.04,.46)) : 0,16,dt);
        const jump = following ? this.hit.jump : p.foot==="jump" ||
            (committed==="杀球" && contact.y>2.2 && Math.abs(contact.z)>2 && p.charge>=.5 && p.stamina>.05);
        const airborne = jump ? (following ? 1-smoothstep(this.age,0,.29) : 1-smoothstep(time,0,.17)) : 0;
        this.lift = damp(this.lift,airborne*.36,32,dt);
        const release = following ? follow : (1-smoothstep(remaining,.012,overhead ? .135 : .11));
        this.reach = hit ? 1 : following ? follow : damp(this.reach,release,38,dt);
        this.back = this.turn*(1-shoulders);
        this.coil = this.load*(1-hips);
        this.pass = (overhead ? .55 : .22)*forward;
        this.chest = hand*(-.08-1.19*this.back+.39*shoulders*(following ? follow : this.turn)+this.pass*.5);
        this.pelvis = hand*(-.06-.8*this.coil+.36*hips*(following ? follow : this.turn)+this.pass*.33);
        this.stagger = this.turn*(1-step)-forward*.74;
        this.dip = .065+.05*this.speed+.053*this.split+.17*this.net+.038*this.coil
            -.095*this.reach*(overhead ? 1 : 0)+.065*(jump && following ? Math.sin(Math.PI*smoothstep(this.age,.19,.43)) : 0);
        this.lean = -.08-.06*this.speed-.27*this.net+.16*this.back-.16*this.pass;
        this.look = damp(this.look,Math.atan2((p.x-ball.x)*this.sign,Math.max(2,Math.abs(p.z-ball.z))),12,dt);
        this.target = contact;
        this.finish = following ? smoothstep(this.age,0,finish*.53) : 0;
        this.swing = following ? follow : 0;
        this.acceleration = following ? 0 : shoulders*(1-release);
        this.hand = hand;
    }
    foot(d,p,dt) {
        const r = d*this.hand;
        const phase = this.stride+(d<0 ? Math.PI : 0);
        const stride = Math.sin(phase)*.29*(1-this.net);
        const lift = Math.max(0,Math.cos(phase))*this.speed*(1-this.net);
        const stable = .225+.055*this.speed+.065*this.split-.09*Math.abs(this.stagger);
        const goal = v(d*stable+stride*this.sign*p.vx/4,
            .095+.17*lift+.048*Math.sin(Math.PI*Math.abs(this.stagger)),
            r*(.045+.29*this.stagger)+stride*this.sign*p.vz/4);
        goal.z = lerp(goal.z,r>0 ? -.59 : .44,this.net);
        goal.x += this.net*this.sign*(this.target.x-p.x)*.34;
        const index = d>0 ? 1 : 0;
        const foot = this.feet[index] ??= goal.clone();
        foot.lerp(goal,1-Math.exp(-32*dt));
        return foot;
    }
    arm(d,shoulder,p) {
        const striking = d===this.hand;
        const hand = v(d*.17,-.2,-.37);
        const axis = v(d*.24,.79,-.56);
        const bend = v(d*.7,-.52,.62);
        if (!striking) {
            hand.lerp(v(d*.09,.42,-.42),this.back);
            hand.lerp(v(d*.19,-.21,.36),this.net);
            hand.lerp(v(d*.04,-.27,-.26),this.swing);
            hand.lerp(v(0,-.23,-.36),this.serve);
        } else {
            // Shoulder-height upper arm drawn behind the chest, forearm upright.
            hand.lerp(v(d*.18,.31,.29),this.back);
            bend.lerp(v(d*.52,-.76,.92),this.back);
            axis.lerp(v(-d*.27,.94,.22),this.back);
            hand.lerp(v(d*.27,.36,.13),this.acceleration);
            axis.lerp(v(-d*.25,-.04,.96),this.acceleration);
            hand.lerp(v(d*.12,-.06,-.54),this.net);
            axis.lerp(v(d*.24,.24,-.94),this.net);
            hand.lerp(v(-d*.12,-.26,-.31),this.serve);
            axis.lerp(v(-d*.63,-.74,-.19),this.serve);
            const to = v((this.target.x-p.x)*this.sign,this.target.y-this.lift,(this.target.z-p.z)*this.sign).sub(shoulder);
            const distance = to.length();
            const contact = to.normalize();
            const weight = Math.max(this.reach,this.swing);
            const end = this.hit?.shot;
            const cross = this.hit?.actual==="勾对角";
            const finish = end==="smash" ? v(-d*.66,-.64,-.39) :
                end==="clear" ? v(-d*.62,-.12,-.77) : end==="drop" ? v(-d*.12,.02,-.99) :
                end==="lob" ? v(d*.14,.82,-.56) : cross ? v(-Math.sign(this.target.x)*this.sign*.82,.07,-.56) :
                v(d*.15,.14,-.96);
            const wrist = contact.clone().multiplyScalar(clamp(distance-.57,.18,.675));
            wrist.lerp(finish.clone().multiplyScalar(cross ? .32 : .54),this.finish);
            hand.lerp(wrist,weight);
            axis.lerp(contact.lerp(finish,this.finish).normalize(),weight);
        }
        // Two equal length bones: project the elbow guide onto the arm's normal plane.
        const length = hand.length();
        const direction = hand.clone().normalize();
        bend.addScaledVector(direction,-bend.dot(direction)).normalize();
        const elbow = hand.clone().multiplyScalar(.5).addScaledVector(bend,Math.sqrt(Math.max(0,.34**2-length**2/4)));
        return {hand:hand.add(shoulder),elbow:elbow.add(shoulder),axis:axis.normalize()};
    }
}
