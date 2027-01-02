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
    let farOverhead = false;
    let playersReady = false;
    let startAt = 0;
    const duelPage = new URL(location.href).searchParams.has("duel");
    const turn = game => game.phase === "ready" ? game.server :
        game.phase === "flight" ? -game.last : 0;
    const hitter = game => game.duel && turn(game) === -1 ? game.far : game.near;
    const supported = game => !game.placement && !game.lesson && !game.course && !Ie;
    const restore = () => {
        if (assisted) assisted.setting.assist = previousAssist;
        assisted = lastPath = plannedPath = motionInput = undefined;
    };
    const canAttack = game => game.phase === "flight" && (game.duel || game.playerTurn) &&
        game.catchAt && !game.out && !game.netBound && !game.queued &&
        !hitter(game).jump && !hitter(game).dash && !hitter(game).locked && game.remaining > .18;

    // Only move the interception earlier if the player can reach it after reacting.
    const reachable = (game, x, z, time) => {
        const player = hitter(game);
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
        const player = hitter(game);
        let best = game.catchAt;
        for (const sample of game.path) {
            if (sample.t >= game.catchAt.t) break;
            const { x, y, z } = sample.p;
            if (sample.t < game.age + .18 || z * player.side < .35 || y < 1.92 || y > 2.52 || y <= best.p.y) continue;
            const targetX = x - Math.sign(x - player.x || player.side) * .36;
            const targetZ = z + player.side * .27;
            if (!reachable(game, targetX, targetZ, sample.t)) continue;
            best = sample;
            game.target.set(targetX, 0, targetZ);
        }
        game.catchAt = best;
    };
    const tryJump = game => {
        const player = hitter(game);
        if (!canAttack(game) || !player.ability.canBurst || game.catchAt.p.y < 1.92 ||
            Math.abs(game.catchAt.p.z) < 2.05 || player.ability.energy < .24) return false;
        const original = game.catchAt;
        const target = game.target.clone();
        if (!game.requestJump(player)) return false;
        const { p, t } = game.catchAt;
        if (p.y > original.p.y + .05 && Math.abs(p.z) >= 2.05 &&
            reachable(game, game.target.x, game.target.z, t)) return true;
        // requestJump schedules takeoff; undo an unhelpful plan before the next tick.
        player.jump = null;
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
        if (hitter(game) === game.far ? farOverhead : overhead) prepareAttack(game);
        // The original rescue planner simulates the flight. Run it once per incoming shot.
        if (game.phase === "flight" && (game.duel || game.playerTurn) && game.catchAt && game.path !== lastPath) {
            lastPath = game.path;
            if (!game.duel) game.assistDash();
            else if (!reachable(game, game.target.x, game.target.z, game.catchAt.t)) game.requestDash(game.receiver);
        }
    };
    const canReach = Hl.prototype.canReach;
    Hl.prototype.canReach = function (player, point) {
        if (canReach.call(this, player, point)) return true;
        if (!enabled || this !== yt || player !== hitter(this) || !motionInput ||
            this.queued !== motionInput || !supported(this) || this.out || this.netBound) return false;
        const height = point.y - player.lift;
        const behind = Math.max(0, (point.z - player.z) * player.side);
        return this.remaining >= -.21 && height >= .25 && height <= 2.565 && behind < .34 &&
            Math.hypot(player.x - point.x, player.z - point.z) <= Nm(height, behind, player.ability.tired) + .14;
    };
    const advance = Hl.prototype.advance;
    Hl.prototype.advance = function (dt) {
        if (this.duel && this.duelHeld()) return;
        if (enabled && this === yt && supported(this)) assist(this);
        return advance.call(this, dt);
    };
    globalThis.shuttleMotionEnable = value => {
        enabled = value;
        if (enabled && yt && supported(yt)) assist(yt);
        if (!enabled) {
            overhead = false;
            farOverhead = false;
            playersReady = false;
            restore();
            globalThis.shuttleMotionCancel();
        }
    };
    globalThis.shuttleMotionOverhead = (ready, side = 1) => {
        if (side === -1) farOverhead = enabled && ready;
        else overhead = enabled && ready;
    };
    const active = (game) => yt === game && !Ie && !Dn && !Ki && !Yo &&
        !Rc.blocked && document.visibilityState === "visible";

    globalThis.shuttleMotionCancel = () => {
        cancelAnimationFrame(pending);
        pending = 0;
        result = null;
    };
    globalThis.shuttleMotionResult = () => result;
    globalThis.shuttleMotionAtNet = side => {
        const point = yt?.catchAt?.p;
        return !!point && yt.phase === "flight" && turn(yt) === side && Math.abs(point.z) < 2.05;
    };

    globalThis.shuttleMotionSwing = (stroke, direction = 0, side = 1) => {
        const game = yt;
        if (!game) return "no-game";
        if (duelPage && (!game.duel || !enabled || !playersReady || performance.now() < startAt)) return "blocked";
        if (game.duel ? turn(game) !== side : side !== 1) return "off-turn";
        globalThis.shuttleMotionCancel();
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
                case "CROSS":
                    input = !serving && net ? swipe((aim || -Math.sign(contact.x) || 1) * 25, 0) : swipe(0, 0);
                    break;
                default:
                    return "blocked";
            }
            if (game.duel) {
                const player = hitter(game);
                game.plan = game.duelPlan(player, input, contact);
                game.queued = input;
                if (serving) player.swing = game.windup(-.195, game.ball.p);
            } else Is.receive(input);
            if (game.queued !== input) return "blocked";
            motionInput = input;
            const zone = serving ? "发球" : net ? "网前" : high ? "高球" : "中低球";
            const shot = jumping && game.plan.shot === "smash" ? "跳杀" : nn[game.plan.shot];
            return `queued:${zone} → ${shot}`;
        };

        if (game.duel) return game.queued ? "already" : submit();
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

    // Reuse the engine's player shot planner in the receiver's local court coordinates.
    function duelPlan(player, input, contact) {
        const far = player === this.far;
        const view = Object.create(this);
        view.near = player;
        const plan = view.preview(far && this.phase === "ready" ? {...input, aim: -input.aim} : input, contact);
        if (far) {
            plan.target.z *= -1;
            if (this.phase === "ready") plan.target.x *= -1;
        }
        // The stock relative target updater always tracks the near player.
        delete plan.relative;
        return plan;
    }

    globalThis.shuttleMotionPlayers = ready => {
        if (ready && !playersReady) startAt = performance.now() + 3000;
        playersReady = ready;
    };
    let banner;
    function duelHeld() {
        displayDuel(this);
        return !enabled || !playersReady || performance.now() < startAt;
    }
    function displayDuel(game) {
        const countdown = Math.ceil((startAt - performance.now()) / 1000);
        const side = turn(game);
        const name = side === 1 ? "P1 近场" : "P2 远场";
        const cue = !enabled ? "请开启体感" : !playersReady ? "左 P1  ·  右 P2  请分开站稳" :
            countdown > 0 ? `准备 ${countdown}` : side === 0 ? `P${game.winner === 1 ? 1 : 2} 得分` :
            `${name} ${game.queued ? "已出拍" : game.phase === "ready" ? "发球" : "接球"}`;
        const label = `🔵 P1  ${game.score[0]} : ${game.score[1]}  P2 🔴　${cue}`;
        if (banner.textContent !== label) banner.textContent = label;
    }
    if (duelPage) {
        const style = document.createElement("style");
        style.textContent = `#hud,#ink,#home,#inspect,#seriesStart,#rewind,#view {display:none!important}
            #court {pointer-events:none} #duelScore {position:fixed;top:8px;left:8px;z-index:4;
            background:#102229ee;color:white;font:600 clamp(12px,2.1vw,22px) sans-serif;
            padding:8px 12px;border-radius:12px;pointer-events:none}`;
        document.head.append(style);
        banner = document.createElement("div");
        banner.id = "duelScore";
        banner.textContent = "正在准备双人球场…";
        document.body.append(banner);
        const startDuel = async () => {
            const previous = yt;
            await no(false);
            if (!yt || yt === previous) {
                banner.textContent = "双人球场加载失败，请返回单人后重试";
                return;
            }
            Object.defineProperties(yt, {goal: {value: 7}, cap: {value: 7}});
            yt.duel = true;
            yt.duelPlan = duelPlan;
            yt.duelHeld = duelHeld;
            yt.setting.officiated = false;
            yt.setting.assist = 0;
            startAt = performance.now() + 3000;
            displayDuel(yt);
        };
        const pause = mr;
        mr = () => {
            pause();
            if (!yt?.duel) return;
            U("state").textContent = "双人体感 · 先得 7 分";
            U("headline").textContent = yt.phase === "end" ? `P${yt.winner === 1 ? 1 : 2} 获胜` : "双人对战暂停";
            U("stats").textContent = `P1  ${yt.score.join(" : ")}  P2　最长回合 ${yt.best} 拍`;
        };
        U("restart").onclick = startDuel;
        U("back").onclick = () => {
            if (new URL(location.href).searchParams.has("web") && parent !== window) {
                parent.dispatchEvent(new parent.Event("shuttle-motion-exit-duel"));
            } else location.assign("./exit-duel");
        };
        un = false;
        ai = 0;
        startDuel();
    }
})();
