import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { LoginFailureCode, MicrosoftClientMatch } from "../../shared/types";

// Public-client metadata is bundled only in the main process. A custom
// build may omit the identifier and supply its own in advanced settings.
export function resolveMicrosoftClientId(override?: string): string {
  if (override?.trim()) return override.trim();
  let bytes: Buffer;
  try {
    bytes = readFileSync(join(__dirname, "microsoft-client.bin"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw new Error("无法读取内置 Microsoft 应用配置");
  }
  if (bytes.length !== 16) throw new Error("内置 Microsoft 应用配置损坏");
  const hex = bytes.toString("hex");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

// Compare the ID sent in this device flow. Settings may change while the browser is open.
export function compareMicrosoftClient(id: string, readBundled = resolveMicrosoftClientId): MicrosoftClientMatch {
  try {
    const bundled = readBundled();
    if (!bundled) return "unavailable";
    return id.trim().toLowerCase() === bundled.toLowerCase() ? "same" : "different";
  } catch {
    // A custom application can still sign in if bundled metadata is unreadable.
    return "unavailable";
  }
}

export function deviceVerificationUri(value: unknown): string {
  if (typeof value !== "string" ||
      !/^https:\/\/(?:www\.)?microsoft\.com\/(?:link|devicelogin)\/?$/i.test(value))
    throw new Error("不允许的验证网址");
  return value;
}

const stages: Record<string, string> = {
  "https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode": "Microsoft 设备授权",
  "https://login.microsoftonline.com/consumers/oauth2/v2.0/token": "Microsoft 登录凭据",
  "https://user.auth.xboxlive.com/user/authenticate": "Xbox Live 身份验证",
  "https://xsts.auth.xboxlive.com/xsts/authorize": "Xbox XSTS 授权",
  "https://api.minecraftservices.com/authentication/login_with_xbox": "Minecraft 登录",
  "https://api.minecraftservices.com/entitlements/mcstore": "Minecraft 游戏授权",
  "https://api.minecraftservices.com/minecraft/profile": "Minecraft 玩家资料",
};

const messages: Record<LoginFailureCode, string> = {
  network_error: "身份服务请求失败，请检查网络后重试",
  invalid_client: "Microsoft 登录应用不可用，请检查客户端 ID 和公共客户端设备授权设置",
  session_error: "登录会话已过期，请重新登录",
  access_restricted: "身份服务拒绝了本次请求，请检查账号和应用权限",
  missing_profile: "请先在 Minecraft 官网创建 Java 版角色",
  xbox_profile: "请先在 Xbox 官网创建玩家档案",
  xbox_region: "当前账号所在地区暂不支持 Xbox 登录",
  xbox_family: "请检查 Xbox 家庭账号权限",
  xbox_terms: "请先在 Xbox 官网确认最新服务条款",
  xbox_age: "请先在 Xbox 官网完成年龄验证",
  app_registration: "Microsoft 和 Xbox 已授权，但 Minecraft 拒绝了登录应用的注册信息",
  unexpected_page: "身份服务返回了网页，请检查系统代理、网络登录页和网络连接",
  rate_limited: "身份服务请求过于频繁，请稍后再试",
};

export class MicrosoftAuthError extends Error {
  constructor(readonly code: LoginFailureCode, readonly diagnostic: string) {
    super(messages[code] + "（" + diagnostic + "）");
  }
}

// Never pass arbitrary response fields, URLs, tokens or user identifiers to the UI/log.
export function authFailure(url: string, status: number, data: unknown, html = false): MicrosoftAuthError {
  const stage = stages[url] ?? "身份服务";
  const details = data && typeof data === "object" ? data as Record<string,unknown> : {};
  const error = typeof details.error === "string" ? details.error : "";
  const diagnostic = [stage, status ? "HTTP " + status : "连接失败"];
  const fail = (code: LoginFailureCode) => new MicrosoftAuthError(code, diagnostic.join(" · "));
  if (html) diagnostic.push("HTML");
  if (!status || status >= 500) return fail("network_error");
  if (status === 429) return fail("rate_limited");
  if (html) return fail("unexpected_page");
  if (url.startsWith("https://login.microsoftonline.com/")) {
    const aad = Array.isArray(details.error_codes) ? details.error_codes[0] : undefined;
    if (Number.isSafeInteger(aad) && aad > 0 && aad <= 99999999) diagnostic.push("AADSTS" + aad);
    if (["invalid_client", "unauthorized_client", "invalid_scope"].includes(error))
      return fail("invalid_client");
    if (error === "invalid_grant" || error === "bad_verification_code")
      return fail("session_error");
  }
  if (url === "https://xsts.auth.xboxlive.com/xsts/authorize" || url === "https://user.auth.xboxlive.com/user/authenticate") {
    const xerr = Number(details.XErr);
    if (Number.isInteger(xerr) && xerr >= 2148000000 && xerr <= 2148999999)
      diagnostic.push("XErr " + xerr);
    switch (xerr) {
      case 2148916233: return fail("xbox_profile");
      case 2148916234: return fail("xbox_terms");
      case 2148916235: return fail("xbox_region");
      case 2148916222:
      case 2148916236:
      case 2148916237: return fail("xbox_age");
      case 2148916238: return fail("xbox_family");
    }
  }
  if (url.startsWith("https://api.minecraftservices.com/")) {
    if (url.endsWith("/authentication/login_with_xbox") &&
        [error, details.errorMessage, details.message, details.developerMessage, details.errorType].some(
      text => typeof text === "string" && /invalid[ _-]+app(?:lication)?[ _-]+registration/i.test(text))) {
      diagnostic.push("Invalid app registration");
      return fail("app_registration");
    }
    if (status === 404 && url.endsWith("/minecraft/profile")) return fail("missing_profile");
  }
  if (status >= 200 && status < 300) return fail("network_error");
  return fail("access_restricted");
}
