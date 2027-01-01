import { externalAccountsPanel, externalLogin, externalSignout } from "./external-account";
import { skinWorkbench } from './skin-workbench';
import type { AccountSummary, DeviceLogin } from "../../shared/types";
import {
  api,
  state,
  e,
  button,
  panel,
  input,
  field,
  refresh,
  focusAccounts,
  selectAccount,
  account as currentAccount,
} from "../ui";
import { dialog } from "./dialog";
import "./account-manager.css";

function message(error: unknown): string {
  return String(error)
    .replace(/^Error:\s*/, "")
    .replace(/^Error invoking remote method '[^']+':\s*/, "")
    .replace(/^Error:\s*/, "");
}

export function localAccountDialog(
  account?: AccountSummary,
  done: () => unknown = () => {},
) {
  const body = e("form");
  const name = input(account?.name ?? "");
  const error = e("p", "account-error");
  error.setAttribute("role", "alert");
  body.append(
    field("本地玩家名", name),
    e(
      "p",
      "muted",
      account
        ? "改名会改变离线 UUID，世界存档及服务器可能将你识别为新玩家。账号记录和选择保持不变。"
        : "使用 3–16 位英文字母、数字或下划线。",
    ),
    error,
  );
  const modal = dialog(account ? "修改本地玩家名" : "添加本地账号", body);
  const leave = () => modal.close();
  window.addEventListener("navigate", leave);
  modal.addEventListener(
    "close",
    () => window.removeEventListener("navigate", leave),
    { once: true },
  );
  name.oninput = () => {
    error.textContent = "";
  };
  let busy = false;
  let recoveryButton: HTMLButtonElement | undefined;
  const save = button("保存", () => submit(), "primary");
  body.append(
    save,
    button("取消", () => modal.close(), "quiet"),
  );
  const submit = async () => {
    if (busy) return;
    error.textContent = "";
    if (!/^[A-Za-z0-9_]{3,16}$/.test(name.value)) {
      error.textContent = "本地名称须为 3–16 位字母、数字或下划线";
      return;
    }
    busy = true;
    save.disabled = true;
    try {
      const result = account
        ? await api("accounts.renameLocal", {
            id: account.id,
            name: name.value,
          })
        : await api("accounts.addLocal", name.value);
      if (!modal.open) return;
      if (!account) selectAccount(result);
      await refresh();
      if (!modal.open) return;
      recoveryButton?.remove();
      modal.close();
      done();
    } catch (err) {
      if (modal.open) {
        const detail = message(err);
        error.textContent = detail;
        if (!account && detail.includes("账户保险库无法读取") && !recoveryButton) {
          const warning = e("p", "muted", "这会把无法解密的旧账号库原样备份，随后创建新的账号库。备份仍保留在应用数据目录中，但旧账号凭据无法由当前系统解密。确定继续后会自动添加此本地账号。");
          recoveryButton = button("备份旧账号库并继续", async () => {
            if (busy) return;
            recoveryButton!.disabled = true;
            error.textContent = "正在安全备份旧账号库…";
            try {
              const backup = await api("accounts.recoverUnreadableVault", undefined);
              error.textContent = backup.backupName
                ? `旧账号库已备份为 ${backup.backupName}，正在添加本地账号…`
                : "账号库已恢复读取，正在添加本地账号…";
              recoveryButton?.remove();
              recoveryButton = undefined;
              await submit();
            } catch (recoveryError) {
              error.textContent = message(recoveryError);
              if (recoveryButton) recoveryButton.disabled = false;
            }
          }, "quiet");
          body.append(warning, recoveryButton);
        }
      }
    } finally {
      busy = false;
      save.disabled = false;
    }
  };
  body.onsubmit = (event) => {
    event.preventDefault();
    void submit();
  };
  queueMicrotask(() => name.focus());
  return modal;
}
let activeLogin: HTMLDialogElement | undefined;
export function microsoftLogin(
  done: () => unknown,
  clientConfigured: (id: string) => void = () => {},
) {
  if (activeLogin?.open) {
    activeLogin.focus();
    return;
  }
  const body = e("div", "microsoft-login");
  const status = e("p", "", "正在准备 Microsoft 登录…");
  status.setAttribute("role", "status");
  const content = e("div", "microsoft-login-content");
  body.append(status, content);
  const modal = (activeLogin = dialog("登录 Microsoft", body));
  let live = true,
    epoch = 0,
    login: DeviceLogin | undefined,
    timer: ReturnType<typeof setTimeout> | undefined,
    busy = false;
  const current = (generation: number) =>
    live && modal.open && generation === epoch;
  const cancel = (id: string) =>
    void api("accounts.cancelMicrosoftLogin", id).catch(() => {});
  const stop = () => {
    if (!live) return;
    live = false;
    epoch++;
    clearTimeout(timer);
    if (login) cancel(login.loginId);
    window.removeEventListener("navigate", navigate);
    if (activeLogin === modal) activeLogin = undefined;
  };
  const close = () => {
    stop();
    modal.close();
  };
  const navigate = () => close();
  window.addEventListener("navigate", navigate);
  modal.addEventListener("close", stop, { once: true });
  modal.addEventListener("cancel", (event) => {
    event.preventDefault();
    close();
  });
  modal.querySelector("button")!.onclick = close;
  const retry = button("重试登录", () => begin(), "primary");
  retry.hidden = true;
  const actions = e("div", "microsoft-login-actions");
  actions.append(retry, button("取消登录", close, "quiet"));
  body.append(actions);
  const terminal: Record<string, string> = {
    expired: "设备代码已过期，请重试登录。",
    declined: "授权已拒绝，请重试登录。",
    cancelled: "登录已取消。",
    unlicensed: "此 Microsoft 账号没有 Minecraft Java 版授权，请换账号后重试。",
    xbox_profile: "请先使用此 Microsoft 账号登录 Xbox 官网，创建 Xbox 玩家档案后重试。",
    xbox_family: "此账号受到 Xbox 家庭设置限制，请让家庭组织者检查账号权限后重试。",
    xbox_region: "当前账号所在地区暂不支持 Xbox 登录，请查看 Xbox 官网的服务地区说明。",
    access_restricted: "身份服务拒绝了本次请求。请根据下方失败环节核对账号和应用权限。",
    app_registration: "Microsoft 和 Xbox 已授权，但 Minecraft 未认可当前登录应用。",
    unexpected_page: "登录请求返回了网页，可能遇到网络拦截。请检查系统代理、VPN 或网络登录页，再重试。",
    rate_limited: "登录请求过于频繁，请稍后再试。",
    xbox_age: "请先在 Xbox 官网完成年龄验证，再重新登录。",
    xbox_terms: "请先在 Xbox 官网确认最新服务条款，再重新登录。",
    missing_profile: "此账号尚未创建 Minecraft Java 版角色，请在 Minecraft 官网设置玩家名后重试。",
    network_error: "认证网络请求失败，请检查网络后重试。",
    invalid_client: "Microsoft 登录应用配置无效，请检查设置中的客户端 ID 和设备授权配置。",
    session_error: "登录会话无效，请重新获取代码并授权。",
  };
  const showDevice = (session: DeviceLogin, generation: number) => {
    const copied = e("p", "muted", "正在复制代码…");
    const opened = e("p", "muted", "正在打开 Microsoft 验证页面…");
    const copy = async () => {
      try {
        await api("accounts.copyUserCode", session.userCode);
        if (current(generation)) copied.textContent = "代码已复制，请粘贴到 Microsoft 验证页面。";
      } catch {
        if (current(generation)) copied.textContent = "复制失败，请手动复制上方代码或重试。";
      }
    };
    const open = async () => {
      try {
        await api("app.openVerification", session.verificationUri);
        if (current(generation)) opened.textContent = "已打开 Microsoft 验证页面。";
      } catch {
        if (current(generation))
          opened.textContent = `打开失败，请在浏览器中访问 ${session.verificationUri}`;
      }
    };
    status.textContent = "请在浏览器中登录拥有 Minecraft Java 版的 Microsoft 账号。授权后，筑梦会自动完成登录。";
    const controls = e("div", "microsoft-login-actions");
    controls.append(
      button("复制代码", copy, "quiet"),
      button("重新打开验证页面", open, "primary"),
    );
    content.replaceChildren(
      e("div", "device-code", session.userCode),
      copied,
      opened,
      controls,
      e("p", "muted", "仅在 Microsoft 官方页面输入此代码，请勿分享给他人。"),
    );
    void copy();
    void open();
  };
  const poll = async (generation: number) => {
    if (!current(generation) || !login) return;
    const session = login;
    try {
      const result = await api("accounts.pollMicrosoftLogin", session.loginId);
      if (!current(generation)) return;
      if (result.status === "pending") {
        timer = setTimeout(() => void poll(generation), result.interval * 1000);
        return;
      }
      content.replaceChildren();
      login = undefined;
      if (result.status === "completed") {
        selectAccount(result.account);
        await refresh();
        if (!current(generation)) return;
        close();
        done();
        return;
      }
      const reason = result.status === "failed" ? result.code : result.status;
      status.textContent = terminal[reason] ?? "登录未完成，请重试。";
      if (result.status === "failed" && result.diagnostic) {
        content.append(e("p", "login-diagnostic", result.diagnostic));
      }
      if (result.status === "failed" && result.code === "app_registration") {
        const advice = result.clientMatch === "same"
          ? "本次登录的客户端 ID 与筑梦内置 ID 一致。清空设置不会更换应用。请将脱敏信息交给开发者，核对 Mojang 允许列表中的客户端 ID。"
          : result.clientMatch === "different"
            ? "本次登录的客户端 ID 与内置 ID 不同。可在设置的「账号」中清空自定义客户端 ID 并保存，改用内置应用登录。"
            : "未能比对内置 ID。请核对本次登录使用的客户端 ID 是否已获 Mojang 授权。";
        const feedback = e("p", "muted");
        feedback.setAttribute("aria-live", "polite");
        const copy = button("复制脱敏信息", async () => {
          try {
            await api("accounts.copyRegistrationReport", session.loginId);
            feedback.textContent = "已复制失败时间、接口和错误码，不含账号、应用 ID 或令牌。";
          } catch (err) {
            feedback.textContent = message(err);
          }
        }, "quiet");
        feedback.hidden = true;
        copy.addEventListener("click", () => { feedback.hidden = false; });
        copy.classList.add("copy-login-report");
        actions.prepend(copy);
        content.append(e("p", "muted", "尚未检查游戏购买资格。" + advice), feedback);
      }
      retry.hidden = false;
    } catch (err) {
      if (current(generation)) {
        content.replaceChildren();
        status.textContent = "登录检查失败：" + message(err);
        retry.hidden = false;
      }
    }
  };
  const configure = () => {
    const client = input(state.settings.microsoftClientId);
    const error = e("p", "account-error");
    error.setAttribute("role", "alert");
    content.replaceChildren(
      e(
        "p",
        "muted",
        "此版本尚未配置有效的 Microsoft 应用。请填写已获 Minecraft 授权的公共客户端 ID，无需客户端密钥。",
      ),
      field("Microsoft 客户端 ID", client),
      error,
      button(
        "保存并重试",
        async () => {
          if (busy) return;
          busy = true;
          try {
            state.settings = await api("settings.patch", {
              microsoftClientId: client.value.trim(),
            });
            clientConfigured(state.settings.microsoftClientId);
          } catch (err) {
            error.textContent = message(err);
            busy = false;
            return;
          }
          busy = false;
          if (live) await begin();
        },
        "primary",
      ),
    );
  };
  const begin = async () => {
    if (busy || !live) return;
    busy = true;
    const generation = ++epoch;
    clearTimeout(timer);
    if (login) cancel(login.loginId);
    login = undefined;
    content.replaceChildren();
    actions.querySelector(".copy-login-report")?.remove();
    retry.hidden = true;
    status.textContent = "正在准备 Microsoft 登录…";
    try {
      const session = await api("accounts.beginMicrosoftLogin", undefined);
      if (!current(generation)) {
        cancel(session.loginId);
        return;
      }
      login = session;
      showDevice(session, generation);
      timer = setTimeout(() => void poll(generation), session.interval * 1000);
    } catch (err) {
      if (current(generation)) {
        status.textContent = "无法开始登录：" + message(err);
        if (String(err).includes("请配置有效微软客户端 ID"))
          configure();
        else retry.hidden = false;
      }
    } finally {
      busy = false;
    }
  };
  void begin();
  return modal;
}
export function accountManager(clientConfigured: (id: string) => void = () => {}) {
  const node = panel(
    "账号与身份",
    "正版账号在 Microsoft 官方页面授权。本地账号仅适用于离线游戏。",
  );
  focusAccounts(node);
  const list = e("div");
  const render = () => {
    list.replaceChildren();
    for (const account of state.accounts) {
      const row = e("div", "version-row");
      row.append(
        e("strong", "", account.name),
        e(
          "span",
          "badge",
          `${account.kind === "local" ? "本地" : account.kind === "external" ? account.providerName ?? "外置认证" : "Microsoft"} · ${account.status === "ready" ? "可用" : "需重新登录"}`,
        ),
        button(
          currentAccount()?.id === account.id ? "已选择" : "选择",
          () => {
            selectAccount(account);
            render();
          },
          "quiet",
        ),
        account.kind === "local"
          ? button(
              "修改名字",
              () => localAccountDialog(account, render),
              "quiet",
            )
          : button(
              "重新登录",
              () => account.kind === "external" ? externalLogin(render) : microsoftLogin(render, clientConfigured),
              "quiet",
            ),
        ...(account.kind === "external" ? [button("刷新登录", async () => { try { await api("external.refresh", account.id); await refresh(); render(); } catch (err) { const body=e("p", "", message(err)); dialog("外置认证", body); } }, "quiet"), button("注销会话", () => externalSignout(account, render), "quiet")] : [button("皮肤管理", () => skinWorkbench(account), "quiet")]),
        button(
          "移除",
          async () => {
            await api("accounts.remove", account.id);
            await refresh();
            render();
          },
          "quiet",
        ),
      );
      list.append(row);
    }
    if (!state.accounts.length)
      list.append(e("p", "muted", "还没有账号。添加一个身份，准备出发。"));
  };
  render();
  node.append(
    list,
    button(
      "添加本地账号",
      () => localAccountDialog(undefined, render),
      "quiet",
    ),
    button("登录 Microsoft", () => microsoftLogin(render, clientConfigured), "primary"),
    button("外置登录", () => externalLogin(render), "quiet"),
    externalAccountsPanel(render),
  );
  return node;
}
