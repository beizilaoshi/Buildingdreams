import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readdir, realpath } from "node:fs/promises";
import { join, delimiter } from "node:path";
import type { JavaRuntime } from "../../shared/types";
const exec = promisify(execFile);
export class JavaService {
  async inspect(executable: string): Promise<JavaRuntime> {
    const path = await realpath(executable);
    const { stdout, stderr } = await exec(
      path,
      ["-XshowSettings:properties", "-version"],
      { timeout: 10000, maxBuffer: 131072, windowsHide: true, shell: false },
    );
    const output = stdout + "\n" + stderr;
    const version = output.match(/(?:java|openjdk) version "([^"]+)"/)?.[1];
    if (!version) throw new Error("无法识别 Java 版本");
    const major = Number(
      version.startsWith("1.")
        ? version.split(".")[1]
        : version.split(/[.\-+]/)[0],
    );
    return {
      path,
      version,
      major,
      arch: output.match(/os.arch\s*=\s*(\S+)/)?.[1] ?? "unknown",
    };
  }
  async detect(): Promise<JavaRuntime[]> {
    const executable = process.platform === "win32" ? "java.exe" : "java";
    const candidates = new Set<string>(
      (process.env.PATH ?? "")
        .split(delimiter)
        .filter(Boolean)
        .map((p) => join(p, executable)),
    );
    if (process.env.JAVA_HOME)
      candidates.add(join(process.env.JAVA_HOME, "bin", executable));
    if (process.platform === "win32") {
      for (const base of [
        join(process.env.ProgramFiles ?? "C:\\Program Files", "Java"),
        join(
          process.env.ProgramFiles ?? "C:\\Program Files",
          "Eclipse Adoptium",
        ),
      ]) {
        try {
          for (const entry of await readdir(base))
            candidates.add(join(base, entry, "bin", executable));
        } catch {
          /* optional installation directory */
        }
      }
    }
    const results = await Promise.allSettled(
      [...candidates].map((p) => this.inspect(p)),
    );
    return [
      ...new Map(
        results
          .filter((r) => r.status === "fulfilled")
          .map((r) => [r.value.path, r.value]),
      ).values(),
    ];
  }
}
