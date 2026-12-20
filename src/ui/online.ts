import { outbox, read, save, validName } from "../online";

export function setupPosting() {
  const key = "sweep.online.v1";
  const stored = read(key, { enabled: false, name: "" });
  const field = document.getElementById("display-name") as HTMLInputElement;
  const toggle = document.getElementById("post-online") as HTMLInputElement;
  const hint = document.getElementById("name-error")!;
  field.value = typeof stored.name === "string" ? stored.name : "";
  toggle.checked = stored.enabled === true && validName(field.value);
  function update(event: Event) {
    const invalid = !validName(field.value);
    const showError = invalid && (toggle.checked || !!field.value);
    if (invalid) toggle.checked = false;
    field.setAttribute("aria-invalid", String(showError));
    hint.hidden = !showError;
    if (showError && event.currentTarget === toggle) field.focus();
    field.value = field.value.trim();
    save(key, { enabled: toggle.checked, name: invalid ? "" : field.value });
  }
  toggle.onchange = field.onchange = update;
  const post = outbox(() => toggle.checked && validName(field.value) ? field.value.trim() : "");
  void post();
  return post;
}
