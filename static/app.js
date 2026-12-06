const CLUB_COLORS = {
  ARS: { primary: "#EF0107", secondary: "#FFFFFF", pattern: "sleeves" },
  AVL: { primary: "#670E36", secondary: "#95BFE5", pattern: "sleeves" },
  BOU: { primary: "#DA291C", secondary: "#000000", pattern: "halves" },
  BRE: { primary: "#E30613", secondary: "#FFFFFF", pattern: "stripes" },
  BHA: { primary: "#0057B8", secondary: "#FFFFFF", pattern: "stripes" },
  CHE: { primary: "#034694", secondary: "#FFFFFF", pattern: "solid" },
  COV: { primary: "#63B1E5", secondary: "#002D62", pattern: "solid" },
  CRY: { primary: "#1B458F", secondary: "#C4122E", pattern: "stripes" },
  EVE: { primary: "#003399", secondary: "#FFFFFF", pattern: "solid" },
  FUL: { primary: "#FFFFFF", secondary: "#000000", pattern: "sleeves" },
  HUL: { primary: "#F5A12D", secondary: "#111111", pattern: "halves" },
  IPS: { primary: "#0033A0", secondary: "#FFFFFF", pattern: "solid" },
  LEE: { primary: "#FFFFFF", secondary: "#1D428A", pattern: "solid" },
  LIV: { primary: "#C8102E", secondary: "#F6EB61", pattern: "solid" },
  MCI: { primary: "#6CABDD", secondary: "#FFFFFF", pattern: "solid" },
  MUN: { primary: "#DA291C", secondary: "#FBE122", pattern: "solid" },
  NEW: { primary: "#241F20", secondary: "#FFFFFF", pattern: "stripes" },
  NFO: { primary: "#DD0000", secondary: "#FFFFFF", pattern: "solid" },
  SUN: { primary: "#EB172B", secondary: "#FFFFFF", pattern: "sleeves" },
  TOT: { primary: "#FFFFFF", secondary: "#132257", pattern: "solid" },
};

function readStore(key, fallback = "") {
  try {
    return localStorage.getItem(key) || fallback;
  } catch (_) {
    return fallback;
  }
}

function writeStore(key, val) {
  try {
    if (!val) localStorage.removeItem(key);
    else localStorage.setItem(key, String(val));
  } catch (_) {}
}

async function safeJson(res) {
  try {
    return await res.json();
  } catch (_) {
    return {};
  }
}

