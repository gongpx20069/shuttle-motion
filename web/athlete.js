import * as T from "./three.module.min.js";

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
    profile(body,navy,[[0,.81],[.18,.81],[.17,.93],[0,.93]],.7);
    profile(body,trim,[[.174,.91],[.17,.94]],.7);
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
    let stride = 0, follow = 0, lastHit = null, leap = 0;
    return (p,ball,dt,hit,left,high,approach,serving) => {
        if (hit) {
            lastHit = hit;
            follow = hit.shot==="hairpin" ? .2 : .34;
            if (hit.jump) leap = .38;
        }
        const speed = Math.min(1,Math.hypot(p.vx,p.vz)/4);
        stride += dt*speed*17;
        const run = Math.sin(stride)*speed;
        const jump = leap > 0 ? .36*Math.sin(Math.PI*.5*leap/.38) :
            p.foot==="jump" && p.swing==="windup" ? .36*Math.min(1,p.footTime/.065) : 0;
        const active = p.swing==="windup" || p.swing==="active";
        const swing = follow>0 ? follow/(lastHit.shot==="hairpin" ? .2 : .34) : 0;
        const target = swing ? lastHit.pos : approach?.point ?? ball;
        const imminent = approach && approach.time<.42 ? Math.max(0,1-Math.max(0,approach.time)/.42) : 0;
        const reach = active ? 1 : swing || imminent;
        const overhead = target.y>1.86 && reach>0;
        const lunge = target.y<1.55 && !serving && !(swing && lastHit.serve) && Math.abs(target.z)<2.6 ? reach : 0;
        const dip = .055+.055*speed+.175*lunge-(overhead ? .1*reach : 0);
        root.position.set(p.x,jump,p.z);
        shadow.position.set(p.x,.011,p.z);
        const handSide = left ? -1 : 1;
        const raised = !serving && (high || p.charge>.12 || overhead);
        body.position.y = -dip+.024*Math.abs(run);
        body.rotation.y = handSide*(swing ? .5*swing : raised ? -.6 : -.12);
        body.rotation.x = -.055-.06*speed-.18*lunge;
        head.rotation.y = -body.rotation.y + Math.atan2((p.x-ball.x)*sign,Math.max(2,Math.abs(p.z-ball.z)))*.55;
        for (const l of limbs) {
            const d = l.d;
            const striking = d===handSide;
            const hip = vec(d*.096,.87-dip,0);
            const foot = vec(d*(.192+speed*.065),.097+Math.max(0,d*Math.cos(stride))*speed*.21,d*(run*.3+.096));
            foot.z = T.MathUtils.lerp(foot.z,striking ? -.57 : .43,lunge);
            foot.x += lunge*sign*(target.x-p.x)*.3;
            const knee = hip.clone().lerp(foot,.5).add(vec(.036*d,0,-.17-dip*.4));
            l.thigh(hip,knee); l.shorts(hip,hip.clone().lerp(knee,.57));
            l.knee.position.copy(knee); l.calf(knee,foot); l.sock(knee.clone().lerp(foot,.63),foot);
            l.shoe.position.copy(foot); l.shoe.position.y-=.097;
            l.shoe.rotation.y = -d*.18;
            const shoulder = vec(d*.19,1.37,0).applyEuler(body.rotation).add(body.position);
            const hand = shoulder.clone().add(vec(d*.2, striking && raised ? .28 : -.2,-.36+run*d*.14));
            const axis = vec(d*.19,raised ? .87 : .75,raised ? .36 : -.52).normalize();
            if (serving && !active) {
                hand.copy(shoulder).add(vec(striking ? -d*.14 : 0,-.24,-.29));
                axis.set(-handSide*.59,-.78,-.19).normalize();
            } else if (!striking) {
                if (raised && !swing) hand.add(vec(0,.47,-.08));
                hand.z += lunge*.75;
            } else if (lunge) {
                hand.lerp(shoulder.clone().add(vec(d*.14,-.08,-.56)),lunge);
                axis.lerp(vec(d*.3,.22,-.94),lunge).normalize();
            }
            if (striking && (active || swing)) {
                const to = vec((target.x-p.x)*sign,target.y-jump,(target.z-p.z)*sign).sub(shoulder);
                // Meet the shuttle with the racket head, not the player's wrist.
                const contact = to.clone().normalize();
                const windup = p.swing==="windup" ? Math.min(1,p.swingTime/.06) : 1;
                axis.lerp(contact,windup).normalize();
                hand.lerp(shoulder.clone().addScaledVector(contact,T.MathUtils.clamp(to.length()-.57,.15,.71)),windup);
                if (swing) {
                    const t = 1-swing;
                    const cross = lastHit.actual==="勾对角";
                    const finish = lastHit.shot==="smash" ? vec(-d*.58,-.61,-.54) :
                        lastHit.shot==="clear" ? vec(-d*.55,.18,-.82) :
                        lastHit.shot==="drop" ? vec(-d*.12,.05,-.99) :
                        lastHit.shot==="lob" ? vec(d*.14,.82,-.56) :
                        cross ? vec(-Math.sign(target.x)*sign*.82,.07,-.56) : vec(d*.15,.14,-.96);
                    const weight = Math.sin(Math.PI*.5*t);
                    axis.lerp(finish,weight).normalize();
                    hand.lerp(shoulder.clone().addScaledVector(finish,cross ? .34 : .52),weight);
                }
            }
            const bend = Math.sqrt(Math.max(0,.34**2-shoulder.distanceToSquared(hand)*.25));
            const elbow = shoulder.clone().lerp(hand,.51).addScaledVector(vec(d*.62,-.55,.55),bend);
            l.upper(shoulder,elbow); l.sleeve(shoulder,shoulder.clone().lerp(elbow,.43));
            l.fore(elbow,hand); l.elbow.position.copy(elbow); l.hand.position.copy(hand);
            l.band(elbow.clone().lerp(hand,.7),elbow.clone().lerp(hand,.88));
            if (striking) {
                bat.position.copy(hand);
                bat.quaternion.setFromUnitVectors(up,axis);
            }
        }
        follow = Math.max(0,follow-dt);
        leap = Math.max(0,leap-dt);
    };
}
