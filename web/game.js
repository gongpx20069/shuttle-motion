export const colors = ["#63e9ff", "#ff956d"];
export const shots = ["挑球","平推","高远","杀球","轻放"];
const sign = i => i ? -1 : 1;
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));

export class Match {
    constructor(duel) {
        this.duel = duel;
        this.score = [0,0];
        this.names = ["P1",duel ? "P2" : "电脑"];
        this.players = [{},{}];
        this.serve(0);
    }
    serve(i) {
        this.phase = "serve";
        this.turn = i;
        this.time = this.rally = 0;
        this.pending = this.flight = null;
        this.players.forEach((p,j) => Object.assign(p,{x:0,z:sign(j)*.57,swing:0,jump:0}));
        this.ball = {x:.12,z:sign(i)*.53,h:.9};
        this.last = "";
    }
    input(i,shot,direction=0) {
        if (this.turn !== i || this.pending || (i === 1 && !this.duel)) return;
        if (this.phase === "serve" || this.phase === "flight") this.pending = {shot,direction};
    }
    hit() {
        const i = this.turn, side = sign(i), serve = this.phase === "serve";
        let {shot,direction} = this.pending;
        if (serve) shot = ["高远","挑球"].includes(shot) ? "长发球" : "短发球";
        else if (shot === "杀球" && this.ball.h < 1.8) shot = "平推";
        const jump = shot === "杀球" && this.ball.h > 2.2 && Math.abs(this.ball.z) > .46;
        const [duration,arc,depth] = {
            长发球:[1.75,3.2,.95], 短发球:[1.24,1.58,.41], 挑球:[1.65,3,.9],
            高远:[1.8,3.3,.98], 平推:[1.12,1.48,.8], 轻放:[1.16,1.35,.32],
            杀球:[jump ? .83 : .92,.82,.66]
        }[shot];
        const x = direction ? direction*.84 : clamp(-this.players[1-i].x*.5 + side*.29,-.8,.8);
        this.flight = {from:this.ball, x, z:-side*depth, duration, arc};
        this.players[i].swing = .32;
        if (jump) this.players[i].jump = .4;
        this.last = `${this.names[i]} · ${jump ? "跳杀" : shot}`;
        this.rally++;
        this.turn = 1-i;
        this.pending = null;
        this.phase = "flight";
        this.time = 0;
    }
    at(t) {
        const {from,x,z,arc} = this.flight;
        return {x:from.x+(x-from.x)*t, z:from.z+(z-from.z)*t, h:from.h*(1-t)+4*arc*t*(1-t)};
    }
    update(dt, high) {
        if (this.phase === "end") return;
        this.time += dt;
        if (this.phase === "point") {
            if (this.time > 1.5) this.serve(this.turn);
            return;
        }
        if (!this.duel && this.turn === 1 && !this.pending && this.time > (this.flight ? .32 : 1.1)) {
            this.pending = {shot:shots[Math.floor(Math.random()*shots.length)],direction:Math.random()<.5 ? 1 : -1};
        }
        if (this.phase === "serve") {
            if (this.pending) this.hit();
            return;
        }
        const t = Math.min(1,this.time/this.flight.duration);
        this.ball = this.at(t);
        const attack = high[this.turn] || this.pending?.shot === "杀球";
        const target = this.at(attack ? .78 : .88);
        this.players.forEach((p,i) => {
            const receiving = i === this.turn;
            const dx = (receiving ? target.x : 0)-p.x;
            const dz = (receiving ? sign(i)*Math.max(.19,Math.abs(target.z)) : sign(i)*.54)-p.z;
            const step = Math.min(1,dt*(receiving ? 1.52 : .78)/Math.max(.001,Math.hypot(dx,dz*1.65)));
            p.x += dx*step;
            p.z += dz*step;
            p.swing = Math.max(0,p.swing-dt);
            p.jump = Math.max(0,p.jump-dt);
        });
        const p = this.players[this.turn];
        const reach = Math.hypot(p.x-this.ball.x,1.4*(p.z-this.ball.z));
        if (this.pending && t >= (attack ? .76 : .84) && this.ball.z*sign(this.turn) > .08 &&
            this.ball.h >= .15 && this.ball.h <= 2.85 && reach < .42) {
            this.hit();
        } else if (t >= 1) {
            this.turn = 1-this.turn;
            this.phase = ++this.score[this.turn] === 7 ? "end" : "point";
            this.time = 0;
            this.pending = null;
        }
    }
    get cue() {
        const action = {serve:"发球",flight:this.pending ? "已出拍" : "接球",point:"得分",end:"获胜 · 请重新开局"};
        return `${this.names[this.turn]} ${action[this.phase]}`;
    }
}