function getTheme() {
  const saved = readStore("chipped_theme", "");
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia && matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

function applyTheme(theme, persist = false) {
  const t = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", t);
  if (persist) writeStore("chipped_theme", t);
  const fab = document.getElementById("themeFab");
  if (fab) fab.setAttribute("aria-label", t === "light" ? "Switch to dark mode" : "Switch to light mode");
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", t === "light" ? "#f7f8fa" : "#010102");
}

function toggleTheme() {
  applyTheme(getTheme() === "dark" ? "light" : "dark", true);
}

const state = {
  view: "hub",
  teamId: readStore("chipped_team_id", ""),
  transferMode: "combined",
  priceMoverMode: "risers",
  activeLeagueId: null,
  dashboard: null,
  playersPool: [],
  myTeam: null,
  accuracy: null,
  changelog: [],
  refId: readStore("chipped_ref_id", ""),
  phone: readStore("chipped_phone", ""),
  user: null,
  googleClientId: "",
  postSignInAction: null,
  gw: null,
  deadline: "",
  priceKes: 20,
  isPro: false,
  freeMode: false,
  confirmNotice: "",
  pollTimer: null,
  countdownTimer: null,
  fabTimer: null,
  lastModalTrigger: null,
};

function isGatingOff() {
  return Boolean(state.isPro || state.freeMode);
}

function esc(v) {
  return String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function lockIconSvg() {
  return `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;
}

function renderKitSvg(clubCode, isGkp = false, isLocked = false) {
  if (isLocked) {
    return `<svg viewBox="0 0 62 54" class="kit-svg" aria-hidden="true">
      <polygon points="16,14 46,14 56,24 50,31 44,25 44,50 18,50 18,25 12,31 6,24" fill="var(--surface-3)" stroke="var(--hairline-strong)" stroke-width="2"/>
    </svg>`;
  }

  const code = String(clubCode || "").toUpperCase();
  const kit = isGkp
    ? { primary: "#5e6ad2", secondary: "#f7f8f8", pattern: "solid" }
    : CLUB_COLORS[code] || { primary: "#23252a", secondary: "#828fff", pattern: "solid" };

  let detail = "";
  if (kit.pattern === "stripes") {
    detail = `<rect x="24" y="14" width="5" height="36" fill="${kit.secondary}" opacity="0.85"/><rect x="34" y="14" width="5" height="36" fill="${kit.secondary}" opacity="0.85"/>`;
  } else if (kit.pattern === "halves") {
    detail = `<rect x="31" y="14" width="16" height="36" fill="${kit.secondary}" opacity="0.82"/>`;
  } else if (kit.pattern === "sleeves") {
    detail = `<polygon points="15,14 6,24 12,31 18,24" fill="${kit.secondary}"/><polygon points="47,14 56,24 50,31 44,24" fill="${kit.secondary}"/>`;
  }

  return `<svg viewBox="0 0 62 54" class="kit-svg" aria-hidden="true">
    <polygon points="16,14 46,14 56,24 50,31 44,25 44,50 18,50 18,25 12,31 6,24" fill="${kit.primary}" stroke="var(--kit-stroke)" stroke-width="2"/>
    ${detail}
    <path d="M24,14 Q31,21 38,14" fill="none" stroke="${kit.secondary}" stroke-width="2.2"/>
  </svg>`;
}

function renderPlayerCard(p, opts = {}) {
  if (!p) return "";
  const isLocked = Boolean(p.locked || p.name === "PRO PICK" || p.name === "PRO BENCH");
  if (isLocked && isGatingOff()) return "";

  if (isLocked) {
    return `<button type="button" class="pitch-card locked" onclick="onUnlockPro()" aria-label="Unlock Pro pick">
      <span class="kit-wrap">
        ${renderKitSvg("", false, true)}
        <span class="kit-lock-badge">${lockIconSvg()}</span>
      </span>
      <span class="p-name">Pro</span>
    </button>`;
  }

  const isCap = Boolean(p.is_captain || opts.isCaptain);
  const isVice = Boolean(p.is_vice_captain || opts.isVice);
  const isBlank = !p.opp || p.opp === "TBD" || p.opp === "BLANK";
  const chance = Number(p.chance ?? 100);
  const fdrNum = Math.min(5, Math.max(1, Number(p.fdr ?? 3)));

  const fdrMark = opts.subIndex
    ? `<span class="fdr-mark fdr-3">${esc(opts.subIndex)}</span>`
    : isBlank
      ? `<span class="fdr-mark fdr-blank">-</span>`
      : `<span class="fdr-mark fdr-${fdrNum}">${esc(fdrNum)}</span>`;

  const armbandHtml = isCap
    ? `<span class="armband-mark cap" title="Captain (2x)">C</span>`
    : isVice
      ? `<span class="armband-mark vc" title="Vice-Captain">V</span>`
      : "";

  const dotHtml = chance < 85
    ? `<span class="fit-dot ${chance < 55 ? "dot-red" : "dot-amber"}"></span>`
    : "";

  const tipParts = [
    `${p.name || "Player"} (${p.team || ""} · ${p.pos || ""})`,
    `vs ${p.opp || "Blank"} (FDR ${isBlank ? "-" : fdrNum})`,
    `${p.xpts ?? 0} xPts`,
  ];
  if (p.cost != null || p.price != null) tipParts.push(`£${p.cost ?? p.price}m`);
  if (p.ownership != null || p.selected_by != null) tipParts.push(`${p.ownership ?? p.selected_by}% owned`);
  if (chance < 100 || p.news) tipParts.push(p.news || `Fitness ${chance}%`);

  return `<button type="button" class="pitch-card" title="${esc(tipParts.join(" · "))}">
    <span class="kit-wrap">
      ${renderKitSvg(p.team, p.pos === "GKP", false)}
      ${fdrMark}
      ${armbandHtml}
      ${dotHtml}
    </span>
    <span class="p-name">${esc(p.name || "Player")}</span>
    <span class="xpts-pill num">${esc(p.xpts ?? 0)}<span class="xpts-unit"> xPts</span></span>
    <span class="p-meta">${esc(p.team || "")} · ${esc(p.opp || "Blank")}</span>
  </button>`;
}

function renderPitchBlock(starters, bench, capId, vcId) {
  const safeStarters = Array.isArray(starters) ? starters.filter(Boolean) : [];
  const safeBench = Array.isArray(bench) ? bench.filter(Boolean) : [];
  const gkp = safeStarters.filter((p) => p.pos === "GKP");
  const defs = safeStarters.filter((p) => p.pos === "DEF");
  const mids = safeStarters.filter((p) => p.pos === "MID");
  const fwds = safeStarters.filter((p) => p.pos === "FWD");
  const formation = `${defs.length || 3}-${mids.length || 4}-${fwds.length || 3}`;

  const makeRow = (arr) =>
    `<div class="pitch-row" style="--n:${Math.max(1, arr.length)}">${arr.map((p) => renderPlayerCard(p, { isCaptain: p.id === capId, isVice: p.id === vcId })).join("")}</div>`;

  const visibleBench = isGatingOff()
    ? safeBench.filter((p) => !p.locked && p.name !== "PRO PICK" && p.name !== "PRO BENCH")
    : safeBench;

  return `<div>
    <div class="section-header">
      <h2>Optimal best XI</h2>
      <span class="meta-inline num">Formation ${esc(formation)}</span>
    </div>
    <div class="pitch-turf">
      ${makeRow(gkp)}
      ${makeRow(defs)}
      ${makeRow(mids)}
      ${makeRow(fwds)}
    </div>
    <div class="bench-strip">
      <div class="bench-heading">Bench</div>
      <div class="pitch-row" style="--n:${Math.max(1, visibleBench.length)}">
        ${visibleBench.map((p, idx) => renderPlayerCard(p, { subIndex: idx + 1 })).join("")}
      </div>
    </div>
    <div class="legend-bar">
      <span><strong class="armband-mark cap">C</strong> Captain (2x)</span>
      <span><strong class="armband-mark vc">V</strong> Vice</span>
      <span><i class="fdr-dot fdr-1"></i>Easy 1–2</span>
      <span><i class="fdr-dot fdr-3"></i>Neutral 3</span>
      <span><i class="fdr-dot fdr-4"></i>Hard 4</span>
      <span><i class="fdr-dot fdr-5"></i>Very hard 5</span>
      <span><i class="fit-dot dot-amber"></i>Doubt</span>
      <span><i class="fit-dot dot-red"></i>Flagged</span>
    </div>
  </div>`;
}

function renderProBanner() {
  if (isGatingOff()) {
    if (state.isPro && state.confirmNotice) {
      return `<div class="notice-strip" role="status">
        <p><strong>Pro unlocked:</strong> ${esc(state.confirmNotice)}</p>
        <button type="button" class="text-action" onclick="clearConfirmNotice()">Dismiss</button>
      </div>`;
    }
    return "";
  }

  return `<div class="notice-strip">
    <p>Unlock Gameweek ${esc(state.gw ?? "")} picks · <strong>KES ${esc(state.priceKes)}</strong></p>
    <div class="notice-actions">
      <button type="button" class="btn btn-primary" onclick="onUnlockPro()"><span>Unlock · KES ${esc(state.priceKes)}</span></button>
    </div>
  </div>`;
}

function renderProFeatureLock() {
  if (isGatingOff()) return "";
  return `<div class="lock-row">
    <span class="lock-row-label">${lockIconSvg()}<span>Full list in Pro</span></span>
    <button type="button" class="text-action" onclick="onUnlockPro()">Unlock</button>
  </div>`;
}

function clearConfirmNotice() {
  state.confirmNotice = "";
  renderView(state.view, false);
}

function startCountdown(isoDate) {
  if (state.countdownTimer) clearInterval(state.countdownTimer);
  const el = document.getElementById("gwCountdown");
  if (!el) return;
  const target = isoDate ? new Date(isoDate).getTime() : NaN;
  if (!target || Number.isNaN(target)) {
    el.textContent = "Deadline TBA";
    return;
  }
  const tick = () => {
    const curEl = document.getElementById("gwCountdown");
    if (!curEl) return;
    const diff = Math.max(0, target - Date.now());
    const d = Math.floor(diff / 86400000);
    const h = Math.floor((diff % 86400000) / 3600000);
    const m = Math.floor((diff % 3600000) / 60000);
    curEl.textContent = `${d}d ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m`;
  };
  tick();
  state.countdownTimer = setInterval(tick, 30000);
}

function authQuery() {
  const params = new URLSearchParams();
  if (state.refId) params.set("ref_id", state.refId);
  if (state.phone) params.set("phone", state.phone);
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

function updateNavScrollMask() {
  const nav = document.getElementById("navLinks");
  if (!nav) return;
  const maxScroll = nav.scrollWidth - nav.clientWidth;
  if (maxScroll <= 2) {
    nav.classList.add("no-overflow");
    nav.classList.remove("at-end", "scrolled-start");
    return;
  }
  nav.classList.remove("no-overflow");
  nav.classList.toggle("scrolled-start", nav.scrollLeft > 6);
  nav.classList.toggle("at-end", nav.scrollLeft >= maxScroll - 4);
}

function userInitial(u) {
  const src = (u?.name || u?.email || "C").trim();
  return src.charAt(0).toUpperCase() || "C";
}

function renderAvatarHtml(u, large = false) {
  const cls = large ? "profile-avatar-lg" : "account-avatar";
  if (u?.avatar_url) {
    return `<img src="${esc(u.avatar_url)}" alt="" class="${cls}" referrerpolicy="no-referrer" />`;
  }
  return `<span class="${cls}" aria-hidden="true">${esc(userInitial(u))}</span>`;
}

function syncChrome() {
  applyTheme(getTheme());
  const gwBadge = document.getElementById("topGwBadge");
  if (gwBadge && state.gw) gwBadge.textContent = `GW ${state.gw}`;
  if (state.deadline) startCountdown(state.deadline);

  document.querySelectorAll("[data-price-kes]").forEach((el) => {
    el.textContent = `KES ${state.priceKes}`;
  });

  const navActions = document.getElementById("navActions");
  if (navActions) {
    const firstName = state.user?.name ? state.user.name.split(" ")[0] : (state.user?.email || "Account");
    const accountBtn = state.user
      ? `<button type="button" class="account-pill" onclick="renderView('account')" aria-label="Open profile and account settings">
          ${renderAvatarHtml(state.user, false)}
          <span class="account-pill-name">${esc(firstName)}</span>
        </button>`
      : `<button type="button" class="btn btn-secondary" onclick="openSignInModal()">Sign in</button>`;

    let rightStatus = "";
    if (state.freeMode && !state.isPro) {
      rightStatus = `<span class="status-chip-free">Free this week</span>`;
    } else if (state.isPro) {
      rightStatus = `<span class="pro-active-label num">Pro active</span>`;
    } else {
      rightStatus = `<button type="button" class="btn btn-primary" onclick="onUnlockPro()"><span>Unlock<span class="unlock-kes-suffix"> · KES ${esc(state.priceKes)}</span></span></button>`;
    }

    navActions.innerHTML = `${accountBtn}${rightStatus}`;
  }

  document.querySelectorAll("[data-route]").forEach((link) => {
    const target = link.getAttribute("data-route");
    const isActive = target === state.view;
    link.classList.toggle("active", isActive);
    if (isActive) {
      link.setAttribute("aria-current", "page");
      try {
        link.scrollIntoView({ inline: "center", block: "nearest" });
      } catch (_) {}
    } else {
      link.removeAttribute("aria-current");
    }
  });

  updateNavScrollMask();
}

function normalizeDashboardPayload(raw) {
  const data = raw || {};
  const bestXi = data.best_xi || {};
  const starters = bestXi.xi || [];
  const bench = bestXi.bench || [];
  const squad = data.squad || {
    starters,
    bench,
    captain: starters.find((p) => p && p.id === bestXi.captain_id) || null,
    vice_captain: starters.find((p) => p && p.id === bestXi.vice_id) || null,
  };
  const topPick = data.top_pick || (Array.isArray(data.public_top) ? data.public_top[0] : null);
  return {
    ...data,
    deadline: data.deadline || data.deadline_time || "",
    optimal_xi_xpts: data.optimal_xi_xpts ?? bestXi.total_xpts ?? 0,
    top_pick: topPick,
    squad,
    captain_picks: data.captain_picks || [...starters].sort((a, b) => Number(b.xpts || 0) - Number(a.xpts || 0)).slice(0, 5),
  };
}

async function loadAuthSession() {
  try {
    const res = await fetch("/api/auth/me", { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) return;
    const data = await safeJson(res);
    if (data.google_client_id) state.googleClientId = data.google_client_id;
    if (data.authenticated && data.user) {
      state.user = data.user;
      if (data.user.phone && !state.phone) {
        state.phone = data.user.phone;
        writeStore("chipped_phone", state.phone);
      }
      if (data.user.team_id && !state.teamId) {
        state.teamId = String(data.user.team_id);
        writeStore("chipped_team_id", state.teamId);
      }
      if (data.is_pro) state.isPro = true;
    } else {
      state.user = null;
    }
  } catch (_) {}
}

async function loadDashboard() {
  const res = await fetch(`/api/dashboard${authQuery()}`, { credentials: "same-origin", cache: "no-store" });
  if (!res.ok) throw new Error(`Dashboard request failed (${res.status})`);
  const raw = await safeJson(res);
  const data = normalizeDashboardPayload(raw);
  state.dashboard = data;
  state.gw = data.gw ?? state.gw;
  state.deadline = data.deadline ?? state.deadline;
  state.priceKes = Number(data.price_kes || 20);
  state.isPro = Boolean(data.is_pro);
  state.freeMode = Boolean(data.free_mode || data.is_free);
  if (data.google_client_id) state.googleClientId = data.google_client_id;
  if (data.user && !state.user) state.user = data.user;
  syncChrome();
  return state.dashboard;
}

async function loadPlayersPool() {
  try {
    const res = await fetch(`/api/players${authQuery()}`, { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) return state.playersPool;
    const data = await safeJson(res);
    state.playersPool = Array.isArray(data.players) ? data.players : [];
    return state.playersPool;
  } catch (_) {
    return state.playersPool;
  }
}

async function loadAccuracy() {
  try {
    const res = await fetch("/api/accuracy", { cache: "no-store" });
    if (!res.ok) return state.accuracy;
    const data = await safeJson(res);
    state.accuracy = data;
    return data;
  } catch (_) {
    return state.accuracy;
  }
}

async function loadChangelog() {
  try {
    const res = await fetch("/api/changelog", { cache: "no-store" });
    if (!res.ok) return state.changelog;
    const data = await safeJson(res);
    state.changelog = Array.isArray(data.entries) ? data.entries : [];
    return state.changelog;
  } catch (_) {
    return state.changelog;
  }
}

function revealTableRows(btn) {
  const wrap = btn?.previousElementSibling;
  if (!wrap) return;
  wrap.querySelectorAll("tr.row-extra").forEach((tr) => tr.removeAttribute("hidden"));
  btn.remove();
}

function renderPlayerTable(rows, emptyMsg = "No players match.", limit = 5) {
  let list = Array.isArray(rows) ? rows.filter(Boolean) : [];
  if (isGatingOff()) {
    list = list.filter((p) => !p.locked && p.name !== "PRO PICK");
  }
  if (!list.length) return `<p class="body-muted">${esc(emptyMsg)}</p>`;

  const hasMore = limit > 0 && list.length > limit;
  const rowsHtml = list.map((p, idx) => {
    const isLocked = Boolean(p.locked || p.name === "PRO PICK");
    const extraAttr = hasMore && idx >= limit ? ` class="row-extra" hidden` : "";
    const subParts = [p.team, p.pos, p.opp ? `vs ${p.opp}` : ""].filter(Boolean).join(" · ");

    if (isLocked) {
      return `<tr${extraAttr} onclick="onUnlockPro()" style="cursor:pointer;">
        <td><span class="locked-cell-label">${lockIconSvg()}<span>Pro pick</span></span></td>
        <td class="col-club">-</td>
        <td class="col-pos">-</td>
        <td class="num">-</td>
        <td class="num">-</td>
        <td class="col-opp">-</td>
        <td class="num">-</td>
      </tr>`;
    }

    return `<tr${extraAttr}>
      <td>
        <span class="p-name-cell">${esc(p.name)}</span>
        <span class="p-sub">${esc(subParts)}</span>
      </td>
      <td class="col-club">${esc(p.team)}</td>
      <td class="col-pos">${esc(p.pos)}</td>
      <td class="num">£${esc(p.cost ?? p.price ?? 0)}m</td>
      <td class="num">${esc(p.ownership ?? p.selected_by ?? 0)}%</td>
      <td class="col-opp">${esc(p.opp || "TBD")}</td>
      <td class="num"><strong class="xpts-val">${esc(p.xpts ?? 0)}</strong></td>
    </tr>`;
  }).join("");

  const showMoreBtn = hasMore
    ? `<button type="button" class="btn btn-secondary table-show-more" onclick="revealTableRows(this)">Show all ${esc(list.length)}</button>`
    : "";

  return `<div class="table-wrap"><table class="data-table">
    <thead><tr>
      <th>Player</th>
      <th class="col-club">Club</th>
      <th class="col-pos">Pos</th>
      <th class="num">Price</th>
      <th class="num">Own%</th>
      <th class="col-opp">Next fixture</th>
      <th class="num">xPts</th>
    </tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table></div>${showMoreBtn}`;
}

function filterPriceMovers(rows, mode) {
  const list = Array.isArray(rows) ? rows.filter(Boolean) : [];
  if (!list.length) return [];
  const filtered = list.filter((p) => {
    const delta = Number(p.cost_change_event ?? p.price_change ?? p.net_change ?? 0);
    if (delta === 0) return true;
    return mode === "fallers" ? delta < 0 : delta > 0;
  });
  return filtered.length ? filtered : list;
}

function setPriceMoverMode(mode) {
  state.priceMoverMode = mode === "fallers" ? "fallers" : "risers";
  renderView(state.view, false);
}

function renderMyTeamHtml(mt) {
  if (!mt) return "";
  const starters = Array.isArray(mt.starters) ? mt.starters : (Array.isArray(mt.xi) ? mt.xi : []);
  const bench = Array.isArray(mt.bench) ? mt.bench : [];
  const capId = mt.captain_id || starters.find((p) => p && p.is_captain)?.id;
  const vcId = mt.vice_id || starters.find((p) => p && p.is_vice_captain)?.id;
  const posEff = mt.pos_efficiency || mt.pos_bars || {};
  const activeMoves = state.transferMode === "combined"
    ? (Array.isArray(mt.combined_plan) ? mt.combined_plan : [])
    : (Array.isArray(mt.pick_one) ? mt.pick_one : (Array.isArray(mt.pick_one_plan) ? mt.pick_one_plan : []));
  const chip = mt.chip_strategy || {
    recommended: mt.recommended_chip || "HOLD",
    reason: mt.chip_advice || "",
    available: (mt.available_chips || []).map((c) => ({ code: c.label || c.code || c })),
    used: (mt.used_chips || []).map((u) => ({ code: u.chip || u.code || u, event: u.gw || u.event || "" })),
  };
  const leagues = Array.isArray(mt.mini_leagues) ? mt.mini_leagues : [];

  const posBars = ["GKP", "DEF", "MID", "FWD"].map((pos) => {
    const pct = Number(posEff[pos] ?? 0);
    return `<div class="pos-bar-row">
      <div class="pos-bar-meta"><span>${pos} strength</span><strong class="num">${pct}%</strong></div>
      <div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, Math.max(4, pct))}%"></div></div>
    </div>`;
  }).join("");

  const transferHtml = activeMoves.length
    ? activeMoves.filter((mv) => mv && mv.out && mv.in).map((mv) => `<div class="transfer-row">
        <div><strong>Out:</strong> ${esc(mv.out.name)} (${esc(mv.out.team)}, £${esc(mv.out.cost ?? mv.out.price ?? 0)}m, ${esc(mv.out.xpts)} xPts)</div>
        <div><strong>In:</strong> ${esc(mv.in.name)} (${esc(mv.in.team)}, £${esc(mv.in.cost ?? mv.in.price ?? 0)}m, ${esc(mv.in.xpts)} xPts)</div>
        <div class="meta-inline num">Projected gain: +${esc(mv.gain_5gw ?? mv.gain ?? 0)} xPts over 5 GWs</div>
      </div>`).join("")
    : `<p class="body-muted">No clear upgrade swap found within current budget and club limits.</p>`;

  const leaguesHtml = leagues.length
    ? `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>League</th><th class="num">Your rank</th><th class="num">Standings</th></tr></thead>
        <tbody>${leagues.map((lg) => `<tr>
          <td><span class="p-name-cell">${esc(lg.name)}</span></td>
          <td class="num">#${esc(lg.rank ?? lg.entry_rank ?? "-")}</td>
          <td class="num"><button type="button" class="text-action" onclick="inspectLeague(${Number(lg.id)})">View table</button></td>
        </tr>`).join("")}</tbody>
      </table></div>`
    : `<p class="body-muted">No classic mini-leagues returned for this team.</p>`;

  return `<section class="section-block">
    <div class="rmt-summary">
      <div class="grade-box">
        <span class="meta-inline">Squad grade</span>
        <div class="grade-letter">${esc(mt.grade || "C")}</div>
        <strong class="num">${esc(mt.rating ?? mt.squad_rating ?? 0)} / 100</strong>
        <p class="meta-inline" style="margin-top:6px;">${esc(mt.team_name || "")}</p>
      </div>
      <div>
        <div class="stat-grid-4">
          <div><span>Projected XI</span><strong class="num">${esc(mt.projected_xi_xpts ?? mt.squad_xpts ?? 0)} xPts</strong></div>
          <div><span>Optimal XI</span><strong class="num">${esc(mt.optimal_xi_xpts ?? mt.optimal_xpts ?? 0)} xPts</strong></div>
          <div><span>Sell value</span><strong class="num">£${esc(mt.sell_value ?? 0)}m</strong></div>
          <div><span>In the bank</span><strong class="num">£${esc(mt.bank ?? 0)}m</strong></div>
        </div>
        ${posBars}
      </div>
    </div>
    <div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--hairline);">
      <ul class="body-list">${(Array.isArray(mt.insights) ? mt.insights : []).map((line) => `<li>${esc(line)}</li>`).join("")}</ul>
    </div>
  </section>

  <section class="section-block">
    ${renderPitchBlock(starters, bench, capId, vcId)}
  </section>

  <section class="section-block">
    <div class="section-header">
      <h2>Suggested transfer moves</h2>
      <div class="segmented-control" role="tablist" aria-label="Transfer plan mode">
        <button type="button" role="tab" class="seg-tab" aria-selected="${state.transferMode === "combined"}" onclick="setTransferMode('combined')">Combined plan</button>
        <button type="button" role="tab" class="seg-tab" aria-selected="${state.transferMode === "one"}" onclick="setTransferMode('one')">Single transfer</button>
      </div>
    </div>
    ${transferHtml}
    ${renderProFeatureLock()}
  </section>

  <section class="section-block">
    <div class="section-header">
      <h2>Chip timing strategy</h2>
      <span class="meta-inline">Action: <strong style="color:var(--primary-hover);">${esc(chip.recommended || "HOLD")}</strong></span>
    </div>
    <p class="body-muted">${esc(chip.reason || "")}</p>
    <div class="chip-summary">
      <div><strong>Available chips:</strong> ${(Array.isArray(chip.available) ? chip.available : []).map((c) => esc(c.code || c)).join(", ") || "None"}</div>
      <div><strong>Used chips:</strong> ${(Array.isArray(chip.used) ? chip.used : []).map((c) => `${esc(c.code || c.chip)} (GW${esc(c.event || c.gw)})`).join(", ") || "None"}</div>
    </div>
  </section>

  <section class="section-block">
    <div class="section-header">
      <h2>Your classic mini-leagues</h2>
    </div>
    ${leaguesHtml}
    <div id="leagueStandingsBox"></div>
  </section>`;
}

async function analyzeMyTeam(teamIdVal) {
  const inputEl = document.getElementById("teamIdInput");
  const raw = String(teamIdVal ?? inputEl?.value ?? "").trim();
  const tid = Number(raw);
  const box = document.getElementById("myTeamResult");

  if (!Number.isInteger(tid) || tid <= 0) {
    if (box) {
      box.innerHTML = `<section class="section-block"><p class="body-muted">Enter a valid numeric FPL Team ID (for example, 123456).</p></section>`;
    }
    return;
  }

  state.teamId = String(tid);
  writeStore("chipped_team_id", state.teamId);

  if (box) box.innerHTML = `<section class="section-block"><p class="body-muted">Analysing FPL squad #${esc(tid)}...</p></section>`;

  try {
    const res = await fetch(`/api/my-team/${tid}${authQuery()}`, { credentials: "same-origin", cache: "no-store" });
    const data = await safeJson(res);
    if (res.status === 401) {
      if (box) {
        box.innerHTML = `<section class="section-block">
          <p class="body-muted">Sign in with Google to audit your FPL squad, transfer moves, and chip strategy.</p>
          <button type="button" class="btn btn-primary" style="margin-top:12px;" onclick="openSignInModal(() => analyzeMyTeam(${tid}))">Continue with Google</button>
        </section>`;
      }
      openSignInModal(() => analyzeMyTeam(tid));
      return;
    }
    if (!res.ok || data.ok === false) {
      if (box) {
        box.innerHTML = `<section class="section-block">
          <p class="body-muted">${esc(data.detail || data.error || "Could not load squad.")}</p>
          ${data.locked ? `<button type="button" class="btn btn-primary" style="margin-top:12px;" onclick="onUnlockPro()"><span>Unlock · KES ${esc(state.priceKes)}</span></button>` : ""}
        </section>`;
      }
      if (data.locked) onUnlockPro();
      return;
    }
    state.myTeam = data;
    if (box) box.innerHTML = renderMyTeamHtml(data);
  } catch (_) {
    if (box) {
      box.innerHTML = `<section class="section-block"><p class="body-muted">Network error while loading squad #${esc(tid)}.</p></section>`;
    }
  }
}

