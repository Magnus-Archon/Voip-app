const LANG = {
  en: { join: "Join Meeting", mute: "Mute", unmute: "Unmute" },
  es: { join: "Unirse a la reunión", mute: "Silenciar", unmute: "Activar sonido" }
};
let currentLang = "en";
function setLang(lang) {
  currentLang = lang;
  document.querySelector('#joinBtn').innerText = LANG[lang].join;
}
