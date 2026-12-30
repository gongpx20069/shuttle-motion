// This adapter is appended to the pinned game module so it can share its input pipeline.
globalThis.shuttleMotionSwing = (stroke) => {
    if (!yt?.setting.training || yt.placement || yt.lesson || yt.course ||
        Is.pointer >= 0 || !Is.accept() || document.visibilityState !== "visible") return false;

    switch (stroke) {
        case "PUSH": {
            const short = kx([{x: 0, y: 0}, {x: 34, y: 0}], 100);
            const net = kx([{x: 0, y: 0}, {x: 43, y: 0}], 100);
            Is.receive(yt.preview(net).shot === "push" ? net : short);
            break;
        }
        case "LIFT":
            Is.receive(kx([{x: 0, y: 0}, {x: 0, y: -76}], 100));
            break;
        case "SMASH":
            Is.receive(kx([{x: 0, y: 0}, {x: 0, y: 90}], 100));
            break;
        default:
            return false;
    }
    return true;
};
