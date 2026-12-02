// Свои процедурные пиксель-модели и текстуры (без внешних ассетов)
function makeCanvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function px(ctx,x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}

// Пиксель-арт карта: строка -> цвет
function fromMap(map,palette,scale=4){
  const h=map.length,w=map[0].length;
  const c=makeCanvas(w*scale,h*scale);const x=c.getContext('2d');
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){const col=palette[map[j][i]];if(col){x.fillStyle=col;x.fillRect(i*scale,j*scale,scale,scale)}}
  return c;
}

export function createSprites(){
  // --- ИГРОК: химик в химзащите, вид сверху ---
  const playerMap=[
    "....KKKK....",
    "...KFFFFK...",
    "..KFFFFFFK..",
    "..KFEEFEFK..",
    "...FFFFFF...",
    "....FFFF....",
    "..BBBBBBBB..",
    ".BBBBBBBBBB.",
    ".BBWBBBBWBB.",
    ".BBBBBBBBBB.",
    "..BBBBBBBB..",
    "...BBBBBB...",
    "...PP..PP...",
    "...PP..PP...",
    "..PPP..PPP..",
  ];
  const playerPalette={K:'#111',F:'#f5d0a9',E:'#05d9e8',B:'#ff2a6d',W:'#fff',P:'#222'};
  const player=fromMap(playerMap,playerPalette,4);

  // --- ЗОМБИ-РАПТОР (вид сверху, голова вправо) ---
  const raptorMap=[
    "................",
    ".....GGGG.......",
    "....GGGGGGGG....",
    "...GGGGGGGGGG...",
    "..GGGGGGGGGGGG..",
    ".GGGRRGGGGGGGGG.",
    "GGGGGGGGGGGGGGGG",
    "GGGGGGGGGGGGGGGG",
    ".GGGGGGGGGGGGGG.",
    "..GGGGGGGGGGGG..",
    "...GGGGGGGGGG...",
    "....GGGGGGGG....",
    ".....GGGG.......",
    "................",
  ];
  const raptorPalette={G:'#3a7d2c',R:'#ff3131'};
  const raptor=fromMap(raptorMap,raptorPalette,4);
  const raptorHurt=fromMap(raptorMap,{G:'#8a2a2a',R:'#ff3131'},4);

  // --- ЗАРАЖЁННЫЙ ЧЕЛОВЕК ---
  const humanMap=[
    "....SSSS....",
    "...SSSSSS...",
    "..SSEESSES..",
    "...SSSSSS...",
    "....SSSS....",
    "..WWWWWWWW..",
    ".WWWWWWWWWW.",
    ".WWWWWWWWWW.",
    "..WWWWWWWW..",
    "...WWWWWW...",
    "...PP..PP...",
    "...PP..PP...",
    "..PPP..PPP..",
  ];
  const human=fromMap(humanMap,{S:'#c9a86a',E:'#ff3131',W:'#e8e8e8',P:'#333'},4);

  // --- АЛЬФА-РАПТОР (большой) ---
  const alphaMap=[
    "....................",
    "......GGGGGG........",
    "....GGGGGGGGGG......",
    "...GGGGGGGGGGGG.....",
    "..GGGGGGGGGGGGGG....",
    ".GGGRRGGGGGGGGGGGG..",
    "GGGGGGGGGGGGGGGGGGGG",
    "GGGGGGGGGGGGGGGGGGGG",
    ".GGGGGGGGGGGGGGGGGG.",
    "..GGGGGGGGGGGGGGGG..",
    "...GGGGGGGGGGGGGG...",
    "....GGGGGGGGGGGG....",
    "......GGGGGGGG......",
    "....................",
  ];
  const alpha=fromMap(alphaMap,{G:'#1e5c3a',R:'#ff0a0a'},5);

  // --- Текстуры пола лаборатории (процедурные) ---
  function floorTexture(){
    const c=makeCanvas(256,256);const x=c.getContext('2d');
    x.fillStyle='#14101f';x.fillRect(0,0,256,256);
    // плитка
    x.strokeStyle='#2a2140';x.lineWidth=2;
    for(let i=0;i<=256;i+=64){x.beginPath();x.moveTo(i,0);x.lineTo(i,256);x.stroke();x.beginPath();x.moveTo(0,i);x.lineTo(256,i);x.stroke()}
    // шум
    for(let i=0;i<900;i++){x.fillStyle=`rgba(255,255,255,${Math.random()*0.06})`;x.fillRect(Math.random()*256,Math.random()*256,2,2)}
    // пятна крови старые
    for(let i=0;i<7;i++){x.fillStyle='rgba(120,10,10,.35)';x.beginPath();x.ellipse(Math.random()*256,Math.random()*256,10+Math.random()*22,6+Math.random()*14,Math.random()*3,0,7);x.fill()}
    // неоновая разметка
    x.fillStyle='rgba(5,217,232,.5)';x.fillRect(0,124,256,3);
    x.fillStyle='rgba(255,42,109,.4)';x.fillRect(124,0,3,256);
    return c;
  }
  function bloodTexture(){
    const c=makeCanvas(128,128);const x=c.getContext('2d');
    x.clearRect(0,0,128,128);
    for(let i=0;i<26;i++){x.fillStyle=`rgba(160,0,0,${.35+Math.random()*.5})`;x.beginPath();x.ellipse(64+(Math.random()-.5)*70,64+(Math.random()-.5)*70,4+Math.random()*16,3+Math.random()*10,Math.random()*3,0,7);x.fill()}
    return c;
  }
  function glowTexture(color){
    const c=makeCanvas(64,64);const x=c.getContext('2d');
    const g=x.createRadialGradient(32,32,2,32,32,32);
    g.addColorStop(0,color);g.addColorStop(1,'transparent');
    x.fillStyle=g;x.fillRect(0,0,64,64);return c;
  }

  return {player,raptor,raptorHurt,human,alpha,floor:floorTexture(),blood:bloodTexture(),
    glowCyan:glowTexture('rgba(5,217,232,.9)'),glowPink:glowTexture('rgba(255,42,109,.9)'),
    glowFire:glowTexture('rgba(255,140,0,.95)'),glowAcid:glowTexture('rgba(209,240,66,.95)'),
    glowFrost:glowTexture('rgba(160,220,255,.95)'),glowToxin:glowTexture('rgba(120,255,120,.9)')};
}
