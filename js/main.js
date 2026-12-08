(function () {
  "use strict";

  document.getElementById("year").textContent = new Date().getFullYear();

  var header = document.getElementById("siteHeader");
  var toggle = document.getElementById("navToggle");
  var navAnchors = Array.prototype.slice.call(document.querySelectorAll(".nav-link"));

  /* ---------- Mobile menu ---------- */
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
  navAnchors.forEach(function (a) {
    a.addEventListener("click", function () { setNav(false); });
  });
  document.addEventListener("click", function (e) {
    if (isOpen() && !header.contains(e.target)) setNav(false);
  });
  document.addEventListener("keydown", function (e) {
    if (!isOpen()) return;
    if (e.key === "Escape") {
      setNav(false);
      toggle.focus();
    } else if (e.key === "Tab") {
      // Keep focus cycling through the toggle and the menu links.
      var stops = [toggle].concat(navAnchors);
      var step = e.shiftKey ? -1 : 1;
      var at = stops.indexOf(document.activeElement);
      e.preventDefault();
      stops[(Math.max(at, 0) + step + stops.length) % stops.length].focus();
    }
  });
  window.matchMedia("(min-width: 1001px)").addEventListener("change", function () { setNav(false); });

  /* ---------- Hairline under the header once scrolled ---------- */
  function onScroll() { header.classList.toggle("scrolled", window.scrollY > 8); }
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ---------- Active section in the nav ---------- */
  var observer = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        navAnchors.forEach(function (a) {
          var active = a.getAttribute("href") === "#" + entry.target.id;
          a.classList.toggle("active", active);
          if (active) a.setAttribute("aria-current", "true");
          else a.removeAttribute("aria-current");
        });
      });
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );
  document.querySelectorAll("main section[id]").forEach(function (s) { observer.observe(s); });
})();
