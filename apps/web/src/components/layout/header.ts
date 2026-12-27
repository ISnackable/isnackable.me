import { previewPrefix } from "@repo/config/routes";
import { isLocale } from "@repo/internationalization/locales";
import { getPathnameWithoutLocale } from "@repo/internationalization/localized-pathname";
import { requireElement } from "@/lib/dom";
import { getPortfolioLanguageSwitchPath } from "@/lib/switch-path";

const root = document.documentElement;

const tools = requireElement(document, "#header-tools");
const languageButton = requireElement<HTMLButtonElement>(
  tools,
  '[aria-controls="languages"]'
);

function rememberLocale() {
  if (isLocale(root.lang) && location.pathname.split("/")[1] === root.lang) {
    try {
      // biome-ignore lint/suspicious/noDocumentCookie: Remember the validated locale before navigation, even on a cached page.
      document.cookie = `locale=${root.lang}; Path=/; Max-Age=31536000; SameSite=Lax`;
    } catch {
      // Language switching still works when the browser blocks cookies.
    }
  }
}

function switchLanguage(target: string) {
  if (!isLocale(target) || !isLocale(root.lang) || root.lang === target) {
    return;
  }
  const prefix = location.pathname.startsWith(`${previewPrefix}/`)
    ? previewPrefix
    : "";
  const path = getPathnameWithoutLocale(
    location.pathname.slice(prefix.length),
    root.lang
  );
  if (!path) {
    return;
  }
  if (path === "/files" || path.startsWith("/files/")) {
    location.assign(`/${target}${path}${location.search}${location.hash}`);
    return;
  }
  const alternate = document.querySelector<HTMLLinkElement>(
    `link[rel="alternate"][hreflang="${target}"]`
  )?.href;
  const translated = getPortfolioLanguageSwitchPath(path, target, alternate);
  location.replace(
    `${prefix}/${target}${translated === "/" ? "" : translated}`
  );
}

function setupLanguageMenu() {
  const menu = requireElement(document, "#languages");
  const languages = Array.from(menu.querySelectorAll("button"));
  function showLanguages(open: boolean, index?: number) {
    menu.hidden = !open;
    languageButton.ariaExpanded = String(open);
    if (open) {
      (index === undefined ? menu : languages.at(index))?.focus();
    }
  }
  languageButton.onclick = (event) =>
    showLanguages(Boolean(menu.hidden), event.detail === 0 ? 0 : undefined);
  languageButton.onkeydown = (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") {
      return;
    }
    event.preventDefault();
    showLanguages(true, event.key === "ArrowUp" ? -1 : 0);
  };
  function dismissLanguagesOutside(event: Event) {
    if (menu.hidden || !(event.target instanceof Node)) {
      return;
    }
    if (!languageButton.parentElement?.contains(event.target)) {
      showLanguages(false);
    }
  }
  document.addEventListener("pointerdown", dismissLanguagesOutside);
  document.addEventListener("focusin", dismissLanguagesOutside);
  menu.onkeydown = (event) => {
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") {
        event.preventDefault();
      }
      showLanguages(false);
      languageButton.focus();
      return;
    }
    // A pointer click focuses the menu itself until the first navigation key.
    const index =
      event.target instanceof HTMLButtonElement
        ? languages.indexOf(event.target)
        : -1;
    const target: Record<string, number> = {
      Home: 0,
      End: -1,
      ArrowDown: (index + 1) % languages.length,
      ArrowUp: index <= 0 ? -1 : index - 1,
    };
    if (!Object.hasOwn(target, event.key)) {
      return;
    }
    event.preventDefault();
    languages.at(target[event.key])?.focus();
  };
  for (const item of languages) {
    item.onclick = () => {
      const target = item.lang;
      showLanguages(false);
      languageButton.focus();
      switchLanguage(target);
    };
  }
}

function setupMobileNavigation() {
  const header = requireElement(document, "#portfolio-header");
  const dialog = requireElement<HTMLDialogElement>(document, "#mobile-nav");
  const trigger = requireElement<HTMLButtonElement>(
    header,
    '[aria-controls="mobile-nav"]'
  );
  const actions = requireElement(document, "#mobile-actions");
  const close = requireElement<HTMLButtonElement>(actions, "button");
  const lastLink = requireElement<HTMLAnchorElement>(dialog, "a:last-child");

  function syncScroll() {
    header.toggleAttribute(
      "data-scrolled",
      !dialog.open && window.scrollY > 10
    );
  }
  syncScroll();
  window.addEventListener("scroll", syncScroll, { passive: true });
  trigger.onclick = (event) => {
    // Controls outside a modal are inert. Reuse the same controls in both layouts.
    actions.prepend(tools);
    dialog.showModal();
    const focusTarget = event.detail === 0 ? close : dialog;
    focusTarget.focus({ preventScroll: true });
    syncScroll();
    trigger.ariaExpanded = "true";
    header.ariaHidden = "true";
  };
  dialog.onclose = () => {
    trigger.before(tools);
    syncScroll();
    header.ariaHidden = null;
    trigger.ariaExpanded = "false";
    trigger.focus({ preventScroll: true });
  };
  close.onclick = () => dialog.close();
  requireElement(dialog, "nav").onclick = (event) => {
    if (event.target instanceof Element && event.target.closest("a")) {
      dialog.close();
    }
  };
  dialog.onkeydown = (event) => {
    if (event.key !== "Tab") {
      return;
    }
    if (
      event.shiftKey &&
      (event.target === languageButton || event.target === dialog)
    ) {
      event.preventDefault();
      lastLink.focus();
    }
    if (!event.shiftKey && event.target === lastLink) {
      event.preventDefault();
      languageButton.focus();
    }
  };
  window.matchMedia("(min-width:48rem)").addEventListener("change", (event) => {
    if (event.matches) {
      dialog.close();
    }
  });
}

rememberLocale();
setupLanguageMenu();
setupMobileNavigation();

requireElement(document, "#theme").onclick = () => {
  const dark = root.classList.toggle("dark");
  root.classList.toggle("light", !dark);
  try {
    localStorage.setItem("theme", dark ? "dark" : "light");
  } catch {
    // The theme still applies for this page if storage is disabled.
  }
};
