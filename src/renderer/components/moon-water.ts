// The foreground flowers are already painted into the lake. Sample one wave
// per floating cluster so the petals keep their outline as they bob and roll.
// Positions and radii in pixels of the original 1659 × 948 illustration.
const blossoms = [
  [346,659,21,16],[446,726,22,13],[550,724,23,15],
  [455,795,32,18],[502,785,17,9],[532,800,18,10],[675,769,27,14],
  [779,793,21,12],[889,740,26,17],[944,732,29,19],
  [506,834,26,17],[558,836,26,15],[535,861,49,27],[620,836,21,11],
  [680,829,21,13],[741,843,36,22],[886,842,35,19],
  [400,906,31,17],[454,902,33,18],[515,912,30,18],[560,920,30,21],
  [579,884,20,12],[633,887,42,23],[742,893,21,13],
];

export function waterMask(ctx:CanvasRenderingContext2D) {
  ctx.save();
  ctx.filter='blur(3px)';
  ctx.fillStyle='#0000ff';
  // Leave out the branch, rocks, porch, finials and the diagonal railing.
  ctx.fill(new Path2D(
    'M388 557 L1371 558 L1353 625 L1345 643 L1344 753 L1013 834 L1007 791 L979 767 L948 802 L934 850 '+
    'L529 938 L489 936 L467 923 L363 923 L353 893 L468 876 L453 800 L380 779 L357 742 L267 708 L244 666 L378 636 Z'
  ));
  ctx.restore();
  const map=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height);
  // Below the shore the cloud and star channels are free. Store an offset
  // to a petal's pivot in RG and its feather in inverse alpha. Blue remains
  // the shoreline. This is built once, with no per-frame canvas readbacks.
  for(const [cx,cy,rx,ry] of blossoms) {
    for(let y=cy-ry;y<cy+ry;y++) for(let x=cx-rx;x<cx+rx;x++) {
      const dx=x+.5-cx,dy=y+.5-cy;
      const t=Math.min(1,Math.max(0,(1-Math.hypot(dx/rx,dy/ry))/.48));
      const weight=t*t*(3-2*t);
      const i=4*(y*map.width+x);
      if(255*(1-weight)>=map.data[i+3])continue;
      map.data[i]=128+dx*2;
      map.data[i+1]=128+dy*2;
      map.data[i+3]=255*(1-weight);
    }
  }
  return map;
}

// The water, the painted flowers and newly landed petals all see the same
// travelling swells. Horizontal drift lags each crest by a quarter cycle.
export const waveShader = `
vec3 surfaceMotion(vec2 p,float t) {
  float depth = smoothstep(552.,905.,p.y);
  float a = dot(p,vec2(.019,.061)) - 1.97*t;
  float b = dot(p,vec2(-.033,.048)) - 1.32*t;
  float current = sin(p.y*.034 + t*.82 + .004*p.x);
  float gain = sqrt(intensity)*(.14+1.22*depth);
  return vec3(3.8*cos(a)+1.7*cos(b)+3.1*current,
              2.42*sin(a)+1.24*sin(b),
              .086*cos(a)-.069*cos(b))*gain;
}
`;

export const waterShader = `
vec4 movingWater(vec2 p,vec4 mask) {
  float anchored = 1.-mask.a;
  vec2 local = (mask.rg*255.-128.)*.5*anchored;
  vec3 wave = surfaceMotion(p-local,time);
  float roll = wave.z;
  // Rigid rotation around each pivot, feathered out into the surrounding water.
  vec2 shift = wave.xy*mix(.24,1.,anchored) + vec2(-local.y,local.x)*roll;
  vec2 source = (p-shift*mask.b)/artSize;
  vec3 paint = texture2D(artwork,source).rgb;
  // Keep the glints on the exposed lake, not across the painted pink petals.
  float pink = smoothstep(.025,.15,paint.r-paint.g)*smoothstep(.15,.65,paint.r);
  vec4 light = lakeLight(p-wave.xy*.48);
  light *= (1.-.94*pink)*intensity*(1.85-.85*intensity);
  paint *= 1.+wave.z*.48*anchored;
  return vec4(paint*(1.-min(1.,light.a))+light.rgb,1.)*mask.b;
}
`;
