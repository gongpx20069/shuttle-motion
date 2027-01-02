const xyz = p => [p?.x,p?.y,p?.z];
const rotation = p => [p?.alpha,p?.beta,p?.gamma];
const valid = values => values.every(Number.isFinite);
const norm = values => Math.hypot(...values);

export class PhoneStroke {
    until = 0;
    resting = true;

    sample(event,ms) {
        const gravitySample = xyz(event.accelerationIncludingGravity);
        const acceleration = xyz(event.acceleration);
        const gyro = rotation(event.rotationRate);
        if (![gravitySample,acceleration,gyro].every(valid)) return {available:false};
        // Subtract linear acceleration to estimate which way is vertical in phone space.
        const up = gravitySample.map((value,i)=>value-acceleration[i]);
        const gravity = norm(up), speed = norm(acceleration), turn = norm(gyro);
        if (gravity < 4 || gravity > 16) return {available:false};
        if (speed<2.2 && turn<80) this.resting = true;
        if (ms<this.until || !this.resting || speed<5.5 || turn<100) return {available:true};
        this.resting = false;
        this.until = ms+360;
        const vertical = acceleration.reduce((sum,value,i)=>sum+value*up[i],0)/gravity;
        const shot = vertical > speed*.55 ? "高远" : vertical < -speed*.55 ? "杀球" : "平推";
        return {available:true,shot};
    }
}
