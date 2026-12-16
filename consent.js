/* ZRNSTUDIO · consenso per i servizi esterni (mappa e lettore STEP)
   Niente librerie: banner fatto a mano, la scelta resta solo nel tuo browser (chiave "zrn-consent").
   Come chiedono le linee guida del Garante (10 giugno 2021):
   - prima della scelta non si carica nulla da fuori
   - "Rifiuta" ha lo stesso peso di "Accetta", la X chiude e vale come rifiuto
   - la scelta dura 6 mesi, poi la richiedo
   - si può cambiare quando vuoi da "Preferenze cookie" nel footer */
(function () {
  var KEY = "zrn-consent", SEI_MESI = 182 * 24 * 3600 * 1000, listeners = [];

  function read() {
    try {
      var v = JSON.parse(localStorage.getItem(KEY) || "null");
      if (v && (v.c === "yes" || v.c === "no") && Date.now() - v.t < SEI_MESI) return v.c;
    } catch (e) {}
    return null;
  }
  var state = read();

  function save(c) {
    state = c;
    try { localStorage.setItem(KEY, JSON.stringify({ c: c, t: Date.now() })); } catch (e) {}
    close();
    listeners.forEach(function (fn) { try { fn(c); } catch (e) {} });
  }

  var css = "" +
    ".cc{position:fixed;z-index:9999;left:50%;bottom:max(16px,env(safe-area-inset-bottom));transform:translate(-50%,24px);opacity:0;" +
    "width:min(640px,calc(100% - 24px));padding:22px 24px 20px;border-radius:28px;color:var(--text);" +
    "background:var(--glass-bg-strong,var(--glass-bg));border:1px solid var(--glass-border);" +
    "box-shadow:inset 0 1px 0 var(--glass-hi),0 18px 60px rgba(20,23,28,.18);" +
    "-webkit-backdrop-filter:var(--glass-blur);backdrop-filter:var(--glass-blur);transition:transform .45s var(--ease),opacity .45s var(--ease)}" +
    ".cc.is-on{transform:translate(-50%,0);opacity:1}" +
    ".cc__x{position:absolute;top:12px;right:12px;width:32px;height:32px;border:0;border-radius:50%;background:var(--track);color:var(--text);cursor:pointer;display:grid;place-items:center}" +
    ".cc__x svg{width:12px;height:12px}" +
    ".cc__t{margin:0 40px 6px 0;font-size:17px;font-weight:600;letter-spacing:-.01em}" +
    ".cc__p{margin:0 0 16px;font-size:14px;line-height:1.45;color:var(--text-2)}" +
    ".cc__p a{color:var(--accent-text);text-decoration:underline}" +
    ".cc__b{display:flex;gap:10px;flex-wrap:wrap}" +
    ".cc__b button{flex:1 1 140px;min-height:44px;border-radius:980px;font:inherit;font-size:15px;font-weight:500;cursor:pointer;" +
    "border:1px solid var(--accent);transition:transform .2s var(--ease)}" +
    ".cc__b button:active{transform:scale(.98)}" +
    ".cc__no{background:transparent;color:var(--accent-text)}" +
    ".cc__yes{background:var(--accent-grad,var(--accent));color:var(--on-accent,#fff)}" +
    ".cc button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}" +
    "@media (prefers-reduced-motion:reduce){.cc{transition:none}}";


  /* "Preferenze cookie" nel footer: è un pulsante, ma deve sembrare uguale agli altri link della riga */
  var footCss = ".footer__btn{all:unset;display:inline;cursor:pointer;font:inherit;line-height:inherit;color:#3a4049}" +
    ".footer__btn:hover{text-decoration:underline;color:#14171c}" +
    ".footer__btn:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:3px}" +
    "@media (prefers-color-scheme:dark){.footer__btn{color:#dee1e7}.footer__btn:hover{color:#f4f5f8}}";
  var fst = document.createElement("style"); fst.textContent = footCss; document.head.appendChild(fst);

  var box = null;
  function open() {
    if (!box) {
      var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
      box = document.createElement("section");
      box.className = "cc"; box.setAttribute("role", "dialog"); box.setAttribute("aria-labelledby", "cc-t"); box.setAttribute("aria-describedby", "cc-p");
      box.innerHTML =
        '<button class="cc__x" type="button" aria-label="Chiudi e rifiuta"><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M1 1l10 10M11 1 1 11"/></svg></button>' +
        '<p class="cc__t" id="cc-t">Cookie e servizi esterni</p>' +
        '<p class="cc__p" id="cc-p">Il sito di suo non usa cookie né statistiche. Due cose però arrivano da fuori: la mappa nella pagina Contatto (OpenFreeMap e jsDelivr) e il lettore dei file STEP (jsDelivr). Se accetti le carico, se rifiuti il sito funziona lo stesso. Puoi cambiare idea quando vuoi. <a href="cookie.html">Dettagli</a></p>' +
        '<div class="cc__b"><button class="cc__no" type="button">Rifiuta</button><button class="cc__yes" type="button">Accetta</button></div>';
      box.querySelector(".cc__x").addEventListener("click", function () { save("no"); });
      box.querySelector(".cc__no").addEventListener("click", function () { save("no"); });
      box.querySelector(".cc__yes").addEventListener("click", function () { save("yes"); });
      document.body.appendChild(box);
    }
    box.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { box.classList.add("is-on"); }); });
  }
  function close() {
    if (!box) return;
    box.classList.remove("is-on");
    setTimeout(function () { if (box && !box.classList.contains("is-on")) box.hidden = true; }, 450);
  }

  window.ZRNConsent = {
    get: function () { return state; },
    open: open,
    on: function (fn) { listeners.push(fn); }
  };

  function boot() {
    document.querySelectorAll(".js-cookie-prefs").forEach(function (b) {
      b.addEventListener("click", function (e) { e.preventDefault(); open(); });
    });
    if (!state) open();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
