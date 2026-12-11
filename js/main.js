/* =========================================================
   ENDCORE INDUSTRIES — main.js (v2)
   Vanilla, no dependencies. One rAF loop that sleeps when idle.
   ========================================================= */
(function () {
  "use strict";

  window.__ecMainLoaded = true;

  var reduceQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  var reduced = reduceQuery.matches;
  var smallScreen = window.matchMedia("(max-width: 760px)").matches;

  function on(el, type, fn, opts) {
    if (el) el.addEventListener(type, fn, opts || { passive: true });
  }

  /* ---------------------------------------------------------
     Shared animation frame scheduler
     Only runs while something actually needs updating.
     --------------------------------------------------------- */
  var queue = [];
  var rafId = 0;

  function flush() {
    rafId = 0;
    var jobs = queue;
    queue = [];
    for (var i = 0; i < jobs.length; i++) jobs[i]();
  }

  function requestFrame(job) {
    if (queue.indexOf(job) === -1) queue.push(job);
    if (!rafId) rafId = window.requestAnimationFrame(flush);
  }

  /* ---------------------------------------------------------
     Starfield — a few dozen CSS dots, no canvas
     --------------------------------------------------------- */
  (function stars() {
    var host = document.getElementById("bg-stars");
    if (!host || reduced) return;
    var count = smallScreen ? 26 : 54;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < count; i++) {
      var dot = document.createElement("i");
      var size = Math.random() < 0.75 ? 1 : 2;
      dot.style.width = size + "px";
      dot.style.height = size + "px";
      dot.style.left = (Math.random() * 100).toFixed(2) + "%";
      dot.style.top = (Math.random() * 100).toFixed(2) + "%";
      dot.style.opacity = (0.25 + Math.random() * 0.6).toFixed(2);
      dot.style.animationDelay = (-Math.random() * 6).toFixed(2) + "s";
      dot.style.animationDuration = (3 + Math.random() * 4).toFixed(2) + "s";
      frag.appendChild(dot);
    }
    host.appendChild(frag);
  })();

  /* ---------------------------------------------------------
     Uptime clock
     --------------------------------------------------------- */
  (function uptime() {
    var el = document.getElementById("uptime");
    if (!el) return;
    var start = Date.now();
    function tick() {
      var s = Math.floor((Date.now() - start) / 1000);
      var h = String(Math.floor(s / 3600)).padStart(2, "0");
      var m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
      var sec = String(s % 60).padStart(2, "0");
      el.textContent = "FOUNDRY UPTIME — " + h + ":" + m + ":" + sec;
    }
    tick();
    window.setInterval(tick, 1000);
  })();

  /* ---------------------------------------------------------
     Reveal on scroll
     --------------------------------------------------------- */
  (function reveals() {
    var targets = document.querySelectorAll("[data-reveal]");
    if (!targets.length) return;

    var applyDelay = function (el) {
      var delay = parseFloat(el.dataset.delay || "0");
      if (delay > 0) el.style.setProperty("--reveal-delay", Math.round(delay * 1000) + "ms");
    };

    if (reduced || !("IntersectionObserver" in window)) {
      for (var i = 0; i < targets.length; i++) targets[i].classList.add("is-in");
      return;
    }

    for (var j = 0; j < targets.length; j++) applyDelay(targets[j]);

    var io = new IntersectionObserver(function (entries) {
      for (var k = 0; k < entries.length; k++) {
        var entry = entries[k];
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          io.unobserve(entry.target);
        }
      }
    }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });

    for (var m = 0; m < targets.length; m++) io.observe(targets[m]);
  })();

  /* ---------------------------------------------------------
     Nav: scrolled state, mobile drawer
     --------------------------------------------------------- */
  var nav = document.getElementById("nav");
  var menuBtn = document.getElementById("menu-btn");
  var navLinks = document.getElementById("nav-links");

  (function mobileMenu() {
    if (!menuBtn || !navLinks) return;

    function setOpen(open) {
      menuBtn.setAttribute("aria-expanded", open ? "true" : "false");
      menuBtn.setAttribute("aria-label", open ? "Close navigation menu" : "Open navigation menu");
      navLinks.classList.toggle("is-open", open);
    }

    menuBtn.addEventListener("click", function () {
      setOpen(menuBtn.getAttribute("aria-expanded") !== "true");
    });

    navLinks.addEventListener("click", function (event) {
      if (event.target.closest("a")) setOpen(false);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && menuBtn.getAttribute("aria-expanded") === "true") {
        setOpen(false);
        menuBtn.focus();
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth >= 900) setOpen(false);
    }, { passive: true });
  })();

  /* ---------------------------------------------------------
     Active chapter highlighting
     Position-based rather than observer-based, so it is always
     correct after an instant jump (nav click, hash, keyboard).
     --------------------------------------------------------- */
  var chapterIds = ["foundry", "origin", "build", "bays", "drops", "signal", "support", "community"];
  var chapterLinks = document.querySelectorAll("[data-chapter]");
  var chapterState = { tops: [], last: "" };

  (function chapters() {
    var nodes = [];
    for (var i = 0; i < chapterIds.length; i++) {
      var node = document.getElementById(chapterIds[i]);
      if (node) nodes.push(node);
    }
    if (!nodes.length) return;

    function measure() {
      chapterState.tops = nodes.map(function (n) {
        return { id: n.id, top: n.getBoundingClientRect().top + (window.scrollY || 0) };
      });
      chapterState.last = "";
    }

    function mark(id) {
      if (chapterState.last === id) return;
      chapterState.last = id;
      for (var n = 0; n < chapterLinks.length; n++) {
        var link = chapterLinks[n];
        var active = link.dataset.chapter === id;
        if (link.closest(".nav-links")) {
          if (active) link.setAttribute("aria-current", "true");
          else link.removeAttribute("aria-current");
        } else {
          link.classList.toggle("is-active", active);
        }
      }
    }

    chapterState.update = function () {
      var tops = chapterState.tops;
      if (!tops.length) return;
      var probe = (window.scrollY || 0) + window.innerHeight * 0.35;
      var activeId = tops[0].id;
      for (var i = 0; i < tops.length; i++) {
        if (probe >= tops[i].top) activeId = tops[i].id;
      }
      mark(activeId);
    };

    chapterState.measure = measure;
    measure();
    chapterState.update();

    on(window, "resize", measure);
    window.addEventListener("load", measure);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  })();

  /* ---------------------------------------------------------
     Scroll-driven paint: progress bar, nav state, parallax
     Reads scrollY once per frame; writes only transforms/classes.
     --------------------------------------------------------- */
  (function scrollPaint() {
    var progress = document.getElementById("scroll-progress");
    var parallaxItems = document.querySelectorAll("[data-parallax]");
    var maxScroll = 0;
    var lastY = -1;
    var navScrolled = false;

    function measure() {
      maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    }

    function paint() {
      var y = window.scrollY || window.pageYOffset || 0;
      if (y === lastY) return;
      lastY = y;

      if (progress && maxScroll > 0) {
        var ratio = Math.min(1, Math.max(0, y / maxScroll));
        progress.style.transform = "scaleX(" + ratio.toFixed(4) + ")";
      }

      if (nav) {
        var shouldBeScrolled = y > 24;
        if (shouldBeScrolled !== navScrolled) {
          navScrolled = shouldBeScrolled;
          nav.classList.toggle("is-scrolled", shouldBeScrolled);
        }
      }

      if (chapterState.update) chapterState.update();

      if (!reduced && parallaxItems.length) {
        var vh = window.innerHeight;
        for (var i = 0; i < parallaxItems.length; i++) {
          var el = parallaxItems[i];
          var depth = parseFloat(el.dataset.parallax || "0.08");
          var offset = (y * depth) * -1;
          if (Math.abs(offset) > vh) offset = offset < 0 ? -vh : vh;
          el.style.setProperty("--py", offset.toFixed(1) + "px");
        }
      }
    }

    function schedule() {
      requestFrame(paint);
    }

    measure();
    paint();

    on(window, "scroll", schedule);
    on(window, "resize", function () {
      lastY = -1;
      measure();
      schedule();
    });
    on(window, "orientationchange", function () {
      lastY = -1;
      measure();
      schedule();
    });

    // Fonts and images change layout height.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { measure(); lastY = -1; schedule(); });
    }
    window.addEventListener("load", function () { measure(); lastY = -1; schedule(); });
  })();

  /* ---------------------------------------------------------
     Keyboard shortcuts: 0–7 jump to chapters
     --------------------------------------------------------- */
  document.addEventListener("keydown", function (event) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    var target = event.target;
    if (target && target.closest && target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.key < "0" || event.key > "7") return;
    var idx = Number(event.key);
    var el = document.getElementById(chapterIds[idx]);
    if (!el) return;
    event.preventDefault();
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  });

  /* ---------------------------------------------------------
     Drops ledger
     Add an object here when a build goes public:
     { name, kind: "application" | "game", meta, href }
     --------------------------------------------------------- */
  var drops = [];

  (function ledger() {
    var list = document.getElementById("drop-list");
    var empty = document.getElementById("empty-ledger");
    var note = document.getElementById("drop-filter-note");
    var lanes = document.querySelectorAll(".lane");
    if (!list || !empty) return;

    var activeLane = "all";

    function render() {
      var visible = drops.filter(function (item) {
        return activeLane === "all" || item.kind === activeLane;
      });

      list.textContent = "";

      if (!visible.length) {
        list.hidden = true;
        empty.hidden = false;
        if (note) {
          note.hidden = activeLane === "all";
          note.textContent = "No drops in this lane yet.";
        }
        return;
      }

      list.hidden = false;
      empty.hidden = true;

      var frag = document.createDocumentFragment();
      visible.forEach(function (item) {
        var li = document.createElement("li");
        li.className = "drop";

        var kind = document.createElement("span");
        kind.className = "drop-kind";
        kind.textContent = item.kind === "game" ? "Game" : "Application";

        var name = document.createElement(item.href ? "a" : "span");
        name.className = "drop-name";
        name.textContent = item.name;
        if (item.href) {
          name.href = item.href;
          name.target = "_blank";
          name.rel = "noreferrer";
        }

        li.appendChild(kind);
        li.appendChild(name);

        if (item.meta) {
          var meta = document.createElement("span");
          meta.className = "drop-meta";
          meta.textContent = item.meta;
          li.appendChild(meta);
        }

        frag.appendChild(li);
      });

      list.appendChild(frag);
    }

    for (var i = 0; i < lanes.length; i++) {
      lanes[i].addEventListener("click", function () {
        activeLane = this.dataset.lane || "all";
        for (var n = 0; n < lanes.length; n++) {
          lanes[n].setAttribute("aria-pressed", lanes[n] === this ? "true" : "false");
        }
        render();
      });
    }

    render();
  })();

  /* ---------------------------------------------------------
     Ticker — duplicate the strip so the loop is seamless
     --------------------------------------------------------- */
  (function ticker() {
    var track = document.querySelector("[data-ticker]");
    if (!track) return;
    var first = track.firstElementChild;
    if (!first) return;
    var clone = first.cloneNode(true);
    clone.setAttribute("aria-hidden", "true");
    track.appendChild(clone);
  })();

  /* ---------------------------------------------------------
     Smooth in-page anchors that respect the fixed header
     (CSS scroll-margin already handles it; this only adds
     an instant close of the mobile drawer plus reduced-motion.)
     --------------------------------------------------------- */
  document.addEventListener("click", function (event) {
    var link = event.target.closest ? event.target.closest('a[href^="#"]') : null;
    if (!link) return;
    var id = link.getAttribute("href");
    if (!id || id === "#") return;
    var target = document.querySelector(id);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    try {
      if (history.replaceState) history.replaceState(null, "", id);
    } catch (error) { /* file:// or sandboxed contexts */ }
  });

  /* ---------------------------------------------------------
     Email helpers: copy an address, pre-fill a message
     Works without JS too — every control is a plain link.
     --------------------------------------------------------- */
  (function emailTools() {
    var form = document.getElementById("message-form");
    var status = document.getElementById("message-status");

    function say(text) {
      if (status) status.textContent = text || "";
    }

    function copyText(text, done) {
      function fallback() {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        var ok = false;
        try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
        document.body.removeChild(ta);
        done(ok);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { done(true); }, fallback);
      } else {
        fallback();
      }
    }

    document.querySelectorAll("[data-copy-email]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var address = btn.getAttribute("data-copy-email") || "";
        var original = btn.textContent;
        copyText(address, function (ok) {
          btn.textContent = ok ? "Copied" : "Copy failed";
          say(ok ? address + " copied to clipboard." : "Copy didn’t work here — the address is shown above.");
          window.setTimeout(function () { btn.textContent = original; }, 1800);
        });
      });
    });

    if (!form) return;

    function field(name) { return form.querySelector('[name="' + name + '"]'); }
    function chosenAddress() {
      var picked = form.querySelector('input[name="message-to"]:checked');
      return picked ? picked.value : "apurba160310@gmail.com";
    }
    function buildMessage() {
      var to = chosenAddress();
      var name = (field("message-name") || {}).value || "";
      var subject = ((field("message-subject") || {}).value || "").trim();
      var body = ((field("message-body") || {}).value || "").trim();
      if (!subject) subject = "[ENDCORE] Website message";
      if (name) body = (body ? body + "\n\n" : "") + "— " + name.trim();
      return { to: to, subject: subject, body: body };
    }
    function mailtoLink(msg) {
      var q = "subject=" + encodeURIComponent(msg.subject);
      if (msg.body) q += "&body=" + encodeURIComponent(msg.body);
      return "mailto:" + msg.to + "?" + q;
    }
    function webLink(msg) {
      if (msg.to.indexOf("@gmail.com") !== -1) {
        var q = "view=cm&fs=1&to=" + encodeURIComponent(msg.to) + "&su=" + encodeURIComponent(msg.subject);
        if (msg.body) q += "&body=" + encodeURIComponent(msg.body);
        return "https://mail.google.com/mail/?" + q;
      }
      var q2 = "to=" + encodeURIComponent(msg.to) + "&subject=" + encodeURIComponent(msg.subject);
      if (msg.body) q2 += "&body=" + encodeURIComponent(msg.body);
      return "https://outlook.live.com/mail/0/deeplink/compose?" + q2;
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var msg = buildMessage();
      window.location.href = mailtoLink(msg);
      say("Opening your email app with the message addressed to " + msg.to + "…");
    });

    var webBtn = form.querySelector('[data-message-send="web"]');
    if (webBtn) {
      webBtn.addEventListener("click", function () {
        var msg = buildMessage();
        window.open(webLink(msg), "_blank", "noopener");
        say("Opening " + (msg.to.indexOf("@gmail.com") !== -1 ? "Gmail" : "Outlook") + " in a new tab…");
      });
    }

    var copyBtn = document.getElementById("message-copy");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var msg = buildMessage();
        var text = "To: " + msg.to + "\nSubject: " + msg.subject + (msg.body ? "\n\n" + msg.body : "");
        copyText(text, function (ok) {
          say(ok ? "Message copied — paste it into any email app." : "Copy didn’t work here — use the send buttons instead.");
        });
      });
    }
  })();

  /* Honour a live change to the reduced-motion setting */
  if (reduceQuery.addEventListener) {
    reduceQuery.addEventListener("change", function (event) {
      reduced = event.matches;
      if (reduced) {
        var items = document.querySelectorAll("[data-parallax]");
        for (var i = 0; i < items.length; i++) items[i].style.removeProperty("--py");
      }
    });
  }
})();
