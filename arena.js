import * as T from "./three.module.min.js";
import {athlete} from "./athlete.js?v=court2";
import {sides,receiver} from "./match.js?v=motion3";

export function arena(canvas) {
    const renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false});
    const scene = new T.Scene();
    scene.background = new T.Color(0x10283b);
    scene.fog = new T.Fog(0x11243a,19,34);
    const camera = new T.PerspectiveCamera(46,16/9,.1,65);
    camera.position.set(0,6.6,13.8);
    camera.lookAt(0,1,1);
    const sun = new T.DirectionalLight(0xfff1d4,2.05);
    sun.position.set(-5,11,4);
    scene.add(sun,new T.HemisphereLight(0xe0faff,0x9bbcbf,2.1));

    const boxes = [];
    const box = (color,x,y,z,w,h,d) => boxes.push({color,x,y,z,w,h,d});
    const white = 0xe1ffec, mint = 0x48f3c7;
    box(0x122f48,0,-.105,0,27,.16,25);
    box(0x006057,0,-.045,0,8.5,.08,16.5);
    for (let j=0;j<12;j++) box(j%2 ? 0x087665 : 0x087263,0,-.02,(j-5.5)*13.4/12,6.1,.04,13.4/12);
    for (const d of [-1,1]) {
        for (const x of [2.59,3.05]) box(white,x*d,.003,0,.04,.005,13.4);
        for (const z of [1.98,5.94,6.7]) box(white,0,.003,z*d,6.12,.005,.04);
        box(white,0,.003,4.34*d,.04,.005,4.72);
        box(0xffba41,3.07*d,.785,0,.072,1.57,.072);
        box(0x102b46,3.07*d,.085,0,.22,.17,.43);
        box(mint,4.37*d,.005,0,.038,.01,16.5);
        for (let j=-4;j<=4;j++) {
            box(0x20405b,d*8.2,3.8,j*2.6,.19,7.6,.22);
            box(0x97edff,d*8.05,4.4,j*2.6,.09,2.7,.055);
        }
    }
    for (let row=0;row<8;row++) {
        const y = 1+row*.49, z = -9-row*.66;
        box(0x13243c,0,y-.3,z,26,.55,.75);
        for (let j=-19;j<=19;j++) {
            if (Math.abs(j)%9===4) continue;
            box([0x216079,0x214968,0x19445b,0x335270][(row+j*j)%4],j*.62,y,z,.54,.51,.24);
        }
    }
    box(0x122136,0,2.1,-14.2,35,15,.2);
    for (const y of [1,5.1]) box(mint,0,y,-13.9,28,.075,.09);
    for (let x=-12;x<=12;x+=2) box(0xafffff,x,5.7,-13.95,1.46,.11,.11);
    box(0x0e2238,0,.56,-8.4,18,1.12,.15);
    box(mint,0,1.13,-8.4,18,.04,.15);
    const blocks = new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),boxes.length);
    boxes.forEach(({color,x,y,z,w,h,d},i) => {
        blocks.setMatrixAt(i,new T.Matrix4().makeScale(w,h,d).setPosition(x,y,z));
        blocks.setColorAt(i,new T.Color(color));
    });
    scene.add(blocks);

    const board = document.createElement("canvas");
    board.width=2048; board.height=128;
    const pen = board.getContext("2d");
    pen.fillStyle="#a8ffe9"; pen.font="italic 800 66px sans-serif"; pen.textAlign="center";
    for (const x of [344,1024,1704]) pen.fillText("SHUTTLE   /   光羽",x,88);
    const map = new T.CanvasTexture(board);
    map.colorSpace=T.SRGBColorSpace;
    const banner = new T.Mesh(new T.PlaneGeometry(16,1),new T.MeshBasicMaterial({map,transparent:true}));
    banner.position.set(0,.57,-8.31);
    scene.add(banner);

    const net = [];
    for (let j=0;j<=110;j++) net.push(-3.05+j*6.1/110,.78,0,-3.05+j*6.1/110,1.54,0);
    for (let j=0;j<=14;j++) net.push(-3.05,.78+.054*j,0,3.05,.78+.054*j,0);
    const mesh = new T.BufferGeometry();
    mesh.setAttribute("position",new T.Float32BufferAttribute(net,3));
    scene.add(new T.LineSegments(mesh,new T.LineBasicMaterial({color:0x071529,transparent:true,opacity:.38})));
    const tape = new T.Mesh(new T.BoxGeometry(6.1,.047,.02),new T.MeshBasicMaterial({color:white}));
    tape.position.y=1.54;
    scene.add(tape);

    const players = [athlete(scene,false),athlete(scene,true)];
    const ball = new T.Group();
    const cork = new T.Mesh(new T.SphereGeometry(.061,14,10),new T.MeshBasicMaterial({color:0xffff68}));
    const feather = new T.Mesh(new T.CylinderGeometry(.091,.043,.14,16),new T.MeshBasicMaterial({color:0xffffff}));
    feather.position.y=.098;
    ball.add(cork,feather);
    scene.add(ball);
    const landing = new T.Mesh(new T.RingGeometry(.24,.27,40),new T.MeshBasicMaterial({color:0xffed6b}));
    landing.rotation.x=-Math.PI/2;
    const shade = new T.Mesh(new T.CircleGeometry(.102,16),new T.MeshBasicMaterial({color:0x073635}));
    shade.rotation.x=-Math.PI/2;
    scene.add(landing,shade);
    const axis = new T.Vector3(0,1,0), direction = new T.Vector3();
    let limit=1440;
    const {lerp,smoothstep} = T.MathUtils;
    const pos = new T.Vector3();
    return (game,dt,left,fps) => {
        if (fps && fps<32) limit=Math.max(800,limit-160);
        if (fps>54) limit=Math.min(1440,limit+80);
        const w=canvas.clientWidth, h=canvas.clientHeight;
        if (!w || !h) return;
        const scale=Math.min(devicePixelRatio,limit/Math.max(w,h));
        const width=Math.round(w*scale), height=Math.round(h*scale);
        if (canvas.width!==width || canvas.height!==height) renderer.setSize(width,height,false);
        const narrow=1-smoothstep(w/h,.58,1.45);
        if (camera.aspect!==w/h || !camera.userData.framed) {
            camera.aspect=w/h;
            // Raise the viewpoint on narrow screens to keep both near corners in frame.
            const pitch=lerp(.412,.89,narrow);
            camera.position.set(0,1+14*Math.sin(pitch),1+14*Math.cos(pitch));
            const depth=14-5.7*Math.cos(pitch)-Math.sin(pitch);
            const span=Math.max(.426,(5.7*Math.sin(pitch)+Math.cos(pitch)+.46)/depth,3.55/(depth*camera.aspect));
            camera.fov=T.MathUtils.radToDeg(2*Math.atan(span));
            camera.updateProjectionMatrix();
            camera.userData.framed=true;
        }
        const state=game.state, {vel}=state.shuttle;
        const {previous,alpha}=game.session;
        pos.lerpVectors(previous.shuttle,state.shuttle.pos,alpha);
        const forecast = game.players[receiver(state)]?.controls.forecast;
        landing.visible = !!forecast && state.phase==="rally";
        if (landing.visible) {
            landing.position.set(forecast.landing.x,.016,forecast.landing.z);
            landing.material.color.setHex(forecast.out ? 0xff7045 : 0xffed6b);
        }
        sides.forEach((side,i) => {
            const p=state.players[side], human=game.players[side];
            const player={...p,x:lerp(previous[side].x,p.x,alpha),z:lerp(previous[side].z,p.z,alpha)};
            players[i](player,pos,dt,game.events.find(e => e.kind==="hit" && e.side===side),
                left[i],human?.high,game.approach(side),state.phase==="serve" && state.server===side,
                human ? human.queued : true);
        });
        ball.position.set(pos.x,Math.max(.07,pos.y),pos.z);
        shade.position.set(pos.x,.014,pos.z);
        direction.set(-vel.x,-vel.y,-vel.z);
        if (direction.lengthSq()) ball.quaternion.setFromUnitVectors(axis,direction.normalize());
        const lift = Math.max(0,pos.y-5.3);
        camera.lookAt(pos.x*.14*(1-narrow),1+lift*.72*(1-narrow),1);
        renderer.render(scene,camera);
    };
}
