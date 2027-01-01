export const COURT = {
    length: 13.4,
    halfLength: 6.7,
    singlesWidth: 5.18,
    singlesHalf: 2.59,
    doublesWidth: 6.1,
    doublesHalf: 3.05,
    shortService: 1.98,
    doublesLongService: 0.76,
    lineWidth: 0.04,
    netCenter: 1.524,
    netPost: 1.55,
    netDepth: 0.76
};
export const TICK_RATE = 120;
export const DT = 1 / TICK_RATE;
export const GRAVITY = 9.81;
export const TERMINAL_SPEED = 6.7;
export const DRAG = GRAVITY / (TERMINAL_SPEED * TERMINAL_SPEED);
export const SHUTTLE_RADIUS = 0.033;
export const PLAYER = {
    maxSpeed: 4.6,
    accel: 25,
    burstAccel: 40,
    burst: 0.45,
    chasseSpeed: 3.2,
    crossAccel: 0.8,
    recoverySpeedScale: 0.55,
    reach: 1.4,
    minHeight: 0.12,
    maxHeight: 2.75,
    jumpHeight: 3,
    sweetRatio: 0.55,
    windup: 0.06,
    active: 0.22,
    recovery: 0.2,
    lungeRecovery: 0.2,
    jumpRecovery: 0.18,
    whiffRecovery: 0.34,
    lungeSpeed: 5.6,
    lungeRange: 2.3,
    minNetDistance: 0.35,
    backMargin: 1.3,
    sideMargin: 0.7,
    chargeTime: 0.42,
    chargeSpeedScale: 0.86
};
export const STAMINA = {
    run: 0.028,
    jump: 0.05,
    lunge: 0.014,
    rest: 0.012,
    betweenPoints: 0.13,
    tiredBelow: 0.6,
    slowest: 0.7
};
export const BALANCE = {
    settled: 0.32,
    running: -0.32
};
export const SPLIT = {
    maxSpeed: 1.9,
    minBalance: 0.55,
    hop: 0.09,
    duration: 0.28
};
export const SHOWN_CHARGE = 0.5;
export const SERVE = {
    height: 1.05,
    standX: 0.75,
    standZ: 2.55,
    receiveZ: 3.7,
    handX: 0.2,
    handZ: 0.42,
    minWait: 0.35
};
export const POINT = {
    freeze: 0.9,
    minDuration: 1.7,
    walkSpeed: 4.2
};
