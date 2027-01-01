// Appended to the pinned game module to share its existing input pipeline.
(() => {
    let pending = 0;
    let result;
    let enabled = false;
    let assisted;
    let previousAssist;
    let lastPath;
    let overhead = false;
    let plannedPath;
    let motionInput;
    const supported = game => !game.placement && !game.lesson && !game.course && !Ie;
    const restore = () => {
        if (assisted) assisted.setting.assist = previousAssist;
        assisted = lastPath = plannedPath = motionInput = undefined;
    };
    const canAttack = game => game.phase === "flight" && game.playerTurn &&
        game.catchAt && !game.out && !game.netBound && !game.queued &&
        !game.near.jump && !game.near.dash && !game.near.locked && game.remaining > .18;

    // Only move the interception earlier if the player can reach it after reacting.
    const reachable = (game, x, z, time) => {
        const player = game.near;
        const { speed, acceleration } = player.ability;
        const seconds = time - Math.max(game.reaction, game.age + player.recovery);
        if (seconds <= 0) return false;
        const ramp = Math.min(seconds, speed / acceleration);
        const travel = .5 * acceleration * ramp * ramp + speed * (seconds - ramp);
        return Math.hypot(x - player.x, z - player.z) <= travel + .18;
    };
    const prepareAttack = game => {
        if (!canAttack(game) || plannedPath === game.path) return;
        plannedPath = game.path;
        let best = game.catchAt;
        for (const sample of game.path) {
            if (sample.t >= game.catchAt.t) break;
            const { x, y, z } = sample.p;
            if (sample.t < game.age + .18 || z < .35 || y < 1.92 || y > 2.52 || y <= best.p.y) continue;
            const targetX = x - Math.sign(x - game.near.x || 1) * .36;
            if (!reachable(game, targetX, z + .27, sample.t)) continue;
            best = sample;
            game.target.set(targetX, 0, z + .27);
        }
        game.catchAt = best;
    };
    const tryJump = game => {
        if (!canAttack(game) || !game.canJump || game.catchAt.p.y < 1.92 ||
            game.catchAt.p.z < 2.05 || game.near.ability.energy < .24) return false;
        const original = game.catchAt;
        const target = game.target.clone();
        if (!game.requestJump()) return false;
        const { p, t } = game.catchAt;
        if (p.y > original.p.y + .05 && p.z >= 2.05 &&
            reachable(game, game.target.x, game.target.z, t)) return true;
        // requestJump schedules takeoff; undo an unhelpful plan before the next tick.
        game.near.jump = null;
        game.catchAt = original;
        game.target.copy(target);
        return false;
    };
    const assist = game => {
        if (assisted !== game) {
            restore();
            assisted = game;
            previousAssist = game.setting.assist;
            game.setting.assist = 0;
        }
        game.steering.x = game.steering.z = 0;
        if (overhead) prepareAttack(game);
        // The original rescue planner simulates the flight. Run it once per incoming shot.
        if (game.phase === "flight" && game.playerTurn && game.catchAt && game.path !== lastPath) {
            lastPath = game.path;
            game.assistDash();
        }
    };
    const canReach = Hl.prototype.canReach;
    Hl.prototype.canReach = function (player, point) {
        if (canReach.call(this, player, point)) return true;
        if (!enabled || this !== yt || player !== this.near || !motionInput ||
            this.queued !== motionInput || !supported(this) || this.out || this.netBound) return false;
        const height = point.y - player.lift;
        const behind = Math.max(0, point.z - player.z);
        return this.remaining >= -.21 && height >= .25 && height <= 2.565 && behind < .34 &&
            Math.hypot(player.x - point.x, player.z - point.z) <= Nm(height, behind, player.ability.tired) + .14;
    };
    const advance = Hl.prototype.advance;
    Hl.prototype.advance = function (dt) {
        if (enabled && this === yt && supported(this)) assist(this);
        return advance.call(this, dt);
    };
    globalThis.shuttleMotionEnable = value => {
        enabled = value;
        if (enabled && yt && supported(yt)) assist(yt);
        if (!enabled) {
            overhead = false;
            restore();
            globalThis.shuttleMotionCancel();
        }
    };
    globalThis.shuttleMotionOverhead = ready => {
        overhead = enabled && ready;
    };
    const active = (game) => yt === game && !Ie && !Dn && !Ki && !Yo &&
        !Rc.blocked && document.visibilityState === "visible";

    globalThis.shuttleMotionCancel = () => {
        cancelAnimationFrame(pending);
        pending = 0;
        result = null;
    };
    globalThis.shuttleMotionResult = () => result;

    globalThis.shuttleMotionSwing = (stroke, direction = 0) => {
        globalThis.shuttleMotionCancel();
        const game = yt;
        if (!game) return "no-game";
        if (!supported(game)) return "unsupported";
        if (!active(game) || Is.pointer >= 0) return "blocked";

        const submit = () => {
            if (enabled && game.queued && game.queued === motionInput) return "already";
            if (enabled && stroke === "SMASH") prepareAttack(game);
            const jumping = enabled && stroke === "SMASH" && tryJump(game);
            const swipe = (x, y) => kx([{x: 0, y: 0}, {x, y}], 100);
            const aim = Math.sign(direction);
            const contact = game.catchAt?.p ?? game.ball.p;
            const serving = game.phase === "ready";
            const high = contact.y >= 1.92;
            const net = Math.abs(contact.z) < 2.05;
            let input;
            switch (stroke) {
                case "PUSH": {
                    input = serving ? swipe(0, 0) : swipe((aim || 1) * (net ? 46 : 62), 0);
                    if (!aim) input.aim = 0;
                    break;
                }
                case "CLEAR":
                case "LIFT":
                    input = swipe(aim * 30, high ? -88 : -78);
                    break;
                case "SMASH":
                    if (serving) input = swipe(0, 0);
                    else if (high || (net && contact.y > 1.67)) input = swipe(aim * 30, 90);
                    else if (contact.y < 1.16) input = swipe(0, 0);
                    else input = swipe(aim * 20, 55);
                    break;
                case "SOFT":
                    input = swipe(0, 0);
                    if (!serving && !high && !net) input.gesture = "soft";
                    break;
                default:
                    return "blocked";
            }
            Is.receive(input);
            if (game.queued !== input) return "blocked";
            motionInput = input;
            const zone = serving ? "发球" : net ? "网前" : high ? "高球" : "中低球";
            const shot = jumping && game.plan.shot === "smash" ? "跳杀" : nn[game.plan.shot];
            return `queued:${zone} → ${shot}`;
        };

        if (Is.accept()) return submit();
        const outgoing = () => (game.phase === "ready" && game.server === -1) ||
            (game.phase === "flight" && game.last === 1);
        if (!outgoing()) return "timing";

        // Keep a slightly early swing for this exchange only, never for the next point.
        const deadline = performance.now() + 350;
        const check = () => {
            pending = 0;
            if (!active(game) || !supported(game) || Is.pointer >= 0 || game.queued) result = "blocked";
            else if (performance.now() > deadline) result = "timing";
            else if (game.phase === "flight" && game.last === -1 && Is.accept()) result = submit();
            else if (outgoing()) pending = requestAnimationFrame(check);
            else result = "timing";
        };
        pending = requestAnimationFrame(check);
        return "waiting";
    };
})();
