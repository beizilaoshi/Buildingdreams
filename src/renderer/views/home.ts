import { localAccountDialog } from "../components/account-manager";
import { launchControls } from "../components/launch-controls";
import { api, state, selected, account, e, button, go, openAccounts } from "../ui";
import { choice } from "../components/choice";
import { dialog } from "../components/dialog";
import { avatar } from "../components/avatar";

function chooseGame() {
  const cards = e("div", "home-game-choices");
  const modal = dialog("选择游戏", cards);
  for (const instance of state.instances) {
    const card = button("", () => {
      state.instanceId = instance.id;
      localStorage.setItem("instance", instance.id);
      modal.close(); go("home");
    }, "glass home-game-card");
    card.setAttribute("aria-pressed", String(selected()?.id === instance.id));
    card.append(e("span", "badge", instance.loader?.kind ?? "原版"), e("h3", "", instance.name), e("p", "muted", `Minecraft ${instance.minecraft}`));
    cards.append(card);
  }
}
function chooseAccount() {
  const picker = choice(state.accounts.map((x) => [x.id, x.name]), account()?.id);
  picker.setAttribute("aria-label", "当前账号");
  const modal = dialog("选择账号", picker);
  picker.onchange = () => {
    state.accountId = picker.value;
    localStorage.setItem("account", picker.value);
    modal.close(); go("home");
  };
}
export function home() {
  const node = e("div", "home-page");
  const intro = e("header", "home-intro");
  intro.append(e("p", "eyebrow", "ZHUMENG LAUNCHER / 筑梦"), e("h1", "", "让每一个世界，\n从梦开始。"), e("p", "home-caption", "月光已至，你的下一段冒险正在等待。"));
  node.append(intro);
  const workspace = e("div", "home-lower");
  const launch = e("section", "glass launch-panel");
  const item = selected();
  const identity = account();
  launch.append(e("p", "eyebrow", "A WORLD OF POSSIBILITIES"), e("h2", "", item?.name ?? "为梦想，创建第一个世界"), e("p", "muted", item ? `Minecraft ${item.minecraft} · ${item.loader?.kind ?? "原版"} · ${item.memoryMb} MB` : "安装喜爱的版本，或带上已有的游戏目录。"));
  if (item) launch.append(e("p", "launch-status", item.status === "ready" ? "● 游戏文件已就绪" : "● 需要检查游戏文件"));
  const actions = e("div", "row");
  if (item) actions.append(launchControls(item.id, 'primary launch-button'));
  else actions.append(button('安装游戏', () => go('download'), 'primary launch-button'));
  if (state.instances.length > 1) actions.append(button("切换游戏", chooseGame, "quiet"));
  actions.append(button("管理游戏库", () => go("library"), "quiet"));
  launch.append(actions);
  const javaStatus = e("div","java-task-summary"); javaStatus.setAttribute("role","group"); javaStatus.setAttribute("aria-label","Java 配置任务");
  const updateJavaTask = () => {
    const task = state.tasks.filter(t=>t.label.includes("自动配置 Java")).at(-1);
    javaStatus.replaceChildren();
    if(!task) return;
    if(task.status === "queued" || task.status === "running") javaStatus.append(e("span","muted",`${task.label} · ${Math.round(task.progress*100)}%`),button("取消 Java 配置",()=>api("tasks.cancel",task.id),"quiet"));
    else if(task.status === "cancelled") javaStatus.append(e("span","muted","Java 配置已取消。"));
    else if(task.status === "failed") javaStatus.append(e("span","error",task.error ?? "Java 配置失败"));
  };
  javaStatus.addEventListener("java-task",updateJavaTask);updateJavaTask();launch.append(javaStatus);
  const aside = e("aside", "glass home-aside");
  aside.append(e("p", "eyebrow", "旅途信息"));
  const player = e("div", "player-summary");
  player.append(avatar(identity));
  const info = e("div", "player-info");
  info.append(e("h3", "", identity?.name ?? "尚未选择账号"), e("p", "muted", identity?.kind === "microsoft" ? identity.status === "ready" ? "Microsoft · 正版账号" : "Microsoft · 需要重新登录" : identity ? "本地身份" : "登录 Microsoft 或添加本地身份"));
  player.append(info); aside.append(player);
  const accountActions = e("div", "row account-actions");
  if (state.accounts.length > 1) accountActions.append(button("切换账号", chooseAccount, "quiet"));
  if (identity?.kind === "local") accountActions.append(button("修改名字", () => localAccountDialog(identity, () => go("home")), "text-button"));
  accountActions.append(button(identity ? "账号设置 →" : "登录 / 添加账号 →", openAccounts, "text-button"));
  aside.append(accountActions);
  workspace.append(launch, aside); node.append(workspace);
  return node;
}
