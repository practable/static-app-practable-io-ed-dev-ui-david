export function paintScene(canvas, variant = 0, incident = null) {
  canvas.width = 288;
  canvas.height = 84;
  const c = canvas.getContext('2d');
  const palettes = [
    ['#37272c','#6a3b3b','#ab6450'],['#262436','#4c435e','#8f6e88'],
    ['#202933','#3b5875','#6e92a2'],['#332127','#754654','#a77577'],
    ['#222920','#465539','#8a8a47'],['#331e1b','#783a29','#b45538']
  ];
  const colors = palettes[variant % palettes.length];
  const rect = (x,y,w,h,color) => { c.fillStyle=color; c.fillRect(x,y,w,h); };
  for (let y=0;y<84;y++) rect(0,y,288,1,colors[Math.min(2,Math.floor(y/22))]);
  const polygon = (points,color) => {
    c.fillStyle=color; c.beginPath(); c.moveTo(...points[0]);
    for (const point of points.slice(1)) c.lineTo(...point);
    c.closePath(); c.fill();
  };
  for(let i=0;i<90;i++) rect((i*67+variant*21)%288,(i*19)%71,i%7===0?6:1,1,i%3===0?'#ffac76':colors[0]);
  for(let y=-20;y<=20;y++) {
    const width=Math.floor(Math.sqrt(441-y*y));
    rect(225-width,28+y,2*width,1,y%5===0?'#d28161':'#eea575');
  }
  polygon([[105,75],[130,66],[153,64],[168,55],[175,42],[176,33],[167,39],[171,27],[177,29],[176,19],[183,24],[188,15],[188,11],[198,8],[208,10],[212,15],[220,15],[220,20],[210,22],[218,24],[215,27],[203,25],[201,34],[205,41],[218,45],[227,44],[225,48],[217,50],[204,47],[201,53],[211,67],[209,78],[195,78],[191,66],[182,70],[175,80],[158,80],[161,72],[140,75]],'#1a1c1b');
  rect(204,15,3,1,'#ffd296');
  for(let layer=0;layer<2;layer++) {
    for(let i=0;i<34;i++) {
      const x=i*9+(layer?4:0), height=(i*13+variant*7+layer*11)%24+6;
      const top=84-height+layer*7;
      rect(x,top,6+(i%4),84-top,layer?'#161916':'#2b2424');
      if(i%3===0) rect(x+3,top-4,1,4,'#292724');
      for(let y=top+3;y<81;y+=4) if((i+y)%3!==0) rect(x+2,y,1,1,i%3?'#997054':'#dd9163');
    }
  }
  switch (incident) {
    case 'truth-leak':
      rect(242,39,23,45,'#202123'); rect(246,47,15,10,'#f2b185');
      rect(248,49,10,1,'#5a3836'); rect(248,52,7,1,'#5a3836');
      rect(252,12,2,28,'#262228');
      for (const radius of [7,12,17]) {
        polygon([[252-radius,14],[252-radius,8],[245,3],[245,5],[254-radius,9],[254-radius,14]],'#f3b98e');
        polygon([[254+radius,14],[254+radius,8],[261,3],[261,5],[252+radius,9],[252+radius,14]],'#f3b98e');
      }
      break;
    case 'resonance-cascade':
      for (let x=117;x<288;x+=2) {
        const y=47+Math.round(Math.sin(x/5)*(4+(x-117)/16));
        rect(x,y,2,2,'#cbb9e5');
      }
      break;
    case 'skyway-collapse':
      polygon([[110,58],[196,54],[209,60],[205,64],[110,64]],'#22272d');
      polygon([[216,57],[288,53],[288,60],[225,66]],'#22272d');
      rect(150,60,5,24,'#191c21'); rect(260,59,5,25,'#191c21');
      polygon([[197,54],[210,57],[219,68],[215,70],[203,62]],'#c2a184');
      break;
    case 'hospital-breach':
      rect(223,49,56,35,'#514547'); rect(231,42,40,8,'#716165');
      rect(246,50,14,14,'#e4d8b9'); rect(251,51,4,12,'#ad3944'); rect(247,55,12,4,'#ad3944');
      for(let x=228;x<277;x+=8) rect(x,69,4,3,'#e6b88f');
      break;
    case 'power-criticality':
      rect(233,37,38,47,'#303626');
      for(let x=238;x<270;x+=8) {
        rect(x,31,3,23,'#252c23'); rect(x-2,31,7,2,'#afb06a'); rect(x-2,36,7,2,'#afb06a');
      }
      polygon([[227,52],[236,45],[232,54],[241,53],[223,67],[229,56],[222,57]],'#f5dc76');
      break;
    case 'downtown-breach':
      for(let i=0;i<44;i++) {
        const x=127+(i*37)%160;
        rect(x,40+(i*11)%42,i%4+1,1,i%2?'#df8052':'#f1b87d');
      }
      rect(238,30,4,4,'#ffdc9a'); rect(234,31,12,2,'#ffdc9a'); rect(239,26,2,12,'#ffdc9a');
      break;
  }

}
export function paintPortrait(canvas, role, index) {
  canvas.width=20; canvas.height=20;
  const c=canvas.getContext('2d');
  const r=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const skin=['#d4a177','#a97153','#e5b78d','#ab7758','#cd9f83','#95624d'][index%6];
  r(0,0,20,20,'#292b21'); r(3,17,14,3,role.logoColor); r(5,15,10,4,role.logoColor);
  r(8,12,4,5,skin); r(6,5,8,9,skin);
  r(5,4,10,3,index===3?'#ebbe58':'#302925');
  r(7,3,6,2,index===3?'#ebbe58':'#403630');
  r(7,8,2,1,'#29241f'); r(11,8,2,1,'#29241f'); r(9,11,3,1,'#855541');
  if(index%3===0){r(6,7,8,1,'#dce0c8');r(9,8,2,1,'#dce0c8');}
  if(index===4){r(5,6,2,6,role.logoColor);r(13,6,2,6,role.logoColor);}
}

export function paintDamage(canvas,scores) {
  canvas.width=240; canvas.height=54;
  const c=canvas.getContext('2d');
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  rect(0,0,240,54,'#1b1d19');
  rect(0,31,240,23,scores.contamination>30?'#624629':'#43493a');
  const damage=100-scores.integrity;
  for(let i=0;i<30;i++) {
    const x=i*8;
    const intact=(i*29+17)%100>=damage;
    const height=9+(i*13)%28;
    const top=intact?48-height:43-(i*7)%9;
    rect(x,top,7,48-top,'#242622');
    if(intact) {
      for(let y=top+3;y<46;y+=4) rect(x+2,y,2,1,'#b6af75');
    } else {
      rect(x+2,top-2,3,2,'#38382c');
      if(i%3===0) {
        rect(x+3,top-5,2,5,'#e98953');
        rect(x+2,top-10,5,3,'#5a5547');
      }
    }
  }
  for(let i=0;i<Math.floor(scores.resonance/4);i++) rect((17+i*31)%240,4+(i*7)%25,2,1,'#b96859');
  rect(0,48,240,6,'#11130f');
  for(let i=0;i<30;i++) rect(i*8,51,4,1,i*100/30<scores.cohesion?'#8a9a69':'#513f31');
}