function setTransferMode(mode) {
  state.transferMode = mode === "one" ? "one" : "combined";
  const box = document.getElementById("myTeamResult");
  if (box && state.myTeam) box.innerHTML = renderMyTeamHtml(state.myTeam);
}

async function inspectLeague(leagueId) {
  state.activeLeagueId = leagueId;
  const box = document.getElementById("leagueStandingsBox");
  if (!box) return;
  box.innerHTML = `<p class="body-muted" style="margin-top:14px">Loading standings...</p>`;
  const tidParam = state.teamId ? `team_id=${encodeURIComponent(state.teamId)}` : "";
  const baseAuth = authQuery();
  const qs = baseAuth
    ? (tidParam ? `${baseAuth}&${tidParam}` : baseAuth)
    : (tidParam ? `?${tidParam}` : "");

  try {
    const res = await fetch(`/api/league/${leagueId}${qs}`, { credentials: "same-origin", cache: "no-store" });
    const data = await safeJson(res);
    if (!res.ok || data.ok === false) {
      box.innerHTML = `<div class="lock-row">
        <span class="lock-row-label">${lockIconSvg()}<span>Full list in Pro</span></span>
        <button type="button" class="text-action" onclick="onUnlockPro()">Unlock</button>
      </div>`;
      return;
    }
    const rows = Array.isArray(data.top_entries) ? data.top_entries : [];
    box.innerHTML = `<div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--hairline);">
      <h3 style="margin-bottom:10px;">${esc(data.name)}</h3>
      <div class="table-wrap"><table class="data-table">
        <thead><tr><th class="num">Rank</th><th>Team</th><th class="col-club">Manager</th><th class="num">GW pts</th><th class="num">Total</th></tr></thead>
        <tbody>${rows.map((r) => `<tr>
          <td class="num">${esc(r.rank)}</td>
          <td>
            <span class="p-name-cell">${esc(r.team_name)}</span>
            <span class="p-sub">${esc(r.manager)}</span>
          </td>
          <td class="col-club">${esc(r.manager)}</td>
          <td class="num">${esc(r.event_total)}</td>
          <td class="num">${esc(r.total)}</td>
        </tr>`).join("")}</tbody>
      </table></div>
    </div>`;
  } catch (_) {
    box.innerHTML = `<p class="body-muted" style="margin-top:14px">Could not load standings right now.</p>`;
  }
}

