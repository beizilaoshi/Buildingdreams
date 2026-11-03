import type { AccountService } from "./services/accounts";
import { CommandRouter, noPayload } from "./ipc";
function text(value: unknown): string {
  if (
    typeof value !== "string" ||
    !value ||
    value.length > 128 ||
    value.includes("\0")
  )
    throw new Error("无效账户参数");
  return value;
}
export function registerAccountCommands(
  router: CommandRouter,
  accounts: AccountService,
): void {
  router.register("accounts.list", noPayload, () => accounts.list());
  router.register("accounts.appearance", text, (id) => accounts.appearance(id));
  router.register("accounts.addLocal", text, (name) => accounts.addLocal(name));
  router.register("accounts.beginMicrosoftLogin", noPayload, () =>
    accounts.beginMicrosoftLogin(),
  );
  router.register("accounts.pollMicrosoftLogin", text, (id) =>
    accounts.pollMicrosoftLogin(id),
  );
  router.register("accounts.cancelMicrosoftLogin", text, (id) =>
    accounts.cancelMicrosoftLogin(id),
  );
  router.register("accounts.remove", text, (id) => accounts.remove(id));
}
