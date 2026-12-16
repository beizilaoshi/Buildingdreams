import { expect, it } from "vitest";
import { chooseDefaultInstallRoot } from "../src/main/services/install-root";

const gib = 1024 ** 3;

it("keeps the app-data drive when it has enough free space", async () => {
  const root = await chooseDefaultInstallRoot("C:\\Users\\Player\\AppData\\Roaming\\zhumeng-launcher", async () => ({ bavail: 20, bsize: gib }));
  expect(root).toBe("C:\\Users\\Player\\AppData\\Roaming\\zhumeng-launcher\\installations");
});

it("chooses the next roomy drive when the system drive is nearly full", async () => {
  const free: Record<string, number> = { "C:\\": gib / 2, "D:\\": 6 * gib, "E:\\": 100 * gib };
  const root = await chooseDefaultInstallRoot("C:\\Users\\Player\\AppData\\Roaming\\zhumeng-launcher", async (path) => {
    if (free[path] === undefined) throw new Error("drive unavailable");
    return { bavail: free[path], bsize: 1 };
  });
  expect(root).toBe("E:\\筑梦启动器\\游戏库");
});

it("uses the roomiest available drive if no drive reaches the preferred threshold", async () => {
  const free: Record<string, number> = { "C:\\": gib / 2, "D:\\": 6 * gib, "E:\\": 8 * gib };
  const root = await chooseDefaultInstallRoot("C:\\Users\\Player\\AppData\\Roaming\\zhumeng-launcher", async (path) => {
    if (free[path] === undefined) throw new Error("drive unavailable");
    return { bavail: free[path], bsize: 1 };
  });
  expect(root).toBe("E:\\筑梦启动器\\游戏库");
});
