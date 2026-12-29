'use strict';

// Сумерки у озера. Один детерминированный рисунок на весь сеанс приложения.
function lakeScene() {
  const canvas = document.createElement('canvas');
  canvas.className = 'lake';
  canvas.setAttribute('aria-hidden','true');
  const W = canvas.width = 1920, H = canvas.height = 640;
  const ctx = canvas.getContext('2d', {alpha:false});
  const horizon=424, moon=1360, cy=244, radius=87;
  let seed=212;
  const random=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  const gradient=(y,h,colors)=>{
    const g=ctx.createLinearGradient(0,y,0,h);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  };
  function halo(r,stops) {
    const g=ctx.createRadialGradient(moon,cy,0,moon,cy,r);
    stops.forEach(([t,c])=>g.addColorStop(t,c));
    ctx.fillStyle=g;
    ctx.fillRect(0,0,W,horizon);
  }
  ctx.fillStyle=gradient(0,horizon,['#292356','#59488b','#9473c2','#e59bc0','#ffc5a3']);
  ctx.fillRect(0,0,W,H);
  halo(540,[[0,'#ffdbbbaa'],[.48,'#fd99a747'],[1,'#ff919100']]);
  for(let i=0;i<420;i++) {
    const x=random()*W,y=random()*340,r=random()**4*1.8+.45;
    ctx.fillStyle=`rgba(255,245,249,${random()*(1-y/350)})`;
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  for (const [x,y,r] of [[1030,160,8],[1202,63,4],[1530,135,7],[1654,62,5],[885,86,6],[1780,168,4]]) {
    ctx.fillStyle='#ffefdfed';ctx.beginPath();
    for(let i=0;i<8;i++) {
      const t=i*Math.PI/4, len=i%2?r*.19:r;
      ctx.lineTo(x+Math.sin(t)*len,y+Math.cos(t)*len*1.2);
    }
    ctx.fill();
  }
  halo(196,[[0,'#ffedcec9'],[.44,'#ffdfb983'],[.6,'#ffb09838'],[1,'#ff9b9400']]);
  [115,152,203,266].forEach((r,i)=>{
    ctx.strokeStyle=`rgba(255,235,215,${.34-i*.063})`;
    ctx.lineWidth=1.35;ctx.beginPath();ctx.arc(moon,cy,r,0,Math.PI*2);ctx.stroke();
  });
  ctx.fillStyle=gradient(cy-radius,cy+radius,['#fff8e0','#ffdfc9','#ffb8a4']);
  ctx.beginPath();ctx.arc(moon,cy,radius,0,Math.PI*2);ctx.fill();

  // Несколько частот шума дают неровный край даже у дальних хребтов.
  function noise(step){
    const a=Array.from({length:Math.ceil(W/step)+2},()=>random()-.5);
    return x=>{const u=x/step,k=Math.floor(u);return a[k]+(a[k+1]-a[k])*(u-k)};
  }
  function ridge(points,top,bottom,rough,trees=0) {
    const yAt=new Float32Array(W), layers=[100,44,22,9,4,2].map(noise);
    let j=1;
    ctx.beginPath();ctx.moveTo(0,H);
    for(let x=0;x<W;x++) {
      if(x>points[j][0])j++;
      const [a,y]=points[j-1],[b,z]=points[j];
      const h=y+(z-y)*(x-a)/(b-a)+rough*layers.reduce((v,f,k)=>v+f(x)*.55**k,0);
      ctx.lineTo(x,h);yAt[x]=h;
    }
    ctx.lineTo(W,H);ctx.fillStyle=gradient(Math.min(...points.map(p=>p[1])),horizon+15,[top,bottom]);ctx.fill();
    if(trees)for(let x=2;x<W;x+=1+Math.floor(random()*4)) {
      const h=(.12+random()**3)*trees*Math.min(1,Math.abs(x-moon)/410);
      pine(x,yAt[x]+2,h,top);
    }
  }
  function pine(x,y,h,color){
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x,y-h);
    for(let j=1;j<=11;j++) {
      const w=h*j*.014*(.6+.6*random()),t=y-h+h*j/11;
      ctx.lineTo(x-w,t);ctx.lineTo(x-w*.42,t-h*.033);
    }
    for(let j=11;j>=1;j--) {
      const w=h*j*.014*(.6+.6*random()),t=y-h+h*j/11;
      ctx.lineTo(x+w,t);ctx.lineTo(x+w*.42,t-h*.08);
    }
    ctx.fill();
  }
  ridge([[0,120],[900,210],[1040,298],[1110,270],[1240,328],[1300,320],[1400,362],[1500,310],[1584,288],[1654,302],[1810,178],[1920,223]],'#8966ad','#efafbd',31);
  ridge([[0,240],[714,300],[948,240],[1040,285],[1110,321],[1180,310],[1302,375],[1400,385],[1570,316],[1640,332],[1840,238],[1920,200]],'#654f96','#b789b8',22);
  ridge([[0,290],[840,251],[948,310],[1050,325],[1190,375],[1250,380],[1340,411],[1410,400],[1510,376],[1650,348],[1790,255],[1920,250]],'#473979','#906dac',16,8);
  ridge([[0,204],[780,290],[890,320],[1030,370],[1160,388],[1290,422],[1430,425],[1664,342],[1790,300],[1920,214]],'#31265e','#5d498d',13,16);
  ctx.fillStyle=gradient(horizon,H,['#e7aaca','#9f7ecc','#574782','#2e2957']);ctx.fillRect(0,horizon,W,H-horizon);
  // Рябь отражает реальные силуэты берегов.
  for(let y=horizon;y<H;y++) {
    const depth=y-horizon,dx=(random()-.5)*(10+depth*.28);
    ctx.globalAlpha=.42+random()*.18;
    ctx.drawImage(canvas,0,Math.max(0,horizon-2-Math.floor(depth*.88+random()*6)),W,1,dx,y,W,1);
  }
  ctx.globalAlpha=1;
  const streak=ctx.createRadialGradient(moon,horizon,0,moon,horizon,205);
  streak.addColorStop(0,'#ffd2b6d9');streak.addColorStop(1,'#ffa6bf00');ctx.fillStyle=streak;
  ctx.fillRect(0,horizon,W,H-horizon);
  for(let i=0;i<3600;i++) {
    const d=random(),x=i%3?random()*W:moon+(random()+random()+random()-1.5)*(70+d*119);
    ctx.fillStyle=`rgba(255,226,202,${random()*(1-d)*Math.max(.055,.86-Math.abs(x-moon)/110)})`;
    ctx.fillRect(x-10,horizon+d*219,random()*(24+d*47),.6+2.5*d);
  }
  function bank(x1,x2,depth,color,treeHeight) {
    const step=Math.sign(x2-x1);
    ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(x1,H);ctx.lineTo(x1,horizon+depth);
    ctx.lineTo(x2,horizon+depth);ctx.lineTo(x1,horizon+depth+18);ctx.fill();
    for(let x=x1;step*(x2-x)>0;x+=step*2) {
      const t=Math.abs((x2-x)/(x2-x1)),h=t**1.5*treeHeight;
      const edge=horizon+depth-h*.45+Math.sin(t*16)*h*.08;
      ctx.fillRect(x,edge,3,horizon+depth-edge+3);
      pine(x,edge+2,3+h*(.2+random()**5*.8),color);
      ctx.globalAlpha=.45;pine(x,horizon+depth,-h*random()*.5,color);ctx.globalAlpha=1;
    }
  }
  bank(1920,1510,9,'#382c65',157);bank(0,1220,35,'#352958',337);
  bank(1920,1630,65,'#251d45',222);bank(0,1080,122,'#211b3b',450);
  bank(1920,1534,183,'#19162f',160);
  for(const [x,h] of [[1856,328],[1801,200],[1898,387],[1704,126],[946,151],[1005,110],[914,260]])pine(x,H+13,h,'#18152e');
  const pixels=ctx.getImageData(0,0,W,H),data=pixels.data;
  for(let i=0;i<data.length;i+=4) {
    const n=(random()-.5)*10;
    data[i]+=n;data[i+1]+=n;data[i+2]+=n;
  }
  ctx.putImageData(pixels,0,0);
  return canvas;
}
