// Appended to the pinned game module to share its existing input pipeline.
(() => {
    let pending = 0;
    let result;
    let enabled = false;
    let assisted;
    let previousAssist;
    let lastPath;
    const supported = game => !game.placement && !game.lesson && !game.course && !Ie;
    const restore = () => {
        if (assisted) assisted.setting.assist = previousAssist;
        assisted = lastPath = undefined;
    };
    const assist = game => {
        if (assisted !== game) {
            restore();
            assisted = game;
            previousAssist = game.setting.assist;
            game.setting.assist = 0;
        }
        game.steering.x = game.steering.z = 0;
        // The original rescue planner simulates the flight. Run it once per incoming shot.
        if (game.phase === "flight" && game.playerTurn && game.catchAt && game.path !== lastPath) {
            lastPath = game.path;
            game.assistDash();
        }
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
            restore();
            globalThis.shuttleMotionCancel();
        }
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
            const zone = serving ? "发球" : net ? "网前" : high ? "高球" : "中低球";
            return game.queued === input ? `queued:${zone} → ${nn[game.plan.shot]}` : "blocked";
        };

        if (Is.accept()) return submit();
        const outgoing = () => (game.phase === "ready" && game.server === -1) ||
            (game.phase === "flight" && game.last === 1);
        if (!outgoing()) return "timing";

        // Keep a slightly early swing for this exchange only, never for the next point.
        const deadline = performance.now() + 350;
        const check = () => {
            pending = 0;
            if (!active(game) || Is.pointer >= 0) result = "blocked";
            else if (performance.now() > deadline) result = "timing";
            else if (game.phase === "flight" && game.last === -1 && Is.accept()) result = submit();
            else if (outgoing()) pending = requestAnimationFrame(check);
            else result = "timing";
        };
        pending = requestAnimationFrame(check);
        return "waiting";
    };
})();
