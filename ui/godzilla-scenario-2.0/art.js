export function paintScene(canvas, variant = 0) {
  canvas.width = 288;
  canvas.height = 84;
  const c = canvas.getContext('2d');
  const palettes = [['#37272c','#6a3b3b','#ab6450'],['#262436','#4c435e','#8f6e88'],['#252c29','#445842','#87925a']];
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
