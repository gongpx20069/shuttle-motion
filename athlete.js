import * as T from "./three.module.min.js";
import {StrokePose} from "./pose.js";

const up = new T.Vector3(0,1,0);
const vec = (x,y,z) => new T.Vector3(x,y,z);
const sphere = new T.SphereGeometry(1,16,12);
const fabric = new Map();
function mesh(parent,geometry,color,x=0,y=0,z=0) {
    if (!fabric.has(color)) fabric.set(color,new T.MeshStandardMaterial({color,roughness:.76}));
    const m = new T.Mesh(geometry,fabric.get(color));
    m.position.set(x,y,z);
    parent.add(m);
    return m;
}
function oval(parent,color,x,y,z,w,h,d) {
    const m = mesh(parent,sphere,color,x,y,z);
    m.scale.set(w,h,d);
    return m;
}
function profile(parent,color,points,depth) {
    const m = mesh(parent,new T.LatheGeometry(points.map(([r,y]) => new T.Vector2(r,y)),24),color);
    m.scale.z = depth;
    return m;
}
function segment(parent,color,a,b) {
    const m = mesh(parent,new T.CylinderGeometry(b,a,1,14),color);
    const axis = new T.Vector3();
    return (from,to) => {
        axis.subVectors(to,from);
        m.position.lerpVectors(from,to,.5);
        m.scale.y = axis.length();
        m.quaternion.setFromUnitVectors(up,axis.normalize());
    };
}
function racket(parent,color) {
    const group = new T.Group();
    parent.add(group);
    mesh(group,new T.CylinderGeometry(.009,.011,.47,8),0xe2ecec,0,.23);
    mesh(group,new T.CylinderGeometry(.018,.021,.17,10),0x182239,0,.046);
    const rim = mesh(group,new T.TorusGeometry(.132,.009,8,32),color,0,.57);
    rim.scale.x = .79;
    const points = [];
    for (let i=-6;i<=6;i++) {
        const t = i/7, w = Math.sqrt(1-t*t);
        points.push(vec(t*.103,.57-w*.13,0),vec(t*.103,.57+w*.13,0),
            vec(-w*.103,.57+t*.13,0),vec(w*.103,.57+t*.13,0));
    }
    group.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(points),
        new T.LineBasicMaterial({color:0xeefbff,transparent:true,opacity:.54})));
    return group;
}

