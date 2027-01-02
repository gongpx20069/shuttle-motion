import {test} from "node:test";
import assert from "node:assert/strict";
import {Detector, MotionInput, slots} from "../motion.js";
import {Match, receiver} from "../build/match.js";
import {StrokePose} from "../build/pose.js";

test("high preparation staggers the racket foot, mirrors both hands and unwinds hips first", () => {
    const player = {x:0,z:4,vx:0,vz:0,charge:0};
    const point = {x:0,y:2.4,z:4};
    for (const hand of [-1,1]) {
        const pose = new StrokePose(false);
        const frame = time => pose.update(player,point,1/60,null,hand<0,false,{point,time},false,"高远");
        for (let i=0;i<40;i++) frame(.9-i/65);
        assert.ok(hand*pose.chest < -1);
        assert.ok(pose.foot(hand,player,1/60).z > pose.foot(-hand,player,1/60).z);
        frame(.16);
        assert.ok(Math.abs(pose.pelvis)<.5 && Math.abs(pose.chest)>1);
        pose.update(player,point,1/60,{pos:point,shot:"clear"},hand<0,false,null,false,false);
        assert.ok(hand*pose.chest>0);
        for (let i=0;i<35;i++) pose.update(player,point,1/60,null,hand<0,false,null,false,false);
        assert.ok(Math.abs(pose.chest)<.15 && pose.reach<.01);
    }
});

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

test("a compact front drive needs no hold, but moving the whole arm or dropping an unprepared hand is not a smash", () => {
    const front = {...high,y:.05,ey:.25};
    const drive = new Detector(true);
    drive.update({...front},0);
    assert.equal(drive.update({...front,x:.72,ex:.48},75).shot,"平推");
    const drift = new Detector(true);
    drift.update({...front},0);
    assert.equal(drift.update({...front,x:.72,ex:.82},75),undefined);
    assert.equal(prepare(high).update({...high,y:.05,ey:.8},155),undefined);
    const unprepared = new Detector(true);
    unprepared.update({...high},0);
    assert.equal(unprepared.update({...front},75),undefined);
    assert.equal(unprepared.update({...low},310),undefined);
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

test("original-site controls distinguish a stopped short smash, downward press and diagonal return", () => {
    const ready = p => {
        const detector = new Detector(true);
        detector.update({...p},0);
        detector.update({...p},80);
        return detector;
    };
    const short = ready(high);
    assert.equal(short.update({...high,y:-.28},145),undefined);
    assert.equal(short.update({...high,y:-.27},205).shot,"点杀");
    assert.equal(ready(high).update({...high,y:.1},165).shot,"杀球");
    const front = {...low,y:.08,ey:.24};
    assert.equal(ready(front).update({...front,y:.55},165,true).shot,"下压");
    const slice = ready(front);
    assert.equal(slice.update({...front,x:.56,y:.32},165,true),undefined);
    assert.deepEqual(slice.update({...front,x:.35,y:.18},230,true),{shot:"搓球",direction:-1});
    assert.equal(slice.update({...front,y:.6},300,true),undefined);
});

function until(game,condition) {
    for (let i=0;i<600;i++) {
        game.advance(1/60);
        if (condition(game.state)) return;
    }
    assert.fail(`超时: ${game.cue}`);
}

test("two stationary players can prepare independently and swing without crossing slots", () => {
    const motion = new MotionInput();
    const point = (x,y,z=0) => ({x,y,z,visibility:1});
    const pose = (x,left,swing) => {
        const p = [];
        p[11] = point(x-.08,.4);
        p[12] = point(x+.08,.4);
        p[left ? 13 : 14] = point(x,.49);
        p[left ? 15 : 16] = point(x,swing ? .41 : .55,swing ? -.07 : 0);
        return p;
    };
    const frame = (ms,swing) => motion.frame({ms,poses:[pose(.25,true,false),pose(.75,false,swing)]},
        1,[false,true],[false,false]);
    frame(0,false);
    frame(80,false);
    const [near,far] = frame(160,true);
    assert.equal(near.swing.shot,"挑球");
    assert.equal(far.swing,undefined);
    assert.equal(far.phase,"低位准备");
    const hidden = pose(.75,false,false);
    hidden[16].visibility = .1;
    const [occluded,missing] = motion.frame({poses:[hidden],ms:240},1,[false,true],[false,false]);
    assert.equal(occluded.present,true);
    assert.equal(occluded.swing,undefined);
    assert.equal(occluded.points,undefined);
    assert.equal(missing.present,false);
});

test("automatic pursuit precedes the camera swing window and recovery needs no input", () => {
    const game = new Match(true,"normal",20);
    const far = game.state.players.far;
    const start = {x:far.x,z:far.z};
    game.input(0,"高远",0,true);
    until(game,s=>s.rallyHits===1);
    assert.match(game.input(1,"高远",0,true),/太早/);
    until(game,()=>game.motionCue.includes("现在挥拍"));
    assert.ok(Math.hypot(far.x-start.x,far.z-start.z)>.25);
    assert.equal(game.input(1,"高远",0,true),"已接收");
    until(game,s=>s.rallyHits===2);
    const depth = Math.abs(far.z);
    until(game,()=>game.motionCue.includes("现在挥拍"));
    assert.ok(Math.abs(far.z)<depth);
    until(game,s=>s.phase==="point");
    assert.equal(game.state.rallyHits,2);
});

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
