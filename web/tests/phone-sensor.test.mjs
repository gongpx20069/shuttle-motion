import assert from "node:assert/strict";
import {test} from "node:test";
import {PhoneStroke} from "../rally/sensor.js";

function event(x,y,z,beta=150,gravity=[0,9.8,0]) {
    return {
        acceleration:{x,y,z}, rotationRate:{alpha:0,beta,gamma:0},
        accelerationIncludingGravity:{x:x+gravity[0],y:y+gravity[1],z:z+gravity[2]}
    };
}

test("swing direction follows gravity even when the phone is rotated", () => {
    for (const [sample,shot] of [
        [event(0,8,0),"高远"],
        [event(0,0,-8,150,[0,0,9.8]),"杀球"],
        [event(8,0,0),"平推"]
    ]) {
        assert.equal(new PhoneStroke().sample(sample,100).shot,shot);
    }
});

test("missing sensors, noise and consecutive frames do not create swing events", () => {
    const detector = new PhoneStroke();
    assert.equal(detector.sample({acceleration:{x:0,y:0,z:0}},0).available,false);
    assert.equal(detector.sample(event(0,0,1,30),100).shot,undefined);
    assert.equal(detector.sample(event(0,8,0),200).shot,"高远");
    assert.equal(detector.sample(event(0,8,0),650).shot,undefined);
    detector.sample(event(0,0,0,0),680);
    assert.equal(detector.sample(event(0,-8,0),700).shot,"杀球");
});