/* Auth & Profile Gates */
function onRateMyTeam() {
  if (!state.user) {
    openSignInModal(() => renderView("my-team"));
    return;
  }
  renderView("my-team");
}

function onUnlockPro() {
  if (!state.user) {
    openSignInModal(() => openPayModal());
    return;
  }
  openPayModal();
}

function renderGoogleSignInButton() {
  const slot = document.getElementById("googleSignInSlot");
  const statusEl = document.getElementById("signInStatus");
  if (!slot) return;

  if (!state.googleClientId) {
    slot.innerHTML = `<button type="button" class="btn btn-secondary btn-full" onclick="openPayModal()">Continue without Google (M-Pesa only)</button>`;
    if (statusEl) statusEl.textContent = "Google Sign-In is not configured on this server yet.";
    return;
  }

  if (window.google?.accounts?.id) {
    slot.innerHTML = "";
    window.google.accounts.id.initialize({
      client_id: state.googleClientId,
      callback: handleGoogleCredential,
    });
    window.google.accounts.id.renderButton(slot, {
      theme: getTheme() === "light" ? "outline" : "filled_black",
      size: "large",
      width: 340,
      text: "continue_with",
    });
  } else {
    slot.innerHTML = `<p class="body-muted">Loading Google Sign-In...</p>`;
    setTimeout(renderGoogleSignInButton, 300);
  }
}

