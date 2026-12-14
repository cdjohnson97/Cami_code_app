import SweetAlert, { type SweetAlertOptions } from "sweetalert2";

// Every alert of the app goes through here: SweetAlert dressed in KyaCode's tokens (paper,
// accent, radius, fonts), so it follows the light/dark theme on its own — the colours are CSS
// variables, read when the popup is drawn. One <style> is injected once in <head>.

type SwalOptions = SweetAlertOptions & {
  /** Red confirm button (delete, remove…). */
  danger?: boolean;
};

const STYLE_ID = "cami-swal-theme";

const CSS = `
.swal2-container.cami-swal-container { backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
.swal2-container.cami-swal-container.swal2-backdrop-show { background: color-mix(in srgb, var(--ink) 34%, transparent) !important; }
.cami-swal-popup {
  background: var(--paper) !important;
  color: var(--ink) !important;
  border: 1px solid var(--line) !important;
  border-radius: 22px !important;
  box-shadow: var(--shadow-lg) !important;
  font-family: var(--font-body), system-ui, sans-serif !important;
  padding: 1.6em 1.4em 1.3em !important;
}
.cami-swal-popup .cami-swal-title {
  color: var(--ink) !important;
  font-family: var(--font-display), Georgia, serif !important;
  font-weight: 600 !important;
  font-size: 1.3rem !important;
  padding-top: .4em !important;
}
.cami-swal-popup .swal2-html-container { color: var(--ink-soft) !important; font-size: .95rem !important; line-height: 1.55 !important; }
.cami-swal-popup .swal2-actions { gap: .6em !important; margin-top: 1.3em !important; }
.cami-swal-popup .cami-swal-confirm, .cami-swal-popup .cami-swal-cancel {
  border-radius: 12px !important; font-weight: 600 !important; font-size: .92rem !important;
  padding: .65em 1.25em !important; border: 1px solid transparent !important; box-shadow: none !important;
  transition: transform .15s ease, filter .15s ease, background .15s ease !important;
}
.cami-swal-popup .cami-swal-confirm { background: var(--accent) !important; color: var(--accent-ink) !important; }
.cami-swal-popup .cami-swal-confirm:hover { background: var(--accent-hover) !important; transform: translateY(-1px); }
.cami-swal-popup .cami-swal-confirm.cami-swal-danger { background: var(--error) !important; color: #fff !important; }
.cami-swal-popup .cami-swal-confirm.cami-swal-danger:hover { filter: brightness(.92); background: var(--error) !important; }
.cami-swal-popup .cami-swal-cancel { background: transparent !important; border-color: var(--line-strong) !important; color: var(--ink-soft) !important; }
.cami-swal-popup .cami-swal-cancel:hover { border-color: var(--accent) !important; color: var(--accent) !important; }
.cami-swal-popup .cami-swal-confirm:focus-visible, .cami-swal-popup .cami-swal-cancel:focus-visible { outline: 2px solid var(--accent) !important; outline-offset: 2px !important; }
.cami-swal-popup .swal2-close { color: var(--ink-faint) !important; }
.cami-swal-popup .swal2-close:hover { color: var(--accent) !important; }
.cami-swal-popup .swal2-input, .cami-swal-popup .swal2-textarea, .cami-swal-popup .swal2-select {
  background: var(--bg) !important; color: var(--ink) !important; border: 1px solid var(--line-strong) !important;
  border-radius: 12px !important; box-shadow: none !important; font-size: .95rem !important;
}
.cami-swal-popup .swal2-input:focus, .cami-swal-popup .swal2-textarea:focus { border-color: var(--accent) !important; box-shadow: 0 0 0 3px var(--accent-soft) !important; }
.cami-swal-popup .swal2-validation-message { background: var(--error-soft) !important; color: var(--error-ink) !important; border-radius: 10px !important; }
.cami-swal-popup .swal2-timer-progress-bar { background: var(--accent) !important; opacity: .55; }
/* icons in the platform's colours */
.cami-swal-popup .swal2-icon { transform: scale(.82); margin-top: .6em !important; margin-bottom: 0 !important; }
.cami-swal-popup .swal2-icon.swal2-success { border-color: var(--success) !important; color: var(--success) !important; }
.cami-swal-popup .swal2-icon.swal2-success [class^='swal2-success-line'] { background-color: var(--success) !important; }
.cami-swal-popup .swal2-icon.swal2-success .swal2-success-ring { border-color: color-mix(in srgb, var(--success) 35%, transparent) !important; }
.cami-swal-popup .swal2-icon.swal2-success [class^='swal2-success-circular-line'], .cami-swal-popup .swal2-icon.swal2-success .swal2-success-fix { background-color: var(--paper) !important; }
.cami-swal-popup .swal2-icon.swal2-error { border-color: var(--error) !important; color: var(--error) !important; }
.cami-swal-popup .swal2-icon.swal2-error [class^='swal2-x-mark-line'] { background-color: var(--error) !important; }
.cami-swal-popup .swal2-icon.swal2-warning { border-color: var(--warn) !important; color: var(--warn) !important; }
.cami-swal-popup .swal2-icon.swal2-info, .cami-swal-popup .swal2-icon.swal2-question { border-color: var(--accent) !important; color: var(--accent) !important; }
/* toasts */
.cami-swal-popup.swal2-toast {
  padding: .7em 1em !important; border-radius: 16px !important; box-shadow: var(--shadow-lg) !important;
  border-left: 4px solid var(--accent) !important;
}
.cami-swal-popup.swal2-toast.cami-swal-toast-success { border-left-color: var(--success) !important; }
.cami-swal-popup.swal2-toast.cami-swal-toast-error { border-left-color: var(--error) !important; }
.cami-swal-popup.swal2-toast .cami-swal-title { font-family: var(--font-body), system-ui, sans-serif !important; font-size: .95rem !important; padding: 0 !important; margin: 0 .4em !important; }
.cami-swal-popup.swal2-toast .swal2-icon { transform: scale(.9); margin: 0 !important; }
/* entrance / exit */
@keyframes cami-swal-in { from { opacity: 0; transform: translateY(14px) scale(.96); } to { opacity: 1; transform: none; } }
@keyframes cami-swal-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(8px) scale(.97); } }
@keyframes cami-toast-in { from { opacity: 0; transform: translateX(24px); } to { opacity: 1; transform: none; } }
.cami-swal-show { animation: cami-swal-in .32s cubic-bezier(.2,.9,.3,1.15) both; }
.cami-swal-hide { animation: cami-swal-out .18s ease-in both; }
.cami-swal-toast-show { animation: cami-toast-in .3s cubic-bezier(.2,.9,.3,1.1) both; }
@media (prefers-reduced-motion: reduce) {
  .cami-swal-show, .cami-swal-hide, .cami-swal-toast-show { animation-duration: .01ms !important; }
}
`;

