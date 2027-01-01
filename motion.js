// Match the Android detector's shoulder-relative units and mirrored direction.
export function arm(points, left, aspect) {
    if (!points) return null;
    const [s, other, e, w] = (left ? [11,12,13,15] : [12,11,14,16]).map(i => points[i]);
    if ([s, other, e, w].some(p => !p || p.visibility < .5)) return null;
    const span = Math.hypot((s.x-other.x)*aspect, s.y-other.y);
    if (span <= .06) return null;
    return {x:(w.x-s.x)*aspect/span, y:(w.y-s.y)/span, depth:(s.z-w.z)*aspect/span,
        ex:(e.x-s.x)*aspect/span, ey:(e.y-s.y)/span, ed:(s.z-e.z)*aspect/span, points:[other,s,e,w]};
}

export function slots(poses, duel) {
    if (!duel) return [poses[0]];
    return [1,-1].map(side => {
        const candidates = poses.filter(p => side * (p[11].x + p[12].x - 1) >= .1);
        return candidates.length === 1 ? candidates[0] : null;
    });
}

const stance = p => p.y < -.35 && p.ey < .34 && p.y < p.ey-.12 ? "高位" : p.y > .35 ? "低位" : "身前";
const distance = (p,q) => Math.hypot(p.x-q.x,p.y-q.y);
export class Detector {
    reset() {
        this.prev = this.anchor = this.ready = this.start = this.extension = null;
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
            if (pose !== stance(a) || distance(a,p) > .2) this.anchor = p;
            else if (ms-a.ms >= 65) {
                this.ready = pose;
                this.anchor = p;
            }
            return;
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
        if (elapsed > 440 || (!high && (pose === "高位" || (a.ey-p.ey > .22 && p.ey < .34 && dy < -.24)))) {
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
            if (down > .5 && downSpeed >= 4.2) shot = "杀球";
            else if (elapsed >= 115 && down > .23 && downSpeed < 4.2 &&
                (forward > .1 || elbow > .08 || this.extension)) shot = "吊球";
            else if (this.extension && ms-top.ms >= 85 && down < .2) shot = "高远";
            else if (!this.extension && ((dy < -.34 && extended && (elbow > .1 || forward > .22)) ||
                (forward > .46 && Math.abs(dy) < .28 && elbow > .12))) this.extension = p;
        } else {
            const sweep = dx-(p.ex-a.ex);
            const tuck = p.ey-a.ey > .07 && (a.ed-p.ed > .05 || Math.abs(a.ex)-Math.abs(p.ex) > .05);
            if (net && a.depth > .22 && tuck && Math.abs(sweep) > .18 && Math.abs(dy) < .32) shot = "勾对角";
            else if (dy < -.48 && p.ey > .15 && (extended || Math.abs(dx) > .28)) shot = "挑球";
            else if ((Math.abs(dx) > .46 && Math.abs(dy) < .33) ||
                (forward > .38 && elbow > .1 && Math.abs(dy) < .28)) shot = "平推";
            else if (elapsed >= 110 && this.peak < 4.2 && (dy > .26 || (forward > .2 && elbow > .06))) shot = "轻放";
        }
        if (!shot) return;
        this.reset();
        this.until = ms+260;
        return {shot, direction: Math.abs(dx) < .28 ? 0 : -Math.sign(dx)};
    }
}