async function handleGoogleCredential(response) {
  const statusEl = document.getElementById("signInStatus");
  if (statusEl) {
    statusEl.style.color = "var(--primary-hover)";
    statusEl.textContent = "Signing you in...";
  }
  try {
    const res = await fetch("/api/auth/google", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        credential: response?.credential || "",
        phone: state.phone || "",
        ref_id: state.refId || "",
        team_id: state.teamId || "",
      }),
    });
    const data = await safeJson(res);
    if (!res.ok || !data.user) {
      if (statusEl) {
        statusEl.style.color = "var(--ink-muted)";
        statusEl.textContent = data.detail || data.error || "Google sign-in failed. Please try again.";
      }
      return;
    }

    state.user = data.user;
    if (data.user.phone) {
      state.phone = data.user.phone;
      writeStore("chipped_phone", state.phone);
    }
    if (data.user.team_id) {
      state.teamId = String(data.user.team_id);
      writeStore("chipped_team_id", state.teamId);
    }
    if (data.is_pro) state.isPro = true;

    const nextAction = state.postSignInAction;
    state.postSignInAction = null;
    closeModals();
    await loadDashboard();
    syncChrome();

    if (typeof nextAction === "function") {
      await nextAction();
    } else {
      await renderView(state.view, false);
    }
  } catch (_) {
    if (statusEl) {
      statusEl.style.color = "var(--ink-muted)";
      statusEl.textContent = "Network error during Google sign-in.";
    }
  }
}

async function saveProfileSettings(ev) {
  if (ev) ev.preventDefault();
  const phoneInput = document.getElementById("profilePhoneInput");
  const teamInput = document.getElementById("profileTeamIdInput");
  const statusEl = document.getElementById("profileSaveStatus");
  const phoneVal = (phoneInput?.value || "").trim();
  const teamVal = (teamInput?.value || "").trim();

  if (statusEl) {
    statusEl.style.color = "var(--primary-hover)";
    statusEl.textContent = "Saving profile...";
  }

  try {
    const res = await fetch("/api/auth/profile", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: phoneVal,
        team_id: teamVal ? Number(teamVal) : null,
      }),
    });
    const data = await safeJson(res);
    if (!res.ok || data.ok === false) {
      if (statusEl) {
        statusEl.style.color = "var(--ink-muted)";
        statusEl.textContent = data.detail || data.error || "Could not save profile.";
      }
      return;
    }

    if (data.user) state.user = data.user;
    state.phone = data.user?.phone || phoneVal;
    state.teamId = data.user?.team_id ? String(data.user.team_id) : teamVal;
    writeStore("chipped_phone", state.phone);
    writeStore("chipped_team_id", state.teamId);
    if (typeof data.is_pro === "boolean") state.isPro = data.is_pro;

    await loadDashboard();
    syncChrome();
    if (statusEl) {
      statusEl.style.color = "var(--semantic-success)";
      statusEl.textContent = "Profile saved and synced across your account.";
    }
    if (state.view === "account") {
      await renderView("account", false);
    }
  } catch (_) {
    if (statusEl) {
      statusEl.style.color = "var(--ink-muted)";
      statusEl.textContent = "Network error while saving profile.";
    }
  }
}

async function signOutUser() {
  try {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
  } catch (_) {}
  state.user = null;
  state.myTeam = null;
  await loadDashboard();
  syncChrome();
  closeModals();
  if (state.view === "account") {
    await renderView("hub", true);
  } else {
    await renderView(state.view, false);
  }
}

function renderProfileFormHtml() {
  const u = state.user;
  if (!u) {
    return `<p class="body-muted">Sign in with Google to save your M-Pesa number, default FPL Team ID, and cross-device Pro access.</p>
      <button type="button" class="btn btn-primary" style="margin-top:12px;" onclick="openSignInModal()">Continue with Google</button>`;
  }

  const proBadge = state.isPro
    ? `<span class="pro-active-label">GW ${esc(state.gw ?? "")} Pro active</span>`
    : state.freeMode
      ? `<span class="status-chip-free">Free this week</span>`
      : `<button type="button" class="btn btn-primary" onclick="openPayModal()"><span>Unlock · KES ${esc(state.priceKes)}</span></button>`;

  return `<div class="profile-header-card">
      <div class="profile-identity">
        ${renderAvatarHtml(u, true)}
        <div>
          <h3>${esc(u.name || "Chipped Manager")}</h3>
          <span class="meta-inline">${esc(u.email || "")}</span>
        </div>
      </div>
      <div>${proBadge}</div>
    </div>

    <form onsubmit="saveProfileSettings(event)" class="modal-form" style="margin-top:14px;">
      <div class="field-group">
        <label for="profilePhoneInput" class="field-label">Linked M-Pesa Number (2547... / 07...)</label>
        <input id="profilePhoneInput" class="input" type="tel" inputmode="tel" autocomplete="tel" placeholder="07XX XXX XXX" value="${esc(u.phone || state.phone || "")}" />
      </div>
      <div class="field-group">
        <label for="profileTeamIdInput" class="field-label">Default FPL Team ID</label>
        <input id="profileTeamIdInput" class="input" type="number" inputmode="numeric" placeholder="e.g. 123456" value="${esc(u.team_id || state.teamId || "")}" />
      </div>
      <button type="submit" class="btn btn-primary">Save profile</button>
    </form>
    <p id="profileSaveStatus" class="status-note" role="status" aria-live="polite"></p>

    <div class="profile-actions-row">
      <button type="button" class="text-action" onclick="openRestoreModal()">Verify paid M-Pesa number</button>
      <button type="button" class="btn btn-secondary" onclick="signOutUser()">Sign out</button>
    </div>`;
}

