// Appended to the pinned game module to share its existing input pipeline.
(() => {
    let pending = 0;
    let result;
    const active = (game) => yt === game && !Ie && !Dn && !Ki && !Yo &&
        !Rc.blocked && document.visibilityState === "visible";

    globalThis.shuttleMotionCancel = () => {
        cancelAnimationFrame(pending);
        pending = 0;
        result = null;
    };
    globalThis.shuttleMotionResult = () => result;

    globalThis.shuttleMotionSwing = (stroke) => {
        globalThis.shuttleMotionCancel();
        const game = yt;
        if (!game) return "no-game";
        if (game.placement || game.lesson || game.course || Ie) return "unsupported";
        if (!active(game) || Is.pointer >= 0) return "blocked";

        const submit = () => {
            let input;
            switch (stroke) {
                case "PUSH": {
                    const net = kx([{x: 0, y: 0}, {x: 43, y: 0}], 100);
                    input = game.preview(net).shot === "push" ? net : kx([{x: 0, y: 0}, {x: 34, y: 0}], 100);
                    break;
                }
                case "LIFT":
                    input = kx([{x: 0, y: 0}, {x: 0, y: -76}], 100);
                    break;
                case "SMASH":
                    input = kx([{x: 0, y: 0}, {x: 0, y: 90}], 100);
                    break;
                default:
                    return "blocked";
            }
            Is.receive(input);
            return game.queued === input ? "queued" : "blocked";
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
