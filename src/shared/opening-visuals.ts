export const OPENING_DURATION=2000;
export const openingParticleStyles=`
.energy-field{position:absolute;inset:0;pointer-events:none;border-radius:50%}
.energy-ring{position:absolute;inset:-47px;border:1px solid #adbdff20;border-radius:50%;box-shadow:0 0 18px #9bbcff12,inset 0 0 12px #9bbcff10;animation:energy-breathe 1.5s ease-in-out infinite alternate}
.energy-ring.inner{inset:-27px;border-color:#d3beff28;animation-delay:-.7s}
.energy-particle{position:absolute;left:50%;top:50%;width:4px;height:4px;border-radius:50%;background:#d8e9ff;box-shadow:0 0 7px #99c7ff,0 0 14px #b8abff88;animation:energy-inflow var(--life,1.6s) linear var(--delay) infinite;transform-origin:0 0}
.energy-particle:nth-child(3n){width:3px;height:3px;background:#e8cfff}
@keyframes energy-inflow{0%{transform:rotate(var(--angle)) translateY(-153px) scale(.2);opacity:0}15%{opacity:.9}65%{opacity:1}100%{transform:rotate(calc(var(--angle) + 160deg)) translateY(-72px) scale(.15);opacity:0}}
@keyframes energy-breathe{from{opacity:.4;scale:.96}to{opacity:1;scale:1.03}}
@media(prefers-reduced-motion:reduce){.energy-particle,.energy-ring{animation:none;opacity:.4}}
`;
export function openingParticles():string{
 return `<div class="energy-field" aria-hidden="true"><span class="energy-ring"></span><span class="energy-ring inner"></span>${Array.from({length:42},(_,i)=>`<i class="energy-particle" style="--angle:${i*360/42}deg;--delay:${-i*.137}s;--life:${1.2+(i%7)*.12}s"></i>`).join('')}</div>`;
}
