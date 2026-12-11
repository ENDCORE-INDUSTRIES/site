/* =========================================================
   EC // DISCORD RELAY CHROME
   Themes the official Discord widgets with live telemetry,
   a crew ticker, and uplink states. The iframes remain the
   actual Discord widgets and are never blocked or replaced.
   ========================================================= */
(function initDiscordRelays() {
  "use strict";

  var cards = Array.prototype.slice.call(document.querySelectorAll("[data-relay]"));
  if (!cards.length) return;

  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var POLL_MS = 45000;
  var RETRY_MS = 12000;
  var MAX_RETRY_MS = 120000;
  var FETCH_TIMEOUT = 8000;
  var STATUS_ORDER = { online: 0, idle: 1, dnd: 2, offline: 3 };

  function padCount(value) {
    return value < 10 ? "0" + value : String(value);
  }

  function formatClock(date) {
    try {
      return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    } catch (error) {
      return String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
    }
  }

  function setMetric(el, value) {
    if (!el) return;
    var text = typeof value === "number" && isFinite(value) ? padCount(Math.max(0, Math.round(value))) : "--";
    if (el.textContent === text) return;
    el.textContent = text;
    if (!reducedMotion) {
      el.classList.remove("is-fresh");
      void el.offsetWidth;
      el.classList.add("is-fresh");
      window.setTimeout(function () { el.classList.remove("is-fresh"); }, 780);
    }
  }

  function announce(relay, message) {
    if (!relay.el.liveStatus || !message || relay.lastAnnounce === message) return;
    relay.lastAnnounce = message;
    relay.el.liveStatus.textContent = message;
  }

  function setState(relay, state, label, message) {
    var el = relay.el;
    if (el.state) {
      el.state.dataset.state = state;
      el.state.title = label + " — Discord relay telemetry";
    }
    if (el.stateLabel) el.stateLabel.textContent = label;
    if (el.signal) el.signal.classList.toggle("is-quiet", state !== "live");
    if (message) announce(relay, message);
  }

  function makeRosterGroup(members) {
    var group = document.createElement("span");
    group.className = "relay-roster-group";
    group.setAttribute("aria-hidden", "true");

    if (!members.length) {
      var empty = document.createElement("span");
      empty.className = "relay-roster-item";
      empty.textContent = "No crew in relay";
      group.appendChild(empty);
      return group;
    }

    members.forEach(function (member) {
      var item = document.createElement("span");
      item.className = "relay-roster-item";
      if (member.status === "idle" || member.status === "dnd") item.dataset.status = member.status;
      item.textContent = member.name;
      group.appendChild(item);
    });

    return group;
  }

  function renderRoster(relay, members, online) {
    var el = relay.el;
    if (!el.rosterTrack || !el.rosterWindow) return;

    var ordered = members
      .filter(function (member) { return member && typeof member.username === "string" && member.username.trim(); })
      .sort(function (a, b) {
        var aRank = STATUS_ORDER[a.status] === undefined ? 9 : STATUS_ORDER[a.status];
        var bRank = STATUS_ORDER[b.status] === undefined ? 9 : STATUS_ORDER[b.status];
        if (aRank !== bRank) return aRank - bRank;
        return a.username.localeCompare(b.username);
      })
      .slice(0, 18)
      .map(function (member) {
        return { name: member.username.trim(), status: member.status || "online" };
      });

    var summary = online + " online";
    var names = ordered.slice(0, 8).map(function (member) { return member.name; });
    var label = names.length
      ? "Live member roster. " + summary + ": " + names.join(", ") + (ordered.length > names.length ? ", and more" : "") + "."
      : "Live member roster. " + summary + ".";

    if (el.roster) el.roster.setAttribute("aria-label", label);
    el.rosterTrack.classList.add("is-static");
    el.rosterTrack.textContent = "";
    el.rosterTrack.appendChild(makeRosterGroup(ordered));

    if (relay.rosterFrame) window.cancelAnimationFrame(relay.rosterFrame);
    relay.rosterFrame = window.requestAnimationFrame(function () {
      var group = el.rosterTrack.firstElementChild;
      if (!group) return;
      var shouldScroll = !reducedMotion && group.scrollWidth > el.rosterWindow.clientWidth + 8;
      el.rosterTrack.classList.toggle("is-static", !shouldScroll);
      if (shouldScroll) {
        var clone = group.cloneNode(true);
        clone.setAttribute("aria-hidden", "true");
        el.rosterTrack.appendChild(clone);
      }
      relay.rosterFrame = 0;
    });
  }

  function renderRelay(relay, data) {
    var el = relay.el;
    var online = Math.max(0, Number(data.presence_count) || 0);
    var members = Array.isArray(data.members) ? data.members : [];
    // Discord's widget payload has no voice-channel field, so the second
    // metric reports the public channel count instead of a value that
    // could never leave zero.
    var channels = Array.isArray(data.channels) ? data.channels.length : 0;
    var now = new Date();

    setMetric(el.online, online);
    setMetric(el.channels, channels);
    setState(relay, "live", "Live");

    if (el.clock) {
      el.clock.textContent = "Sync " + formatClock(now);
      el.clock.title = "Last synced " + now.toLocaleString();
    }

    renderRoster(relay, members, online);

    announce(
      relay,
      (relay.code || "Discord") + " relay is live. " + online + " online" +
      (channels ? ", " + channels + " public channels." : ".")
    );
  }

  function renderRetry(relay) {
    var el = relay.el;
    setState(relay, "retry", "Retry");
    if (el.clock) {
      el.clock.textContent = relay.lastSuccess ? "Sync " + formatClock(new Date(relay.lastSuccess)) : "No link";
      el.clock.title = "Live telemetry is temporarily unavailable. The server widget can still be used.";
    }
    announce(
      relay,
      (relay.code || "Discord") + " live telemetry is temporarily unavailable. The server widget can still be used."
    );
  }

  function fetchRelay(relay) {
    if (relay.inFlight || !relay.guild) return;
    if (typeof fetch !== "function") {
      renderRetry(relay);
      return;
    }

    relay.inFlight = true;
    relay.lastAttempt = Date.now();
    var controller = new AbortController();
    var timeout = window.setTimeout(function () { controller.abort(); }, FETCH_TIMEOUT);

    fetch("https://discord.com/api/guilds/" + encodeURIComponent(relay.guild) + "/widget.json", {
      method: "GET",
      mode: "cors",
      cache: "no-store",
      credentials: "omit",
      headers: { Accept: "application/json" },
      signal: controller.signal
    })
      .then(function (response) {
        if (!response.ok) throw new Error("Discord widget responded with " + response.status);
        return response.json();
      })
      .then(function (data) {
        if (!data || !Array.isArray(data.members) || typeof data.presence_count !== "number") {
          throw new Error("Discord widget payload was incomplete");
        }
        relay.failures = 0;
        relay.lastSuccess = Date.now();
        renderRelay(relay, data);
      })
      .catch(function () {
        relay.failures = Math.min(relay.failures + 1, 6);
        renderRetry(relay);
      })
      .finally(function () {
        window.clearTimeout(timeout);
        relay.inFlight = false;
      });
  }

  var relays = cards.map(function (card, index) {
    var guild = (card.dataset.guild || "").trim();
    var relay = {
      card: card,
      guild: guild,
      code: (card.dataset.relayCode || "Discord").trim(),
      el: {
        viewport: card.querySelector('[data-role="viewport"]'),
        boot: card.querySelector('[data-role="boot"]'),
        frame: card.querySelector('[data-role="frame"]'),
        state: card.querySelector(".relay-state"),
        stateLabel: card.querySelector('[data-role="state-label"]'),
        online: card.querySelector('[data-role="online"]'),
        channels: card.querySelector('[data-role="channels"]'),
        signal: card.querySelector('[data-role="signal"]'),
        clock: card.querySelector('[data-role="synced"]'),
        roster: card.querySelector('[data-role="roster"]'),
        rosterTrack: card.querySelector('[data-role="roster-track"]'),
        rosterWindow: card.querySelector(".relay-roster-window"),
        invite: card.querySelector('[data-role="invite"]'),
        liveStatus: card.querySelector('[data-role="live-status"]')
      },
      inFlight: false,
      queued: false,
      failures: 0,
      lastAttempt: 0,
      lastSuccess: 0,
      lastAnnounce: "",
      bootDone: false,
      rosterFrame: 0
    };

    if (!guild) return null;

    card.classList.add("is-wired");
    wireBoot(relay);
    wireGlow(relay);

    window.setTimeout(function () {
      if (relay.el.online) relay.el.online.title = "Online members reported by Discord";
      if (relay.el.channels) relay.el.channels.title = "Public channels reported by Discord";
    }, 0 + index);

    return relay;
  }).filter(Boolean);

  function wireBoot(relay) {
    var frame = relay.el.frame;
    var boot = relay.el.boot;
    var fallback = 0;
    var fallbackStarted = false;

    function reveal() {
      if (relay.bootDone) return;
      relay.bootDone = true;
      window.clearTimeout(fallback);
      if (boot) boot.classList.add("is-done");
    }

    function startFallback() {
      if (relay.bootDone || fallbackStarted) return;
      fallbackStarted = true;
      fallback = window.setTimeout(reveal, 9000);
    }

    if (!frame) {
      reveal();
      return;
    }

    frame.addEventListener("load", reveal, { once: true });

    // If the browser already finished the iframe before this script
    // ran, reveal immediately. A cross-origin location read throws.
    try {
      if (!frame.contentWindow || frame.contentWindow.location.href !== "about:blank") reveal();
    } catch (error) {
      reveal();
    }

    // The iframe is lazy-loaded, so don't time the loader out while
    // the card is still far below the fold. Start the fallback only
    // once the viewport is actually near the reader.
    if (relay.el.viewport && "IntersectionObserver" in window) {
      var bootObserver = new IntersectionObserver(function (entries) {
        if (entries[0] && entries[0].isIntersecting) {
          startFallback();
          bootObserver.disconnect();
        }
      }, { rootMargin: "320px 0px", threshold: 0 });
      bootObserver.observe(relay.el.viewport);
    } else {
      startFallback();
    }
  }

  function wireGlow(relay) {
    if (!canHover || reducedMotion) return;
    var frameRequest = 0;
    var card = relay.card;

    card.addEventListener("pointermove", function (event) {
      if (frameRequest) return;
      frameRequest = window.requestAnimationFrame(function () {
        var rect = card.getBoundingClientRect();
        if (rect.width && rect.height) {
          card.style.setProperty("--relay-x", (((event.clientX - rect.left) / rect.width) * 100).toFixed(1) + "%");
          card.style.setProperty("--relay-y", (((event.clientY - rect.top) / rect.height) * 100).toFixed(1) + "%");
        }
        frameRequest = 0;
      });
    }, { passive: true });
  }

  // Only poll while the community section is near the viewport and
  // the tab is visible. This keeps the live chrome current without
  // generating background traffic.
  var community = document.getElementById("community");
  var communityVisible = false;

  function retryDelay(relay) {
    return relay.failures
      ? Math.min(MAX_RETRY_MS, RETRY_MS * Math.pow(1.6, relay.failures - 1))
      : POLL_MS;
  }

  function refreshDue() {
    if (!communityVisible || document.hidden) return;
    var now = Date.now();
    relays.forEach(function (relay, index) {
      if (relay.inFlight || relay.queued) return;
      var interval = retryDelay(relay);
      if (relay.lastAttempt && now - relay.lastAttempt < interval) return;

      // Stagger the two relays so their requests never fire in the
      // same tick (Discord throttles bursts on the widget endpoint).
      relay.queued = true;
      window.setTimeout(function () {
        relay.queued = false;
        if (!communityVisible || document.hidden || relay.inFlight) return;
        if (relay.lastAttempt && Date.now() - relay.lastAttempt < retryDelay(relay)) return;
        fetchRelay(relay);
      }, index * 700);
    });
  }

  if (community && "IntersectionObserver" in window) {
    var communityObserver = new IntersectionObserver(function (entries) {
      var entry = entries[0];
      if (!entry) return;
      var wasVisible = communityVisible;
      communityVisible = entry.isIntersecting;
      if (communityVisible && !wasVisible) refreshDue();
    }, { rootMargin: "240px 0px", threshold: 0 });

    communityObserver.observe(community);
  } else {
    communityVisible = true;
    refreshDue();
  }

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) refreshDue();
  });

  window.setInterval(refreshDue, 15000);
})();