export function renderer(canvas) {
    const c = canvas.getContext("2d");
    const gradient = c.createLinearGradient(0,0,0,630);
    gradient.addColorStop(0,"#102638");
    gradient.addColorStop(1,"#18484b");
    const project = (x,z,h=0) => [560+x*(302+104*z),349+222*z-h*(58+12*z)];
    function line(a,b,color,width=2) {
        c.beginPath(); c.moveTo(...a); c.lineTo(...b);
        c.strokeStyle = color; c.lineWidth = width; c.stroke();
    }
    function oval(x,y,w,h,color) {
        c.fillStyle = color;
        c.beginPath(); c.ellipse(x,y,w,h,0,0,2*Math.PI); c.fill();
    }
    function label(text,x,y,size,color="#f2fffd") {
        c.fillStyle = color; c.font = `bold ${size}px system-ui`; c.textAlign = "center";
        c.fillText(text,x,y);
    }
    function player(p,i) {
        const [x,y] = project(p.x,p.z);
        const scale = 1+p.z*.2;
        oval(x,y,33*scale,8*scale,"#0b293a88");
        c.save(); c.translate(x,y-32*Math.sin(p.jump/.4*Math.PI)); c.scale(scale,scale);
        c.lineCap = "round";
        const arm = Math.sin(p.swing/.32*Math.PI);
        const hand = [35-49*arm,-51-26*arm];
        for (const d of [-1,1]) {
            line([0,-32],[d*17,-4],"#132438",12);
            line([d*17,-4],[d*24,-4],"#f7f5e6",7);
        }
        line([-11,-56],[-27,-39],"#e7a376",9);
        line([0,-56],[0,-33],colors[i],31);
        line([12,-56],hand,"#ffca99",10);
        const head = [hand[0]+18-32*arm,hand[1]-30];
        line(hand,head,"#f5faf2",3);
        oval(...head,11,15,"#b8ffff44"); c.strokeStyle = colors[i]; c.lineWidth = 3; c.stroke();
        oval(0,-84,17,17,"#f1b27c"); oval(0,-91,18,12,"#142136");
        if (!i) oval(0,-83,17,14,"#142136");
        label(i ? "2" : "1",0,-39,17,"#102832");
        c.restore();
    }
    return (game,message) => {
        c.fillStyle = gradient; c.fillRect(0,0,1120,630);
        c.beginPath();
        for (const [x,z] of [[-1,-1],[1,-1],[1,1],[-1,1]]) c.lineTo(...project(x,z));
        c.closePath(); c.fillStyle = "#137964"; c.fill();
        const white = "#ccf9e3af";
        for (const z of [-1,-.86,-.32,.32,.86,1]) line(project(-1,z),project(1,z),white);
        for (const x of [-1,-.85,.85,1]) line(project(x,-1),project(x,1),white);
        for (const d of [-1,1]) line(project(0,d),project(0,d*.32),white);
        player(game.players[1],1);
        c.fillStyle="#09203377"; c.fillRect(252,263,616,56);
        for (let x=252;x<=868;x+=8) line([x,263],[x,319],"#d7fff82b",1);
        for (let y=263;y<=319;y+=8) line([252,y],[868,y],"#d7fff82b",1);
        line([252,263],[868,263],"#e2fcfc",5);
        for (const x of [252,868]) line([x,260],[x,349],"#ffc462",6);
        player(game.players[0],0);
        const b = game.ball;
        const [x,y] = project(b.x,b.z,b.h);
        oval(x,project(b.x,b.z)[1],11,4,"#08171e66");
        oval(x,y,16,16,"#fffd6c44"); oval(x,y,8,8,"#ffff76");
        label(`${game.names[0]}    ${game.score[0]}`,427,53,32,colors[0]);
        label(`${game.score[1]}    ${game.names[1]}`,693,53,32,colors[1]);
        label("先得 7 分",560,50,18);
        label(message || game.cue,560,96,25,"#ffe8a0");
        label(`${game.rally} 拍`,92,53,24);
        label(game.last,100,89,20);
    };
}
