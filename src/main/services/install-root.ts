import { statfs } from "node:fs/promises";
import { join } from "node:path";

const GIB = 1024 ** 3;
const preferredMinimum = 15 * GIB;
const emergencyMinimum = 4 * GIB;

/** Prefer data drives in letter order. Only try C after D through Z. */
export async function chooseDefaultInstallRoot(
  userDataRoot: string,
  probe: (path: string) => Promise<{ bavail: number; bsize: number }> = statfs,
): Promise<string> {
  const defaultRoot = join(userDataRoot, "installations");
  const match = /^([a-z]):[\\/]/i.exec(userDataRoot);
  if (!match) return defaultRoot;

  const drives = "DEFGHIJKLMNOPQRSTUVWXYZC";
  const rootFor = (drive:string) => drive === "C" && match[1].toUpperCase() === "C"
    ? defaultRoot : join(`${drive}:\\`, "筑梦启动器", "游戏库");
  let roomiest: { drive: string; free: number } | undefined;
  for (const drive of drives) {
    try {
      const space = await probe(`${drive}:\\`);
      const free = space.bavail * space.bsize;
      if (!Number.isFinite(free) || free <= 0) continue;
      if (!roomiest || free > roomiest.free) roomiest = { drive, free };
      if (free < preferredMinimum) continue;
      return rootFor(drive);
    } catch {
      // An absent or inaccessible drive is simply skipped.
    }
  }

  if (roomiest && roomiest.free >= emergencyMinimum)
    return rootFor(roomiest.drive);
  return rootFor("C");
}
