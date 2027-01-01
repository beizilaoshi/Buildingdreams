import { cloudShader, paintCloudMask } from './moon-clouds';
import { waterMask, waterShader, waveShader } from './moon-water';

/** The CSS painting remains the fallback. Only masked areas are resampled. */
const stars = [
  [399,21],[324,28],[143,13],[258,29],[550,125],[973,67],[1098,76],
  [339,183],[455,127],[892,174],[788,67],[492,30],[609,70],[882,38],
  [1040,98],[741,34],[653,137],[243,126],[834,220],[737,197],[511,81],
  [923,93],[854,111],[969,210],[841,312],[284,80],[697,297],[482,248],
  [725,86],[585,255],[571,197],[705,152],[341,82],[572,23],[1041,240],
  [653,255],[1001,280],[676,29],[906,241],[966,133],[1080,180],[193,67],
  [440,67],[805,12],[1020,162],[790,185],[402,255],[940,21],[508,182],
  [802,126],[789,285],[358,302],[947,278],
];
const windows = [
  [367,547],[431,545],[493,544],[572,544],[609,545],[644,545],
  [907,520],[1040,532],[1068,515],[1090,530],[1199,536],[1237,512],
  [1301,496],[1330,466],[1404,457],[1454,412],[1484,404],[1540,460],
];

export function moonLakeMask() {
  const mask = document.createElement('canvas');
  mask.width = 1659; mask.height = 948;
  const ctx = mask.getContext('2d', { alpha: false })!;
  ctx.globalCompositeOperation = 'lighter';
  function glow(x: number, y: number, rx: number, ry: number, color: string, tilt = 0) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(rx, ry);
    const gradient = ctx.createRadialGradient(0,0,0,0,0,1);
    gradient.addColorStop(0, color);
    gradient.addColorStop(.22, color);
    gradient.addColorStop(1, 'transparent');
    ctx.fillStyle = gradient;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }

  paintCloudMask(ctx);

  for (const [i, [x,y]] of stars.entries()) {
    const radius = i % 5 === 0 ? 3.1 : 1.55 + (i % 4) * .28;
    glow(x,y,radius*4.8,radius*4.8,'#005600');
    glow(x,y,radius,radius,'#00ff00');
    if (radius > 2.3) {
      glow(x,y,9,1.2,'#00ae00',-.18);
      glow(x,y,1.2,12,'#00ae00',-.18);
    }
  }
  for (const [x,y] of windows) {
    glow(x,y,16,9,'#006000');
    glow(x,y,6,3,'#00c000');
  }

  return waterMask(ctx);
}

/** Tiny tileable noise field. Hardware interpolation supplies smooth moving gradients. */
export function moonLakeNoise(gl: WebGLRenderingContext) {
  const bytes = new Uint8Array(256 * 256 * 2);
  let state = 724;
  for (let i = 0; i < bytes.length; i++) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    bytes[i] = state >>> 24;
  }
  const texture = gl.createTexture();
  if (!texture) throw Error('noise texture');
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, 256, 256, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, bytes);
  return texture;
}

// Draw the scenery once, then tiny quads for the individual falling blossoms.
// They share the same projection and clock, including when the window is resized.
const corners = [[-1,-1],[1,-1],[-1,1],[-1,1],[1,-1],[1,1]];
export const moonLakeVertices = new Float32Array(
  Array.from({ length: 31 }, (_, i) => corners.flatMap(([x,y]) => [x,y,i-1])).flat()
);

const sceneInputs = `
precision highp float;
varying vec2 screenUV;
varying vec2 offset;
varying vec4 blossom;
varying vec2 landing;
uniform vec4 imageRect;
uniform float time, intensity, effect;
uniform vec2 pointer;
const vec2 artSize = vec2(1659.,948.);
${waveShader}
`;

