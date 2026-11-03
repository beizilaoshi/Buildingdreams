import {
  api,
  state,
  selected,
  e,
  button,
  heading,
  panel,
  field,
  input,
  select,
  instancePicker,
  notify,
  refresh,
} from "../ui";
import { dialog } from "../components/dialog";
import type { DeviceLogin } from "../../shared/types";
export function settings() {
  const node = e("div");
  node.append(
    heading("为旅程做好准备", "管理运行环境与身份，让每次启动都从容。"),
  );
  const runtime = panel(
    "Java 与内存",
    "当前实例的配置独立保存；全局默认应用到新安装的游戏。",
  );
  runtime.append(instancePicker());
  const scope = select(
    [
      ["instance", "当前实例"],
      ["global", "新游戏默认值"],
    ],
    selected() ? "instance" : "global",
  );
  const java = input();
  const memory = input();
  memory.type = "number";
  memory.min = "512";
  memory.step = "512";
  const args = document.createElement("textarea");
  args.placeholder = "每行一个 JVM 参数";
  const fill = () => {
    const value = scope.value === "instance" ? selected() : state.settings;
    java.value = value?.javaPath ?? "";
    memory.value = String(value?.memoryMb ?? 4096);
    args.value = value?.javaArgs.join("\n") ?? "";
  };
  scope.onchange = fill;
  fill();
  const grid = e("div", "form-grid");
  grid.append(
    field("配置范围", scope),
    field("Java 可执行文件", java),
    field("最大内存（MB）", memory),
    field("JVM 参数（每行一个）", args),
  );
  const tools = e("div", "row");
  tools.append(
    button(
      "选择 Java",
      async () => {
        const path = await api("dialog.choose", "java");
        if (path) {
          const result = await api("java.inspect", path);
          java.value = result.path;
          notify(`Java ${result.version} · ${result.arch}`);
        }
      },
      "quiet",
    ),
    button(
      "自动检测 Java",
      async () => {
        const found = await api("java.detect", undefined);
        const body = e("div");
        if (!found.length)
          body.append(e("p", "muted", "未检测到 Java，请手动选择可执行文件。"));
        for (const item of found)
          body.append(
            button(
              `Java ${item.version} · ${item.arch} · ${item.path}`,
              () => {
                java.value = item.path;
                modal.close();
              },
              "version-row",
            ),
          );
        const modal = dialog("可用运行环境", body);
      },
      "quiet",
    ),
    button(
      "保存运行配置",
      async () => {
        const patch = {
          memoryMb: Number(memory.value),
          javaArgs: args.value
            .split("\n")
            .map((x) => x.trim())
            .filter(Boolean),
          javaPath: java.value || undefined,
        };
        if (scope.value === "instance") {
          const item = selected();
          if (!item) throw new Error("请先选择实例");
          await api("instances.patch", { id: item.id, ...patch });
          await refresh();
        } else
          state.settings = await api("settings.patch", {
            ...patch,
            javaPath: java.value,
          });
        notify("运行配置已保存");
      },
      "primary",
    ),
  );
  runtime.append(grid, tools);
  node.append(runtime);
  const accounts = panel(
    "账号与身份",
    "正版账号通过 Microsoft 设备授权；本地账号仅适用于本地测试与离线环境。",
  );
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
          `${account.kind === "local" ? "本地" : "Microsoft"} · ${account.status}`,
        ),
        button(
          state.accountId === account.id ? "已选择" : "选择",
          () => {
            state.accountId = account.id;
            localStorage.setItem("account", account.id);
            render();
          },
          "quiet",
        ),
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
  const local = input("", "3–16 位英文字母、数字或下划线");
  const add = e("div", "toolbar");
  add.append(
    field("本地玩家名", local),
    button(
      "添加本地账号",
      async () => {
        const account = await api("accounts.addLocal", local.value);
        state.accountId = account.id;
        localStorage.setItem("account", account.id);
        await refresh();
        render();
        local.value = "";
      },
      "quiet",
    ),
    button(
      "登录 Microsoft",
      async () => {
        const login = await api("accounts.beginMicrosoftLogin", undefined);
        deviceLogin(login, async () => {
          await refresh();
          render();
        });
      },
      "primary",
    ),
  );
  accounts.append(list, add);
  node.append(accounts);
  const advanced = panel(
    "高级配置",
    "Microsoft 公共客户端 ID 需要允许个人账号设备授权并具有 Minecraft 服务权限。",
  );
  const client = input(state.settings.microsoftClientId);
  advanced.append(
    field("Microsoft 客户端 ID", client),
    button(
      "保存客户端 ID",
      async () => {
        state.settings = await api("settings.patch", {
          microsoftClientId: client.value.trim(),
        });
        notify("客户端 ID 已保存");
      },
      "quiet",
    ),
  );
  const directory = input(state.settings.gameDirectory);
  advanced.append(
    field("新游戏安装目录（留空使用应用数据目录）", directory),
    button(
      "选择安装目录",
      async () => {
        const path = await api("dialog.choose", "game");
        if (path) {
          directory.value = path;
          state.settings = await api("settings.patch", { gameDirectory: path });
          notify("新游戏安装目录已保存");
        }
      },
      "quiet",
    ),
    button(
      "保存安装目录",
      async () => {
        state.settings = await api("settings.patch", {
          gameDirectory: directory.value,
        });
        notify("安装目录已保存");
      },
      "quiet",
    ),
  );
  node.append(advanced);
  return node;
}
function deviceLogin(login: DeviceLogin, done: () => Promise<void>) {
  const body = e("div");
  const status = e("p", "muted", "请在浏览器中输入设备代码，等待授权完成。");
  body.append(
    e("div", "device-code", login.userCode),
    status,
    button(
      "打开 Microsoft 验证页面",
      () => api("app.openVerification", login.verificationUri),
      "primary",
    ),
  );
  const modal = dialog("登录 Microsoft", body);
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  const poll = async () => {
    if (stopped) return;
    try {
      const result = await api("accounts.pollMicrosoftLogin", login.loginId);
      if (result.status === "pending") {
        timer = setTimeout(() => void poll(), result.interval * 1000);
        return;
      }
      stopped = true;
      if (result.status === "completed") {
        await done();
        notify("Microsoft 登录成功");
        modal.close();
      } else status.textContent = `登录状态：${result.status}`;
    } catch (error) {
      status.textContent = String(error);
      timer = setTimeout(() => void poll(), login.interval * 1000);
    }
  };
  body.append(
    button(
      "取消登录",
      async () => {
        try {
          await api("accounts.cancelMicrosoftLogin", login.loginId);
          stopped = true;
          clearTimeout(timer);
          modal.close();
        } catch (error) {
          notify(error);
          status.textContent = String(error);
        }
      },
      "quiet",
    ),
  );
  modal.addEventListener("cancel", (event) => {
    event.preventDefault();
    notify("请使用“取消登录”结束设备授权");
  });
  modal.querySelector("button")!.onclick = () => {
    if (!stopped)
      void api("accounts.cancelMicrosoftLogin", login.loginId)
        .then(() => {
          stopped = true;
          clearTimeout(timer);
          modal.close();
        })
        .catch(notify);
  };
  timer = setTimeout(() => void poll(), login.interval * 1000);
}
