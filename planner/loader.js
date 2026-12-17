/*
 * Reddi Upgrade Budget Planner: loader
 * The WordPress page loads only this file. It then loads the current
 * calculator.css and calculator.js, so the WordPress page never needs
 * editing after an update. BUILD is filled in automatically on deploy.
 */
(function () {
  var BUILD = "__BUILD__";
  var me = document.currentScript ||
    (function () { var s = document.getElementsByTagName("script"); return s[s.length - 1]; })();
  var base = me.src.replace(/[^\/]*(\?.*)?$/, "");
  window.RLC_BASE = base.replace(/^https?:\/\/[^\/]+/, "");

  var css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = base + "calculator.css?v=" + BUILD;
  document.head.appendChild(css);

  var js = document.createElement("script");
  js.src = base + "calculator.js?v=" + BUILD;
  document.head.appendChild(js);
})();
