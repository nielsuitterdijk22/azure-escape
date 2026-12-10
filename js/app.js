/* Azure Escape — game engine */

(function () {
  "use strict";

  var SAVE_KEY = "azure-escape-v1";
  var HINT_PENALTY = 60; // seconds added to your clock per hint
  var app = document.getElementById("app");

  /* ---------------- save state ---------------- */

  function loadSave() {
    try {
      return JSON.parse(localStorage.getItem(SAVE_KEY) || "{}") || {};
    } catch (e) {
      return {};
    }
  }
  function persist(save) {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    } catch (e) { /* private mode etc. */ }
  }
  var save = loadSave();

  /* ---------------- providers (Azure / AWS) ---------------- */

  var AZ_LOGO =
    '<svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">' +
    '<rect width="8" height="8" fill="#f25022"/><rect x="10" width="8" height="8" fill="#7fba00"/>' +
    '<rect y="10" width="8" height="8" fill="#00a4ef"/><rect x="10" y="10" width="8" height="8" fill="#ffb900"/></svg>';
  var AWS_LOGO =
    '<svg width="34" height="18" viewBox="0 0 34 18" aria-hidden="true">' +
    '<text x="0" y="9" font-family="Arial, Helvetica, sans-serif" font-size="9.5" font-weight="700" fill="#fff">aws</text>' +
    '<path d="M2.5 11.4 C 9 15.6, 24 15.8, 30.5 11" stroke="#ff9900" stroke-width="1.5" fill="none"/>' +
    '<path d="M30.6 12.8 l 1.8 -2.2 -2.9 .3 z" fill="#ff9900"/></svg>';

  var PROVIDERS = {
    azure: {
      id: "azure",
      heroEyebrow: "The escape room game for Azure engineers",
      heroTitle: 'Azure <span class="az">Escape</span>',
      heroSub: "Night shift at Contoso Cloud. Six real Azure incidents, three locks each: find the cause, fix it, prove it.",
      consoleLogo: AZ_LOGO + "Microsoft Azure",
      search: "Search resources, services, and docs (G+/)",
      account: "Contoso — Production",
      homeTitle: "Home",
      homeSub: "Contoso — Production · West Europe · welcome back, on-call",
      servicesLabel: "Azure services",
      recentLabel: "Recent resources",
      createLabel: "Create resource",
      createSub: "Marketplace",
      shellLabel: "Cloud Shell",
      footer: "Azure Escape · a browser escape room in the spirit of Admin Escape · incidents are fictional, the failure modes are not.",
      cats: [
        ["Virtual machines", "&#128421;&#65039;", ["Virtual machine", "VM scale set"]],
        ["Networking", "&#127760;", ["Front Door profile", "Application Gateway", "Azure Firewall", "Public IP", "Route table", "DNS zone", "Private DNS zone", "Virtual network", "Private endpoint", "Traffic analytics"]],
        ["Databases", "&#128451;&#65039;", ["SQL server", "SQL database"]],
        ["Kubernetes", "&#9784;", ["AKS cluster"]],
        ["App Services", "&#128200;", ["App Service plan", "Web app"]],
        ["Key Vaults", "&#128273;", ["Key Vault"]],
        ["Container registries", "&#128051;", ["Container registry"]]
      ]
    },
    aws: {
      id: "aws",
      heroEyebrow: "The escape room game for AWS engineers",
      heroTitle: 'AWS <span class="az">Escape</span>',
      heroSub: "Night shift at Contoso Cloud — the AWS side. Six real AWS incidents, three locks each: find the cause, fix it, prove it.",
      consoleLogo: AWS_LOGO + "AWS Management Console",
      search: "Search — services, features, docs (Q)",
      account: "Contoso-Prod (412345678901)",
      homeTitle: "Console home",
      homeSub: "us-east-1 · Contoso-Prod · welcome back, on-call",
      servicesLabel: "AWS services",
      recentLabel: "Recently visited",
      createLabel: "Create resource",
      createSub: "Services catalog",
      shellLabel: "CloudShell",
      footer: "AWS Escape · a browser escape room in the spirit of Admin Escape · incidents are fictional, the failure modes are not.",
      cats: [
        ["EC2", "&#128421;&#65039;", ["EC2 instance", "Auto Scaling group", "Launch template", "Elastic IP"]],
        ["Networking & content delivery", "&#127760;", ["CloudFront distribution", "ALB", "Network Firewall", "Route table", "Route 53 hosted zone", "VPC", "VPC endpoint", "NAT gateway"]],
        ["Databases", "&#128451;&#65039;", ["RDS instance", "ElastiCache cluster"]],
        ["Containers", "&#9784;", ["EKS cluster", "ECR repository"]],
        ["Certificates", "&#128273;", ["ACM certificate"]],
        ["Security & identity", "&#128737;&#65039;", ["IAM role"]],
        ["Management & governance", "&#128202;", ["Service quota"]]
      ]
    }
  };

  function currentProvider() { return save.provider === "aws" ? "aws" : "azure"; }
  function P() { return PROVIDERS[currentProvider()]; }
  function activeRooms() { return currentProvider() === "aws" ? GAME.awsRooms : GAME.rooms; }
  function otherProviderLabel() { return currentProvider() === "aws" ? "Azure" : "AWS"; }
  function applyTheme() {
    document.body.classList.toggle("theme-aws", currentProvider() === "aws");
  }

  function roomSave(id) {
    if (!save[id]) save[id] = { stars: 0, par: false, bestTime: null, completed: false };
    return save[id];
  }

  function playerName() { return (save.playerName || "").trim(); }

  function scoresFor(id) {
    if (!save.scores) save.scores = {};
    if (!Array.isArray(save.scores[id])) save.scores[id] = [];
    return save.scores[id];
  }
  function addScore(id, entry) {
    var list = scoresFor(id);
    list.push(entry);
    list.sort(function (a, b) { return a.time - b.time; });
    save.scores[id] = list.slice(0, 10);
    persist(save);
  }
  function boardRowsHtml(list) {
    if (!list.length) return '<li class="board-empty">No times yet — be the first name on the board.</li>';
    return list.map(function (e, i) {
      return (
        '<li class="' + (i === 0 ? "board-top" : "") + '">' +
        '<span class="board-rank">' + (i + 1) + "</span>" +
        '<span class="board-name">' + esc(e.name || "anon") + "</span>" +
        '<span class="board-time">' + fmtTime(e.time) + "</span>" +
        '<span class="board-stars">' + starsHtml(e.stars) + "</span>" +
        '<span class="board-meta">' + e.damage + " dmg &middot; " + e.hints + " hints</span>" +
        "</li>"
      );
    }).join("");
  }
  function renderBoard(container) {
    if (!container) return;
    container.innerHTML = boardRowsHtml(scoresFor(R.room.id));
  }
  function openBoard() {
    var el = document.createElement("div");
    el.className = "debrief";
    el.innerHTML =
      '<div class="debrief-card board-card">' +
      "<h2>Scoreboard</h2>" +
      '<p class="db-sub">Top 10 per room — fastest clock wins, hints included. Stored in this browser only.</p>' +
      activeRooms().map(function (r) {
        return (
          '<div class="board-room"><h4>Room ' + r.num + " &middot; " + esc(r.name) + "</h4>" +
          '<ol class="board-list">' + boardRowsHtml(scoresFor(r.id)) + "</ol></div>"
        );
      }).join("") +
      '<div class="db-actions"><button class="btn" id="board-close">Close</button></div>' +
      "</div>";
    document.body.appendChild(el);
    el.querySelector("#board-close").addEventListener("click", function () { el.remove(); });
  }

  /* ---------------- opening screen ---------------- */

  function renderOpening() {
    applyTheme();
    var sel = currentProvider();
    var cards = PROVIDERS.azure && PROVIDERS.aws ? [PROVIDERS.azure, PROVIDERS.aws] : [];
    var toggle = cards.map(function (p) {
      return (
        '<button class="prov-opt' + (p.id === sel ? " sel" : "") + '" data-prov="' + p.id + '">' +
        '<span class="po-brand">' + p.consoleLogo + "</span>" +
        "<b>" + p.heroTitle + "</b>" +
        "<small>" + (p.id === "azure" ? "6 rooms · West Europe · the original floor" : "6 rooms · us-east-1 · the new floor") + "</small>" +
        "<span>" + esc(p.id === "azure"
          ? "Front Door 500s, private endpoint DNS, firewall hairpins — six real Azure incidents."
          : "CloudFront 502s, endpoint DNS drift, asymmetric routes — six real AWS incidents.") + "</span>" +
        "</button>"
      );
    }).join("");
    app.innerHTML =
      '<div class="opening">' +
      '<div class="opening-card">' +
      '<div class="hero-eyebrow">A browser escape room for cloud engineers</div>' +
      '<h1 class="hero-title">Cloud <span class="az">Escape</span></h1>' +
      '<p class="op-sub">Night shift at Contoso Cloud. Pick your console — six failure modes per cloud, three locks each: find the cause, fix it, prove it.</p>' +
      '<div class="op-label">Night shift roster</div>' +
      '<div class="name-row"><input id="op-name" maxlength="18" placeholder="Your name for the scoreboard" autocomplete="off"></div>' +
      '<div class="op-label">Tonight&rsquo;s console</div>' +
      '<div class="prov-toggle">' + toggle + "</div>" +
      '<div class="op-actions">' +
      '<button class="btn" id="op-start">Start the shift</button>' +
      '<button class="btn ghost small" id="op-skip">Skip — stay anonymous</button>' +
      "</div>" +
      '<p class="op-note">Name and progress live in this browser only (localStorage) — no sign-in, no tracking. You can switch consoles from the home screen at any time; progress on each cloud is kept separately.</p>' +
      "</div></div>";

    var input = app.querySelector("#op-name");
    if (playerName()) input.value = playerName();
    Array.prototype.forEach.call(app.querySelectorAll("[data-prov]"), function (btn) {
      btn.addEventListener("click", function () {
        sel = btn.getAttribute("data-prov");
        Array.prototype.forEach.call(app.querySelectorAll(".prov-opt"), function (b) {
          b.classList.toggle("sel", b.getAttribute("data-prov") === sel);
        });
      });
    });
    var start = function () {
      var name = (input.value || "").trim().slice(0, 18) || "";
      save.provider = sel;
      save.nameAsked = true;
      if (name) save.playerName = name;
      persist(save);
      if (name) toast("On shift: " + name);
      renderHome();
    };
    app.querySelector("#op-start").addEventListener("click", start);
    app.querySelector("#op-skip").addEventListener("click", start);
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") start();
    });
    setTimeout(function () { input.focus(); }, 30);
  }

  function roomUnlocked(room) {
    if (room.num === 1) return true;
    // Escape room 1 and every room opens (like the reference game's towers).
    var first = activeRooms()[0];
    return !!save[first.id] && save[first.id].completed;
  }

  function totalStars() {
    var t = 0;
    activeRooms().forEach(function (r) { if (save[r.id]) t += save[r.id].stars; });
    return t;
  }

  /* ---------------- helpers ---------------- */

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function fmtTime(sec) {
    var m = Math.floor(Math.abs(sec) / 60), s = Math.abs(sec) % 60;
    return (sec < 0 ? "+" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }
  function starsHtml(n) {
    var out = "";
    for (var i = 0; i < 3; i++) out += '<span class="' + (i < n ? "star-on" : "star-off") + '">&#9733;</span>';
    return '<span class="stars">' + out + "</span>";
  }
  function toast(msg) {
    var t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 2200);
  }

  /* ---------------- home screen ---------------- */

  function renderHome() {
    stopTimer();
    applyTheme();
    var rooms = activeRooms();
    var done = rooms.filter(function (r) { return save[r.id] && save[r.id].completed; }).length;
    var allDone = rooms.length > 0 && done === rooms.length;
    var cards = rooms.map(function (r) {
      var rs = save[r.id] || {};
      var unlocked = roomUnlocked(r);
      var status = rs.completed
        ? starsHtml(rs.stars) + ' <span class="chip">best ' + fmtTime(rs.bestTime) + "</span>"
        : (unlocked ? '<span class="chip">not escaped</span>' : '<span class="chip">escape Room 1 to unlock</span>');
      return (
        '<button class="room-card" data-room="' + r.id + '"' + (unlocked ? "" : " disabled") + ">" +
        '<div class="rc-top"><span class="rc-num">ROOM ' + r.num + " &middot; " + esc(r.difficulty) + "</span>" +
        (rs.completed ? '<span class="chip good">escaped</span>' : "") + "</div>" +
        '<div class="rc-name">' + esc(r.name) + "</div>" +
        '<div class="rc-topic">' + esc(r.topic) + "</div>" +
        '<div class="rc-foot"><span class="chip">par ' + fmtTime(r.par) + "</span>" + status + "</div>" +
        "</button>"
      );
    }).join("");

    app.innerHTML =
      '<div class="home-hero">' +
      '<div class="hero-eyebrow">' + esc(P().heroEyebrow) + "</div>" +
      '<h1 class="hero-title">' + P().heroTitle + "</h1>" +
      '<p class="hero-sub">' + esc(P().heroSub) + "</p>" +
      '<div class="hero-stats">' +
      '<div class="stat"><b>' + done + "/" + rooms.length + "</b><span>rooms escaped</span></div>" +
      '<div class="stat"><b>' + totalStars() + "/" + rooms.length * 3 + "</b><span>stars</span></div>" +
      '<div class="stat"><b>&pound;0</b><span>free · no sign-in · no tracking</span></div>' +
      "</div>" +
      '<div class="hero-board">' +
      (playerName() ? '<span class="chip">on shift: ' + esc(playerName()) + "</span>" : "") +
      '<button class="btn ghost small" id="switch-prov">&#8646; Switch to ' + esc(otherProviderLabel()) + "</button>" +
      '<button class="btn ghost small" id="open-board">&#127942; Scoreboard</button></div>' +
      (allDone
        ? '<div class="finish-banner"><h2>You survived the night shift.</h2>' +
          "<p>All six rooms escaped with " + totalStars() + " of " + rooms.length * 3 + " stars. The morning standup will be merciful.</p>" +
          '<button class="btn ghost small" id="reset-progress">Reset progress</button></div>'
        : "") +
      "</div>" +
      '<div class="howto">' +
      "<h3>How to play</h3><ol>" +
      "<li><b>Investigate.</b> Open the mock portal: pick resources on the left, browse their tabs — Overview, health, rules, logs (some with KQL preloaded). Clues and dead ends both live in there. Pick out the root cause; wrong answers cost <b>damage</b>.</li>" +
      "<li><b>Change.</b> Fix it. At each stage choose the right move — careless changes cost damage too.</li>" +
      "<li><b>Test.</b> Prove it works with the right verification, then the right expected result.</li>" +
      "<li><b>Hints everywhere.</b> Every lock, every stage, and the portal have a hint — each one adds <b>1:00</b> to your clock, and asks you to confirm before it charges.</li>" +
      "<li><b>Stars.</b> Escape = 1 star. Zero damage = 2. Beat the par time = 3. Hints don't cost stars — they cost time, and time is your score. Keys <b>1&ndash;9</b> pick options, <b>H</b> takes a hint.</li>" +
      "</ol></div>" +
      '<div class="rooms-grid">' + cards + "</div>" +
      '<footer class="site-foot">' + esc(P().footer) + "</footer>";

    Array.prototype.forEach.call(app.querySelectorAll(".room-card"), function (btn) {
      btn.addEventListener("click", function () {
        var room = rooms.filter(function (r) { return r.id === btn.getAttribute("data-room"); })[0];
        enterRoom(room);
      });
    });
    var boardBtn = app.querySelector("#open-board");
    if (boardBtn) boardBtn.addEventListener("click", openBoard);
    var switchBtn = app.querySelector("#switch-prov");
    if (switchBtn) switchBtn.addEventListener("click", function () {
      save.provider = currentProvider() === "aws" ? "azure" : "aws";
      persist(save);
      toast("Switched to " + (currentProvider() === "aws" ? "AWS" : "Azure") + " — the other floor's progress is kept.");
      renderHome();
    });
    var reset = app.querySelector("#reset-progress");
    if (reset) reset.addEventListener("click", function () {
      if (confirm("Reset all progress (stars, rooms)? The scoreboard and your name stay.")) {
        var keepName = save.playerName, keepScores = save.scores, keepAsked = save.nameAsked, keepProv = save.provider;
        save = {};
        save.playerName = keepName; save.scores = keepScores; save.nameAsked = keepAsked; save.provider = keepProv;
        persist(save);
        renderHome();
      }
    });
  }

  /* ---------------- room runtime ---------------- */

  var R = null;   // current room runtime
  var timerId = null;

  function enterRoom(room) {
    R = {
      room: room,
      startTs: Date.now(),
      overtime: false,
      damage: 0,
      openCount: 0,
      nav: { res: -1, tab: 0 },
      confirmHint: null,
      bellOpen: false,
      penalty: 0,
      hintCount: 0,
      runHint: false,
      locks: room.locks.map(function () {
        return { open: false, stage: 0, hintIdx: 0, stageHints: {}, wrongPicked: [], lastFeedback: null, lastGood: false };
      })
    };
    renderRoom();
    startTimer();
  }

  function activeLockIndex() {
    for (var i = 0; i < R.locks.length; i++) if (!R.locks[i].open) return i;
    return R.locks.length;
  }

  /* ---------------- timer ---------------- */

  function startTimer() {
    stopTimer();
    timerId = setInterval(tickTimer, 1000);
    tickTimer();
  }
  function stopTimer() {
    if (timerId) { clearInterval(timerId); timerId = null; }
  }
  function effectiveElapsed() {
    return Math.floor((Date.now() - R.startTs) / 1000) + R.penalty;
  }
  function tickTimer() {
    if (!R || R.finished) return;
    var el = app.querySelector(".timer");
    if (!el) return;
    var remaining = R.room.par - effectiveElapsed();
    el.textContent = fmtTime(remaining);
    if (remaining < 0 && !R.overtime) {
      R.overtime = true;
      el.classList.add("overtime");
      toast("Past par time — keep going, the par star is gone.");
    }
  }

  /* ---------------- room rendering ---------------- */

  function renderRoom() {
    var r = R.room;
    applyTheme();

    var lockProgress = r.locks.map(function (l, i) {
      var cls = R.locks[i].open ? "done" : (i === activeLockIndex() ? "cur" : "");
      var label = l.label.split("·").pop().trim();
      var mark = R.locks[i].open ? "&#10003; " : (i + 1) + ". ";
      return '<span class="lp ' + cls + '">' + mark + esc(label) + "</span>";
    }).join("");
    var situationHtml =
      '<div class="panel situation"><div class="panel-title">Situation · Room ' + r.num + " · " + esc(r.name) + '</div><div class="panel-body">' +
      "<p>" + esc(r.briefing[0]) + "</p>" +
      "<details><summary>Full briefing</summary>" +
      r.briefing.map(esc).map(function (p) { return "<p>" + p + "</p>"; }).join("") +
      "</details>" +
      '<div class="lock-progress">' + lockProgress + "</div>" +
      "</div></div>";

    var portal = r.portal;
    var navItems = [
      '<div class="pn-item' + (R.nav.res === -1 ? " sel" : "") + '" data-res="-1">' +
      '<span class="pn-icon">&#127968;</span><span class="pn-name">Home</span></div>',
      '<div class="pn-section">' + esc(P().recentLabel) + "</div>"
    ];
    portal.resources.forEach(function (res, i) {
      navItems.push(
        '<div class="pn-item' + (R.nav.res === i ? " sel" : "") + '" data-res="' + i + '">' +
        '<span class="pn-icon">' + res.icon + "</span>" +
        '<span class="pn-name">' + esc(res.name) +
        "<small>" + esc(res.group || res.kind) + "</small></span></div>"
      );
    });
    var pane = "";
    if (R.nav.res === -1) {
      // --- portal Home dashboard, built from the room's data ---
      var CATS = P().cats;
      var tiles = "";
      CATS.forEach(function (c) {
        var n = portal.resources.filter(function (res) { return c[2].indexOf(res.kind) >= 0; }).length;
        if (n > 0) {
          tiles += '<div class="sv-tile"><span class="st-icn">' + c[1] + "</span><b>" + c[0] +
                   "</b><span>" + n + (n === 1 ? " resource" : " resources") + "</span></div>";
        }
      });
      tiles += '<div class="sv-tile"><span class="st-icn">&#10133;</span><b>' + esc(P().createLabel) + "</b><span>" + esc(P().createSub) + "</span></div>";
      var times = ["just now", "12m ago", "37m ago", "1h ago", "2h ago", "yesterday"];
      var rows = portal.resources.map(function (res, i) {
        return (
          '<div class="hr-row" data-res="' + i + '">' +
          '<span class="pn-icon">' + res.icon + "</span>" +
          '<span><span class="hr-name">' + esc(res.name) + '</span><br><span class="hr-sub">' +
          esc(res.group || (currentProvider() === "aws" ? "account" : "subscription")) + " · " + esc(res.kind) + "</span></span>" +
          '<span class="hr-time">' + times[i % times.length] + "</span></div>"
        );
      }).join("");
      var shCard = portal.alert
        ? '<div class="sh-card" data-bell="1"><span class="sh-icn">&#9888;&#65039;</span><div>' +
          "<b>" + esc(portal.alert.title) + '</b><span>Active · ' + esc(portal.alert.time) + " · select for details</span></div></div>"
        : "";
      pane =
        '<div class="home-blade">' +
        '<div class="home-title">' + esc(P().homeTitle) + "</div>" +
        '<div class="home-sub">' + esc(P().homeSub) + "</div>" +
        '<div class="hs-section">' + esc(P().servicesLabel) + "</div>" +
        '<div class="sv-tiles">' + tiles + "</div>" +
        '<div class="hs-section">' + esc(P().recentLabel) + "</div>" +
        rows +
        '<div class="hs-section">Service health</div>' +
        shCard +
        "</div>";
    } else {
      var res = portal.resources[R.nav.res];
      var flat = [];
      res.menu.forEach(function (s) {
        s.items.forEach(function (itm) { flat.push({ section: s.section, item: itm }); });
      });
      var itemIdx = Math.min(R.nav.tab, flat.length - 1);
      var sel = flat[itemIdx];
      var menuHtml = "";
      var lastSection = null;
      flat.forEach(function (f, j) {
        if (f.section !== lastSection) {
          menuHtml += '<div class="bm-section">' + esc(f.section) + "</div>";
          lastSection = f.section;
        }
        menuHtml += '<button class="bm-item' + (j === itemIdx ? " sel" : "") + '" data-item="' + j + '">' + esc(f.item.name) + "</button>";
      });
      var crumb = P().account;
      if (res.group) crumb += " / " + res.group;
      pane =
        '<div class="res-crumb"><span>Home</span><span class="sep">&#8250;</span><span>' + esc(crumb) + "</span></div>" +
        '<div class="res-head">' +
        '<span class="res-icon">' + res.icon + "</span>" +
        '<div><div class="res-name">' + esc(res.name) + '</div><div class="res-kind">' + esc(res.kind) + "</div></div>" +
        '<span class="res-star" title="Add to favorites">&#9734;</span>' +
        "</div>" +
        '<div class="blade">' +
        '<div class="blade-menu">' + menuHtml + "</div>" +
        '<div class="blade-content">' +
        (sel.item.kql ? '<div class="portal-kql"><span class="kql-text">' + esc(sel.item.kql) + '</span><span class="kql-run">&#9654; Run</span></div>' : "") +
        '<div class="term">' + sel.item.body + "</div>" +
        "</div></div>";
    }
    var portalHintCtrl;
    if (R.runHint) {
      portalHintCtrl = '<button class="btn ghost small" disabled>Hint</button>';
    } else if (R.confirmHint === "runbook") {
      portalHintCtrl =
        '<span class="confirm-strip"><span class="confirm-note">Reveal hint for +' + fmtTime(HINT_PENALTY) + '?</span>' +
        '<button class="btn small" id="runbook-yes">Take the hint</button>' +
        '<button class="btn ghost small" id="runbook-cancel">Cancel</button></span>';
    } else {
      portalHintCtrl = '<button class="btn ghost small" id="portal-runbook">Hint</button>';
    }
    var alert = portal.alert || null;
    var evidenceHtml =
      '<div class="panel portal">' +
      '<div class="portal-head">' +
      '<span class="ph-logo">' + P().consoleLogo + "</span>" +
      '<span class="ph-sub">' + esc(P().account) + "</span>" +
      '<span class="ph-search">&#128269; ' + esc(P().search) + "</span>" +
      '<span class="ph-right">' +
      portalHintCtrl +
      '<span class="ph-icn" title="' + esc(P().shellLabel) + '">&#9000;</span>' +
      '<span class="ph-icn" title="Notifications" data-bell="1">&#128276;<span class="ph-dot"></span></span>' +
      '<span class="ph-icn" title="Settings">&#9881;&#65039;</span>' +
      '<span class="ph-avatar">OC</span>' +
      "</span></div>" +
      (R.bellOpen && alert
        ? '<div class="bell-pop"><div class="bp-head">Notifications</div>' +
          '<div class="bp-item"><span class="bp-icn">&#9888;&#65039;</span><div>' +
          "<b>" + esc(alert.title) + "</b>" +
          '<div class="bp-detail">' + esc(alert.detail) + "</div>" +
          '<div class="bp-time">' + esc(alert.time) + "</div>" +
          "</div></div></div>"
        : "") +
      (R.runHint ? '<div class="hint-box"><b>SHIFT RUNBOOK</b><br>' + esc(r.runHint) + "</div>" : "") +
      '<div class="portal-body"><div class="portal-nav">' + navItems.join("") + '</div><div class="portal-pane">' + pane + "</div></div></div>";

    var ai = activeLockIndex();
    var locksHtml = ai < r.locks.length
      ? lockHtml(r.locks[ai], ai)
      : '<div class="lock done"><div class="lock-head"><span class="lock-icon">&#128275;</span>' +
        '<div class="lock-title">All three locks open<small>the debrief is on screen</small></div></div></div>';

    app.innerHTML =
      '<div class="room-topbar">' +
      '<button class="btn ghost small" id="btn-home">&larr; Exit room</button>' +
      '<div class="rt-title">Room ' + r.num + " &middot; " + esc(r.name) +
      " <small>" + esc(r.topic) + " &middot; " + esc(r.difficulty) + " &middot; par " + fmtTime(r.par) + "</small></div>" +
      '<div class="rt-spacer"></div>' +
      '<span class="chip' + (R.damage > 0 ? " bad" : "") + '" id="damage-chip">damage ' + R.damage + "</span>" +
      '<span class="chip" id="hints-chip">hints +' + fmtTime(R.penalty) + "</span>" +
      '<span class="timer"></span>' +
      "</div>" +
      '<div class="room-layout">' +
      '<div class="portal-col">' + evidenceHtml + "</div>" +
      '<div class="locks-col">' + situationHtml + locksHtml + "</div>" +
      "</div>";

    app.querySelector("#btn-home").addEventListener("click", function () {
      if (confirm("Leave the room? Your locks in this room reset.")) renderHome();
    });

    Array.prototype.forEach.call(app.querySelectorAll("[data-res]"), function (item) {
      item.addEventListener("click", function () {
        R.nav.res = parseInt(item.getAttribute("data-res"), 10);
        R.nav.tab = 0;
        renderRoom();
      });
    });
    Array.prototype.forEach.call(app.querySelectorAll("[data-item]"), function (b) {
      b.addEventListener("click", function () {
        R.nav.tab = parseInt(b.getAttribute("data-item"), 10);
        renderRoom();
      });
    });
    var bellBtn = app.querySelector("[data-bell]");
    if (bellBtn) bellBtn.addEventListener("click", function () {
      R.bellOpen = !R.bellOpen;
      renderRoom();
    });
    var runbookBtn = app.querySelector("#portal-runbook");
    if (runbookBtn) runbookBtn.addEventListener("click", function () {
      R.confirmHint = "runbook";
      renderRoom();
    });
    var runbookYes = app.querySelector("#runbook-yes");
    if (runbookYes) runbookYes.addEventListener("click", takeRunbook);
    var runbookCancel = app.querySelector("#runbook-cancel");
    if (runbookCancel) runbookCancel.addEventListener("click", function () { R.confirmHint = null; renderRoom(); });

    bindLockEvents();
    tickTimer();
  }

  function lockStateClass(i) {
    var l = R.locks[i];
    if (l.open) return "done";
    if (i === activeLockIndex()) return "active";
    return "pending";
  }

  function lockHtml(lock, i) {
    var st = R.locks[i];
    var icon = st.open ? "&#128275;" : (lockStateClass(i) === "active" ? "&#128272;" : "&#128274;");
    var canHint = false;
    if (lockStateClass(i) !== "pending" && !st.open) {
      if (lock.kind === "choice") canHint = st.hintIdx < lock.hints.length;
      else canHint = lock.hints && st.stage < lock.hints.length && !st.stageHints[st.stage];
    }
    var hintBtn;
    if (R.confirmHint === i && canHint) {
      hintBtn =
        '<span class="confirm-strip"><span class="confirm-note">Reveal hint for +' + fmtTime(HINT_PENALTY) + '?</span>' +
        '<button class="btn small" data-hint-yes="' + i + '">Take the hint</button>' +
        '<button class="btn ghost small" data-hint-cancel="1">Cancel</button></span>';
    } else {
      hintBtn = '<button class="btn ghost small" data-hint="' + i + '"' + (canHint ? "" : " disabled") + ">Hint</button>";
    }
    var head =
      '<div class="lock-head"><span class="lock-icon">' + icon + "</span>" +
      '<div class="lock-title">' + esc(lock.label) + "<small>" + esc(lock.title) + "</small></div>" +
      hintBtn + "</div>";

    var body = "";
    if (lockStateClass(i) === "pending") {
      body = '<div class="lock-body"><p class="prompt" style="color:var(--dim)">Open the previous lock first.</p></div>';
    } else if (st.open) {
      body = '<div class="lock-body"><p class="lock-open-msg">Lock open.</p>' + hintHtml(lock, st) + "</div>";
    } else {
      if (lock.kind === "choice") body = choiceBody(lock, st);
      else body = stepsBody(lock, st);
      body = '<div class="lock-body">' + body + hintHtml(lock, st) + "</div>";
    }
    return '<div class="lock ' + lockStateClass(i) + (st.open ? " done" : "") + '" data-lock="' + i + '">' + head + body + "</div>";
  }

  function hintHtml(lock, st) {
    if (lock.kind === "choice") {
      if (!st.hintIdx) return "";
      var out1 = '<div class="hint-box"><b>HINT</b><br>';
      for (var h = 0; h < st.hintIdx; h++) out1 += (h > 0 ? "<br>" : "") + esc(lock.hints[h]);
      return out1 + "</div>";
    }
    var any = false;
    var out2 = '<div class="hint-box"><b>HINT</b><br>';
    for (var k = 0; lock.hints && k < lock.hints.length; k++) {
      if (st.stageHints[k]) { out2 += (any ? "<br>" : "") + esc(lock.hints[k]); any = true; }
    }
    return any ? out2 + "</div>" : "";
  }

  /* choice lock: one prompt, options; wrong ones get marked, keep trying */
  function choiceBody(lock, st) {
    var opts = lock.options.map(function (o, j) {
      var state = st.wrongPicked.indexOf(j) >= 0 ? " wrong" : (st.lastGood && st.rightPicked === j ? " right" : "");
      return (
        '<button class="opt' + state + '" data-opt="' + j + '"' +
        (state ? " disabled" : "") + '><span class="opt-key">' + (j + 1) + "</span><span>" + esc(o.text) + "</span></button>"
      );
    }).join("");
    var feedback = "";
    if (st.lastFeedback) {
      feedback = '<div class="feedback ' + (st.lastGood ? "good" : "bad") + '">' + esc(st.lastFeedback) + "</div>";
      if (st.lastOutput) feedback += '<div class="output-block"><div class="term">' + st.lastOutput + "</div></div>";
    }
    return '<p class="prompt">' + esc(lock.prompt) + "</p>" + '<div class="opts">' + opts + "</div>" + feedback;
  }

  /* steps lock: sequential stages, each with options; wrong marks + damage */
  function stepsBody(lock, st) {
    var idx = st.stage;
    if (idx >= lock.stages.length) return "";
    var stage = lock.stages[idx];

    var track = lock.stages.map(function (s, k) {
      var cls = k < idx ? "done" : (k === idx ? "cur" : "");
      return '<span class="st ' + cls + '"></span>';
    }).join("");

    var opts = stage.options.map(function (o, j) {
      var state = "";
      if (st.wrongPicked.indexOf(j) >= 0) state = " wrong";
      else if (st.lastGood && st.rightPicked === j) state = " right";
      var disabled = state !== "" || st.lastGood;
      return (
        '<button class="opt' + state + '" data-opt="' + j + '"' +
        (disabled ? " disabled" : "") + '><span class="opt-key">' + (j + 1) + "</span><span>" + esc(o.text) + "</span></button>"
      );
    }).join("");

    var feedback = "";
    if (st.lastFeedback) {
      feedback = '<div class="feedback ' + (st.lastGood ? "good" : "bad") + '">' + esc(st.lastFeedback) + "</div>";
      if (st.lastOutput) feedback += '<div class="output-block"><div class="term">' + st.lastOutput + "</div></div>";
      if (st.lastGood && st.stage < lock.stages.length) {
        var label = st.stage === lock.stages.length - 1 ? "Open the lock &#128273;" : "Continue &#8594;";
        feedback += '<div class="lock-actions"><button class="btn small" data-advance="1">' + label + "</button></div>";
      }
    }
    var intro = idx === 0 ? '<p class="prompt" style="color:var(--muted)">' + esc(lock.intro) + "</p>" : "";
    return (
      '<div class="stage-track">' + track + "</div>" +
      intro + '<p class="prompt">' + esc(stage.prompt) + "</p>" +
      '<div class="opts">' + opts + "</div>" + feedback
    );
  }

  /* ---------------- lock interaction ---------------- */

  function bindLockEvents() {
    Array.prototype.forEach.call(app.querySelectorAll(".opt"), function (btn) {
      btn.addEventListener("click", function () { pickOption(btn); });
    });
    Array.prototype.forEach.call(app.querySelectorAll("[data-hint]"), function (btn) {
      btn.addEventListener("click", function () {
        var i = parseInt(btn.getAttribute("data-hint"), 10);
        if (!R.locks[i].open) { R.confirmHint = i; renderRoom(); }
      });
    });
    Array.prototype.forEach.call(app.querySelectorAll("[data-hint-yes]"), function (btn) {
      btn.addEventListener("click", function () {
        takeHint(parseInt(btn.getAttribute("data-hint-yes"), 10));
      });
    });
    Array.prototype.forEach.call(app.querySelectorAll("[data-hint-cancel]"), function (btn) {
      btn.addEventListener("click", function () { R.confirmHint = null; renderRoom(); });
    });
    Array.prototype.forEach.call(app.querySelectorAll("[data-advance]"), function (btn) {
      btn.addEventListener("click", function () { advanceStage(); });
    });
  }

  function pickOption(btn) {
    var lockEl = btn.closest(".lock");
    var i = parseInt(lockEl.getAttribute("data-lock"), 10);
    var lock = R.room.locks[i];
    var st = R.locks[i];
    if (st.open) return;

    var optionIndex = parseInt(btn.getAttribute("data-opt"), 10);
    var option = (lock.kind === "choice" ? lock.options : lock.stages[st.stage].options)[optionIndex];

    st.lastFeedback = option.why;
    st.lastOutput = option.output || null;

    if (option.ok) {
      st.lastGood = true;
      st.rightPicked = optionIndex;
      if (lock.kind === "choice") {
        openLock(i);
      }
      // For steps: stage advances when the player presses Continue.
    } else {
      st.lastGood = false;
      if (st.wrongPicked.indexOf(optionIndex) < 0) st.wrongPicked.push(optionIndex);
      R.damage += 1;
      shake(btn);
    }
    renderRoom();
  }

  function advanceStage() {
    var i = activeLockIndex();
    if (i >= R.locks.length) return;
    var lock = R.room.locks[i];
    var st = R.locks[i];
    if (!st.lastGood) return;
    st.lastFeedback = null;
    st.lastOutput = null;
    st.lastGood = false;
    st.rightPicked = null;
    st.wrongPicked = [];
    st.stage += 1;
    if (st.stage >= lock.stages.length) {
      openLock(i);
    } else {
      renderRoom();
    }
  }

  function openLock(i) {
    var st = R.locks[i];
    st.open = true;
    R.openCount += 1;
    renderRoom();
    if (R.openCount === R.locks.length) finishRoom();
  }

  function takeHint(i) {
    var lock = R.room.locks[i];
    var st = R.locks[i];
    if (st.open) return;
    var revealed = false;
    if (lock.kind === "choice") {
      if (st.hintIdx < lock.hints.length) { st.hintIdx += 1; revealed = true; }
    } else if (lock.hints) {
      if (st.stage < lock.hints.length && !st.stageHints[st.stage]) {
        st.stageHints[st.stage] = true;
        revealed = true;
      }
    }
    if (!revealed) return;
    chargeHint();
  }

  function takeRunbook() {
    if (R.runHint) return;
    R.runHint = true;
    chargeHint();
  }

  function chargeHint() {
    R.confirmHint = null;
    R.penalty += HINT_PENALTY;
    R.hintCount += 1;
    toast("Hint taken — +" + fmtTime(HINT_PENALTY) + " on your clock.");
    renderRoom();
  }

  function shake(el) {
    el.classList.add("shake");
    setTimeout(function () { el.classList.remove("shake"); }, 320);
  }

  /* ---------------- finishing ---------------- */

  function finishRoom() {
    R.finished = true;
    stopTimer();
    var elapsed = effectiveElapsed();
    var beatPar = elapsed <= R.room.par && !R.overtime;
    var stars = 1 + (R.damage === 0 ? 1 : 0) + (beatPar ? 1 : 0);

    var rs = roomSave(R.room.id);
    rs.completed = true;
    rs.stars = Math.max(rs.stars, stars);
    rs.par = rs.par || beatPar;
    if (rs.bestTime == null || elapsed < rs.bestTime) rs.bestTime = elapsed;
    persist(save);

    var db = R.room.debrief;
    var nextRoom = activeRooms().filter(function (r) { return r.num === R.room.num + 1; })[0];

    var el = document.createElement("div");
    el.className = "debrief";
    el.innerHTML =
      '<div class="debrief-card">' +
      "<h2>Room " + R.room.num + " escaped — " + esc(R.room.name) + "</h2>" +
      '<p class="db-sub">' + esc(R.room.topic) + "</p>" +
      '<div class="db-score">' +
      '<div class="s"><b>' + fmtTime(elapsed) + "</b><span>your time (par " + fmtTime(R.room.par) + ")</span></div>" +
      '<div class="s"><b>' + R.damage + "</b><span>damage</span></div>" +
      '<div class="s"><b>' + R.hintCount + "</b><span>hints (+" + fmtTime(R.penalty) + " on the clock)</span></div>" +
      '<div class="s"><b>' + stars + "/3</b><span>stars</span></div>" +
      "</div>" +
      starsHtml(stars) + " " + (beatPar ? '<span class="chip good">beat par</span>' : "") +
      "<h4>What happened</h4><p>" + esc(db.happened) + "</p>" +
      "<h4>The real fix</h4><p>" + esc(db.fix) + "</p>" +
      "<h4>Stop it happening again</h4><p>" + esc(db.prevent) + "</p>" +
      "<h4>Read the docs</h4><ul class=\"db-links\">" +
      db.links.map(function (l) { return '<li><a href="' + l.url + '" target="_blank" rel="noopener">' + esc(l.label) + "</a></li>"; }).join("") +
      "</ul>" +
      '<div class="db-scoreboard">' +
      "<h4>Room scoreboard</h4>" +
      '<div class="name-row">' +
      '<input id="db-name" maxlength="18" placeholder="Your name for the scoreboard" value="' + esc(playerName()) + '">' +
      '<button class="btn small" id="db-save-score">Save score</button>' +
      "</div>" +
      '<ol class="board-list" id="db-board"></ol>' +
      "</div>" +
      '<div class="db-actions">' +
      '<button class="btn" id="db-home">Back to the floor</button>' +
      (nextRoom ? '<button class="btn" id="db-next">Next room &#8594; ' + esc(nextRoom.name) + "</button>" : "") +
      "</div></div>";
    document.body.appendChild(el);

    var boardEl = el.querySelector("#db-board");
    renderBoard(boardEl);
    var nameEl = el.querySelector("#db-name");
    var saveBtn = el.querySelector("#db-save-score");
    saveBtn.addEventListener("click", function () {
      var name = (nameEl.value || "").trim().slice(0, 18) || "anon";
      save.playerName = name;
      addScore(R.room.id, { name: name, time: elapsed, stars: stars, damage: R.damage, hints: R.hintCount, ts: Date.now() });
      persist(save);
      nameEl.disabled = true;
      saveBtn.disabled = true;
      saveBtn.textContent = "Saved";
      renderBoard(boardEl);
      toast("Saved to the scoreboard.");
    });
    nameEl.addEventListener("keydown", function (e) {
      if (e.key === "Enter") saveBtn.click();
    });

    el.querySelector("#db-home").addEventListener("click", function () {
      el.remove();
      renderHome();
    });
    if (nextRoom) {
      el.querySelector("#db-next").addEventListener("click", function () {
        el.remove();
        enterRoom(nextRoom);
      });
    }
  }

  /* ---------------- keyboard ---------------- */

  document.addEventListener("keydown", function (e) {
    if (e.target && /input|textarea/i.test(e.target.tagName)) return;
    if (!R || R.finished) {
      return;
    }
    var key = e.key;
    if (/^[1-9]$/.test(key)) {
      var i = activeLockIndex();
      if (i >= R.locks.length) return;
      var lock = R.room.locks[i];
      var st = R.locks[i];
      var options = lock.kind === "choice" ? lock.options : lock.stages[st.stage].options;
      var n = parseInt(key, 10) - 1;
      if (n < options.length) {
        var sel = app.querySelector('.lock[data-lock="' + i + '"] .opt[data-opt="' + n + '"]:not(:disabled)');
        if (sel) sel.click();
      }
    } else if (key === "h" || key === "H") {
      var idx = activeLockIndex();
      if (idx < R.locks.length && !R.locks[idx].open) { R.confirmHint = idx; renderRoom(); }
    } else if (key === "Escape") {
      if (confirm("Leave the room? Your locks in this room reset.")) renderHome();
    }
  });

  /* boot */
  if (save.nameAsked && save.provider) renderHome(); else renderOpening();
})();