function injectTheme() {
  if (typeof document === "undefined" || document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = CSS;
  document.head.appendChild(style);
}

export function swal(options: SwalOptions) {
  injectTheme();
  const { danger, ...rest } = options;
  const opts = rest as Record<string, unknown>;
  const isToast = !!opts.toast;
  const extra = (opts.customClass as Record<string, string> | undefined) ?? {};
  const icon = typeof opts.icon === "string" ? opts.icon : "";
  return SweetAlert.fire({
    buttonsStyling: false,
    ...opts,
    showClass: { popup: isToast ? "cami-swal-toast-show" : "cami-swal-show", backdrop: "swal2-backdrop-show" },
    hideClass: { popup: "cami-swal-hide", backdrop: "swal2-backdrop-hide" },
    customClass: {
      ...extra,
      container: `${isToast ? "cami-swal-toast-container" : "cami-swal-container"} ${extra.container ?? ""}`.trim(),
      popup: `cami-swal-popup ${isToast && icon ? `cami-swal-toast-${icon}` : ""} ${extra.popup ?? ""}`.trim(),
      title: `cami-swal-title ${extra.title ?? ""}`.trim(),
      confirmButton: `cami-swal-confirm ${danger ? "cami-swal-danger" : ""} ${extra.confirmButton ?? ""}`.trim(),
      cancelButton: `cami-swal-cancel ${extra.cancelButton ?? ""}`.trim(),
    },
  } as SweetAlertOptions);
}

/** Small notice in the corner that goes away by itself. */
export function toast(title: string, icon: "success" | "error" | "info" | "warning" = "success") {
  return swal({ toast: true, position: "top-end", icon, title, timer: 2200, timerProgressBar: true, showConfirmButton: false });
}

/** Asks before something that can't be undone; resolves to true on « confirm ». */
export async function confirmAction(opts: { title: string; text: string; confirm: string; danger?: boolean; icon?: "warning" | "question" }) {
  const r = await swal({
    title: opts.title,
    text: opts.text,
    icon: opts.icon ?? "warning",
    showCancelButton: true,
    confirmButtonText: opts.confirm,
    cancelButtonText: "Annuler",
    reverseButtons: true,
    focusCancel: !!opts.danger,
    danger: opts.danger,
  });
  return r.isConfirmed;
}

/** Error alert with the platform's look. */
export function alertError(text: string, title = "Oups…") {
  return swal({ icon: "error", title, text, confirmButtonText: "D'accord" });
}

export default swal;
