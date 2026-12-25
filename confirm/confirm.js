// The page a sign-up confirmation link ends on (PLAN.md 8.1, emails/README.md).
//
// Supabase Auth confirms the address before it redirects here, so the link
// works on any device. Auth appends `code` (PKCE) when it confirmed, or
// `error` / `error_code` when the link was used or expired. The send-email
// hook adds `app` (the deep link the app asked for) and `lang`. With a known
// `app` the page offers to open the app with the code: on the phone that
// signed up, the app signs in by itself, as before.
//
// Plain JavaScript without packages: the page is static (the beta page on
// GitHub Pages); supabase/functions/tests/confirm_page_test.ts tests it.

/** The deep links of the app flavours (lib/config/app_config.dart). */
export const appLinks = [
  "dev.koks.enfrases://auth-callback",
  "dev.koks.enfrases.dev://auth-callback",
];

export const strings = {
  en: {
    pageTitle: "En frases · Email",
    confirmedTitle: "Email confirmed",
    confirmedLead: "Your En frases account is ready.",
    confirmedHere:
      "If you signed up on this phone, open the app: it will move on to the next step by itself.",
    open: "Open En frases",
    elsewhereLead: "Signed up on another device?",
    elsewhere:
      "Go back to the app and keep it open: it will move on by itself in a few seconds. If it doesn’t, tap “Use a different email” and sign in with your email and password.",
    failedTitle: "This link no longer works",
    failedLead: "It has already been used, or it has expired.",
    failedConfirmed:
      "If you have already confirmed your email, go back to the app, tap “Use a different email” and sign in on the “Sign in” tab.",
    failedNotYet:
      "If not, tap “Send again” in the app and open the new email.",
  },
  es: {
    pageTitle: "En frases · Correo",
    confirmedTitle: "Correo confirmado",
    confirmedLead: "Tu cuenta de En frases está lista.",
    confirmedHere:
      "Si te has registrado en este móvil, abre la app: pasará sola al siguiente paso.",
    open: "Abrir En frases",
    elsewhereLead: "¿Te has registrado en otro dispositivo?",
    elsewhere:
      "Vuelve a la app y déjala abierta: seguirá sola en unos segundos. Si no lo hace, toca «Usar otro correo» y entra con tu correo y tu contraseña.",
    failedTitle: "Este enlace ya no funciona",
    failedLead: "Ya se ha usado o ha caducado.",
    failedConfirmed:
      "Si ya has confirmado tu correo, vuelve a la app, toca «Usar otro correo» y entra en la pestaña «Entrar».",
    failedNotYet:
      "Si aún no, toca «Enviar de nuevo» en la app y abre el correo nuevo.",
  },
  ru: {
    pageTitle: "En frases · Почта",
    confirmedTitle: "Почта подтверждена",
    confirmedLead: "Аккаунт En frases готов.",
    confirmedHere:
      "Если аккаунт создан на этом телефоне, открой приложение — оно само перейдёт к следующему шагу.",
    open: "Открыть En frases",
    elsewhereLead: "Аккаунт создан на другом устройстве?",
    elsewhere:
      "Вернись в приложение и не закрывай его: через несколько секунд оно само перейдёт дальше. Если этого не произойдёт, нажми «Указать другую почту» и войди с почтой и паролем.",
    failedTitle: "Ссылка больше не работает",
    failedLead: "Ею уже воспользовались, или она устарела.",
    failedConfirmed:
      "Если почта уже подтверждена, вернись в приложение, нажми «Указать другую почту» и войди на вкладке «Вход».",
    failedNotYet:
      "Если ещё нет — нажми в приложении «Отправить ещё раз» и открой новое письмо.",
  },
};

/** The first known language among the candidates, else English. */
export function chooseLanguage(...candidates) {
  for (const c of candidates) {
    const lang = String(c ?? "").trim().toLowerCase().slice(0, 2);
    if (lang in strings) return lang;
  }
  return "en";
}

/**
 * What the page shows for its address: `confirmed` (with the deep link that
 * opens the app, or null) or `failed`.
 */
export function pageState(search, hash = "", preferred = []) {
  const query = new URLSearchParams(search);
  const fragment = new URLSearchParams(String(hash).replace(/^#/, ""));
  const lang = chooseLanguage(query.get("lang"), ...preferred);
  const failed = query.has("error") || query.has("error_code") ||
    fragment.has("error") || fragment.has("error_code");
  const code = query.get("code");
  if (failed || !code) return { lang, kind: "failed", appLink: null };
  const app = query.get("app");
  const appLink = appLinks.includes(app)
    ? `${app}?code=${encodeURIComponent(code)}`
    : null;
  return { lang, kind: "confirmed", appLink };
}

/**
 * False on a computer, where there is no app to open. An iPad and an Android
 * browser asking for the desktop site name a computer too, but have a touch
 * screen. An unknown browser counts as a phone: a button that does nothing is
 * better than no button on the phone that signed up.
 */
export function canOpenApp({ userAgent = "", maxTouchPoints = 0 }) {
  if (/Windows NT/.test(userAgent)) return false;
  if (/Macintosh|X11/.test(userAgent)) return maxTouchPoints > 1;
  return true;
}

/**
 * Fills the elements of index.html marked with `data-text` / `data-show`. The
 * button that opens the app needs its link and a device that can have the app.
 */
export function render(doc, state, { canOpenApp }) {
  const t = strings[state.lang];
  doc.documentElement.lang = state.lang;
  doc.title = t.pageTitle;
  for (const el of doc.querySelectorAll("[data-show]")) {
    const show = el.dataset.show;
    el.hidden = show === "app"
      ? !(state.appLink && canOpenApp)
      : show !== state.kind;
  }
  for (const el of doc.querySelectorAll("[data-text]")) {
    el.textContent = t[el.dataset.text];
  }
  const open = doc.querySelector("[data-open]");
  if (open && state.appLink) open.href = state.appLink;
}

if (typeof document !== "undefined") {
  render(
    document,
    pageState(location.search, location.hash, navigator.languages ?? []),
    { canOpenApp: canOpenApp(navigator) },
  );
}
