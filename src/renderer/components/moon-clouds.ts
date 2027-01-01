// Boundaries in moonlake.png coordinates. Both the arriving cloud and its
// source texel must be inside a bank, so mountain peaks cannot travel with it.
export function paintCloudMask(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = '#f00';
  const bank = (blur: number, path: string) => {
    ctx.filter = `blur(${blur}px)`;
    ctx.fill(new Path2D(path));
  };
  // High wisps in the west, above the flowering branches.
  bank(7, 'M167 240 Q290 258 434 292 L570 357 L543 390 L395 362 L302 342 L245 313 L166 280 Z');
  bank(8, 'M375 340 Q573 364 746 347 L844 391 L774 413 L680 399 L514 404 L414 389 Z');
  // Distant cloud tops behind the left ridge.
  bank(4, 'M303 373 Q440 357 572 391 L719 379 L787 416 L737 456 L708 450 L688 453 L651 447 L595 465 L551 481 L484 468 L441 461 L395 474 L344 458 L299 436 Z');
  // Silver edges between the moon and mountain ridges.
  bank(6, 'M1010 19 L1105 9 L1201 20 L1311 119 L1372 181 L1326 207 L1267 155 L1177 142 L1103 112 Z');
  bank(4, 'M871 312 L907 300 L1034 295 L1145 310 L1235 303 L1295 276 L1340 216 L1390 196 L1460 203 L1477 252 L1430 289 L1397 315 L1372 306 L1336 290 L1284 344 L1239 356 L1205 383 L1170 401 L1119 387 L1080 365 L1042 364 L1029 357 L984 386 L937 409 L876 396 L833 379 L939 361 Z');
  bank(4, 'M1409 309 L1465 263 L1510 249 L1511 285 L1552 300 L1543 332 L1518 338 L1470 323 L1444 329 Z');
  // The nearer ribbon of mist follows the valley, passing behind the trees.
  bank(2.5, 'M558 489 L589 478 L635 494 L694 490 L733 483 L774 470 L819 477 L857 465 L898 445 L924 433 L960 429 L990 419 L1026 443 L1080 421 L1112 428 L1153 420 L1198 401 L1243 395 L1288 390 L1322 370 L1376 366 L1426 365 L1417 394 L1360 402 L1331 425 L1288 442 L1245 436 L1207 430 L1167 448 L1133 461 L1080 447 L1027 470 L977 455 L946 468 L927 471 L890 489 L845 505 L820 512 L784 502 L748 505 L699 521 L655 510 L640 506 L603 502 Z');
  ctx.restore();
}

export const cloudShader = `
// Two staggered translations carry the painted details downwind. Fade each
// pass out before it wraps, keeping the image still at the mountain boundary.
vec4 cloudPass(vec2 p, vec2 travel, float phase) {
  float age = fract(phase);
  vec2 source = (p - (age - .5) * travel) / artSize;
  float coverage = texture2D(picture, source).r;
  float weight = smoothstep(.055, .445, min(age, 1.-age)) * coverage;
  return vec4(texture2D(artwork, source).rgb, 1.) * weight;
}

vec4 mountainClouds(vec2 uv, float mask) {
  vec2 p = uv * artSize;
  // The shaded valley is closer and rises to the east. Wind travels along
  // its incline, while high clouds glide more slowly past the moon.
  float nearBank = smoothstep(447., 482., p.y + .13*(p.x-770.)) * smoothstep(532., 658., p.x);
  float west = 1.-smoothstep(300., 593., p.x);
  vec2 travel = vec2(58.+20.*nearBank, 13.*west-14.*nearBank);
  // Stagger the handoff across the panorama so distant banks don't all
  // soften at once. Keep this gradient small to preserve the cloud shapes.
  float phase = time * .119 + dot(p,vec2(.00058,-.0004));
  vec4 cloud = cloudPass(p,travel,phase) + cloudPass(p,travel,phase+.5);
  // A softer, independently travelling veil rolls across the cloud faces.
  // Keep the lighting local so passing mist retains the painting's colours.
  float veil = mist(p);
  float moonSide = soft((p.x-1210.)/422.);
  vec3 silver = mix(vec3(.69,.74,1.),vec3(1.,.88,.98),moonSide);
  cloud.rgb = mix(cloud.rgb, silver*cloud.a, veil*(.10+.09*nearBank));
  cloud.rgb *= .965+.055*veil;
  return cloud * (mask * smoothstep(0., .45, intensity));
}
`;
