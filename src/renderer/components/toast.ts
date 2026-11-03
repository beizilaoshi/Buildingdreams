export function notify(message: unknown) {
  const node = document.createElement("div");
  node.className = "toast";
  node.textContent =
    message instanceof Error
      ? message.message.replace(
          /^Error invoking remote method '[^']+': Error: /,
          "",
        )
      : String(message);
  document.querySelector("#toasts")!.append(node);
  setTimeout(() => node.remove(), 6000);
}
