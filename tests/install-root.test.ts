import { expect, it } from "vitest";
import { chooseDefaultInstallRoot } from "../src/main/services/install-root";

const gib = 1024 ** 3;

it("prefers D even when C has enough free space", async () => {
  const root = await chooseDefaultInstallRoot("C:\\Users\\Player\\AppData\\Roaming\\zhumeng-launcher", async () => ({ bavail: 20, bsize: gib }));
  expect(root).toBe("D:\\筑梦启动器\\游戏库");
});

it("checks C only after all data drives", async () => {
  const seen:string[]=[];
  const root = await chooseDefaultInstallRoot("C:\\Users\\Player\\AppData\\Roaming\\zhumeng-launcher", async path => {
    seen.push(path[0]);
    if(path[0]!=="C") throw Error("missing");
    return {bavail:20,bsize:gib};
  });
  expect(seen.join("")).toBe("DEFGHIJKLMNOPQRSTUVWXYZC");
  expect(root).toBe("C:\\Users\\Player\\AppData\\Roaming\\zhumeng-launcher\\installations");
});

it("chooses E before C when D is low", async () => {
  const free: Record<string, number> = { "C:\\": 200 * gib, "D:\\": 6 * gib, "E:\\": 100 * gib };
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