// Two original articulated players, in metres. Local forward is -Z.
export function athlete(scene,far) {
    const root = new T.Group(), body = new T.Group();
    scene.add(root);
    root.add(body);
    const sign = far ? -1 : 1;
    root.rotation.y = far ? Math.PI : 0;
    const skin = far ? 0xf1b388 : 0xc5835d, hair = far ? 0x41273b : 0x1d2032;
    const kit = far ? 0xff593e : 0x0486e9, trim = far ? 0xffdb6c : 0x66ffe5;
    const navy = 0x172947, white = 0xf6f9ff;
    const shirt = profile(body,kit,[[0,.88],[.17,.88],[.15,1.06],[.19,1.29],[.205,1.39],[.17,1.44],[.075,1.48],[0,1.48]],.65);
    shirt.scale.x = far ? .94 : 1.04;
    const pelvis = new T.Group();
    root.add(pelvis);
    profile(pelvis,navy,[[0,.81],[.18,.81],[.17,.93],[0,.93]],.7);
    profile(pelvis,trim,[[.174,.91],[.17,.94]],.7);
    profile(body,navy,[[.09,1.47],[.075,1.5]],.95);
    oval(body,skin,0,1.51,-.01,.068,.103,.071);
    const head = new T.Group();
    body.add(head);
    head.position.set(0,1.64,-.04);
    profile(head,skin,[[0,-.134],[.061,-.119],[.098,-.055],[.101,.026],[.088,.091],[0,.123]],1.1);
    oval(head,hair,0,.066,.009,.115,.099,.124);
    oval(head,hair,0,.016,.072,.103,.1,.066);
    mesh(head,new T.CylinderGeometry(.114,.113,.03,24),trim,0,.043).scale.z=1.1;
    oval(head,skin,0,-.032,-.106,.018,.024,.018);
    oval(head,0x8f473d,0,-.077,-.098,.027,.005,.006);
    for (const d of [-1,1]) {
        oval(head,skin,d*.1,-.024,0,.018,.031,.021);
        oval(head,hair,d*.04,-.014,-.103,.009,.012,.006);
        oval(head,hair,d*.041,.009,-.104,.023,.005,.006).rotation.z=d*.15;
    }
    if (far) {
        oval(head,hair,0,.108,.137,.067,.066,.072);
        oval(head,hair,0,.035,.202,.05,.105,.052).rotation.x=-.46;
    } else {
        for (let j=0;j<6;j++) oval(head,hair,(j-2.5)*.029,.132,-.031,.037,.058,.075).rotation.z=-.48;
    }
    const number = document.createElement("canvas");
    number.width = number.height = 128;
    const pen = number.getContext("2d");
    pen.fillStyle = "white"; pen.font = "bold 76px sans-serif"; pen.textAlign = "center";
    pen.fillText(far ? "12" : "07",64,91);
    const badge = new T.Mesh(new T.PlaneGeometry(.25,.25),new T.MeshBasicMaterial({
        map:new T.CanvasTexture(number),transparent:true,depthWrite:false
    }));
    badge.position.set(0,1.256,sign*.13);
    badge.rotation.y=far ? Math.PI : 0;
    body.add(badge);
    const limbs = [-1,1].map(d => {
        const shoe = new T.Group();
        root.add(shoe);
        oval(shoe,white,0,.069,-.044,.068,.063,.146);
        oval(shoe,navy,0,.026,-.047,.071,.023,.151);
        oval(shoe,trim,0,.06,.036,.07,.032,.061);
        oval(body,kit,d*.19,1.37,0,.078,.086,.087);
        oval(body,trim,d*.139,1.334,.079,.018,.118,.02).rotation.z=-d*.43;
        return {d,shoe,thigh:segment(root,skin,.09,.059),shorts:segment(root,navy,.107,.1),
            calf:segment(root,skin,.064,.037),sock:segment(root,white,.05,.043),
            knee:oval(root,skin,0,0,0,.061,.063,.065),sleeve:segment(root,kit,.078,.068),
            upper:segment(root,skin,.059,.042),fore:segment(root,skin,.047,.029),
            elbow:oval(root,skin,0,0,0,.044,.044,.044),band:segment(root,trim,.037,.035),
            hand:oval(root,skin,0,0,0,.041,.054,.044)};
    });
    const bat = racket(root,trim);
    const shadow = oval(scene,0x104742,0,.008,0,.38,.008,.2);
    const pose = new StrokePose(far);
    return (p,ball,dt,hit,left,high,approach,serving,committed) => {
        pose.update(p,ball,dt,hit,left,high,approach,serving,committed);
        root.position.set(p.x,pose.lift,p.z);
        shadow.position.set(p.x,.011,p.z);
        pelvis.position.y = -pose.dip;
        pelvis.rotation.y = pose.pelvis;
        body.rotation.set(pose.lean,pose.chest,0);
        body.position.set(0,-.9,0).applyEuler(body.rotation);
        body.position.y += .9-pose.dip;
        head.rotation.y = -pose.chest + pose.look*.55;
        for (const l of limbs) {
            const d = l.d;
            const hip = vec(d*.096,.87-pose.dip,0).applyEuler(pelvis.rotation);
            const foot = pose.foot(d,p,dt);
            const knee = hip.clone().lerp(foot,.5).add(vec(.036*d,0,-.17-pose.dip*.4).applyEuler(pelvis.rotation));
            l.thigh(hip,knee); l.shorts(hip,hip.clone().lerp(knee,.57));
            l.knee.position.copy(knee); l.calf(knee,foot); l.sock(knee.clone().lerp(foot,.63),foot);
            l.shoe.position.copy(foot); l.shoe.position.y-=.095;
            l.shoe.rotation.y = -d*.18+pose.pelvis*.7;
            const shoulder = vec(d*.19,1.37,0).applyEuler(body.rotation).add(body.position);
            const {hand,axis,elbow} = pose.arm(d,shoulder,p);
            l.upper(shoulder,elbow); l.sleeve(shoulder,shoulder.clone().lerp(elbow,.43));
            l.fore(elbow,hand); l.elbow.position.copy(elbow); l.hand.position.copy(hand);
            l.band(elbow.clone().lerp(hand,.7),elbow.clone().lerp(hand,.88));
            if (d===pose.hand) {
                bat.position.copy(hand);
                bat.quaternion.setFromUnitVectors(up,axis);
            }
        }
    };
}
