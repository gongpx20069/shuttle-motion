export const RULES_21 = {
    target: 21,
    cap: 30
};
export const RULES_11 = {
    target: 11,
    cap: 15
};
export const RULES_5 = {
    target: 5,
    cap: 7
};
export function winnerOf(score, rules) {
    const lead = Math.abs(score.near - score.far);
    const high = Math.max(score.near, score.far);
    if (high >= rules.target && lead >= 2 || high >= rules.cap) {
        return score.near > score.far ? "near" : "far";
    }
    return null;
}
export function isMatchPoint(score, side, rules) {
    return winnerOf(score, rules) === null && winnerOf({
        ...score,
        [side]: score[side] + 1
    }, rules) === side;
}
