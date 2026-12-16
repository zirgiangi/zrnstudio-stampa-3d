/* ZRNSTUDIO · cursore "liquid glass" su tutto il sito
   Un cerchio di vetro pieno (sfoca quello che c'è sotto), senza contorno, che segue mouse e trackpad.
   Su link e pulsanti si gonfia un po', mentre premi si stringe. I pulsanti si ingrandiscono in hover. Su touch non fa nulla. */
(function () {
  if (!window.matchMedia || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  var css = "" +
    "html.glass-on, html.glass-on *{cursor:none!important}" +
    "html.glass-on input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), html.glass-on textarea, html.glass-on [contenteditable=true]{cursor:text!important}" +
    ".gcur{position:fixed;left:0;top:0;z-index:2147483646;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;pointer-events:none;" +
    "background:radial-gradient(circle at 32% 28%,rgba(255,255,255,.9),rgba(198,220,244,.45) 55%,rgba(46,94,145,.30));" +
    "box-shadow:0 6px 18px rgba(20,23,28,.18);" +
    "-webkit-backdrop-filter:blur(6px) saturate(1.7);backdrop-filter:blur(6px) saturate(1.7);" +
    "opacity:0;transition:opacity .2s ease,scale .25s cubic-bezier(.2,.8,.2,1);will-change:translate}" +
    ".gcur.is-on{opacity:1}.gcur.is-link{scale:1.55}.gcur.is-down{scale:.8}" +
    /* pulsanti: in hover si ingrandiscono un po', mentre li premi tornano giù */
    ".btn,.chip,.est__sample,.cc__b button,.cc__x,.segmented label,.skip-link,.maplibregl-ctrl-group button{transition:background-color .2s ease,color .2s ease,border-color .2s ease,box-shadow .25s ease,transform .3s cubic-bezier(.2,.8,.2,1)!important}" +
    ".btn:hover,.chip:hover,.est__sample:hover,.cc__b button:hover,.cc__x:hover,.segmented label:hover,.skip-link:hover,.maplibregl-ctrl-group button:hover{transform:scale(1.06)}" +
    ".btn:active,.chip:active,.est__sample:active,.cc__b button:active,.cc__x:active,.segmented label:active,.skip-link:active,.maplibregl-ctrl-group button:active{transform:scale(.97)}" +
    "@media (prefers-reduced-motion:reduce){.btn:hover,.chip:hover,.est__sample:hover,.cc__b button:hover,.cc__x:hover,.segmented label:hover,.skip-link:hover,.maplibregl-ctrl-group button:hover{transform:none}}" +
    "@media (prefers-color-scheme:dark){.gcur{background:radial-gradient(circle at 32% 28%,rgba(255,255,255,.55),rgba(41,151,255,.28) 55%,rgba(198,220,244,.16));box-shadow:0 6px 18px rgba(0,0,0,.5)}}";
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  var dot = document.createElement("div"); dot.className = "gcur"; dot.setAttribute("aria-hidden", "true");
  var x = -100, y = -100, raf = 0;
  function draw() { raf = 0; dot.style.translate = x + "px " + y + "px"; }
  var LINK = "a, button, [role=button], label, summary, select, .js-mail, .chip, .segmented *, input[type=file], input[type=checkbox], input[type=radio], input[type=range], [tabindex]:not([tabindex='-1'])";
  function start() {
    document.body.appendChild(dot);
    document.documentElement.classList.add("glass-on");
    document.addEventListener("pointermove", function (e) {
      if (e.pointerType && e.pointerType !== "mouse") return;
      x = e.clientX; y = e.clientY; dot.classList.add("is-on");
      var t = e.target; dot.classList.toggle("is-link", !!(t && t.closest && t.closest(LINK)));
      if (!raf) raf = requestAnimationFrame(draw);
    }, { passive: true });
    document.addEventListener("pointerdown", function () { dot.classList.add("is-down"); });
    document.addEventListener("pointerup", function () { dot.classList.remove("is-down"); });
    document.documentElement.addEventListener("mouseleave", function () { dot.classList.remove("is-on"); });
    window.addEventListener("blur", function () { dot.classList.remove("is-on"); });
  }
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