async function renderView(viewName, push = true) {
  const pathMap = {
    hub: "/",
    squad: "/squad",
    captains: "/captains",
    prices: "/prices",
    players: "/players",
    scout: "/scout",
    fixtures: "/fixtures",
    "my-team": "/my-team",
    accuracy: "/accuracy",
    cup: "/cup",
    account: "/account",
    "how-it-works": "/how-it-works",
    privacy: "/privacy",
    terms: "/terms",
    "data-and-methodology": "/data-and-methodology",
    changelog: "/changelog",
  };
  state.view = pathMap[viewName] ? viewName : "hub";
  if (push && window.location.pathname !== pathMap[state.view]) {
    try {
      history.pushState({ view: state.view }, "", pathMap[state.view]);
    } catch (_) {}
  }
  syncChrome();

  const main = document.getElementById("viewContainer");
  if (!main) return;

  let dash = state.dashboard;
  if (!dash) {
    try {
      dash = await loadDashboard();
    } catch (err) {
      main.innerHTML = `<section class="section-block">
        <h2>Unable to load Gameweek data</h2>
        <p class="body-muted" style="margin:8px 0 14px;">${esc(err?.message || "Please check your connection and try again.")}</p>
        <button type="button" class="btn btn-primary" onclick="renderView('${esc(state.view)}', false)">Retry</button>
      </section>`;
      return;
    }
  }

  const sq = dash.squad || {};
  const capId = sq.captain?.id;
  const vcId = sq.vice_captain?.id;
  const bannerHtml = state.view === "hub" ? renderProBanner() : "";
  const priceMoversFiltered = filterPriceMovers(dash.price_movers || [], state.priceMoverMode);
  const priceTabsHtml = `<div class="segmented-control" role="tablist" aria-label="Price movers direction">
    <button type="button" role="tab" class="seg-tab" aria-selected="${state.priceMoverMode === "risers"}" onclick="setPriceMoverMode('risers')">Risers</button>
    <button type="button" role="tab" class="seg-tab" aria-selected="${state.priceMoverMode === "fallers"}" onclick="setPriceMoverMode('fallers')">Fallers</button>
  </div>`;

  if (state.view === "hub") {
    main.innerHTML = `
      <section class="stage-head">
        <div>
          <h1>Gameweek ${esc(dash.gw ?? "--")} optimal XI and projections</h1>
          <p class="body-muted">Live expected points, captaincy rankings, and squad audit built from official FPL data.</p>
        </div>
        <div class="stage-meta">
          <span class="deadline-readout num">Deadline: <strong id="gwCountdown">Loading...</strong></span>
          <button type="button" class="btn btn-primary" onclick="onRateMyTeam()">Rate my team</button>
        </div>
      </section>

      ${bannerHtml}

      <div class="metrics-strip">
        <div class="metric-cell">
          <span class="metric-label">Optimal XI projection</span>
          <strong class="metric-value accent num">${esc(dash.optimal_xi_xpts ?? 0)} xPts</strong>
        </div>
        <div class="metric-cell">
          <span class="metric-label">Top projected player</span>
          <strong class="metric-value num">${esc(dash.top_pick?.name || "-")} (${esc(dash.top_pick?.xpts ?? 0)})</strong>
        </div>
        <div class="metric-cell">
          <span class="metric-label">Recommended captain</span>
          <strong class="metric-value">${esc(sq.captain?.name || "-")}</strong>
        </div>
        <div class="metric-cell">
          <span class="metric-label">Gameweek Pro pass</span>
          <strong class="metric-value num">KES ${esc(state.priceKes)}</strong>
        </div>
      </div>

      <section class="section-block">
        ${renderPitchBlock(sq.starters || [], sq.bench || [], capId, vcId)}
        ${renderProFeatureLock()}
      </section>

      <div class="two-col">
        <section class="section-block">
          <div class="section-header">
            <h2>Low-ownership differentials</h2>
            <span class="meta-inline">Under 8% owned</span>
          </div>
          ${renderPlayerTable(dash.differentials || [], "No differentials match.", 5)}
          ${renderProFeatureLock()}
        </section>
        <section class="section-block">
          <div class="section-header">
            <h2>Best value per million</h2>
            <span class="meta-inline">xPts / £m</span>
          </div>
          ${renderPlayerTable(dash.value_picks || [], "No value picks match.", 5)}
        </section>
      </div>

      <div class="two-col">
        <section class="section-block">
          <div class="section-header">
            <h2>Most transferred in</h2>
            <span class="meta-inline">GW ${esc(dash.gw ?? "--")}</span>
          </div>
          ${renderPlayerTable(dash.trending_in || [], "No transfers match.", 5)}
        </section>
        <section class="section-block">
          <div class="section-header">
            <h2>Gameweek price movers</h2>
            ${priceTabsHtml}
          </div>
          ${renderPlayerTable(priceMoversFiltered, "No price movers match.", 5)}
        </section>
      </div>
    `;
    startCountdown(dash.deadline);
  } else if (state.view === "squad") {
    main.innerHTML = `<section class="section-block">${renderPitchBlock(sq.starters || [], sq.bench || [], capId, vcId)}${renderProFeatureLock()}</section>`;
  } else if (state.view === "captains") {
    main.innerHTML = `<section class="section-block"><div class="section-header"><h2>Top Gameweek captain picks</h2><span class="meta-inline">2x expected points</span></div>${renderPlayerTable(dash.captain_picks || [], "No captains match.", 5)}${renderProFeatureLock()}</section>`;
  } else if (state.view === "prices") {
    main.innerHTML = `<section class="section-block"><div class="section-header"><h2>Gameweek price movers</h2>${priceTabsHtml}</div>${renderPlayerTable(priceMoversFiltered, "No price movers match.", 5)}</section>`;
  } else if (state.view === "players") {
    const pool = await loadPlayersPool();
    const list = pool.length ? pool : (Array.isArray(dash.public_top) ? dash.public_top : []);
    main.innerHTML = `<section class="section-block"><div class="section-header"><h2>Projected xPts player rankings</h2><span class="meta-inline num">${esc(list.length)} shown</span></div>${renderPlayerTable(list, "No players match.", 5)}${renderProFeatureLock()}</section>`;
  } else if (state.view === "scout") {
    main.innerHTML = `<div class="two-col">
      <section class="section-block"><div class="section-header"><h2>Low-ownership differentials</h2><span class="meta-inline">&lt;8% owned</span></div>${renderPlayerTable(dash.differentials || [], "No differentials match.", 5)}${renderProFeatureLock()}</section>
      <section class="section-block"><div class="section-header"><h2>Best budget value picks</h2><span class="meta-inline">xPts / £m</span></div>${renderPlayerTable(dash.value_picks || [], "No value picks match.", 5)}</section>
    </div>`;
  } else if (state.view === "fixtures") {
    const fxList = Array.isArray(dash.fixtures) ? dash.fixtures : [];
    const teamsMap = dash.teams || {};
    const hasMoreFx = fxList.length > 5;
    const fxRows = fxList.map((f, idx) => {
      const homeLabel = f.home_name || f.home || teamsMap[f.team_h]?.name || teamsMap[f.team_h]?.short_name || f.team_h;
      const awayLabel = f.away_name || f.away || teamsMap[f.team_a]?.name || teamsMap[f.team_a]?.short_name || f.team_a;
      const hFdr = Math.min(5, Math.max(1, Number(f.home_fdr ?? f.team_h_difficulty ?? 3)));
      const aFdr = Math.min(5, Math.max(1, Number(f.away_fdr ?? f.team_a_difficulty ?? 3)));
      const extraAttr = hasMoreFx && idx >= 5 ? ` class="row-extra" hidden` : "";
      return `<tr${extraAttr}>
        <td>
          <span class="p-name-cell">${esc(homeLabel)} vs ${esc(awayLabel)}</span>
          <span class="p-sub">GW ${esc(f.event ?? dash.gw ?? "")}</span>
        </td>
        <td class="col-club">GW ${esc(f.event ?? dash.gw ?? "")}</td>
        <td class="num"><span class="fdr-mark fdr-${hFdr}">${esc(hFdr)}</span> / <span class="fdr-mark fdr-${aFdr}">${esc(aFdr)}</span></td>
      </tr>`;
    }).join("");
    const fxShowMore = hasMoreFx
      ? `<button type="button" class="btn btn-secondary table-show-more" onclick="revealTableRows(this)">Show all ${esc(fxList.length)}</button>`
      : "";
    main.innerHTML = `<section class="section-block"><div class="section-header"><h2>Upcoming Premier League fixtures</h2></div>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>Fixture</th><th class="col-club">Gameweek</th><th class="num">FDR (H / A)</th></tr></thead><tbody>${fxRows || `<tr><td colspan="3">No fixtures available right now.</td></tr>`}</tbody></table></div>
      ${fxShowMore}
    </section>`;
  } else if (state.view === "my-team") {
    const savedTid = String(state.user?.team_id || readStore("chipped_team_id", state.teamId || ""));
    main.innerHTML = `<section class="section-block">
      <div class="section-header">
        <h2>Rate my team and transfer planner</h2>
      </div>
      <p class="body-muted">Enter your numeric FPL Team ID to grade your squad, compare positional strength, plan transfers, check chip timing, and inspect mini-leagues.</p>
      <div class="inline-form">
        <label for="teamIdInput" class="sr-only">FPL Team ID</label>
        <input id="teamIdInput" class="input" type="number" inputmode="numeric" placeholder="e.g. 123456" value="${esc(savedTid)}" />
        <button type="button" class="btn btn-primary" onclick="analyzeMyTeam()">Analyse squad</button>
      </div>
    </section>
    <div id="myTeamResult"></div>`;
    if (savedTid) {
      await analyzeMyTeam(savedTid);
    }
  } else if (state.view === "account") {
    main.innerHTML = `<section class="section-block">
      <div class="section-header">
        <h2>Account &amp; Profile</h2>
        <span class="meta-inline">Cross-device Pro &amp; FPL Team ID</span>
      </div>
      ${renderProfileFormHtml()}
    </section>`;
  } else if (state.view === "accuracy") {
    const acc = await loadAccuracy();
    const hist = Array.isArray(acc?.history) ? acc.history : [];
    const hasMoreHist = hist.length > 5;
    main.innerHTML = `<section class="section-block">
      <div class="section-header">
        <h2>Captain pick track record</h2>
      </div>
      <p class="body-muted" style="margin-bottom:16px;">Pre-deadline captain projections tracked transparently against settled FPL Gameweek points.</p>
      <div class="metrics-strip">
        <div class="metric-cell"><span class="metric-label">Avg actual points</span><strong class="metric-value accent num">${esc(acc?.actual_pts ?? acc?.avg_actual_pts ?? 0)}</strong></div>
        <div class="metric-cell"><span class="metric-label">Avg predicted xPts</span><strong class="metric-value num">${esc(acc?.predicted_xpts ?? acc?.avg_predicted_xpts ?? 0)}</strong></div>
        <div class="metric-cell"><span class="metric-label">6+ point returns</span><strong class="metric-value num">${esc(acc?.hits_6plus ?? acc?.hits ?? 0)}</strong></div>
        <div class="metric-cell"><span class="metric-label">Settled Gameweeks</span><strong class="metric-value num">${esc(acc?.settled_count ?? 0)}</strong></div>
      </div>
      <div class="table-wrap" style="margin-top:18px"><table class="data-table">
        <thead><tr><th>Captain</th><th class="col-club">Gameweek</th><th class="num">xPts</th><th class="num">Actual</th><th class="num">Status</th></tr></thead>
        <tbody>${hist.map((h, idx) => {
          const extraAttr = hasMoreHist && idx >= 5 ? ` class="row-extra" hidden` : "";
          return `<tr${extraAttr}>
            <td>
              <span class="p-name-cell">${esc(h.player_name)}</span>
              <span class="p-sub">GW ${esc(h.gw)}</span>
            </td>
            <td class="col-club num">GW ${esc(h.gw)}</td>
            <td class="num">${esc(h.predicted_xpts)}</td>
            <td class="num">${h.actual_pts ?? "-"}</td>
            <td class="num">${h.settled ? `<strong style="color:var(--semantic-success);">Settled</strong>` : "Pending"}</td>
          </tr>`;
        }).join("") || `<tr><td colspan="5">No captain picks logged yet.</td></tr>`}</tbody>
      </table></div>
      ${hasMoreHist ? `<button type="button" class="btn btn-secondary table-show-more" onclick="revealTableRows(this)">Show all ${esc(hist.length)}</button>` : ""}
    </section>`;
  } else if (state.view === "cup") {
    main.innerHTML = `<section class="section-block">
      <div class="section-header"><h2>Chipped Pro Cup and mini-leagues</h2></div>
      <p class="body-muted" style="margin-bottom:14px;">Inspect live classic mini-league standings and weekly Gameweek scores for your squad.</p>
      <button type="button" class="btn btn-primary" onclick="onRateMyTeam()">Check my mini-leagues</button>
    </section>`;
  } else if (state.view === "how-it-works") {
    main.innerHTML = `<section class="section-block">
      <div class="section-header"><h2>How Chipped works</h2></div>
      <ol class="body-list">
        <li><strong>Live FPL sync and xPts projections:</strong> Pulls player form, fixture difficulty ratings (FDR), and injury availability to rank expected points.</li>
        <li><strong>Sign in with Google &amp; unlock Gameweek Pro (KES ${esc(state.priceKes)}):</strong> Send an M-Pesa prompt for the active Gameweek and link your pass to your account across devices.</li>
        <li><strong>Restore anytime:</strong> Paid on another device or cleared your browser? Open Restore paid number in your profile or footer to verify access for the active Gameweek.</li>
      </ol>
      <p class="attribution-note">${esc(dash.attribution || "Data sourced from the official Fantasy Premier League API. Independent tool, not affiliated with the Premier League.")}</p>
    </section>`;
  } else if (state.view === "privacy") {
    main.innerHTML = `<section class="section-block">
      <div class="section-header"><h2>Privacy policy</h2></div>
      <p class="body-muted">Chipped uses Google Sign-In solely to identify your profile, link your M-Pesa Gameweek Pro pass across devices, and store your optional FPL Team ID. Public FPL Team IDs are queried only to display public squad and league data.</p>
    </section>`;
  } else if (state.view === "terms") {
    main.innerHTML = `<section class="section-block">
      <div class="section-header"><h2>Terms of use</h2></div>
      <p class="body-muted">Expected points, squad ratings, and transfer suggestions are statistical estimates built from official FPL data, not guaranteed match outcomes.</p>
    </section>`;
  } else if (state.view === "data-and-methodology") {
    main.innerHTML = `<section class="section-block">
      <div class="section-header"><h2>Data and methodology</h2></div>
      <p class="body-muted">Projections combine official FPL expected points, recent form, fixture difficulty multipliers, double-Gameweek adjustments, and fitness availability within a £100.0m 15-player squad budget.</p>
    </section>`;
  } else if (state.view === "changelog") {
    const entries = await loadChangelog();
    main.innerHTML = `<section class="section-block">
      <div class="section-header"><h2>Product changelog</h2></div>
      ${entries.map((e) => `<div class="changelog-entry">
        <div class="section-header" style="margin-bottom:8px;">
          <h3>${esc(e.version)} · ${esc(e.title)}</h3>
          <span class="meta-inline num">${esc(e.date)}</span>
        </div>
        <ul class="body-list">${(Array.isArray(e.items) ? e.items : []).map((it) => `<li>${esc(it)}</li>`).join("")}</ul>
      </div>`).join("")}
    </section>`;
  }
}

