import { updateCard } from '../components/updates';
import { api, e, button, heading, panel } from "../ui";
import { dialog } from "../components/dialog";
export function about() {
  const node = e("div");
  node.append(heading("关于筑梦", "让每一个世界，从梦开始。"));
  const card = panel("杯艺宣", "筑梦启动器开发者");
  card.classList.add("developer-card");
  const avatar = e("div", "developer-avatar", "杯");
  card.prepend(avatar);
  card.append(
    e("p", "muted", "用细节照顾每一次出发，用热爱连接每一个世界。"),
    button(
      "GitHub · 杯艺宣 ↗",
      () => api("app.openDeveloper", undefined),
      "primary",
    ),
  );
  node.append(
    updateCard(),
    card,
    button(
      "查看第三方软件许可",
      async () => {
        dialog(
          "第三方软件许可",
          e("pre", "licenses", await api("app.licenses", undefined)),
        );
      },
      "text-button",
    ),
  );
  return node;
}