export const moonLakeVertexShader = sceneInputs + `
attribute vec3 position;
float random(float n) { return fract(sin(n*53.173+2.3)*1134.159); }
void main() {
  float id = position.z;
  if (id < 0.) {
    screenUV = vec2(position.x*.5+.5,.5-position.y*.5);
    gl_Position = vec4(position.xy,0.,1.);
    offset = vec2(0.);
    blossom = vec4(0.);
    landing = vec2(-1.);
    return;
  }

  float t = time / (9.6+random(id)*6.) + fract(id*.61803);
  float seed = id+floor(t)*37.;
  float age = fract(t);
  float fall = min(age/.78,1.);
  float wet = max(0.,(age-.78)/.22);
  float depth = random(seed+83.);
  float a = random(seed+14.);
  float b = random(seed+29.);
  float phase = 6.28*random(seed+58.);
  // Two branches on the left, carried by a common breeze at different depths.
  vec2 start = mod(id,3.) < .5 ? vec2(55.+a*105.,35.+b*96.)
                               : vec2(143.+a*160.,288.+b*211.);
  vec2 end = vec2(419.+random(seed+3.)*745.,611.+depth*172.);
  if (end.x>901.) end.y-=31.;
  vec2 center = mix(start,end,fall);
  float breeze = sin(fall*3.141593);
  center += breeze * (vec2(48.*sin(time*.96+phase),-89.-86.*a+26.*sin(time*1.54+phase))
                  + vec2(29.*sin(time*.79),8.*cos(time*.73)) + pointer*vec2(26.,8.));
  float spin = phase+time*(1.45+b*1.45);
  float radius = 4.3+depth*6.2+2.2*a;
  float flatten = smoothstep(.89,1.,fall);
  float turn = mix(.5+1.12*sin(spin*.63)+.32*cos(spin),.12*sin(spin),flatten);
  if (wet>0.) {
    float contact = time-wet*.22*(9.6+random(id)*6.);
    vec3 wave = surfaceMotion(end,time);
    vec3 initial = surfaceMotion(end,contact);
    center += (wave.xy-initial.xy)*smoothstep(0.,.12,wet);
    turn += (wave.z-initial.z);
  }
  float fold = mix(.24+.76*abs(sin(spin)),.36,flatten);
  float alpha = smoothstep(0.,.06,age)*(1.-smoothstep(.37,1.,wet))*(.64+.36*depth);
  blossom = vec4(radius,turn,fold,alpha);
  landing = vec2(wet,depth);
  offset = position.xy * (radius*1.55+wet*vec2(65.,18.));
  screenUV = imageRect.xy+imageRect.zw*(center+offset)/artSize;
  gl_Position = vec4(screenUV*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}
`;