function openSignInModal(afterSignIn = null) {
  state.lastModalTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  state.postSignInAction = typeof afterSignIn === "function" ? afterSignIn : null;
  const m = document.getElementById("signInModal");
  if (m) m.classList.add("open");
  const statusEl = document.getElementById("signInStatus");
  if (statusEl) {
    statusEl.style.color = "";
    statusEl.textContent = "";
  }
  renderGoogleSignInButton();
}

function openProfileModal() {
  state.lastModalTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const body = document.getElementById("profileModalBody");
  if (body) body.innerHTML = renderProfileFormHtml();
  const m = document.getElementById("profileModal");
  if (m) m.classList.add("open");
}

function openPayModal() {
  state.lastModalTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const m = document.getElementById("payModal");
  if (m) m.classList.add("open");
  const inp = document.getElementById("payPhone");
  if (inp) {
    if (state.phone) inp.value = state.phone;
    inp.focus();
  }
  const statusEl = document.getElementById("payStatus");
  if (statusEl) {
    statusEl.style.color = "";
    statusEl.textContent = `Enter your Safaricom M-Pesa number to receive a KES ${state.priceKes} prompt for GW ${state.gw ?? ""}.`;
  }
}

function openRestoreModal() {
  state.lastModalTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const m = document.getElementById("restoreModal");
  if (m) m.classList.add("open");
  const inp = document.getElementById("restorePhone");
  if (inp) {
    if (state.phone) inp.value = state.phone;
    inp.focus();
  }
  const statusEl = document.getElementById("restoreStatus");
  if (statusEl) {
    statusEl.style.color = "";
    statusEl.textContent = "";
  }
}

