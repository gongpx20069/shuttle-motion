// Match the Android detector's shoulder-relative units and mirrored direction.
export function arm(points, left, aspect) {
    if (!points) return null;
    const [s, other, e, w] = (left ? [11,12,13,15] : [12,11,14,16]).map(i => points[i]);
    if ([s, other, e, w].some(p => !p || p.visibility < .5)) return null;
    // Include depth so turning sideways does not magnify normal hand movement.
    const span = Math.hypot((s.x-other.x)*aspect, s.y-other.y,(s.z-other.z)*aspect);
    if (span <= .06) return null;
    return {x:(w.x-s.x)*aspect/span, y:(w.y-s.y)/span, depth:(s.z-w.z)*aspect/span,
        ex:(e.x-s.x)*aspect/span, ey:(e.y-s.y)/span, ed:(s.z-e.z)*aspect/span, points:[other,s,e,w]};
}

export const duelGap = .1;

export function slots(poses, duel) {
    if (!duel) return [poses[0]];
    return [1,-1].map(side => {
        const candidates = poses.filter(p => side * (p[11].x + p[12].x - 1) >= duelGap);
        return candidates.length === 1 ? candidates[0] : null;
    });
}

const stance = p => p.y < -.35 ? (p.ey < .34 && p.y < p.ey-.12 ? "高位" : null) :
    p.y > .35 ? "低位" : "身前";
const distance = (p,q) => Math.hypot(p.x-q.x,p.y-q.y);

// Coordinates are metres in court space. The adapter supplies a reachable
// intercept while receiving, or a recovery position after the shot.
export function autoSteps(player, target, sign, receiving) {
    if (!target) return {moveX:0,moveY:0};
    const dx = (target.x-player.x)*sign;
    const forward = (player.z-target.z)*sign;
    // Leave space in front of the hitting shoulder instead of running under the shuttle.
    const gap = !receiving ? 0 : target.y>1.8 ? .28 : Math.abs(target.z)<2.6 ? .42 : .18;
    const dy = forward-gap;
    const distance = Math.hypot(dx,dy);
    if (distance<.1) return {moveX:0,moveY:0};
    const scale = (receiving ? 1 : .7)/Math.max(.65,distance);
    return {moveX:dx*scale,moveY:dy*scale};
}

export class MotionInput {
    detectors = [new Detector(),new Detector()];
    reset(index) {
        if (index===undefined) this.detectors.forEach(d => d.reset());
        else this.detectors[index].reset();
    }
    frame({poses,ms},aspect,hands,atNet) {
        return slots(poses,hands.length===2).map((pose,i) => {
            const p = arm(pose,hands[i],aspect);
            const detector = this.detectors[i];
            const swing = detector.update(p,ms,atNet[i]);
            const present = pose?.[11]?.visibility>=.5 || pose?.[12]?.visibility>=.5;
            const phase = !p ? (present ? "请露出肩肘腕" : "请入镜") :
                detector.ready ? detector.ready+(detector.start ? "挥拍" : "准备") :
                ms<detector.until ? "收拍" : "等待动作";
            return {points:p?.points,present,high:detector.ready==="高位",phase,swing};
        });
    }
}

