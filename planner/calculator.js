/*
 * Reddi Upgrade Budget Planner
 * --------------------------------------------------------------
 * EDIT PRICES, LIFESPANS, FINANCING AND LINKS IN THE SETTINGS
 * BELOW. Save, re-upload this file, and hard-refresh the page.
 *
 * The calculator draws itself inside <div id="rlc-app"></div>,
 * so the WordPress page only needs that div plus the CSS and JS.
 */
(function () {
  "use strict";

  /* ======================= SETTINGS ======================= */

  /* life = [low, high] lifespan in years
     cost = [low, high] installed replacement cost in dollars, for a
            typical-size home (see SQFT below)
     size = how much Home Size changes the cost:
            0 = not at all, 1 = somewhat, 2 = a lot */
  var ITEMS = [
    { id: "furnace", name: "Furnace (split system)",            life: [15, 25], cost: [3500, 9000],   size: 1 },
    { id: "ac",      name: "Air Conditioner (split system)",    life: [15, 20], cost: [5000, 10000],  size: 1 },
    { id: "wh",      name: "Water Heater (tank)",               life: [8, 12],  cost: [1500, 3500],   size: 0 },
    { id: "sump",    name: "Sump Pump",                         life: [7, 10],  cost: [740, 2100],    size: 0 },
    { id: "gdoor",   name: "Garage Door",                       life: [15, 30], cost: [1200, 4000],   size: 0 },
    { id: "gdo",     name: "Garage Door Opener",                life: [12, 15], cost: [490, 880],     size: 0 },
    { id: "roof",    name: "Roof (asphalt shingle)",            life: [20, 30], cost: [8000, 18000],  size: 2 },
    { id: "siding",  name: "Siding (vinyl)",                    life: [20, 40], cost: [9000, 20000],  size: 2 },
    { id: "windows", name: "Windows (vinyl)",                   life: [20, 40], cost: [6000, 16000],  size: 2 },
    { id: "fence",   name: "Wood Privacy Fence (about 175 ft)", life: [15, 20], cost: [4375, 9625],   size: 0 },
    { id: "pixel",   name: "Pixel",                             life: [12, 19], cost: [35000, 75000], size: 0 },
    { id: "olive",   name: "Olive",                             life: [12, 19], cost: [35000, 75000], size: 0 }
  ];

  /* Home Size slider, in square feet. Prices above are for a TYPICAL
     home. 1,800 sq ft is the median home size in the Wichita area
     (Realtor.com data via FRED, late 2026). */
  var SQFT = { min: 800, max: 4000, step: 100, typical: 1800 };
  /* How strongly size changes cost: [size 1 items, size 2 items].
     1 = cost grows in step with square feet, 0 = no change. */
  var SIZE_POWER = [0.4, 0.85];

  /* Quality Level. Each picks part of the price range:
     0 = low end of the range, 1 = high end. */
  var QUALITY = [
    { label: "Good",   part: [0, 0.5] },
    { label: "Better", part: [0.25, 0.75] },
    { label: "Best",   part: [0.5, 1] }
  ];
  var DEFAULT_QUALITY = 1;   /* 0 = Good, 1 = Better, 2 = Best */

  /* "Nearing end of life" starts this many years before the LOW end
     of the lifespan. "Past expected life" starts at the HIGH end. */
  var NEAR_YEARS = 2;

  /* Financing examples. apr = annual rate in percent. */
  var PLANS = [
    { label: "0% APR for 12 months",      apr: 0,     months: 12 },
    { label: "9.99% APR for 60 months",   apr: 9.99,  months: 60 },
    { label: "11.99% APR for 120 months", apr: 11.99, months: 120 }
  ];

  var TITLE         = "Upgrade Budget Planner";
  var INTRO         = "Enter the age of the systems in your home for a rough replacement timeframe and estimate.";
  var FINANCE_LINK  = "https://reddi.com/financing/";
  var ESTIMATE_LINK = "https://reddi.com/contact/";   /* only used if the form can't send */
  /* Where the estimate form sends. This PHP file emails the request.
     Set the "to" address at the top of send-estimate.php.
     loader.js sets window.RLC_BASE to its own folder, so live and
     staging copies each send through their own send-estimate.php. */
  var FORM_ENDPOINT = (window.RLC_BASE || "/home-systems-calculator/") + "send-estimate.php";
  var PHONE         = "316-491-5111";

  /* ===================== END SETTINGS ===================== */

  function money(n) { return "$" + Math.round(n).toLocaleString("en-US"); }
  function range(lo, hi) {
    return Math.round(lo) === Math.round(hi) ? money(lo) : money(lo) + "–" + money(hi);
  }
  function payment(amount, apr, months) {
    if (amount <= 0) return 0;
    if (!apr) return amount / months;
    var r = apr / 100 / 12;
    return amount * r / (1 - Math.pow(1 + r, -months));
  }
  function status(item, age) {
    if (age >= item.life[1]) return { key: "past", text: "Past expected life" };
    if (age >= item.life[0] - NEAR_YEARS) return { key: "near", text: "Nearing end of life" };
    return { key: "good", text: "Good shape" };
  }
  function lifeLeft(item, age) {
    var lo = item.life[0] - age, hi = item.life[1] - age;
    if (hi <= 0) return "0 years";
    if (lo <= 0) return "Up to " + hi + (hi === 1 ? " year" : " years");
    return lo + "–" + hi + " years";
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  var TEMPLATE =
    '<div class="rlc-intro">' +
      '<h2 class="rlc-title">' + esc(TITLE) + '</h2>' +
      '<p>' + esc(INTRO) + '</p>' +
    '</div>' +
    '<section class="rlc-panel" aria-label="Your home systems">' +
      '<div class="rlc-panel-head">' +
        '<p>Is it time to start planning for home upgrades?</p>' +
        '<div class="rlc-head-actions">' +
          '<button type="button" class="rlc-btn rlc-btn-ghost rlc-opts-btn" aria-expanded="false" aria-controls="rlc-options">Options</button>' +
          '<button type="button" class="rlc-btn rlc-btn-ghost rlc-reset">Clear all</button>' +
        '</div>' +
      '</div>' +
      '<div class="rlc-options" id="rlc-options" hidden>' +
        '<div class="rlc-opt">' +
          '<label class="rlc-opt-label" for="rlc-size">Home Size: <b data-out="sizeLabel"></b></label>' +
          '<input type="range" id="rlc-size" class="rlc-range" min="' + SQFT.min + '" max="' + SQFT.max + '" step="' + SQFT.step + '" value="' + SQFT.typical + '">' +
          '<div class="rlc-range-ticks" aria-hidden="true"><span>' + SQFT.min.toLocaleString("en-US") + '</span><span>' + SQFT.max.toLocaleString("en-US") + '+</span></div>' +
        '</div>' +
        '<div class="rlc-opt">' +
          '<label class="rlc-opt-label" for="rlc-quality">Quality Level: <b data-out="qualLabel"></b></label>' +
          '<input type="range" id="rlc-quality" class="rlc-range" min="0" max="' + (QUALITY.length - 1) + '" step="1" value="' + DEFAULT_QUALITY + '">' +
          '<div class="rlc-range-ticks" aria-hidden="true">' + QUALITY.map(function (q) { return '<span>' + esc(q.label) + '</span>'; }).join("") + '</div>' +
        '</div>' +
        '<div class="rlc-opt">' +
          '<label class="rlc-opt-label" for="rlc-down">Down Payment</label>' +
          '<div class="rlc-money"><span class="rlc-money-sign">$</span><input type="number" id="rlc-down" min="0" step="100" inputmode="numeric" placeholder="0"></div>' +
        '</div>' +
        '<p class="rlc-opt-note">Home size and quality adjust the price ranges. The typical Wichita-area home is about ' + SQFT.typical.toLocaleString("en-US") + ' sq ft. Your down payment lowers the financing amounts below.</p>' +
      '</div>' +
      '<div class="rlc-head" aria-hidden="true">' +
        '<span>Item</span><span>System Age</span><span>Typical Lifespan</span><span>Your Home</span>' +
      '</div>' +
      '<div class="rlc-items"></div>' +
    '</section>' +
    '<div class="rlc-empty">Enter an age above to see your results.</div>' +
    '<section class="rlc-summary" hidden aria-live="polite">' +
      '<h3 class="rlc-h">Your Results</h3>' +
      '<div class="rlc-headline" hidden>Upgrade urgent items for as little as <b data-out="lowMonthly">$0</b> per month</div>' +
      '<div class="rlc-caution"><b>Price ranges are rough estimates only.</b> A free in-home consultation is required for accurate pricing.</div>' +
      '<div class="rlc-totals">' +
        '<div class="rlc-total rlc-total-red"><span class="rlc-total-label">Replace everything nearing or past end of life</span>' +
          '<span class="rlc-total-num" data-out="nearCost">$0</span><span class="rlc-total-count" data-out="nearCount">0 items</span></div>' +
        '<div class="rlc-total"><span class="rlc-total-label">Replace only what’s past end of life</span>' +
          '<span class="rlc-total-num" data-out="pastCost">$0</span><span class="rlc-total-count" data-out="pastCount">0 items</span></div>' +
      '</div>' +
      '<div class="rlc-finance">' +
        '<h3 class="rlc-h">Financing Options</h3>' +
        '<div class="rlc-choices" role="radiogroup" aria-label="What would you like to finance?">' +
          '<div class="rlc-choices-label">What would you like to finance?</div>' +
          '<span class="rlc-choice"><input type="radio" id="rlc-fin-near" name="rlc-amount" value="near" checked><span class="rlc-choice-btn">Everything nearing or past end of life</span></span>' +
          '<span class="rlc-choice"><input type="radio" id="rlc-fin-past" name="rlc-amount" value="past"><span class="rlc-choice-btn">Only what’s past end of life</span></span>' +
        '</div>' +
        '<div class="rlc-fin-amount">Estimated amount: <b data-out="finAmount">$0</b>' +
        '<span class="rlc-fin-down" hidden> &nbsp;&minus; <span data-out="downAmt">$0</span> down = <b data-out="finNet">$0</b> to finance</span></div>' +
        '<div class="rlc-plans"></div>' +
        '<div class="rlc-note">Example payments based on the estimated ranges above. Your actual amount comes from your estimate, and rates, terms and approval depend on credit. <a href="' + esc(FINANCE_LINK) + '">See financing details</a>.</div>' +
      '</div>' +
      '<div class="rlc-cta">' +
        '<div><h3 class="rlc-h">Get a Custom Quote</h3>' +
        '<div>We provide free, no-obligation consultations.</div></div>' +
        '<div class="rlc-cta-actions">' +
          '<button type="button" class="rlc-btn rlc-open-form" aria-expanded="false" aria-controls="rlc-form-wrap">Schedule a Free Estimate</button>' +
          '<a class="rlc-btn rlc-btn-ghost" href="tel:' + PHONE.replace(/[^0-9]/g, "") + '">' + esc(PHONE) + '</a>' +
        '</div>' +
      '</div>' +
      '<div class="rlc-form-wrap" id="rlc-form-wrap" hidden>' +
        '<form class="rlc-form" novalidate>' +
          '<h3 class="rlc-h">Request Your Free Estimate</h3>' +
          '<p class="rlc-form-intro">Tell us where to reach you. Your planner results will be included so we know what you’re looking at.</p>' +
          '<div class="rlc-fields">' +
            '<div class="rlc-field rlc-span-2"><label for="rlc-f-name">Full name *</label><input id="rlc-f-name" name="name" type="text" autocomplete="name" required maxlength="100"></div>' +
            '<div class="rlc-field rlc-span-2"><label for="rlc-f-street">Street address *</label><input id="rlc-f-street" name="street" type="text" autocomplete="street-address" required maxlength="150"></div>' +
            '<div class="rlc-field"><label for="rlc-f-city">City *</label><input id="rlc-f-city" name="city" type="text" autocomplete="address-level2" required maxlength="80"></div>' +
            '<div class="rlc-field rlc-w1"><label for="rlc-f-state">State *</label><input id="rlc-f-state" name="state" type="text" autocomplete="address-level1" required maxlength="20" value="KS"></div>' +
            '<div class="rlc-field rlc-w2"><label for="rlc-f-zip">ZIP *</label><input id="rlc-f-zip" name="zip" type="text" inputmode="numeric" autocomplete="postal-code" required maxlength="10" pattern="[0-9]{5}(-[0-9]{4})?"></div>' +
            '<div class="rlc-field"><label for="rlc-f-phone">Phone *</label><input id="rlc-f-phone" name="phone" type="tel" autocomplete="tel" required maxlength="20"></div>' +
            '<div class="rlc-field"><label for="rlc-f-email">Email</label><input id="rlc-f-email" name="email" type="email" autocomplete="email" maxlength="120"></div>' +
            '<div class="rlc-field rlc-span-2"><label for="rlc-f-notes">Comments</label><textarea id="rlc-f-notes" name="notes" rows="3" maxlength="1000"></textarea></div>' +
            '<div class="rlc-hp" aria-hidden="true"><label for="rlc-f-hp">Leave this field empty</label><input id="rlc-f-hp" name="rlc_hp_x" type="text" tabindex="-1" autocomplete="new-password" data-lpignore="true" data-1p-ignore></div>' +
          '</div>' +
          '<div class="rlc-form-actions">' +
            '<button type="submit" class="rlc-btn">Send Request</button>' +
            '<span class="rlc-form-msg" role="status"></span>' +
          '</div>' +
        '</form>' +
        '<div class="rlc-form-done" hidden tabindex="-1">' +
          '<h3 class="rlc-h">Thank you!</h3>' +
          '<p>We received your request and will be in touch soon to schedule your free estimate. Need us sooner? Call <a href="tel:' + PHONE.replace(/[^0-9]/g, "") + '">' + esc(PHONE) + '</a>.</p>' +
        '</div>' +
      '</div>' +
    '</section>' +
    '<div class="rlc-fine">For general planning purposes only. Lifespans and prices are typical ranges based on industry and regional data, not a quote, offer or guarantee. Equipment and materials may last longer or shorter depending on use, maintenance, water quality and weather. Actual costs vary with home size, product choice, installation conditions and other factors, and can only be confirmed with an in-person estimate. Financing examples are for illustration only and subject to credit approval.</div>';

  function init() {
    var root = document.getElementById("rlc-app");
    if (!root || root.getAttribute("data-rlc-ready")) return;
    root.setAttribute("data-rlc-ready", "1");
    root.innerHTML = TEMPLATE;

    var list = root.querySelector(".rlc-items");
    var rows = [];

    ITEMS.forEach(function (item) {
      var row = el("div", "rlc-item");

      var name = el("label", "rlc-item-name", item.name);
      name.setAttribute("for", "rlc-age-" + item.id);

      var life = el("div", "rlc-item-life");
      life.appendChild(el("span", "rlc-life-prefix", "Typical life: "));
      life.appendChild(document.createTextNode(item.life[0] + "–" + item.life[1] + " yrs"));

      var field = el("div", "rlc-age");
      var input = el("input");
      input.type = "number";
      input.min = "0";
      input.max = "100";
      input.step = "1";
      input.inputMode = "numeric";
      input.placeholder = "Age";
      input.id = "rlc-age-" + item.id;
      input.setAttribute("aria-label", item.name + " age in years");
      field.appendChild(input);
      field.appendChild(el("span", "rlc-unit", "yrs"));

      var result = el("div", "rlc-result");

      row.appendChild(name);
      row.appendChild(field);
      row.appendChild(life);
      row.appendChild(result);
      list.appendChild(row);

      rows.push({ input: input, row: row, result: result, item: item });
      input.addEventListener("input", update);
    });

    root.querySelectorAll('input[name="rlc-amount"]').forEach(function (r) {
      r.addEventListener("change", update);
    });
    /* ---------- Options ---------- */
    var optsBtn = root.querySelector(".rlc-opts-btn");
    var optsBox = root.querySelector(".rlc-options");
    var sizeInput = root.querySelector("#rlc-size");
    var qualInput = root.querySelector("#rlc-quality");
    var downInput = root.querySelector("#rlc-down");
    optsBtn.addEventListener("click", function () {
      var show = optsBox.hidden;
      optsBox.hidden = !show;
      optsBtn.setAttribute("aria-expanded", show ? "true" : "false");
      optsBtn.classList.toggle("rlc-on", show);
    });
    sizeInput.addEventListener("input", update);
    downInput.addEventListener("input", update);
    qualInput.addEventListener("input", update);

    function sqft() {
      var v = Number(sizeInput.value) || SQFT.typical;
      return Math.max(SQFT.min, Math.min(SQFT.max, v));
    }
    function sizeText() { return sqft().toLocaleString("en-US") + (sqft() >= SQFT.max ? "+" : "") + " sq ft"; }
    function qualIdx() { return Math.max(0, Math.min(QUALITY.length - 1, Math.round(Number(qualInput.value)))); }
    function downPay() {
      var d = Number(downInput.value);
      return isFinite(d) && d > 0 ? d : 0;
    }
    /* Item cost after Home Size and Quality Level */
    function cost(item) {
      var m = item.size ? Math.pow(sqft() / SQFT.typical, SIZE_POWER[item.size - 1]) : 1;
      var lo = item.cost[0] * m, hi = item.cost[1] * m, span = hi - lo;
      var part = QUALITY[qualIdx()].part;
      return [Math.round((lo + span * part[0]) / 10) * 10, Math.round((lo + span * part[1]) / 10) * 10];
    }

    root.querySelector(".rlc-reset").addEventListener("click", function () {
      rows.forEach(function (o) { o.input.value = ""; });
      update();
    });

    /* ---------- Estimate request form ---------- */
    var formWrap = root.querySelector(".rlc-form-wrap");
    var form = root.querySelector(".rlc-form");
    var openBtn = root.querySelector(".rlc-open-form");
    var formMsg = root.querySelector(".rlc-form-msg");
    var openedAt = 0;

    openBtn.addEventListener("click", function () {
      var show = formWrap.hidden;
      formWrap.hidden = !show;
      openBtn.setAttribute("aria-expanded", show ? "true" : "false");
      if (show) {
        if (!openedAt) openedAt = Date.now();
        formWrap.scrollIntoView({ behavior: "smooth", block: "start" });
        var first = root.querySelector("#rlc-f-name");
        if (first && !form.hidden) setTimeout(function () { first.focus({ preventScroll: true }); }, 300);
      }
    });

    function summaryText() {
      var lines = [];
      rows.forEach(function (o) {
        var raw = o.input.value.trim();
        if (raw === "" || isNaN(Number(raw)) || Number(raw) < 0) return;
        var st = status(o.item, Number(raw));
        var c = cost(o.item);
        lines.push("- " + o.item.name + ": " + Number(raw) + " yrs old (" + st.text + "), est. " + range(c[0], c[1]));
      });
      if (!lines.length) return "No items entered.";
      var headline = root.querySelector(".rlc-headline");
      return "Options: Home size " + sizeText() + ", Quality " + QUALITY[qualIdx()].label +
        ", Down payment " + money(downPay()) + "\n\n" +
        lines.join("\n") +
        "\n\nReplace everything nearing or past end of life: " + root.querySelector('[data-out="nearCost"]').textContent +
        " (" + root.querySelector('[data-out="nearCount"]').textContent + ")" +
        "\nReplace only what's past end of life: " + root.querySelector('[data-out="pastCost"]').textContent +
        " (" + root.querySelector('[data-out="pastCount"]').textContent + ")" +
        (headline.hidden ? "" : "\nShown: as little as " + root.querySelector('[data-out="lowMonthly"]').textContent + "/mo for urgent items") +
        "\n\nFINANCING THEY VIEWED\n" +
        (root.querySelector('input[name="rlc-amount"]:checked').value === "past" ? "Only what's past end of life" : "Everything nearing or past end of life") +
        ": " + root.querySelector('[data-out="finAmount"]').textContent +
        (downPay() > 0 ? " minus " + money(downPay()) + " down = " + root.querySelector('[data-out="finNet"]').textContent + " to finance" : "") +
        Array.prototype.map.call(root.querySelectorAll(".rlc-plan"), function (c) {
          return "\n- " + c.querySelector(".rlc-plan-term").textContent + ": " + c.querySelector(".rlc-plan-pay").textContent;
        }).join("");
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      formMsg.className = "rlc-form-msg";
      formMsg.textContent = "";
      var bad = null;
      form.querySelectorAll("input, textarea").forEach(function (f) {
        f.classList.remove("rlc-invalid");
        if (f.name === "rlc_hp_x") return;
        f.value = f.value.trim();
        var ok = f.checkValidity();
        if (f.name === "phone" && f.value && f.value.replace(/[^0-9]/g, "").length < 10) ok = false;
        if (!ok) { f.classList.add("rlc-invalid"); if (!bad) bad = f; }
      });
      if (bad) {
        formMsg.className = "rlc-form-msg rlc-form-err";
        formMsg.textContent = "Please check the highlighted fields.";
        bad.focus();
        return;
      }

      var data = new FormData(form);
      data.append("results", summaryText());
      data.append("elapsed", String(Math.round((Date.now() - openedAt) / 1000)));
      data.append("page", window.location.href);

      if (!FORM_ENDPOINT) {   /* preview mode: nothing is sent */
        form.hidden = true;
        var demo = root.querySelector(".rlc-form-done");
        demo.hidden = false;
        demo.appendChild(el("p", "rlc-note", "Preview only: this request was not sent. It will email once uploaded to reddi.com."));
        demo.focus();
        return;
      }

      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.textContent = "Sending…";

      fetch(FORM_ENDPOINT, { method: "POST", body: data, headers: { "Accept": "application/json" } })
        .then(function (r) { return r.json().catch(function () { return { ok: false }; }); })
        .then(function (res) {
          if (!res || !res.ok) throw new Error((res && res.error) || "send failed");
          form.hidden = true;
          var done = root.querySelector(".rlc-form-done");
          done.hidden = false;
          done.focus();
        })
        .catch(function () {
          btn.disabled = false;
          btn.textContent = "Send Request";
          formMsg.className = "rlc-form-msg rlc-form-err";
          formMsg.innerHTML = "Sorry, your request didn’t go through. Please call <a href=\"tel:" +
            PHONE.replace(/[^0-9]/g, "") + "\">" + esc(PHONE) + "</a> or use our <a href=\"" + esc(ESTIMATE_LINK) + "\">contact page</a>.";
        });
    });

    function update() {
      root.querySelector('[data-out="sizeLabel"]').textContent = sizeText() + (sqft() === SQFT.typical ? " (typical)" : "");
      root.querySelector('[data-out="qualLabel"]').textContent = QUALITY[qualIdx()].label;
      var down = downPay();
      var count = 0, nearCount = 0, pastCount = 0;
      var near = [0, 0], past = [0, 0];

      rows.forEach(function (o) {
        var raw = o.input.value.trim();
        o.result.innerHTML = "";
        o.row.className = "rlc-item";
        if (raw === "" || isNaN(Number(raw)) || Number(raw) < 0) {
          o.result.appendChild(el("span", "rlc-placeholder", "—"));
          return;
        }

        var age = Number(raw);
        var it = o.item;
        var st = status(it, age);
        var used = Math.min(age / it.life[1], 1);

        count++;
        var c = cost(it);
        if (st.key !== "good") { nearCount++; near[0] += c[0]; near[1] += c[1]; }
        if (st.key === "past") { pastCount++; past[0] += c[0]; past[1] += c[1]; }
        o.row.className = "rlc-item rlc-is-" + st.key;

        var bar = el("div", "rlc-bar");
        var fill = el("span");
        fill.style.width = Math.round(used * 100) + "%";
        bar.appendChild(fill);

        var stats = el("div", "rlc-stats");
        var left = el("div", "rlc-stat");
        left.appendChild(el("span", "rlc-stat-label", "Life left"));
        left.appendChild(el("span", "rlc-stat-val", lifeLeft(it, age)));
        var rep = el("div", "rlc-stat");
        rep.appendChild(el("span", "rlc-stat-label", "Est. replacement"));
        rep.appendChild(el("span", "rlc-stat-val", range(c[0], c[1])));
        stats.appendChild(left);
        stats.appendChild(rep);

        o.result.appendChild(el("span", "rlc-badge rlc-badge-" + st.key, st.text));
        o.result.appendChild(bar);
        o.result.appendChild(stats);
      });

      root.querySelector(".rlc-summary").hidden = count === 0;
      root.querySelector(".rlc-empty").hidden = count !== 0;

      function items(n) { return n + (n === 1 ? " item" : " items"); }
      root.querySelector('[data-out="nearCost"]').textContent = range(near[0], near[1]);
      root.querySelector('[data-out="nearCount"]').textContent = items(nearCount);
      root.querySelector('[data-out="pastCost"]').textContent = range(past[0], past[1]);
      root.querySelector('[data-out="pastCount"]').textContent = items(pastCount);

      var lowMo = 0;
      var pastNet = Math.max(0, past[0] - down);
      if (pastNet > 0) {
        PLANS.forEach(function (p) {
          var m = payment(pastNet, p.apr, p.months);
          if (!lowMo || m < lowMo) lowMo = m;
        });
      }
      root.querySelector(".rlc-headline").hidden = lowMo <= 0;
      root.querySelector('[data-out="lowMonthly"]').textContent = money(lowMo);

      var choice = root.querySelector('input[name="rlc-amount"]:checked').value;
      var amt = choice === "past" ? past : near;
      root.querySelector('[data-out="finAmount"]').textContent = range(amt[0], amt[1]);
      var net = [Math.max(0, amt[0] - down), Math.max(0, amt[1] - down)];
      root.querySelector(".rlc-fin-down").hidden = !(down > 0 && amt[1] > 0);
      root.querySelector('[data-out="downAmt"]').textContent = money(down);
      root.querySelector('[data-out="finNet"]').textContent = range(net[0], net[1]);

      var plans = root.querySelector(".rlc-plans");
      plans.innerHTML = "";
      if (amt[1] <= 0) {
        plans.appendChild(el("div", "rlc-note", choice === "past"
          ? "None of your items are past their expected life."
          : "None of your items are nearing the end of their expected life yet."));
        return;
      }
      if (net[1] <= 0) {
        plans.appendChild(el("div", "rlc-note", "Your down payment covers the estimated amount, so there is nothing to finance."));
        return;
      }
      PLANS.forEach(function (p) {
        var lo = payment(net[0], p.apr, p.months);
        var hi = payment(net[1], p.apr, p.months);
        var card = el("div", "rlc-plan");
        card.appendChild(el("span", "rlc-plan-term", p.label));
        var pay = el("span", "rlc-plan-pay", range(lo, hi));
        pay.appendChild(el("span", "rlc-plan-mo", "/mo"));
        card.appendChild(pay);
        card.appendChild(el("span", "rlc-plan-total",
          p.apr ? "Total paid: " + range(lo * p.months, hi * p.months) : "No interest if paid on schedule"));
        plans.appendChild(card);
      });
    }

    update();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
