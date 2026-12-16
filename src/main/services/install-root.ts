import { statfs } from "node:fs/promises";
import { join } from "node:path";

const GIB = 1024 ** 3;
const preferredMinimum = 15 * GIB;
const emergencyMinimum = 4 * GIB;

/** Keep installs beside app data while it has room, otherwise advance to a roomy drive. */
export async function chooseDefaultInstallRoot(
  userDataRoot: string,
  probe: (path: string) => Promise<{ bavail: number; bsize: number }> = statfs,
): Promise<string> {
  const defaultRoot = join(userDataRoot, "installations");
  const match = /^([a-z]):[\\/]/i.exec(userDataRoot);
  if (!match) return defaultRoot;

  const preferredDrive = match[1].toUpperCase();
  const drives = [preferredDrive, ..."CDEFGHIJKLMNOPQRSTUVWXYZ".split("").filter((drive) => drive !== preferredDrive)];
  let roomiest: { drive: string; free: number } | undefined;
  for (const drive of drives) {
    try {
      const space = await probe(`${drive}:\\`);
      const free = space.bavail * space.bsize;
      if (!Number.isFinite(free) || free <= 0) continue;
      if (!roomiest || free > roomiest.free) roomiest = { drive, free };
      if (free < preferredMinimum) continue;
      return drive === preferredDrive
        ? defaultRoot
        : join(`${drive}:\\`, "筑梦启动器", "游戏库");
    } catch {
      // An absent or inaccessible drive is simply skipped.
    }
  }

  if (roomiest && roomiest.free >= emergencyMinimum)
    return roomiest.drive === preferredDrive
      ? defaultRoot
      : join(`${roomiest.drive}:\\`, "筑梦启动器", "游戏库");
  return defaultRoot;
}
