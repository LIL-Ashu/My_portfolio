(function () {
  "use strict";

  var $ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var mouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  document.getElementById("year").textContent = new Date().getFullYear();

  /* ---------- Mobile menu ---------- */
  var header = document.getElementById("siteHeader");
  var toggle = document.getElementById("navToggle");
  var navList = document.getElementById("navLinks");
  var navAnchors = $(".nav-link");
  var main = document.getElementById("main");
  var footer = document.getElementById("siteFooter");

  function isOpen() { return header.classList.contains("nav-open"); }
  function setNav(open) {
    header.classList.toggle("nav-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    main.inert = open;
    footer.inert = open;
  }
  toggle.addEventListener("click", function () { setNav(!isOpen()); });
  navAnchors.forEach(function (a) { a.addEventListener("click", function () { setNav(false); }); });
  document.addEventListener("click", function (e) { if (isOpen() && !header.contains(e.target)) setNav(false); });
  document.addEventListener("keydown", function (e) {
    if (!isOpen()) return;
    if (e.key === "Escape") {
      setNav(false);
      toggle.focus();
    } else if (e.key === "Tab") {
      // Keep focus cycling through the toggle and the menu links.
      var stops = [toggle].concat(navAnchors);
      var at = stops.indexOf(document.activeElement);
      e.preventDefault();
      stops[(Math.max(at, 0) + (e.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
    }
  });
  window.matchMedia("(min-width: 1001px)").addEventListener("change", function () { setNav(false); });

  /* ---------- Active section, with a pill that slides between links ---------- */
  function movePill(a) {
    navList.style.setProperty("--w", a ? a.offsetWidth + "px" : "0px");
    if (a) navList.style.setProperty("--x", a.offsetLeft + "px");
    navList.style.setProperty("--o", a ? 1 : 0);
  }
  var current = null;
  var sectionObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      current = null;
      navAnchors.forEach(function (a) {
        var active = a.getAttribute("href") === "#" + entry.target.id;
        a.classList.toggle("active", active);
        if (active) { a.setAttribute("aria-current", "true"); current = a; }
        else a.removeAttribute("aria-current");
      });
      movePill(current);
    });
  }, { rootMargin: "-45% 0px -50% 0px" });
  $("main section[id]").forEach(function (s) { sectionObserver.observe(s); });
  navAnchors.forEach(function (a) { a.addEventListener("mouseenter", function () { movePill(a); }); });
  navList.addEventListener("mouseleave", function () { movePill(current); });

  /* ---------- Scroll reveals ---------- */
  $("[data-stagger]").forEach(function (group) {
    $(":scope > [data-r]", group).forEach(function (el, i) { el.style.setProperty("--d", i * 90 + "ms"); });
  });
  $(".chips").forEach(function (list) {
    $(".chip", list).forEach(function (c, i) { c.style.setProperty("--i", i); });
  });
  var revealer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("in");
      revealer.unobserve(entry.target);
      $("[data-count]", entry.target).forEach(countUp);
    });
  }, { threshold: 0.08, rootMargin: "0px 0px -6% 0px" });
  $("[data-r]").forEach(function (el) { revealer.observe(el); });

  function countUp(el) {
    if (calm || el.dataset.done) return;
    el.dataset.done = "1";
    var full = el.textContent, m = full.match(/^([\d.]+)(.*)$/);
    if (!m) return;
    var end = parseFloat(m[1]), places = (m[1].split(".")[1] || "").length, t0 = performance.now();
    (function step(now) {
      var k = Math.min(1, (now - t0) / 1500), e = 1 - Math.pow(1 - k, 4);
      el.textContent = k < 1 ? (end * e).toFixed(places) + m[2] : full;
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }

  // Illustrations only animate while they can be seen.
  var vizObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { e.target.classList.toggle("live", e.isIntersecting); });
  });
  $(".viz, .marquee, .signal").forEach(function (v) { vizObserver.observe(v); });

  function shade() { header.classList.toggle("scrolled", window.scrollY > 8); }
  window.addEventListener("scroll", shade, { passive: true });
  requestAnimationFrame(shade);

  if (calm) return; // everything below is motion

  /* ---------- Name: letters fly in and react to the pointer ---------- */
  var h1 = document.querySelector("h1");
  h1.setAttribute("aria-label", h1.textContent.trim().replace(/\s+/g, " "));
  var n = 0;
  $(".line", h1).forEach(function (line) {
    var text = line.textContent;
    line.textContent = "";
    line.setAttribute("aria-hidden", "true");
    text.split("").forEach(function (ch) {
      var s = document.createElement("span");
      s.className = "ch";
      s.textContent = ch;
      s.style.setProperty("--i", n++);
      line.appendChild(s);
    });
  });

  /* ---------- Role line decodes itself ---------- */
  (function () {
    var nodes = [], walker = document.createTreeWalker(document.getElementById("heroRole"), NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) nodes.push({ node: walker.currentNode, text: walker.currentNode.nodeValue });
    var total = nodes.reduce(function (s, x) { return s + x.text.length; }, 0);
    var glyphs = "01<>/{}[]#*+=", t0 = performance.now() + 250;
    (function step(now) {
      var shown = Math.max(0, (now - t0) / 1300) * total, pos = 0;
      nodes.forEach(function (x) {
        var out = "";
        for (var i = 0; i < x.text.length; i++, pos++) {
          var c = x.text[i];
          out += pos < shown || /\s/.test(c) ? c : glyphs[(Math.random() * glyphs.length) | 0];
        }
        x.node.nodeValue = out;
      });
      if (shown < total) requestAnimationFrame(step);
    })(performance.now());
  })();

  /* ---------- Parallax: scroll depth plus pointer depth ---------- */
  var layers = $("[data-depth], [data-mouse]").map(function (el) {
    return { el: el, d: parseFloat(el.dataset.depth) || 0, m: mouse ? parseFloat(el.dataset.mouse) || 0 : 0, mid: 0, hero: !!el.closest(".hero") };
  });
  var timeline = document.getElementById("timeline");
  var bar = document.getElementById("progress");
  var tl = { top: 0, h: 1 }, docH = 1;
  var stops = $(".tl-item").map(function (el) { return { el: el, y: 0 }; });
  function measure() {
    var sy = window.scrollY;
    layers.forEach(function (l) {
      l.el.style.transform = "";
      var r = l.el.getBoundingClientRect();
      l.mid = l.hero ? window.innerHeight / 2 : r.top + sy + r.height / 2; // hero layers rest at scroll 0
    });
    var t = timeline.getBoundingClientRect();
    tl.top = t.top + sy;
    tl.h = t.height;
    stops.forEach(function (s) { s.y = s.el.offsetTop + 30; });
    docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    kick();
  }
  var want = { x: 0, y: 0 }, at = { x: 0, y: 0, s: 0 }, moving = false, small = window.innerWidth < 800;
  function kick() { if (!moving) { moving = true; requestAnimationFrame(motion); } }
  function motion() {
    var vh = window.innerHeight, sy = window.scrollY;
    at.x += (want.x - at.x) * 0.09;
    at.y += (want.y - at.y) * 0.09;
    at.s += (sy - at.s) * 0.22;
    var centre = at.s + vh / 2, damp = small ? 0.5 : 1;
    layers.forEach(function (l) {
      var off = centre - l.mid;
      if (Math.abs(off) > vh * 1.6) return;
      var y = off * l.d * damp - at.y * l.m, x = -at.x * l.m;
      l.el.style.transform = "translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0)";
    });
    var p = Math.max(0, Math.min(1, (at.s + vh * 0.62 - tl.top) / tl.h));
    timeline.style.setProperty("--p", p.toFixed(4));
    bar.style.transform = "scaleX(" + Math.min(1, at.s / docH).toFixed(4) + ")";
    stops.forEach(function (s) { s.el.classList.toggle("lit", p * tl.h > s.y); });
    if (Math.abs(sy - at.s) > 0.4 || Math.abs(want.x - at.x) + Math.abs(want.y - at.y) > 0.002) requestAnimationFrame(motion);
    else moving = false;
  }
  window.addEventListener("scroll", kick, { passive: true });
  window.addEventListener("resize", function () { small = window.innerWidth < 800; measure(); movePill(current); });
  window.addEventListener("load", measure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  requestAnimationFrame(function () { at.s = window.scrollY; measure(); });

  if (!mouse) return; // everything below follows a mouse

  window.addEventListener("pointermove", function (e) {
    want.x = (e.clientX / window.innerWidth) * 2 - 1;
    want.y = (e.clientY / window.innerHeight) * 2 - 1;
    kick();
  }, { passive: true });

  /* ---------- Cards tilt toward the pointer on a spring, with light following it ---------- */
  var cards = $("[data-tilt]").map(function (el) {
    var c = { el: el, rx: 0, ry: 0, vx: 0, vy: 0, tx: 0, ty: 0, box: null, live: false };
    el.addEventListener("pointerenter", function () {
      c.box = el.getBoundingClientRect();
      c.max = Math.max(1.6, Math.min(13, 3600 / Math.max(c.box.width, c.box.height)));
      el.style.setProperty("--on", 1);
    });
    el.addEventListener("pointermove", function (e) {
      if (!c.box) return;
      var px = (e.clientX - c.box.left) / c.box.width, py = (e.clientY - c.box.top) / c.box.height;
      c.tx = (0.5 - py) * 2 * c.max;
      c.ty = (px - 0.5) * 2 * c.max;
      el.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
      el.style.setProperty("--my", (py * 100).toFixed(1) + "%");
      spring();
    });
    el.addEventListener("pointerleave", function () {
      c.tx = c.ty = 0;
      c.box = null;
      c.live = true;
      el.style.setProperty("--on", 0);
      spring();
    });
    return c;
  });
  window.addEventListener("scroll", function () {
    cards.forEach(function (c) { if (c.box) c.box = c.el.getBoundingClientRect(); });
  }, { passive: true });

  var springing = false;
  function spring() { if (!springing) { springing = true; requestAnimationFrame(settle); } }
  function settle() {
    var busy = false;
    cards.forEach(function (c) {
      if (!c.box && !c.live) return;
      c.vx = (c.vx + (c.tx - c.rx) * 0.085) * 0.80;
      c.vy = (c.vy + (c.ty - c.ry) * 0.085) * 0.80;
      c.rx += c.vx;
      c.ry += c.vy;
      var rest = Math.abs(c.vx) + Math.abs(c.vy) + Math.abs(c.tx - c.rx) + Math.abs(c.ty - c.ry) < 0.02;
      c.live = !rest;
      if (rest && !c.box) {
        c.rx = c.ry = 0;
        c.el.style.removeProperty("--rx");
        c.el.style.removeProperty("--ry");
      } else {
        c.el.style.setProperty("--rx", c.rx.toFixed(2) + "deg");
        c.el.style.setProperty("--ry", c.ry.toFixed(2) + "deg");
      }
      if (!rest) busy = true;
    });
    if (busy) requestAnimationFrame(settle);
    else springing = false;
  }

  /* ---------- Buttons pull toward the pointer ---------- */
  $("[data-magnetic]").forEach(function (el) {
    el.addEventListener("pointermove", function (e) {
      var r = el.getBoundingClientRect();
      el.style.translate = ((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1) + "px " + ((e.clientY - r.top - r.height / 2) * 0.32).toFixed(1) + "px";
    });
    el.addEventListener("pointerleave", function () { el.style.translate = ""; });
  });
})();