function closeModals() {
  if (state.pollTimer) {
    clearInterval(state.pollTimer);
    state.pollTimer = null;
  }
  document.querySelectorAll(".modal-backdrop").forEach((m) => m.classList.remove("open"));
  if (state.lastModalTrigger && document.contains(state.lastModalTrigger)) {
    try {
      state.lastModalTrigger.focus();
    } catch (_) {}
  }
  state.lastModalTrigger = null;
}

async function attachPassToSignedInUser() {
  if (!state.user) return;
  try {
    await fetch("/api/pay/attach", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        phone: state.phone || "",
        ref_id: state.refId || "",
        gw: state.gw,
      }),
    });
  } catch (_) {}
}

async function submitStkPush(ev) {
  if (ev) ev.preventDefault();
  const phoneEl = document.getElementById("payPhone");
  const statusEl = document.getElementById("payStatus");
  const phone = (phoneEl?.value || "").trim();
  if (statusEl) {
    statusEl.style.color = "var(--primary-hover)";
    statusEl.textContent = "Sending M-Pesa prompt to your phone...";
  }

  try {
    const res = await fetch("/api/pay/stk-push", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, gw: state.gw }),
    });
    const data = await safeJson(res);
    if (!res.ok || data.ok === false) {
      if (statusEl) {
        statusEl.style.color = "var(--ink-muted)";
        statusEl.textContent = data.detail || data.error || "Could not send M-Pesa prompt.";
      }
      return;
    }

    state.refId = data.ref_id || "";
    state.phone = data.phone || phone;
    writeStore("chipped_ref_id", state.refId);
    writeStore("chipped_phone", state.phone);

    if (data.status === "paid" || data.paid) {
      state.isPro = true;
      state.confirmNotice = data.message || `GW ${state.gw} Pro unlocked for +${state.phone}.`;
      await attachPassToSignedInUser();
      if (statusEl) {
        statusEl.style.color = "var(--semantic-success)";
        statusEl.textContent = `Confirmed! ${state.confirmNotice}`;
      }
      syncChrome();
      setTimeout(async () => {
        closeModals();
        await loadDashboard();
        await renderView(state.view, false);
      }, 1100);
      return;
    }

    if (statusEl) {
      statusEl.style.color = "var(--primary-hover)";
      statusEl.textContent = data.message || `M-Pesa prompt sent to +${state.phone}. Enter your PIN on your phone.`;
    }

    if (state.pollTimer) clearInterval(state.pollTimer);
    let tries = 0;
    state.pollTimer = setInterval(async () => {
      tries += 1;
      if (statusEl) {
        statusEl.textContent = `M-Pesa prompt sent to +${state.phone}. Checking payment confirmation (${tries}/24)...`;
      }
      try {
        const sRes = await fetch(`/api/pay/status/${encodeURIComponent(state.refId)}?phone=${encodeURIComponent(state.phone)}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        const sData = await safeJson(sRes);
        if (sData.unlocked || sData.paid) {
          clearInterval(state.pollTimer);
          state.pollTimer = null;
          state.isPro = true;
          state.confirmNotice = `Payment confirmed for +${state.phone}. GW ${state.gw} Pro is now active.`;
          await attachPassToSignedInUser();
          if (statusEl) {
            statusEl.style.color = "var(--semantic-success)";
            statusEl.textContent = `Payment confirmed! Unlocking GW ${state.gw} Pro...`;
          }
          syncChrome();
          setTimeout(async () => {
            closeModals();
            await loadDashboard();
            await renderView(state.view, false);
          }, 1000);
        } else if (tries >= 24) {
          clearInterval(state.pollTimer);
          state.pollTimer = null;
          if (statusEl) {
            statusEl.style.color = "var(--ink-muted)";
            statusEl.textContent = "Confirmation timed out. If you entered your M-Pesa PIN, open Restore paid number to verify and unlock.";
          }
        }
      } catch (_) {}
    }, 3000);
  } catch (_) {
    if (statusEl) {
      statusEl.style.color = "var(--ink-muted)";
      statusEl.textContent = "Network error while sending M-Pesa prompt.";
    }
  }
}

async function submitRestorePhone(ev) {
  if (ev) ev.preventDefault();
  const phoneEl = document.getElementById("restorePhone");
  const statusEl = document.getElementById("restoreStatus");
  const phone = (phoneEl?.value || "").trim();
  if (statusEl) {
    statusEl.style.color = "var(--primary-hover)";
    statusEl.textContent = "Checking M-Pesa payment for active Gameweek...";
  }

  try {
    const res = await fetch("/api/pay/restore-phone", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, gw: state.gw }),
    });
    const data = await safeJson(res);
    if (!res.ok || (!data.unlocked && !data.paid)) {
      if (statusEl) {
        statusEl.style.color = "var(--ink-muted)";
        statusEl.textContent = data.message || data.detail || data.error || "No active unlock found for this number.";
      }
      return;
    }

    state.phone = data.phone || phone;
    state.refId = data.ref_id || state.refId;
    state.isPro = true;
    state.confirmNotice = data.message || `Pro access restored for +${state.phone} (GW ${state.gw}).`;
    writeStore("chipped_phone", state.phone);
    if (state.refId) writeStore("chipped_ref_id", state.refId);
    await attachPassToSignedInUser();
    if (statusEl) {
      statusEl.style.color = "var(--semantic-success)";
      statusEl.textContent = `Confirmed! ${state.confirmNotice}`;
    }
    syncChrome();
    setTimeout(async () => {
      closeModals();
      await loadDashboard();
      await renderView(state.view, false);
    }, 900);
  } catch (_) {
    if (statusEl) {
      statusEl.style.color = "var(--ink-muted)";
      statusEl.textContent = "Network error while checking unlock.";
    }
  }
}

window.addEventListener("scroll", () => {
  const topbar = document.getElementById("topbar");
  const y = window.scrollY;
  if (topbar) {
    topbar.classList.toggle("scrolled", y > 8);
  }

  const fab = document.getElementById("themeFab");
  if (fab) {
    fab.classList.add("is-scrolling");
    clearTimeout(state.fabTimer);
    state.fabTimer = setTimeout(() => fab.classList.remove("is-scrolling"), 600);
  }
}, { passive: true });

window.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") closeModals();
});

window.addEventListener("popstate", (ev) => {
  const v = ev.state?.view || "hub";
  renderView(v, false);
});

window.addEventListener("pagehide", () => {
  if (state.pollTimer) {
    clearInterval(state.pollTimer);
    state.pollTimer = null;
  }
  if (state.countdownTimer) {
    clearInterval(state.countdownTimer);
    state.countdownTimer = null;
  }
  if (state.fabTimer) {
    clearTimeout(state.fabTimer);
    state.fabTimer = null;
  }
});

window.addEventListener("DOMContentLoaded", async () => {
  applyTheme(getTheme());
  const nav = document.getElementById("navLinks");
  if (nav) {
    nav.addEventListener("scroll", updateNavScrollMask, { passive: true });
    window.addEventListener("resize", updateNavScrollMask, { passive: true });
    updateNavScrollMask();
  }

  const p = window.location.pathname;
  const reverseMap = {
    "/": "hub",
    "/squad": "squad",
    "/captains": "captains",
    "/prices": "prices",
    "/players": "players",
    "/scout": "scout",
    "/fixtures": "fixtures",
    "/my-team": "my-team",
    "/accuracy": "accuracy",
    "/cup": "cup",
    "/account": "account",
    "/how-it-works": "how-it-works",
    "/privacy": "privacy",
    "/terms": "terms",
    "/data-and-methodology": "data-and-methodology",
    "/changelog": "changelog",
  };
  const initialView = reverseMap[p] || "hub";
  await loadAuthSession();
  try {
    await loadDashboard();
  } catch (_) {}
  await renderView(initialView, false);
});