// The same gesture has different outcomes in the back court, at the net and on serve.
export function swipePath(shot,direction,left) {
    const side = direction || (left ? -1 : 1);
    const aim = direction*.08;
    switch (shot) {
        case "杀球": case "下压": return [[aim,.31]];
        case "点杀": return [[aim*.5,.11]];
        case "高远": case "挑球": return [[aim,-.31]];
        case "平推": return [[side*.29,0]];
        case "勾对角": return [[side*.105,0]];
        case "吊球": case "轻放": return [[0,0]];
        case "搓球": return [[side*.18,.08],[side*.04,.15]];
        default: throw new Error(`不支持的动作：${shot}`);
    }
}

export function sendStroke(court,swing,left) {
    const rect = court.getBoundingClientRect();
    const size = Math.min(rect.width,rect.height);
    const x = rect.left+rect.width*.5, y = rect.top+rect.height*.55;
    if (document.hidden || document.elementFromPoint(x,y)!==court) return false;
    const dispatch = (type,dx,dy) => court.dispatchEvent(new PointerEvent(type,{
        bubbles:true,cancelable:true,pointerType:"mouse",pointerId:1,isPrimary:true,
        button:type==="pointermove" ? -1 : 0,buttons:type==="pointerup" ? 0 : 1,
        clientX:x+dx*size,clientY:y+dy*size
    }));
    const path = swipePath(swing.shot,swing.direction,left);
    dispatch("pointerdown",0,0);
    let x0=0,y0=0;
    for (const [dx,dy] of path) {
        for (let i=1;i<=5;i++) dispatch("pointermove",x0+(dx-x0)*i/5,y0+(dy-y0)*i/5);
        x0=dx; y0=dy;
    }
    dispatch("pointerup",x0,y0);
    return true;
}
