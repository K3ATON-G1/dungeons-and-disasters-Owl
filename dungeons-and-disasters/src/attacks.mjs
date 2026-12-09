export const weapons={bow:['Bow'],axe:['Axe'],sword:['Sword'],mace:['Mace'],quarterstaff:['Quarterstaff'],dagger:['Dagger']};
export const spells={lightning:['Lightning'],frost:['Frost'],fire:['Fire'],shadow:['Shadow'],light:['Light'],nature:['Nature']};

export function paintAttack(ctx,kind,t){
  const line=(points,color,width)=>{
    ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke();
  };
  const dot=(x,y,r,color)=>{
    ctx.beginPath();ctx.arc(x,y,Math.max(.5,r),0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
  };
  if(kind==='sword'){
    ctx.translate(0,-65);
    const gap=45*(1-Math.min(1,t*4));
    for(const side of [-1,1]){
      ctx.save();ctx.translate(side*gap,0);ctx.rotate(side*.55);ctx.scale(side,1);
      line([[0,0],[61,0]],'#d8eaff',8);
      line([[60,-10],[60,10]],'#f7cd6f',5);
      line([[64,0],[80,0]],'#91665a',6);
      ctx.restore();
    }
    if(t>.22)dot(0,0,13*(1-t),'#fff4a8');
  }else if(kind==='bow'){
    const y=-160*t;
    line([[0,y+30],[0,y]],'#e9d5a0',3);
    line([[-6,y+10],[0,y],[6,y+10]],'#d8eaff',3);
    line([[-5,y+34],[0,y+27],[5,y+34]],'#c16642',3);
  }else if(Object.hasOwn(weapons,kind)){
    ctx.translate(0,-35);ctx.rotate(-1.15+2.3*t);
    const length=kind==='quarterstaff'?91:kind==='dagger'?35:64;
    line([[0,12],[0,-length]],'#b58b63',kind==='quarterstaff'?8:5);
    if(kind==='axe'){
      ctx.beginPath();ctx.moveTo(0,-length+8);ctx.lineTo(23,-length+15);ctx.lineTo(23,-length-11);ctx.lineTo(0,-length-5);ctx.fillStyle='#d7e5f1';ctx.fill();
    }
    if(kind==='mace'){dot(0,-length,10,'#b6c3d9');for(let i=0;i<8;i++)dot(Math.cos(i*Math.PI/4)*10,-length+Math.sin(i*Math.PI/4)*10,3,'#e1e8f2');}
    if(kind==='dagger'){line([[-7,-6],[7,-6]],'#f7cd6f',3);line([[0,-7],[0,-length]],'#e7eefb',6);}
    if(kind==='quarterstaff'){line([[0,-length],[0,-length+11]],'#f1d3a1',9);}
  }else if(kind==='lightning'){
    const bolt=[[0,0],[19,-30],[-8,-53],[23,-77],[2,-107],[18,-151]];
    ctx.shadowBlur=20;ctx.shadowColor='#49bbff';line(bolt,'#74d6ff',7);line(bolt,'#fff',2);
  }else if(kind==='frost'){
    for(let i=-2;i<=2;i++){
      const x=i*17*t,y=-120*t+Math.abs(i)*8;
      line([[0,0],[x,y]],'#8ae5ff',2);
      line([[x-7,y+9],[x,y],[x+7,y+9]],'#e8fcff',3);
    }
  }else if(kind==='fire'){
    for(let i=0;i<10;i++){
      const x=Math.sin(i*2.4+t*7)*22*t,y=-(25+i*10)*t;
      dot(x,y,12*(1-t)+i*.35,i%2?'#ff9e35':'#e64533');
      dot(x-2,y+1,4,'#ffe492');
    }
  }else if(kind==='shadow'){
    for(let i=0;i<6;i++){
      const a=t*5+i*Math.PI/3;
      dot(Math.cos(a)*27*t,Math.sin(a)*15-100*t,14-i,'#643a8f');
      dot(Math.cos(a)*19*t,Math.sin(a)*8-100*t,9-i,'#241436');
    }
  }else if(kind==='nature'){
    const growth=Math.min(1,t*1.7);
    ctx.globalAlpha*=Math.min(1,(1-t)*5);
    for(const side of [-1,1]){
      const tip=[side*37*growth,-122*growth];
      line([[0,0],[side*24*growth,-38*growth],[side*15*growth,-77*growth],tip],'#518341',4);
      for(let i=1;i<=4;i++){
        const spread=Math.min(1,Math.max(0,(growth-i*.13)*5));
        if(!spread)continue;
        ctx.save();
        ctx.translate(side*(17+i*3)*growth,-i*25*growth);
        ctx.rotate(side*.65);
        ctx.beginPath();
        ctx.ellipse(side*7*spread,0,10*spread,4*spread,0,0,2*Math.PI);
        ctx.fillStyle=i%2?'#9dda65':'#58b855';
        ctx.fill();
        ctx.restore();
      }
    }
  }else if(kind==='light'){
    const length=45+125*Math.min(1,t*4);
    const brightness=Math.min(1,t*12,(1-t)*5);
    const direction=-Math.PI/2;
    ctx.save();
    ctx.globalAlpha*=brightness;
    // Nested translucent sectors feather the sides. The gradient feathers the far edge.
    const beam=ctx.createRadialGradient(0,0,0,0,0,length);
    beam.addColorStop(0,'rgba(255,255,255,0.20)');
    beam.addColorStop(.6,'rgba(255,255,255,0.15)');
    beam.addColorStop(1,'rgba(255,255,255,0)');
    ctx.fillStyle=beam;
    for(let layer=0;layer<24;layer++){
      const spread=.43*(1-layer/24);
      ctx.beginPath();
      ctx.moveTo(0,0);
      ctx.arc(0,0,length,direction-spread,direction+spread);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}