export class Detector {
    constructor(racketGestures=false) {
        this.racketGestures = racketGestures;
    }
    reset() {
        this.prev = this.anchor = this.ready = this.start = this.extension = null;
        this.slice = null;
        this.until = 0;
    }
    update(p, ms, net=false) {
        if (!p || !this.prev || ms <= this.prev.ms || ms-this.prev.ms > 180) this.reset();
        if (!p) return;
        p.ms = ms;
        const prev = this.prev ?? p;
        this.prev = p;
        if (ms < this.until) return;
        const a = this.anchor ??= p;
        const pose = stance(p);
        if (!this.ready) {
            if (stance(a)==="身前" && pose && pose!=="高位" && ms>a.ms &&
                (distance(a,p)>.12 || p.depth-a.depth>.15)) {
                this.ready = "身前";
            } else if (!pose || pose !== stance(a) || distance(a,p) > .2) {
                this.anchor = p;
                return;
            } else if (ms-a.ms >= 65) {
                this.ready = pose;
                this.anchor = p;
                return;
            } else return;
        }
        const dx = p.x-a.x, dy = p.y-a.y, forward = p.depth-a.depth;
        const elbow = Math.hypot(p.ex-a.ex,p.ey-a.ey);
        const extended = Math.hypot(p.x,p.y)-Math.hypot(a.x,a.y) > .18 || forward > .22;
        if (!this.start) {
            if (distance(p,a) < .13 && forward < .2) return;
            this.start = prev;
            this.peak = 0;
        }
        this.peak = Math.max(this.peak, distance(p,prev)*1000/Math.max(1,ms-prev.ms));
        const elapsed = ms-this.start.ms;
        const high = this.ready === "高位";
        if (elapsed > 440 || (!high && (p.y<-.35 || (a.ey-p.ey > .22 && p.ey < .34 && dy < -.24)))) {
            this.reset();
            this.prev = this.anchor = p;
            return;
        }
        if (elapsed < 55) return;
        let shot;
        if (high) {
            // The reach before a steep smash can look like a clear for one camera frame.
            const top = this.extension ?? a;
            const down = p.y-top.y;
            const downSpeed = down*1000/Math.max(1,ms-(this.extension?.ms ?? this.start.ms));
            const snap = down-(p.ey-top.ey);
            if (down > .5 && downSpeed >= 4.2 && snap>.2) shot = "杀球";
            else if (this.racketGestures && down>.26 && down<=.5 && this.peak>=4.2 &&
                snap>.15 && prev.y-top.y>.23 && Math.abs(p.y-prev.y)<.08) shot = "点杀";
            else if (elapsed >= 115 && down > .23 && downSpeed < 4.2 &&
                snap>.1 && (forward > .1 || elbow > .08 || this.extension)) shot = "吊球";
            else if (this.extension && ms-top.ms >= 85 && down < .2) shot = "高远";
            else if (!this.extension && ((dy < -.34 && extended && (elbow > .1 || forward > .22)) ||
                (forward > .46 && Math.abs(dy) < .28 && elbow > .12))) this.extension = p;
        } else {
            const sweep = dx-(p.ex-a.ex);
            const press = dy-(p.ey-a.ey);
            const thrust = forward-(p.ed-a.ed);
            const tuck = p.ey-a.ey > .07 && (a.ed-p.ed > .05 || Math.abs(a.ex)-Math.abs(p.ex) > .05);
            if (this.racketGestures && dy>.12 && Math.abs(sweep)>.1 && Math.abs(dx)>.13 && Math.abs(dx)<.46 && dy<.42) {
                if (!this.slice || Math.abs(dx)>Math.abs(this.slice.dx)) this.slice = {dx,dy};
            }
            if (this.slice && (this.slice.dx-dx)*Math.sign(this.slice.dx)>.1 && this.slice.dy-dy>.06) {
                shot = "搓球";
            } else if (this.slice && elapsed<230) return;
            else if (a.depth > .22 && tuck && Math.abs(sweep) > .18 && Math.abs(dy) < .32) {
                if (net) shot = "勾对角";
            }
            else if (this.racketGestures && dy>.38 && press>.22 && this.peak>=4.2 && Math.abs(dx)<.32) shot = "下压";
            else if (dy < -.48 && p.ey > .15 && (extended || Math.abs(dx) > .28)) shot = "挑球";
            else if ((Math.abs(dx) > .36 && Math.abs(sweep)>.18 && Math.abs(dy) < .33) ||
                (forward > .32 && thrust>.12 && elbow > .08 && Math.abs(dy) < .28)) shot = "平推";
            else if (elapsed >= 110 && this.peak < 4.2 &&
                ((dy > .26 && press>.12) || (forward > .2 && thrust>.08 && elbow > .06))) shot = "轻放";
        }
        if (!shot) return;
        const direction = shot==="搓球" ? -Math.sign(this.slice.dx) : Math.abs(dx)<.28 ? 0 : -Math.sign(dx);
        this.reset();
        this.until = ms+260;
        return {shot, direction};
    }
}
