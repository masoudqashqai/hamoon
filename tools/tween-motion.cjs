// To regenerate the bundled atlas from the project root:
// npm install --no-save --package-lock=false sharp@0.35.6
// node tools/tween-motion.cjs
// Build in-between poses from the painted keys. Track nearby edges and warp
// each key toward its neighbour, so moving feet and wings keep a single outline.
const sharp = require('sharp');
const fs = require('node:fs/promises');
const frames = require('../src/art/motion.json');
const output = 'src/art/';
const hero = ['S', 'SE', 'E', 'NE', 'N'];
const creatures = ['skeleton', 'snake', 'rat', 'bat', 'spider', 'scorpion', 'boss'];
const clamp = (x, max) => Math.max(0, Math.min(max, x));

function track(from, into, w, h) {
  const step = 6, cols = Math.ceil(w / step) + 1, rows = Math.ceil(h / step) + 1;
  const grid = new Float32Array(rows * cols * 2);
  const lum = image => new Float32Array(w * h).map((_, i) => {
    const p = i * 4;
    return image[p + 3] * (.45 + (.30 * image[p] + .55 * image[p+1] + .15 * image[p+2]) / 255);
  });
  const a = lum(from), b = lum(into);
  for (let gy = 0; gy < rows; gy++) for (let gx = 0; gx < cols; gx++) {
    const x = gx * step, y = gy * step, index = 2 * (gy * cols + gx);
    let best = Infinity, bestX = 0, bestY = 0;
    for (const [radius, stride] of [[16, 4], [3, 1]]) {
      const startX = bestX, startY = bestY;
      for (let dy = startY-radius; dy <= startY+radius; dy += stride) for (let dx = startX-radius; dx <= startX+radius; dx += stride) {
        let cost = .6 * (dx*dx + dy*dy);
        for (let iy = -5; iy <= 5; iy += 2) for (let ix = -5; ix <= 5; ix += 2) {
          const value = a[clamp(y+iy,h-1)*w + clamp(x+ix,w-1)];
          const match = b[clamp(y+iy+dy,h-1)*w + clamp(x+ix+dx,w-1)];
          cost += Math.min(120, Math.abs(value-match));
        }
        if (cost < best) { best = cost; bestX = dx; bestY = dy; }
      }
    }
    grid[index] = bestX;
    grid[index+1] = bestY;
  }
  // Neighbouring patches share joints and fabric. Remove isolated matches.
  const smooth = grid.slice();
  for (let y = 1; y < rows-1; y++) for (let x = 1; x < cols-1; x++) for (let d=0; d<2; d++) {
    const i = 2*(y*cols+x)+d;
    const near = [grid[i],grid[i-2],grid[i+2],grid[i-cols*2],grid[i+cols*2]].sort((a,b)=>a-b);
    smooth[i] = near[2]*.7 + grid[i]*.3;
  }
  return (x,y,d) => {
    x=clamp(x,w-1)/step; y=clamp(y,h-1)/step;
    const i=2*(Math.floor(y)*cols+Math.floor(x))+d, fx=x%1, fy=y%1;
    return (smooth[i]*(1-fx)+smooth[i+2]*fx)*(1-fy)
      + (smooth[i+2*cols]*(1-fx)+smooth[i+2*cols+2]*fx)*fy;
  };
}

function warp(source, target, w, h) {
  const field = track(source, target, w, h);
  const result = Buffer.alloc(w*h*4);
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) {
    let sx=x, sy=y;
    for (let n=0;n<3;n++) {
      const dx=field(sx,sy,0), dy=field(sx,sy,1);
      sx=clamp(x-dx/3,w-1); sy=clamp(y-dy/3,h-1);
    }
    const rx=Math.floor(sx), ry=Math.floor(sy), fx=sx-rx, fy=sy-ry;
    let alpha=0, rgb=[0,0,0];
    for (let iy=0;iy<=1;iy++) for(let ix=0;ix<=1;ix++){
      const i=4*(clamp(ry+iy,h-1)*w+clamp(rx+ix,w-1));
      const weight=(ix?fx:1-fx)*(iy?fy:1-fy)*source[i+3];
      alpha+=weight;
      for(let d=0;d<3;d++) rgb[d]+=source[i+d]*weight;
    }
    const dest=4*(y*w+x);
    if(alpha>0) for(let d=0;d<3;d++) result[dest+d]=Math.round(rgb[d]/alpha);
    result[dest+3]=Math.round(alpha);
  }
  return result;
}

async function build() {
  const layers=[], entries={};
  let left=2, top=2, rowH=0;
  for (const name of [...hero,...creatures]) {
    const isHero=hero.includes(name), base=isHero?1:.93;
    // Ground creatures return via the passing pose. Track each edge once in both directions.
    const pairs=isHero?[[1,2],[2,3],[3,4],[4,1]]:[[0,1],[1,2]];
    for(const [a,b] of pairs) {
      const keys=[frames[name+a],frames[name+b]];
      const ax=Math.ceil(Math.max(...keys.map(k=>k[2]*k[4])))+2;
      const w=ax+Math.ceil(Math.max(...keys.map(k=>k[2]*(1-k[4]))))+2;
      const h=Math.max(...keys.map(k=>k[3]))+4;
      const images=await Promise.all(keys.map(async ([left,top,width,height,anchor])=>{
        const input=await sharp(output+'motion.webp').extract({left,top,width,height}).png().toBuffer();
        return sharp({create:{width:w,height:h,channels:4,background:'#0000'}}).composite([{
          input,left:Math.round(ax-width*anchor),top:Math.round((h-height)*base),
        }]).raw().toBuffer();
      }));
      for(let i=0;i<2;i++) {
        const buffer=warp(images[i],images[1-i],w,h);
        if(left+w>1200){top+=rowH+4;rowH=0;left=2;}
        const input=await sharp(buffer,{raw:{width:w,height:h,channels:4}}).png().toBuffer();
        layers.push({input,top,left});
        entries[name+(i?b:a)+'to'+(i?a:b)]=[left,top,w,h,+(ax/w).toFixed(4)];
        left+=w+4; rowH=Math.max(rowH,h);
      }
    }
  }
  await sharp({create:{width:1204,height:top+rowH+2,channels:4,background:'#0000'}})
    .composite(layers).webp({quality:90,alphaQuality:100}).toFile(output+'inbetweens.webp');
  await fs.writeFile(output+'inbetweens.json',JSON.stringify(entries,null,0)+'\n');
  console.log(Object.keys(entries).length+' in-between poses');
}
build().catch(error=>{console.error(error);process.exitCode=1;});