export const moonLakeShader = sceneInputs + `
uniform sampler2D picture, noiseMap, artwork;
uniform float petalOpacity;
vec2 grain(vec2 q) {
  vec2 f = fract(q);
  return texture2D(noiseMap,(floor(q)+f*f*(3.-2.*f)+.5)/256.).ra;
}
float soft(float x) { return 1.-smoothstep(0.,1.,abs(x)); }

float mist(vec2 p) {
  vec2 q = (p - vec2(13.*time,0.) - pointer*vec2(5.,1.5)) / vec2(74.,21.);
  vec2 wind = grain(q*.52+vec2(.02*time,0.));
  q += (wind-.5)*1.55;
  float w = .47*grain(q).r + .27*grain(q*2.18+vec2(.048*time,0.)).g
          + .16*grain(q*4.35).r + .10*grain(q*8.8).g;
  // A thin, brighter leading edge with softer haze behind it.
  return smoothstep(.40,.64,w) * (.74+.26*soft((w-.57)/.068));
}

${cloudShader}

float ripple(vec2 p, vec2 center, float progress) {
  vec2 d = (p-center)*vec2(1.,4.);
  float distanceToRing = length(d) - 70.*progress;
  float crest = soft(distanceToRing/3.2) + .5*soft((distanceToRing+10.)/3.);
  return crest * smoothstep(0.,.20,progress)*(1.-smoothstep(.32,.95,progress)) * (.35+.65*abs(d.y)/(length(d)+1.));
}

// Rolled, notched sakura petals. The same moving quad carries the contact
// ripple so the ring starts precisely where the petal touches the lake.
vec4 petalLight(vec2 uv) {
  float wet = landing.x;
  float depth = landing.y;
  vec2 d = offset-vec2(7.*wet,0.);
  float c = cos(blossom.y), s = sin(blossom.y);
  vec2 v = mat2(c,-s,s,c)*d/blossom.x;
  v.y = (v.y + .17*(1.-v.x*v.x))/(.57*blossom.z);
  float notch = .27*soft(v.y/.42)*smoothstep(.38,.85,v.x);
  float edge = length(vec2(v.x+notch,v.y*(1.-.27*v.x)));
  float feather = 1.45/blossom.x;
  float petal = (1.-smoothstep(1.-feather,1.+feather,edge))*blossom.w;
  float fold = smoothstep(-.72,.67,v.y);
  vec3 tint = mix(vec3(1.,.59,.80),vec3(1.,.93,.96),fold);
  tint = mix(tint,vec3(.88,.82,1.),(1.-depth)*.28);
  tint += vec3(0.,.10,.04)*soft(v.y/.16);
  vec4 color = vec4(tint,1.)*petal;
  if (wet > 0.) {
    float ring = ripple(offset,vec2(0.),wet)*(.28+.46*depth)*texture2D(picture,uv).b;
    color += vec4(.87,.82,1.,1.)*ring*(1.-petal);
  }
  return color*min(1.,intensity*2.1);
}

// Fine, wind-driven reflections on top of the travelling swells.
vec4 lakeLight(vec2 p) {
  float depth = max((p.y-551.)/320.,0.);
  vec2 q = vec2((p.x-830.)/(16.+depth*16.),log(1.+depth*2.2)*93.);
  vec2 swell = grain(q*.25 + vec2(-.34,.43)*time);
  vec2 wave = grain(q + vec2(-.68,1.03)*time + swell*1.45);
  vec2 glint = grain(q*vec2(1.75,1.33)+vec2(.60,.92)*time+wave*.52);
  float h = .48*wave.r + .32*glint.g + .20*swell.g;
  float moon = soft((p.x-1251.+22.*depth)/(78.+depth*175.));
  float lamps = soft((p.y-572.)/109.) *
    (soft((p.x-1064.)/83.)+soft((p.x-907.)/45.)+soft((p.x-563.)/145.));
  float highlights = smoothstep(.57,.87,h);
  float troughs = 1.-smoothstep(.18,.46,h);
  vec3 tint = mix(vec3(.56,.71,1.),vec3(1.,.87,1.),moon);
  tint = mix(tint,vec3(1.,.76,.48),lamps);
  float flash = highlights*(.31+.61*moon+.44*lamps);
  float shade = troughs*(.15+.36*moon+.31*lamps);
  float caustic = smoothstep(.66,.93,glint.r)*soft((wave.g-.5)/.14);
  flash += (.19+.55*moon+.32*lamps)*caustic;
  return vec4(tint*flash + vec3(.075,.10,.28)*shade,flash+shade);
}

${waterShader}

// A single silver trail high above the ridge at long intervals.
float shootingStar(vec2 p) {
  float cycle = (time+11.6)/13.2;
  float t = fract(cycle)*9.;
  if (t>1.) return 0.;
  vec2 head = vec2(946.+84.*sin(floor(cycle)*2.4),47.)+vec2(-402.,168.)*t;
  vec2 d = p-head;
  float along = dot(d,vec2(.923,-.386));
  float across = dot(d,vec2(.386,.923));
  float tail = smoothstep(-3.,3.,along)*(1.-smoothstep(0.,156.,along));
  float line = soft(across/1.36)+.24*soft(across/4.1);
  return (tail*line + soft(length(d)/4.4)+.28*soft(length(d)/14.))
        * smoothstep(0.,.24,t)*(1.-smoothstep(.67,1.,t));
}

vec4 moonLakeLayer(vec2 uv) {
  vec2 p = uv*artSize;
  vec4 mask = texture2D(picture,uv);
  if (p.y>550.) {
    if (mask.b>0.) return movingWater(p,mask);
    return vec4(0.);
  }
  vec4 base = vec4(0.);
  if (mask.r > 0.) base = mountainClouds(uv,mask.r);
  vec4 light = vec4(0.);
  bool stars = effect == 1. || effect == 3.;
  if (p.y < 365.) {
    float halo = soft((length(p-vec2(1200.,233.))-74.)/68.);
    light += vec4(.93,.81,1.,1.)*halo*(.112+.054*sin(time*1.58));
    if (stars) light += vec4(.78,.87,1.,1.)*shootingStar(p);
  }
  if (mask.g > 0.) {
    // Phase varies gently in image space so each bloom pulses as a unit.
    float phase = dot(p,vec2(.038,.057));
    if (p.y > 490. || (p.x > 1280. && p.y > 380.)) {
      float warmth = .52+.30*sin(phase+time*1.9)+.18*sin(phase*1.6-time*3.2);
      light += vec4(.55,.34,.12,.55)*mask.g*warmth;
    } else if (stars) {
      float pulse = .50+.37*sin(phase+time*1.87)+.13*sin(phase*1.73-time*2.58);
      light += vec4(.84,.90,1.,1.)*mask.g*pulse*pulse*1.4;
    }
  }
  light *= (intensity*(1.85-.85*intensity))/max(1.,light.a);
  return light+base*(1.-light.a);
}

void main() {
  vec2 uv = (screenUV-imageRect.xy)/imageRect.zw;
  if (uv.x<0. || uv.y<0. || uv.x>1. || uv.y>1.) {
    gl_FragColor = vec4(0.);
    return;
  }
  if (landing.x < 0.) gl_FragColor = moonLakeLayer(uv);
  else gl_FragColor = petalLight(uv)*petalOpacity;
}
`;
