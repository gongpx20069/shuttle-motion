import {test} from "node:test";
import assert from "node:assert/strict";
import {Detector, slots} from "../motion.js";
import {Match, receiver} from "../build/match.js";

const high = {x:.3,y:-.65,depth:0,ex:.4,ey:.1,ed:.1};
const low = {...high,y:.8,ey:.55};
function prepare(p) {
    const d = new Detector();
    assert.equal(d.update({...p},0),undefined);
    assert.equal(d.update({...p},80),undefined);
    return d;
}

test("raising the elbow, a tracking gap and an unprepared arm do not trigger shots", () => {
    const d = prepare(low);
    assert.equal(d.update({...high},150),undefined);
    assert.equal(d.update({...low},220),undefined);
    assert.equal(prepare(high).update({...low},400),undefined);
    assert.equal(prepare(low).update({...low,y:.15,depth:.36},160).shot,"挑球");
});

test("an extended high preparation can still become a smash, clear or drop", () => {
    const top = {...high,y:-1.1,ey:-.15,depth:.35};
    for (const [end,ms,expected] of [[{y:-.18},250,"杀球"],[{},260,"高远"],[{y:-.78},300,"吊球"]]) {
        const d = prepare(high);
        assert.equal(d.update({...top},160),undefined);
        assert.equal(d.update({...top,...end},ms).shot,expected);
        assert.equal(d.update({...low},ms+80),undefined);
    }
});

test("cross net requires a net opportunity, elbow tuck and relative forearm sweep", () => {
    const front = {...low,y:.15,depth:.5,ey:.3,ed:.28};
    const tuck = {...front,x:-.1,ex:.3,ey:.43,ed:.13};
    assert.equal(prepare(front).update({...tuck},165,true).shot,"勾对角");
    assert.equal(prepare(front).update({...tuck},165,false),undefined);
    assert.equal(prepare(front).update({...front,x:-.3},165,true).shot,"平推");
    const poses = [.18,.82].map(x=>Array(17).fill({x}));
    assert.deepEqual(slots(poses,true),[poses[1],poses[0]]);
    assert.deepEqual(slots([poses[0]],true),[null,poses[0]]);
});

function until(game,condition) {
    for (let i=0;i<600;i++) {
        game.advance(1/60);
        if (condition(game.state)) return;
    }
    assert.fail(`超时: ${game.cue}`);
}

test("no automatic duel return on high preparation, and neither player overwrites the other", () => {
    const game = new Match(true,"normal",23);
    game.players.far.high = true;
    assert.equal(game.input(1,"平推"),"未轮到你");
    assert.equal(game.input(0,"高远"),"已接收");
    assert.equal(game.input(0,"吊球"),"本拍已锁定");
    until(game,s=>s.phase==="point");
    assert.equal(game.state.rallyHits,1);
    assert.equal(game.state.score.near,1);
});

test("a high return can be jump smashed and the solo controller still responds", () => {
    const game = new Match(true,"normal",20);
    game.input(0,"高远");
    until(game,s=>s.rallyHits===1);
    game.input(1,"高远");
    until(game,s=>s.rallyHits===2);
    game.input(0,"杀球");
    until(game,s=>s.rallyHits===3);
    assert.match(game.lastHit,/跳杀/);
    const solo = new Match(false,"normal",20);
    solo.input(0,"挑球");
    until(solo,s=>s.rallyHits===2);
    assert.equal(receiver(solo.state),"near");
});

test("a cross-court touch actually travels to the opposite side of the net", () => {
    const game = new Match(true,"normal",36);
    for (let i=0;i<3600;i++) {
        const side = receiver(game.state);
        const player = game.players[side];
        const index = side==="near" ? 0 : 1;
        if (player && !player.queued && game.state.phaseTime>.22) {
            game.input(index,game.atNet(index) ? "勾对角" : game.state.rallyHits%3===1 ? "吊球" : "高远",index ? -1 : 1);
        }
        game.advance(1/60);
        const hit = game.events.find(e=>e.actual==="勾对角");
        if (!hit) continue;
        until(game,s=>s.phase==="point");
        const landing = game.state.lastPoint.landing;
        assert.ok(landing.x*hit.pos.x<0 && landing.z*hit.pos.z<0);
        assert.ok(Math.abs(landing.z)<2);
        return;
    }
    assert.fail("未打出勾对角");
});
