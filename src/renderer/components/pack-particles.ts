import { e } from "../ui";

/** Small, decorative orbit used by both the page drop target and global drag overlay. */
export function packParticleOrbit() {
  const stage = e("span", "pack-orbit-stage");
  stage.setAttribute("aria-hidden", "true");
  stage.append(e("span", "pack-drop-icon", "↓"));
  for (let index = 0; index < 24; index++) {
    const particle = e("span", "pack-orbit-particle");
    particle.style.setProperty("--orbit-radius", `${43 + (index % 4) * 7}px`);
    particle.style.setProperty("--orbit-duration", `${2.6 + (index % 4) * 0.6}s`);
    particle.style.setProperty("--orbit-delay", `${-index * 0.37}s`);
    particle.style.setProperty("--particle-size", `${index % 3 === 0 ? 6 : 4}px`);
    stage.append(particle);
  }
  return stage;
}
