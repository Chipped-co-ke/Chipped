let REF_ID = readStorage("chipped_ref_id", "") || readStorage("chipped_ref", "");
let PHONE = readStorage("chipped_phone", "");
let TEAM_ID = readStorage("chipped_team_id", "");
let USER_SESSION = null;
let GOOGLE_CLIENT_ID = "";

let DASH = null;
let LAST_TEAM_REPORT = null;
let TRANSFER_PLAN_MODE = "combined";
let MOVER_MODE = "risers";
let PLAYERS_POS_FILTER = "ALL";
let PLAYERS_EXPANDED = false;
let DIFF_EXPANDED = false;
let VALUE_EXPANDED = false;
let TRENDING_EXPANDED = false;

let ACTIVE_ROUTE = "hub";
let pollTimer = null;
let fabTimer = null;

const ROUTES = {
  hub: "/",
  squad: "/squad",
  captains: "/captains",
  prices: "/prices",
  players: "/players",
  fixtures: "/fixtures",
  "my-team": "/my-team",
  scout: "/scout",
  accuracy: "/accuracy",
  "how-it-works": "/how-it-works",
  changelog: "/changelog",
  privacy: "/privacy",
};

const PATH_TO_ROUTE = Object.fromEntries(
  Object.entries(ROUTES).map(([route, path]) => [path, route])
);

const CLUB_KITS = {
  ARS: { primary: "#EF0107", secondary: "#FFFFFF", trim: "#063672", pattern: "sleeves" },
  AVL: { primary: "#670E36", secondary: "#95BFE5", trim: "#FEE505", pattern: "sleeves" },
  BOU: { primary: "#DA291C", secondary: "#1A1A1A", trim: "#D4AF37", pattern: "stripes" },
  BRE: { primary: "#E30613", secondary: "#FFFFFF", trim: "#FBB800", pattern: "stripes" },
  BHA: { primary: "#0057B8", secondary: "#FFFFFF", trim: "#FFCD00", pattern: "stripes" },
  CHE: { primary: "#034694", secondary: "#034694", trim: "#DBA111", pattern: "solid" },
  COV: { primary: "#27A9E1", secondary: "#132257", trim: "#FFFFFF", pattern: "stripes" },
  CRY: { primary: "#1B458F", secondary: "#C4122E", trim: "#A7A5A6", pattern: "sash" },
  EVE: { primary: "#003399", secondary: "#003399", trim: "#FFFFFF", pattern: "solid" },
  FUL: { primary: "#FFFFFF", secondary: "#111111", trim: "#CC0000", pattern: "sleeves" },
  HUL: { primary: "#F5A12D", secondary: "#181818", trim: "#FFFFFF", pattern: "stripes" },
  IPS: { primary: "#0044A9", secondary: "#0044A9", trim: "#FFFFFF", pattern: "solid" },
  LEE: { primary: "#FFFFFF", secondary: "#1D428A", trim: "#FFCD00", pattern: "solid" },
  LIV: { primary: "#C8102E", secondary: "#C8102E", trim: "#F6EB61", pattern: "solid" },
  MCI: { primary: "#6CABDD", secondary: "#6CABDD", trim: "#1C2C5B", pattern: "solid" },
  MUN: { primary: "#DA291C", secondary: "#DA291C", trim: "#FBE122", pattern: "solid" },
  NEW: { primary: "#181818", secondary: "#FFFFFF", trim: "#41B6E6", pattern: "stripes" },
  NFO: { primary: "#DD0000", secondary: "#DD0000", trim: "#FFFFFF", pattern: "solid" },
  SUN: { primary: "#EB172B", secondary: "#FFFFFF", trim: "#181818", pattern: "stripes" },
  TOT: { primary: "#FFFFFF", secondary: "#132257", trim: "#132257", pattern: "solid" },
};

const GK_KIT = { primary: "#14B8A6", secondary: "#0F766E", trim: "#FDE047", pattern: "solid" };

const CHIP_DISPLAY_NAMES = {
  wildcard: "Wildcard",
  bboost: "Bench Boost",
  "3xc": "Triple Captain",
  freehit: "Free Hit",
  manager: "Assistant Manager",
};

function readStorage(key, fallback = "") {
  try {
    const val = window.localStorage.getItem(key);
    return val !== null && val !== undefined ? val : fallback;
  } catch (_) {
    return fallback;
  }
}

function writeStorage(key, value) {
  try {
    if (value === null || value === undefined || value === "") {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, String(value));
    }
  } catch (_) {}
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function byId(id) {
  return document.getElementById(id);
}

function iconSvg(symbolId, cls = "ic") {
  return `<svg class="${esc(cls)}" aria-hidden="true"><use href="#${esc(symbolId)}"/></svg>`;
}

function renderAvatar(user, cls = "account-avatar", icCls = "ic ic-16") {
  if (user && user.picture) {
    return `<img src="${esc(user.picture)}" alt="" class="${esc(cls)}" referrerpolicy="no-referrer" />`;
  }
  return `<span class="${esc(cls)}">${iconSvg("i-user", icCls)}</span>`;
}

function getTheme() {
  const saved = readStorage("chipped_theme", "");
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
}

function applyTheme(theme, persist = false) {
  const t = theme === "light" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", t);
  if (persist) writeStorage("chipped_theme", t);
  const label = t === "light" ? "Switch to dark mode" : "Switch to light mode";
  const fab = byId("themeFab");
  if (fab) fab.setAttribute("aria-label", label);
  const meta = byId("themeColorMeta") || document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", t === "light" ? "#f7f8fa" : "#010102");
  if (byId("signInModal")?.classList.contains("open")) {
    renderGoogleButton();
  }
}

function toggleTheme() {
  applyTheme(getTheme() === "dark" ? "light" : "dark", true);
}

function isFreeMode() {
  return Boolean(DASH && DASH.free_mode);
}

function isProUnlocked() {
  return Boolean((DASH && DASH.is_pro) || isFreeMode());
}

function buildAuthQuery(extraParams = {}) {
  const params = new URLSearchParams();
  if (REF_ID) params.set("ref_id", REF_ID);
  if (PHONE) params.set("phone", PHONE);
  Object.entries(extraParams).forEach(([k, v]) => {
    if (v !== null && v !== undefined && v !== "") params.set(k, String(v));
  });
  const qs = params.toString();
  return qs ? `?${qs}` : "";
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, { cache: "no-store", ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && data && typeof data === "object" && data.ok === undefined) {
    return { ok: false, status: res.status, ...data };
  }
  return data;
}

function resolveTeamMeta(teamsMap, rawVal, fallbackShort = "") {
  if (!rawVal && !fallbackShort) return { name: "", short: "" };

  if (typeof rawVal === "object" && rawVal !== null) {
    return {
      name: rawVal.name || rawVal.team_name || rawVal.short_name || fallbackShort || "",
      short: rawVal.short_name || rawVal.short || fallbackShort || "",
    };
  }

  const key = String(rawVal ?? "");
  const entry =
    teamsMap && typeof teamsMap === "object"
      ? teamsMap[key] || teamsMap[Number(key)]
      : null;

  if (entry && typeof entry === "object") {
    return {
      name: entry.name || entry.team_name || entry.short_name || fallbackShort || key,
      short: entry.short_name || entry.short || fallbackShort || "",
    };
  }

  if (typeof entry === "string") {
    return { name: entry, short: fallbackShort || entry };
  }

  const isCode = /^[A-Z]{2,4}$/.test(key);
  return {
    name: key || fallbackShort,
    short: isCode ? key : fallbackShort,
  };
}

function normalizeFixture(raw, teamsMap = {}) {
  if (!raw || typeof raw !== "object") return null;

  const hRaw = raw.home_name ?? raw.team_h_name ?? raw.home_team ?? raw.home ?? raw.team_h;
  const aRaw = raw.away_name ?? raw.team_a_name ?? raw.away_team ?? raw.away ?? raw.team_a;

  const hShortHint = raw.home_short || raw.team_h_short || (typeof raw.home === "string" ? raw.home : "");
  const aShortHint = raw.away_short || raw.team_a_short || (typeof raw.away === "string" ? raw.away : "");

  const hMeta = resolveTeamMeta(teamsMap, hRaw, hShortHint);
  const aMeta = resolveTeamMeta(teamsMap, aRaw, aShortHint);

  const homeFdr = Number(
    raw.home_fdr ?? raw.team_h_difficulty ?? raw.fdr_h ?? raw.h_fdr ?? 3
  );
  const awayFdr = Number(
    raw.away_fdr ?? raw.team_a_difficulty ?? raw.fdr_a ?? raw.a_fdr ?? 3
  );

  return {
    ...raw,
    home_name: hMeta.name || hMeta.short || "Home",
    home_short: hMeta.short || "",
    away_name: aMeta.name || aMeta.short || "Away",
    away_short: aMeta.short || "",
    home_fdr: Number.isNaN(homeFdr) ? 3 : homeFdr,
    away_fdr: Number.isNaN(awayFdr) ? 3 : awayFdr,
    kickoff: raw.kickoff_time || raw.kickoff || "",
  };
}

function normalizePlayer(raw) {
  if (!raw || typeof raw !== "object") return null;
  const name = String(raw.name || raw.web_name || "");
  const opp = String(raw.opp || raw.fixture || raw.next_opp || "");
  const isMaskedPlaceholder =
    raw.locked === true ||
    name === "PRO PICK" ||
    name === "PRO BENCH" ||
    opp === "Unlock" ||
    raw.team === "UNK";

  const price =
    raw.price !== undefined && raw.price !== null
      ? Number(raw.price)
      : raw.cost !== undefined && raw.cost !== null
        ? Number(raw.cost)
        : raw.now_cost !== undefined && raw.now_cost !== null
          ? Number(raw.now_cost) / 10
          : 0;

  const selectedBy =
    raw.selected_by !== undefined && raw.selected_by !== null
      ? raw.selected_by
      : raw.ownership !== undefined && raw.ownership !== null
        ? raw.ownership
        : raw.selected_by_percent ?? "--";

  const xptsRaw = raw.xpts ?? raw.ep_next ?? raw.proj_pts ?? 0;

  return {
    ...raw,
    id: raw.id ?? raw.element ?? null,
    name: name || "Player",
    team: raw.team || raw.team_short || raw.club || "",
    pos: raw.pos === "GK" ? "GKP" : raw.pos || raw.position || "",
    price,
    cost: price,
    selected_by: selectedBy,
    ownership: selectedBy,
    xpts: Number(xptsRaw) || 0,
    fdr: Number(raw.fdr ?? 3),
    opp: opp || "TBD",
    chance: raw.chance ?? raw.chance_of_playing_next_round ?? 100,
    locked: isMaskedPlaceholder,
    is_captain: Boolean(raw.is_captain),
    is_vice_captain: Boolean(raw.is_vice_captain),
  };
}

function normalizePlayerList(list) {
  if (!Array.isArray(list)) return [];
  return list.map(normalizePlayer).filter(Boolean);
}

function normalizeDashboard(raw) {
  if (!raw || typeof raw !== "object") return raw;

  const teamsMap = raw.teams || {};
  const rawXi = raw.best_xi?.xi || raw.squad?.starters || [];
  const rawBench = raw.best_xi?.bench || raw.squad?.bench || [];
  const xi = normalizePlayerList(rawXi);
  const bench = normalizePlayerList(rawBench);

  const capObj =
    raw.squad?.captain ||
    xi.find((p) => p.is_captain) ||
    (raw.best_xi?.captain_id ? xi.find((p) => p.id === raw.best_xi.captain_id) : null);

  const viceObj =
    raw.squad?.vice_captain ||
    xi.find((p) => p.is_vice_captain) ||
    (raw.best_xi?.vice_id ? xi.find((p) => p.id === raw.best_xi.vice_id) : null);

  const totalXpts =
    raw.best_xi?.total_xpts ??
    raw.optimal_xi_xpts ??
    raw.squad?.total_xpts ??
    "--";

  const topPick = raw.top_pick ? normalizePlayer(raw.top_pick) : null;
  const publicTopRaw = Array.isArray(raw.public_top)
    ? raw.public_top
    : Array.isArray(raw.players)
      ? raw.players
      : topPick
        ? [topPick, ...xi.filter((p) => !p.locked && p.id !== topPick.id)]
        : xi.filter((p) => !p.locked);

  const fixtures = Array.isArray(raw.fixtures)
    ? raw.fixtures.map((f) => normalizeFixture(f, teamsMap)).filter(Boolean)
    : [];

  return {
    ...raw,
    teams: teamsMap,
    deadline_time: raw.deadline_time || raw.deadline || null,
    top_pick: topPick,
    best_xi: {
      xi,
      bench,
      total_xpts: totalXpts,
      captain_id: raw.best_xi?.captain_id ?? capObj?.id ?? null,
      vice_id: raw.best_xi?.vice_id ?? viceObj?.id ?? null,
      captain: capObj ? normalizePlayer(capObj) : null,
      vice_captain: viceObj ? normalizePlayer(viceObj) : null,
    },
    public_top: normalizePlayerList(publicTopRaw),
    differentials: normalizePlayerList(raw.differentials),
    value_picks: normalizePlayerList(raw.value_picks),
    trending_in: normalizePlayerList(raw.trending_in),
    price_movers: normalizePlayerList(raw.price_movers),
    injuries: normalizePlayerList(raw.injuries),
    fixtures,
  };
}

function findCachedPlayer(playerId) {
  if (!DASH || !playerId) return null;
  const numId = Number(playerId);
  const pools = [
    DASH.top_pick ? [DASH.top_pick] : [],
    DASH.best_xi?.xi || [],
    DASH.best_xi?.bench || [],
    DASH.public_top || [],
    DASH.differentials || [],
    DASH.value_picks || [],
    DASH.trending_in || [],
    DASH.price_movers || [],
    DASH.injuries || [],
  ];
  for (const list of pools) {
    const found = list.find((p) => p && Number(p.id) === numId && !p.locked);
    if (found) return found;
  }
  return null;
}

function kitStyle(teamShort, isGk = false) {
  if (isGk) {
    return `--kit-body:${GK_KIT.primary};--kit-sleeve:${GK_KIT.secondary};--kit-trim:${GK_KIT.trim}`;
  }
  const code = String(teamShort || "").toUpperCase();
  const kit = CLUB_KITS[code] || { primary: "#5e6ad2", secondary: "#5e6ad2", trim: "#ffffff" };
  const sleeve = kit.secondary || kit.primary;
  return `--kit-body:${kit.primary};--kit-sleeve:${sleeve};--kit-trim:${kit.trim}`;
}

function renderKitSvg(teamShort, isGk = false) {
  return `<svg class="kit-svg" style="${kitStyle(teamShort, isGk)}" aria-hidden="true"><use href="#kit"/></svg>`;
}

function fdrClass(fdr) {
  const n = Number(fdr);
  if (!n || Number.isNaN(n)) return "fdr-blank";
  if (n <= 2) return "fdr-1";
  if (n === 3) return "fdr-3";
  if (n === 4) return "fdr-4";
  return "fdr-5";
}

function getFormationLabel(xiPlayers) {
  const counts = { DEF: 0, MID: 0, FWD: 0 };
  (xiPlayers || []).forEach((p) => {
    const pos = p.pos === "GK" ? "GKP" : p.pos;
    if (counts[pos] !== undefined) counts[pos] += 1;
  });
  return `${counts.DEF}-${counts.MID}-${counts.FWD}`;
}

function renderPitchCard(p, options = {}) {
  const { captainId = null, viceId = null } = options;
  const locked = Boolean(p.locked) && !isProUnlocked();
  const isCap = Boolean(p.is_captain) || (captainId && Number(p.id) === Number(captainId));
  const isVice = !isCap && (Boolean(p.is_vice_captain) || (viceId && Number(p.id) === Number(viceId)));

  const armHtml = isCap
    ? `<span class="armband-mark cap" title="Captain (2x)">C</span>`
    : isVice
      ? `<span class="armband-mark vc" title="Vice-Captain">V</span>`
      : "";

  if (locked) {
    return `
      <button type="button" class="pitch-card locked" onclick="onUnlockPro()">
        <span class="kit-wrap">
          ${renderKitSvg("fallback", p.pos === "GKP")}
          <span class="kit-lock-badge">${iconSvg("i-lock", "ic ic-16")}</span>
          ${armHtml}
        </span>
        <span class="p-name">Pro</span>
        <span class="xpts-pill num">${p.xpts ? Number(p.xpts).toFixed(1) : "--"}<span class="xpts-unit"> xPts</span></span>
      </button>`;
  }

  const isGk = p.pos === "GKP" || p.pos === "GK";
  const fdrVal = Number(p.fdr) || 3;
  const oppStr = p.opp && p.opp !== "TBD" ? p.opp : "BLANK";
  const fdrCls = oppStr === "BLANK" ? "fdr-blank" : fdrClass(fdrVal);

  const chance = p.chance !== undefined && p.chance !== null ? Number(p.chance) : 100;
  const fitHtml =
    chance < 55
      ? `<span class="fit-dot dot-red" title="Fitness ${chance}%"></span>`
      : chance < 85
        ? `<span class="fit-dot dot-amber" title="Fitness ${chance}%"></span>`
        : "";

  const metaLine = [p.team || p.team_short, oppStr].filter(Boolean).join(" · ");

  return `
    <button type="button" class="pitch-card" ${p.id ? `onclick="openPlayerModal(${p.id})"` : ""}>
      <span class="kit-wrap">
        ${renderKitSvg(p.team || p.team_short, isGk)}
        <span class="fdr-mark ${fdrCls}">${oppStr === "BLANK" ? "-" : fdrVal}</span>
        ${armHtml}
        ${fitHtml}
      </span>
      <span class="p-name">${esc(p.name || "Player")}</span>
      <span class="xpts-pill num">${Number(p.xpts || 0).toFixed(1)}<span class="xpts-unit"> xPts</span></span>
      ${metaLine ? `<span class="p-meta">${esc(metaLine)}</span>` : ""}
    </button>`;
}

function renderPitchAndBench(xiPlayers, benchPlayers = [], options = {}) {
  const rowOrder = ["GKP", "DEF", "MID", "FWD"];
  const formation = options.formationLabel || getFormationLabel(xiPlayers);
  const rowsHtml = rowOrder
    .map((pos) => {
      const line = (xiPlayers || []).filter((p) => (p.pos === "GK" ? "GKP" : p.pos) === pos);
      if (!line.length) return "";
      return `<div class="pitch-row" data-n="${line.length}" style="--n:${line.length}">${line.map((p) => renderPitchCard(p, options)).join("")}</div>`;
    })
    .join("");

  const benchHtml =
    benchPlayers && benchPlayers.length
      ? `
      <div class="bench-strip">
        <div class="bench-heading">Bench</div>
        <div class="pitch-row" data-n="${benchPlayers.length}" style="--n:${benchPlayers.length}">
          ${benchPlayers.map((p) => renderPitchCard(p, options)).join("")}
        </div>
      </div>`
      : "";

  const legendHtml = `
    <div class="legend-bar">
      <span><strong style="color:var(--primary-hover);">C</strong> Captain (2x)</span>
      <span><strong>V</strong> Vice-Captain</span>
      <span><i class="fdr-dot fdr-1"></i> Easy FDR (1-2)</span>
      <span><i class="fdr-dot fdr-4"></i> Hard FDR (4)</span>
      <span><i class="fdr-dot fdr-5"></i> Tough FDR (5)</span>
      <span><i class="fit-dot dot-amber"></i> Doubt</span>
      <span><i class="fit-dot dot-red"></i> Out</span>
    </div>`;

  return `
    <div class="pitch-turf">
      <svg class="pitch-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <rect x="1" y="1" width="98" height="98" />
        <rect x="22" y="79" width="56" height="20" />
        <rect x="36" y="90" width="28" height="9" />
        <path d="M34 1a16 9 0 0 0 32 0" />
      </svg>
      <span class="formation-chip">${esc(formation)}</span>
      ${rowsHtml}
    </div>
    ${benchHtml}
    ${legendHtml}`;
}

function syncHeaderChrome() {
  const gw = DASH?.gw ?? "--";
  const priceKes = DASH?.price_kes ?? 20;

  if (byId("topGwBadge")) byId("topGwBadge").textContent = `GW ${gw}`;

  document.querySelectorAll("[data-price-kes]").forEach((el) => {
    el.textContent = `KES ${priceKes}`;
  });

  const navActions = byId("navActions");
  if (!navActions) return;

  const user = USER_SESSION;
  let accountHtml = "";
  if (user && user.email) {
    accountHtml = `
      <button type="button" class="account-pill" onclick="openProfileModal()">
        ${renderAvatar(user, "account-avatar", "ic ic-16")}
        <span class="account-pill-name">${esc(user.name || user.email)}</span>
      </button>`;
  } else {
    accountHtml = `
      <button type="button" class="btn btn-secondary" onclick="openSignInModal()">
        ${iconSvg("i-user", "ic ic-16")}
        <span>Sign in</span>
      </button>`;
  }

  let statusHtml = "";
  if (isFreeMode()) {
    statusHtml = `<span class="status-chip-free">${esc(DASH.free_label || "Free period")}</span>`;
  } else if (DASH && DASH.is_pro) {
    statusHtml = `<span class="pro-active-label">Pro active</span>`;
  } else {
    statusHtml = `<button type="button" class="btn btn-primary" onclick="onUnlockPro()"><span>Unlock<span class="price-part"> · <span data-price-kes>KES ${esc(priceKes)}</span></span></span></button>`;
  }

  navActions.innerHTML = `${accountHtml}${statusHtml}`;
}

function closeModals() {
  ["signInModal", "profileModal", "payModal", "restoreModal", "playerModal"].forEach((id) => {
    byId(id)?.classList.remove("open");
  });
}

function openSignInModal(reason = "account") {
  closeModals();
  const titleEl = byId("signInModalTitle");
  const altEl = byId("authGateSecondary");
  const status = byId("signInStatus");
  if (titleEl) {
    titleEl.textContent =
      reason === "rate"
        ? "Sign in to rate your team"
        : reason === "pro"
          ? "Sign in to unlock Pro"
          : "Sign in to Chipped";
  }
  if (altEl) {
    altEl.innerHTML =
      reason === "pro"
        ? `<button type="button" class="text-action" onclick="closeModals(); openPayModal({ phone: PHONE });">Pay as guest instead</button>`
        : "";
  }
  if (status) status.textContent = "";
  byId("signInModal")?.classList.add("open");
  renderGoogleButton();
}

function openProfileModal() {
  closeModals();
  const body = byId("profileModalBody");
  if (!body) return;
  const user = USER_SESSION || {};

  body.innerHTML = `
    <div class="profile-header-card">
      <div class="profile-identity">
        ${renderAvatar(user, "profile-avatar-lg", "ic ic-24")}
        <div>
          <strong>${esc(user.name || "Chipped Manager")}</strong>
          <div class="meta-inline">${esc(user.email || "")}</div>
        </div>
      </div>
      <span class="meta-inline">${isProUnlocked() ? "Pro unlocked" : "Standard"}</span>
    </div>
    <div class="field-group">
      <label class="field-label" for="profileTeamIdInput">Saved FPL Team ID</label>
      <input id="profileTeamIdInput" class="input" type="text" inputmode="numeric" value="${esc(TEAM_ID)}" placeholder="e.g. 1234567" />
    </div>
    <div class="field-group">
      <label class="field-label" for="profilePhoneInput">Linked M-Pesa Number</label>
      <input id="profilePhoneInput" class="input" type="tel" inputmode="tel" value="${esc(PHONE)}" placeholder="07XX XXX XXX" />
    </div>
    <p id="profileSaveStatus" class="status-note" role="status" aria-live="polite"></p>
    <div class="profile-actions-row">
      <button type="button" class="btn btn-primary" onclick="saveProfilePreferences()">Save settings</button>
      <button type="button" class="text-action" onclick="signOutUser()">Sign out</button>
    </div>`;

  byId("profileModal")?.classList.add("open");
}

async function saveProfilePreferences() {
  const newTid = (byId("profileTeamIdInput")?.value || "").trim();
  const newPhone = (byId("profilePhoneInput")?.value || "").trim();
  const status = byId("profileSaveStatus");

  TEAM_ID = newTid;
  PHONE = newPhone;
  writeStorage("chipped_team_id", TEAM_ID);
  writeStorage("chipped_phone", PHONE);

  try {
    await fetchJson("/api/auth/preferences", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ team_id: TEAM_ID, phone: PHONE }),
    });
  } catch (_) {}

  if (status) status.textContent = "Preferences saved.";
  loadDashboard();
}

async function signOutUser() {
  try {
    await fetchJson("/api/auth/logout", { method: "POST" });
  } catch (_) {}
  USER_SESSION = null;
  closeModals();
  syncHeaderChrome();
}

async function loadAuthSession() {
  try {
    const res = await fetchJson("/api/auth/me");
    if (res && res.google_client_id) GOOGLE_CLIENT_ID = res.google_client_id;
    if (res && res.authenticated && res.user) {
      USER_SESSION = res.user;
      if (res.user.team_id && !TEAM_ID) {
        TEAM_ID = String(res.user.team_id);
        writeStorage("chipped_team_id", TEAM_ID);
      }
      if (res.user.phone && !PHONE) {
        PHONE = String(res.user.phone);
        writeStorage("chipped_phone", PHONE);
      }
    }
  } catch (_) {}
  syncHeaderChrome();
}

function renderGoogleButton() {
  const slot = byId("googleSignInSlot");
  const status = byId("signInStatus");
  if (!slot) return;
  if (!GOOGLE_CLIENT_ID || !window.google?.accounts?.id) {
    slot.innerHTML = `<span class="meta-inline">Google Sign-In is unavailable right now. You can still pay as guest or restore with your M-Pesa number below.</span>`;
    return;
  }
  window.google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    callback: async (response) => {
      if (status) status.textContent = "Signing in...";
      try {
        const res = await fetchJson("/api/auth/google", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ credential: response.credential }),
        });
        if (!res.ok) {
          if (status) status.textContent = res.error || "Sign-in failed.";
          return;
        }
        USER_SESSION = res.user;
        if (res.user?.team_id) {
          TEAM_ID = String(res.user.team_id);
          writeStorage("chipped_team_id", TEAM_ID);
        }
        if (res.user?.phone) {
          PHONE = String(res.user.phone);
          writeStorage("chipped_phone", PHONE);
        }
        closeModals();
        syncHeaderChrome();
        loadDashboard();
      } catch (_) {
        if (status) status.textContent = "Network error during sign-in.";
      }
    },
  });
  slot.innerHTML = "";
  window.google.accounts.id.renderButton(slot, {
    theme: getTheme() === "light" ? "outline" : "filled_black",
    size: "large",
    width: Math.min(400, slot.clientWidth || 320),
  });
}

function openPayModal(opts = {}) {
  if (isFreeMode() || isProUnlocked()) return;
  closeModals();
  const input = byId("payPhone");
  const status = byId("payStatus");
  if (input) input.value = opts.phone ?? PHONE ?? "";
  if (status) status.textContent = "";
  byId("payModal")?.classList.add("open");
}

function onUnlockPro() {
  if (isFreeMode() || isProUnlocked()) return;
  if (!USER_SESSION && GOOGLE_CLIENT_ID) {
    openSignInModal("pro");
    return;
  }
  openPayModal({ phone: PHONE });
}

function openRestoreModal() {
  if (isFreeMode() || isProUnlocked()) return;
  closeModals();
  const input = byId("restorePhone");
  const status = byId("restoreStatus");
  if (input) input.value = PHONE || "";
  if (status) status.textContent = "";
  byId("restoreModal")?.classList.add("open");
}

async function submitStkPush(event) {
  if (event) event.preventDefault();
  const phone = (byId("payPhone")?.value || "").trim();
  const status = byId("payStatus");
  if (status) status.textContent = "Sending M-Pesa prompt to your phone...";

  try {
    const res = await fetchJson("/api/pay/stk-push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, gw: DASH ? DASH.gw : null }),
    });
    if (!res.ok) {
      if (status) status.textContent = res.error || "Payment initiation failed.";
      return;
    }
    REF_ID = res.ref_id;
    PHONE = res.phone || phone;
    writeStorage("chipped_ref_id", REF_ID);
    writeStorage("chipped_ref", REF_ID);
    writeStorage("chipped_phone", PHONE);
    if (status) status.textContent = res.message || "Check your phone to enter your M-Pesa PIN.";

    if (res.paid) {
      setTimeout(() => {
        closeModals();
        loadDashboard();
      }, 600);
      return;
    }

    if (pollTimer) clearInterval(pollTimer);
    pollTimer = setInterval(async () => {
      const q = PHONE ? `?phone=${encodeURIComponent(PHONE)}` : "";
      const st = await fetchJson(`/api/pay/status/${encodeURIComponent(REF_ID)}${q}`);
      if (st.paid) {
        clearInterval(pollTimer);
        if (status) status.textContent = "Payment confirmed. Unlocking Pro...";
        setTimeout(() => {
          closeModals();
          loadDashboard();
        }, 600);
      }
    }, 3500);
  } catch (_) {
    if (status) status.textContent = "Network error sending STK push.";
  }
}

async function submitRestorePhone(event) {
  if (event) event.preventDefault();
  const phone = (byId("restorePhone")?.value || "").trim();
  const status = byId("restoreStatus");
  if (status) status.textContent = "Checking payment records...";

  try {
    const res = await fetchJson("/api/pay/restore-phone", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, gw: DASH ? DASH.gw : null }),
    });
    if (!res.ok || !res.paid) {
      if (status) status.textContent = res.error || "No active pass found for that number.";
      return;
    }
    PHONE = res.phone || phone;
    writeStorage("chipped_phone", PHONE);
    if (status) status.textContent = res.message || "Pro restored.";
    setTimeout(() => {
      closeModals();
      loadDashboard();
    }, 600);
  } catch (_) {
    if (status) status.textContent = "Could not verify number right now.";
  }
}

function renderPlayerModalContent(body, p, extra = {}) {
  const next5 = Array.isArray(extra.next_5_fixtures) ? extra.next_5_fixtures : [];
  const fixturesHtml = next5.length
    ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px;">
        ${next5.map((f) => `<span class="fdr-mark ${fdrClass(f.fdr)}" style="width:auto;padding:2px 8px;">GW${esc(f.gw)}: ${esc(f.opp)}</span>`).join("")}
      </div>`
    : "";

  const valRatio = p.value_ratio ? ` · Value: <strong>${esc(p.value_ratio)}</strong>` : "";
  const transfersIn =
    p.transfers_in !== undefined ? ` · GW Transfers In: <strong>+${Number(p.transfers_in).toLocaleString()}</strong>` : "";

  body.innerHTML = `
    <p style="display:flex;align-items:center;gap:6px;">
      ${iconSvg("i-football", "ic ic-16")}
      <strong>${esc(p.name || "Player")}</strong>
      <span class="meta-inline">(${esc(p.team || "")} · ${esc(p.pos || "")})</span>
    </p>
    <p class="body-muted">Price: <strong>£${Number(p.price || 0).toFixed(1)}m</strong> · Ownership: <strong>${esc(p.selected_by ?? "--")}%</strong> · xPts: <strong>${Number(p.xpts || 0).toFixed(1)}</strong>${valRatio}</p>
    <p class="meta-inline">Next: <strong>${esc(p.opp || "TBD")}</strong> (FDR ${esc(p.fdr || 3)})${transfersIn}${p.chance < 100 ? ` · Fitness: ${esc(p.chance)}%` : ""}</p>
    ${p.news ? `<p class="status-note">${esc(p.news)}</p>` : ""}
    ${fixturesHtml}`;
}

async function openPlayerModal(playerId) {
  if (!playerId) return;
  let modal = byId("playerModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "playerModal";
    modal.className = "modal-backdrop";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.onclick = (e) => {
      if (e.target === modal) closeModals();
    };
    modal.innerHTML = `
      <div class="modal-card">
        <div class="modal-head">
          <h2>Player Projection</h2>
          <button type="button" class="modal-close" aria-label="Close modal" onclick="closeModals()">✕</button>
        </div>
        <div id="playerModalBody"></div>
      </div>`;
    document.body.appendChild(modal);
  }
  const body = byId("playerModalBody");
  if (!body) return;

  const cached = findCachedPlayer(playerId);
  if (cached) {
    renderPlayerModalContent(body, cached);
    modal.classList.add("open");
    return;
  }

  body.innerHTML = `<p class="body-muted">Loading player details...</p>`;
  modal.classList.add("open");

  try {
    const res = await fetch(`/api/player/${encodeURIComponent(playerId)}${buildAuthQuery()}`, {
      cache: "no-store",
    });
    if (!res.ok) {
      body.innerHTML = `<p class="body-muted">Player summary is currently available from the dashboard lists.</p>`;
      return;
    }
    const data = await res.json();
    const p = normalizePlayer(data.player || data || {});
    renderPlayerModalContent(body, p, data);
  } catch (_) {
    body.innerHTML = `<p class="body-muted">Could not load player breakdown.</p>`;
  }
}

function renderLockRowHtml(label = "Full list in Pro") {
  if (isProUnlocked()) return "";
  return `
    <div class="lock-row">
      <span class="lock-row-label">
        ${iconSvg("i-lock", "ic ic-16")}
        <span>${esc(label)}</span>
      </span>
      <button type="button" class="text-action" onclick="onUnlockPro()">Unlock</button>
    </div>`;
}

function renderPlayerTableRows(rows, metricHeader = "xPts", metricKey = "xpts") {
  if (!rows || !rows.length) {
    return `<tr><td colspan="6" class="meta-inline"><span style="display:inline-flex;align-items:center;gap:6px;">${iconSvg("i-football", "ic ic-16")}<span>No player data available for this filter.</span></span></td></tr>`;
  }
  return rows
    .map((p) => {
      const locked = Boolean(p.locked) && !isProUnlocked();
      if (locked) {
        return `
          <tr onclick="onUnlockPro()" style="cursor:pointer;">
            <td>
              <span class="locked-cell-label">
                ${iconSvg("i-lock", "ic ic-16")}
                <span>Pro pick</span>
              </span>
              <span class="p-sub">Unlock to reveal</span>
            </td>
            <td class="col-club">--</td>
            <td class="col-pos">--</td>
            <td class="col-opp">--</td>
            <td class="num">£${Number(p.price || 0).toFixed(1)}m</td>
            <td class="num">${p.xpts ? Number(p.xpts).toFixed(1) : "--"}</td>
          </tr>`;
      }

      const sub = [p.team, p.pos, p.opp].filter(Boolean).join(" · ");
      const fdrBadge = p.fdr
        ? `<span class="fdr-mark ${fdrClass(p.fdr)}" style="margin-left:6px;">${esc(p.fdr)}</span>`
        : "";
      const metricVal =
        metricKey === "transfers_in"
          ? `+${Number(p.transfers_in || 0).toLocaleString()}`
          : metricKey === "price_delta"
            ? `${Number(p.price_delta) > 0 ? "+" : ""}£${Number(p.price_delta || 0).toFixed(1)}m`
            : metricKey === "selected_by"
              ? `${esc(p.selected_by ?? "--")}%`
              : esc(p[metricKey] ?? p.xpts ?? "--");

      return `
        <tr ${p.id ? `onclick="openPlayerModal(${p.id})" style="cursor:pointer;"` : ""}>
          <td>
            <span class="p-name-cell">${esc(p.name || "Player")}</span>
            <span class="p-sub">${esc(sub)}</span>
          </td>
          <td class="col-club">${esc(p.team || "")}</td>
          <td class="col-pos">${esc(p.pos || "")}</td>
          <td class="col-opp">${esc(p.opp || "")}${fdrBadge}</td>
          <td class="num">£${Number(p.price || 0).toFixed(1)}m</td>
          <td class="num"><strong>${esc(metricVal)}</strong></td>
        </tr>`;
    })
    .join("");
}

function formatDeadline(iso) {
  if (!iso) return "--";
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return "--";
  const diff = Math.max(0, target.getTime() - Date.now());
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  return `${d}d ${String(h).padStart(2, "0")}h ${String(m).padStart(2, "0")}m`;
}

function renderHubView(container) {
  const gw = DASH?.gw ?? "--";
  const priceKes = DASH?.price_kes ?? 20;
  const xi = DASH?.best_xi?.xi || [];
  const bench = DASH?.best_xi?.bench || [];
  const topPick = DASH?.top_pick || DASH?.public_top?.[0];
  const formation = getFormationLabel(xi);

  const movers = DASH?.price_movers || [];
  const filteredMovers = movers.filter((m) =>
    MOVER_MODE === "fallers" ? Number(m.price_delta) < 0 : Number(m.price_delta) >= 0
  );
  const activeMovers = (filteredMovers.length ? filteredMovers : movers).slice(0, 5);

  const diffList = DASH?.differentials || [];
  const shownDiff = DIFF_EXPANDED ? diffList : diffList.slice(0, 5);

  const valueList = DASH?.value_picks || [];
  const shownValue = VALUE_EXPANDED ? valueList : valueList.slice(0, 5);

  const trendList = DASH?.trending_in || [];
  const shownTrend = TRENDING_EXPANDED ? trendList : trendList.slice(0, 5);

  const capList = [...xi].sort((a, b) => Number(b.xpts || 0) - Number(a.xpts || 0)).slice(0, 3);

  container.innerHTML = `
    <section class="stage-head">
      <div>
        <h1>Gameweek ${esc(gw)} optimal XI and expected points</h1>
        <p class="body-muted">Expected points projections, best formation solver, and squad analyzer.</p>
      </div>
      <div class="stage-meta">
        <span class="deadline-readout">Deadline: <strong class="num">${esc(formatDeadline(DASH?.deadline_time))}</strong></span>
      </div>
    </section>

    ${
      !isProUnlocked()
        ? `<div class="notice-strip">
            <p>Unlock Gameweek ${esc(gw)} picks · <strong>KES ${esc(priceKes)}</strong></p>
            <div class="notice-actions">
              <button type="button" class="btn btn-primary" onclick="onUnlockPro()">Unlock · KES ${esc(priceKes)}</button>
            </div>
          </div>`
        : ""
    }

    <section class="metrics-strip" aria-label="Gameweek summary">
      <div class="metric-cell">
        <span class="metric-label">Active Gameweek</span>
        <span class="metric-value">GW ${esc(gw)}</span>
      </div>
      <div class="metric-cell">
        <span class="metric-label">Best XI Total (2x C)</span>
        <span class="metric-value accent">${esc(DASH?.best_xi?.total_xpts ?? "--")} xPts</span>
      </div>
      <div class="metric-cell">
        <span class="metric-label">Top Projected Pick</span>
        <span class="metric-value">${topPick ? `${esc(topPick.name)} (${esc(topPick.xpts)})` : "--"}</span>
      </div>
      <div class="metric-cell">
        <span class="metric-label">Optimal Formation</span>
        <span class="metric-value">${esc(formation)}</span>
      </div>
    </section>

    <section class="section-block">
      <div class="section-header">
        <h2 style="display:inline-flex;align-items:center;gap:8px;">${iconSvg("i-football", "ic")}<span>Optimal Best XI · ${esc(formation)}</span></h2>
        <div class="notice-actions">
          <button type="button" class="btn btn-secondary" onclick="copyBestXiSummary()">Copy Best XI</button>
          <button type="button" class="text-action" onclick="renderView('squad')">Full Squad View →</button>
        </div>
      </div>
      ${renderPitchAndBench(xi, bench, {
        captainId: DASH?.best_xi?.captain_id,
        viceId: DASH?.best_xi?.vice_id,
        formationLabel: formation,
      })}
      ${renderLockRowHtml("Full list in Pro")}
      <p id="hubShareStatus" class="status-note" role="status" aria-live="polite"></p>
    </section>

    <div class="two-col">
      <section class="section-block">
        <div class="section-header">
          <h2>Captaincy Spotlight</h2>
          <button type="button" class="text-action" onclick="renderView('captains')">All captains →</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Player</th>
                <th class="col-club">Club</th>
                <th class="col-opp">Fixture</th>
                <th class="num">2x xPts</th>
              </tr>
            </thead>
            <tbody>
              ${capList
                .map(
                  (c) => `
                  <tr ${!c.locked && c.id ? `onclick="openPlayerModal(${c.id})" style="cursor:pointer;"` : `onclick="onUnlockPro()" style="cursor:pointer;"`}>
                    <td>
                      <span class="p-name-cell">${c.locked && !isProUnlocked() ? "Pro pick" : esc(c.name)}</span>
                      <span class="p-sub">${c.locked && !isProUnlocked() ? "Pro" : `${esc(c.team || "")} · ${esc(c.opp || "")}`}</span>
                    </td>
                    <td class="col-club">${c.locked && !isProUnlocked() ? "--" : esc(c.team || "")}</td>
                    <td class="col-opp">${c.locked && !isProUnlocked() ? "--" : esc(c.opp || "")}</td>
                    <td class="num"><strong>${(Number(c.xpts || 0) * 2).toFixed(1)}</strong></td>
                  </tr>`
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </section>

      <section class="section-block">
        <div class="section-header">
          <h2>GW Price Movers</h2>
          <div class="segmented-control" role="tablist">
            <button type="button" class="seg-tab" role="tab" aria-selected="${MOVER_MODE === "risers"}" onclick="setMoverMode('risers')">Risers</button>
            <button type="button" class="seg-tab" role="tab" aria-selected="${MOVER_MODE === "fallers"}" onclick="setMoverMode('fallers')">Fallers</button>
          </div>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Player</th>
                <th class="col-club">Club</th>
                <th class="col-pos">Pos</th>
                <th class="col-opp">Fixture</th>
                <th class="num">Price</th>
                <th class="num">Change</th>
              </tr>
            </thead>
            <tbody>${renderPlayerTableRows(activeMovers, "Change", "price_delta")}</tbody>
          </table>
        </div>
      </section>
    </div>

    <div class="two-col">
      <section class="section-block">
        <div class="section-header">
          <h2>Differentials (&lt;8% Owned)</h2>
          <button type="button" class="text-action" onclick="renderView('scout')">Scout hub →</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Player</th>
                <th class="col-club">Club</th>
                <th class="col-pos">Pos</th>
                <th class="col-opp">Fixture</th>
                <th class="num">Price</th>
                <th class="num">xPts</th>
              </tr>
            </thead>
            <tbody>${renderPlayerTableRows(shownDiff, "xPts", "xpts")}</tbody>
          </table>
        </div>
        ${
          diffList.length > 5
            ? `<button type="button" class="btn btn-secondary table-show-more" onclick="DIFF_EXPANDED = !DIFF_EXPANDED; renderView('hub');">${DIFF_EXPANDED ? "Show less" : `Show all ${diffList.length}`}</button>`
            : ""
        }
        ${renderLockRowHtml("Full list in Pro")}
      </section>

      <section class="section-block">
        <div class="section-header">
          <h2>Best Value (xPts / £m)</h2>
          <button type="button" class="text-action" onclick="renderView('players')">All players →</button>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Player</th>
                <th class="col-club">Club</th>
                <th class="col-pos">Pos</th>
                <th class="col-opp">Fixture</th>
                <th class="num">Price</th>
                <th class="num">Value</th>
              </tr>
            </thead>
            <tbody>${renderPlayerTableRows(shownValue, "Value", "value_ratio")}</tbody>
          </table>
        </div>
        ${
          valueList.length > 5
            ? `<button type="button" class="btn btn-secondary table-show-more" onclick="VALUE_EXPANDED = !VALUE_EXPANDED; renderView('hub');">${VALUE_EXPANDED ? "Show less" : `Show all ${valueList.length}`}</button>`
            : ""
        }
      </section>
    </div>

    <section class="section-block">
      <div class="section-header">
        <h2>Most Transferred In</h2>
        <span class="meta-inline">Live GW transfer momentum</span>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Player</th>
              <th class="col-club">Club</th>
              <th class="col-pos">Pos</th>
              <th class="col-opp">Fixture</th>
              <th class="num">Price</th>
              <th class="num">Transfers In</th>
            </tr>
          </thead>
          <tbody>${renderPlayerTableRows(shownTrend, "Transfers In", "transfers_in")}</tbody>
        </table>
      </div>
      ${
        trendList.length > 5
          ? `<button type="button" class="btn btn-secondary table-show-more" onclick="TRENDING_EXPANDED = !TRENDING_EXPANDED; renderView('hub');">${TRENDING_EXPANDED ? "Show less" : `Show all ${trendList.length}`}</button>`
          : ""
      }
    </section>`;
}

function setMoverMode(mode) {
  MOVER_MODE = mode === "fallers" ? "fallers" : "risers";
  renderView(ACTIVE_ROUTE);
}

function copyBestXiSummary() {
  const xi = DASH?.best_xi?.xi || [];
  const cap = xi.find((p) => (p.is_captain || p.id === DASH?.best_xi?.captain_id) && !p.locked);
  const text = [
    `Chipped GW${DASH?.gw || ""} Optimal Best XI (${getFormationLabel(xi)}) — ${DASH?.best_xi?.total_xpts || ""} xPts`,
    cap ? `Captain (C): ${cap.name} (${cap.xpts} xPts)` : "Unlock full Best XI on Chipped",
    "chipped.co.ke",
  ].join("\n");

  const status = byId("hubShareStatus");
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(
      () => {
        if (status) status.textContent = "Copied GW Best XI summary to clipboard.";
      },
      () => {
        if (status) status.textContent = text;
      }
    );
  } else if (status) {
    status.textContent = text;
  }
}

function renderSquadView(container) {
  const xi = DASH?.best_xi?.xi || [];
  const bench = DASH?.best_xi?.bench || [];
  const formation = getFormationLabel(xi);

  container.innerHTML = `
    <section class="stage-head">
      <div>
        <h1>Best XI &amp; Bench · GW ${esc(DASH?.gw ?? "--")}</h1>
        <p class="body-muted">Optimal 15-man squad built under the £100.0m budget and max 3-per-club constraint.</p>
      </div>
      <div class="stage-meta">
        <span class="deadline-readout">Projected XI: <strong class="num">${esc(DASH?.best_xi?.total_xpts ?? "--")} xPts</strong></span>
      </div>
    </section>

    <section class="section-block">
      <div class="section-header">
        <h2 style="display:inline-flex;align-items:center;gap:8px;">${iconSvg("i-football", "ic")}<span>Formation · ${esc(formation)}</span></h2>
        <button type="button" class="btn btn-secondary" onclick="copyBestXiSummary()">Copy Best XI</button>
      </div>
      ${renderPitchAndBench(xi, bench, {
        captainId: DASH?.best_xi?.captain_id,
        viceId: DASH?.best_xi?.vice_id,
        formationLabel: formation,
      })}
      ${renderLockRowHtml("Full list in Pro")}
      <p id="hubShareStatus" class="status-note" role="status" aria-live="polite"></p>
    </section>`;
}

function renderCaptainsView(container) {
  const xi = DASH?.best_xi?.xi || [];
  const candidates = [...xi].sort((a, b) => Number(b.xpts || 0) - Number(a.xpts || 0));

  container.innerHTML = `
    <section class="stage-head">
      <div>
        <h1>Captaincy Rankings · GW ${esc(DASH?.gw ?? "--")}</h1>
        <p class="body-muted">Ranked by 2x expected points ceiling and fixture difficulty.</p>
      </div>
    </section>

    <section class="section-block">
      <div class="section-header">
        <h2>Top Captain Candidates</h2>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Player</th>
              <th class="col-club">Club</th>
              <th class="col-pos">Pos</th>
              <th class="col-opp">Fixture</th>
              <th class="num">1x xPts</th>
              <th class="num">2x Captain</th>
            </tr>
          </thead>
          <tbody>
            ${candidates
              .map((p) => {
                const locked = Boolean(p.locked) && !isProUnlocked();
                if (locked) {
                  return `
                    <tr onclick="onUnlockPro()" style="cursor:pointer;">
                      <td>
                        <span class="locked-cell-label">
                          ${iconSvg("i-lock", "ic ic-16")}
                          <span>Pro pick</span>
                        </span>
                        <span class="p-sub">Pro</span>
                      </td>
                      <td class="col-club">--</td>
                      <td class="col-pos">${esc(p.pos || "--")}</td>
                      <td class="col-opp">--</td>
                      <td class="num">${Number(p.xpts || 0).toFixed(1)}</td>
                      <td class="num"><strong>${(Number(p.xpts || 0) * 2).toFixed(1)}</strong></td>
                    </tr>`;
                }
                return `
                  <tr ${p.id ? `onclick="openPlayerModal(${p.id})" style="cursor:pointer;"` : ""}>
                    <td>
                      <span class="p-name-cell">${esc(p.name)}</span>
                      <span class="p-sub">${esc(p.team || "")} · ${esc(p.opp || "")}</span>
                    </td>
                    <td class="col-club">${esc(p.team || "")}</td>
                    <td class="col-pos">${esc(p.pos || "")}</td>
                    <td class="col-opp">${esc(p.opp || "")}</td>
                    <td class="num">${Number(p.xpts || 0).toFixed(1)}</td>
                    <td class="num"><strong>${(Number(p.xpts || 0) * 2).toFixed(1)}</strong></td>
                  </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
      ${renderLockRowHtml("Full list in Pro")}
    </section>`;
}

function renderPricesView(container) {
  const movers = DASH?.price_movers || [];
  const filtered = movers.filter((m) =>
    MOVER_MODE === "fallers" ? Number(m.price_delta) < 0 : Number(m.price_delta) >= 0
  );
  const rows = filtered.length ? filtered : movers;

  container.innerHTML = `
    <section class="stage-head">
      <div>
        <h1>Price Changes · GW ${esc(DASH?.gw ?? "--")}</h1>
        <p class="body-muted">Latest Premier League player risers and fallers.</p>
      </div>
      <div class="segmented-control" role="tablist">
        <button type="button" class="seg-tab" role="tab" aria-selected="${MOVER_MODE === "risers"}" onclick="setMoverMode('risers')">Risers</button>
        <button type="button" class="seg-tab" role="tab" aria-selected="${MOVER_MODE === "fallers"}" onclick="setMoverMode('fallers')">Fallers</button>
      </div>
    </section>

    <section class="section-block">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Player</th>
              <th class="col-club">Club</th>
              <th class="col-pos">Pos</th>
              <th class="col-opp">Fixture</th>
              <th class="num">Price</th>
              <th class="num">Change</th>
            </tr>
          </thead>
          <tbody>${renderPlayerTableRows(rows, "Change", "price_delta")}</tbody>
        </table>
      </div>
    </section>`;
}

function renderPlayersView(container) {
  const all = DASH?.public_top || [];
  const filtered =
    PLAYERS_POS_FILTER === "ALL"
      ? all
      : all.filter((p) => (p.pos === "GK" ? "GKP" : p.pos) === PLAYERS_POS_FILTER);
  const shown = PLAYERS_EXPANDED ? filtered : filtered.slice(0, 15);

  container.innerHTML = `
    <section class="stage-head">
      <div>
        <h1>Player Projections · GW ${esc(DASH?.gw ?? "--")}</h1>
        <p class="body-muted">Expected points across all Premier League positions.</p>
      </div>
      <div class="segmented-control" role="tablist">
        ${["ALL", "GKP", "DEF", "MID", "FWD"]
          .map(
            (pos) =>
              `<button type="button" class="seg-tab" role="tab" aria-selected="${PLAYERS_POS_FILTER === pos}" onclick="PLAYERS_POS_FILTER='${pos}'; renderView('players');">${pos}</button>`
          )
          .join("")}
      </div>
    </section>

    <section class="section-block">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Player</th>
              <th class="col-club">Club</th>
              <th class="col-pos">Pos</th>
              <th class="col-opp">Fixture</th>
              <th class="num">Price</th>
              <th class="num">xPts</th>
            </tr>
          </thead>
          <tbody>${renderPlayerTableRows(shown, "xPts", "xpts")}</tbody>
        </table>
      </div>
      ${
        filtered.length > 15
          ? `<button type="button" class="btn btn-secondary table-show-more" onclick="PLAYERS_EXPANDED = !PLAYERS_EXPANDED; renderView('players');">${PLAYERS_EXPANDED ? "Show less" : `Show all ${filtered.length}`}</button>`
          : ""
      }
    </section>`;
}

function renderFixturesView(container) {
  const fixtures = DASH?.fixtures || [];
  container.innerHTML = `
    <section class="stage-head">
      <div>
        <h1>Fixtures &amp; FDR · GW ${esc(DASH?.gw ?? "--")}</h1>
        <p class="body-muted">Matchup difficulty ratings (1 = easiest, 5 = toughest).</p>
      </div>
    </section>

    <section class="section-block">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Home</th>
              <th>Home FDR</th>
              <th>Away</th>
              <th>Away FDR</th>
            </tr>
          </thead>
          <tbody>
            ${
              fixtures.length
                ? fixtures
                    .map((f) => {
                      const homeCode =
                        f.home_short && f.home_short !== f.home_name
                          ? ` <span class="meta-inline">(${esc(f.home_short)})</span>`
                          : "";
                      const awayCode =
                        f.away_short && f.away_short !== f.away_name
                          ? ` <span class="meta-inline">(${esc(f.away_short)})</span>`
                          : "";
                      return `
                        <tr>
                          <td><strong>${esc(f.home_name)}</strong>${homeCode}</td>
                          <td><span class="fdr-mark ${fdrClass(f.home_fdr)}">${esc(f.home_fdr)}</span></td>
                          <td><strong>${esc(f.away_name)}</strong>${awayCode}</td>
                          <td><span class="fdr-mark ${fdrClass(f.away_fdr)}">${esc(f.away_fdr)}</span></td>
                        </tr>`;
                    })
                    .join("")
                : `<tr><td colspan="4" class="meta-inline"><span style="display:inline-flex;align-items:center;gap:6px;">${iconSvg("i-football", "ic ic-16")}<span>No fixtures synced yet.</span></span></td></tr>`
            }
          </tbody>
        </table>
      </div>
    </section>`;
}

function renderScoutView(container) {
  const diffs = DASH?.differentials || [];
  const injuries = DASH?.injuries || [];

  container.innerHTML = `
    <section class="stage-head">
      <div>
        <h1>Scout &amp; Differentials · GW ${esc(DASH?.gw ?? "--")}</h1>
        <p class="body-muted">High-upside picks under 8% ownership and fitness flags.</p>
      </div>
    </section>

    <div class="two-col">
      <section class="section-block">
        <div class="section-header">
          <h2>Top Differentials (&lt;8% Owned)</h2>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Player</th>
                <th class="col-club">Club</th>
                <th class="col-pos">Pos</th>
                <th class="col-opp">Fixture</th>
                <th class="num">Price</th>
                <th class="num">xPts</th>
              </tr>
            </thead>
            <tbody>${renderPlayerTableRows(diffs, "xPts", "xpts")}</tbody>
          </table>
        </div>
        ${renderLockRowHtml("Full list in Pro")}
      </section>

      <section class="section-block">
        <div class="section-header">
          <h2>Injury &amp; Fitness Watch</h2>
        </div>
        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Player</th>
                <th class="col-club">Club</th>
                <th class="num">Chance</th>
                <th>Note</th>
              </tr>
            </thead>
            <tbody>
              ${
                injuries.length
                  ? injuries
                      .map(
                        (p) => `
                        <tr>
                          <td>
                            <span class="p-name-cell">${esc(p.name)}</span>
                            <span class="p-sub">${esc(p.team || "")} · ${esc(p.news || "Doubtful")}</span>
                          </td>
                          <td class="col-club">${esc(p.team || "")}</td>
                          <td class="num"><strong>${esc(p.chance)}%</strong></td>
                          <td class="col-opp meta-inline">${esc(p.news || "Doubtful")}</td>
                        </tr>`
                      )
                      .join("")
                  : `<tr><td colspan="4" class="meta-inline">No major injury flags reported.</td></tr>`
              }
            </tbody>
          </table>
        </div>
      </section>
    </div>`;
}

function renderMyTeamView(container) {
  container.innerHTML = `
    <section class="stage-head">
      <div>
        <h1>Rate My Team &amp; 5-GW Transfer Plan</h1>
        <p class="body-muted">Enter your public FPL Team ID to grade your squad, optimize captaincy, plan transfers, and check your mini-leagues.</p>
      </div>
    </section>

    <section class="section-block">
      <h2>Load Your FPL Squad</h2>
      <form class="inline-form" onsubmit="event.preventDefault(); analyzeMyTeam();">
        <label for="teamIdInput" class="sr-only">FPL Team ID</label>
        <input id="teamIdInput" class="input" type="text" inputmode="numeric" value="${esc(TEAM_ID)}" placeholder="Enter FPL Team ID (e.g. 1234567)" required />
        <button type="submit" class="btn btn-primary">Analyze Squad</button>
      </form>
      <p id="myTeamStatus" class="status-note" role="status" aria-live="polite"></p>
    </section>

    <div id="myTeamReportSlot"></div>`;

  if (LAST_TEAM_REPORT) {
    renderMyTeamReport(LAST_TEAM_REPORT);
  }
}

function setTransferPlanMode(mode) {
  TRANSFER_PLAN_MODE = mode === "pick_one" ? "pick_one" : "combined";
  if (LAST_TEAM_REPORT) renderMyTeamReport(LAST_TEAM_REPORT);
}

function formatChipLabel(c) {
  if (!c) return "";
  if (typeof c === "string") {
    const key = c.trim().toLowerCase();
    return CHIP_DISPLAY_NAMES[key] || c.trim();
  }
  const rawName =
    c.chip ||
    c.name ||
    c.chip_name ||
    c.title ||
    c.label ||
    c.code ||
    "";
  const key = String(rawName).trim().toLowerCase();
  const pretty = CHIP_DISPLAY_NAMES[key] || String(rawName).trim();
  const gw = c.gw ?? c.event ?? c.gameweek ?? null;
  if (!pretty) return "";
  return gw ? `${pretty} (GW${gw})` : pretty;
}

function extractChipsData(res) {
  if (!res || typeof res !== "object") {
    return { available: [], used: [] };
  }

  // Case 1: Explicit arrays on root or inside chip_advisor / chips
  const availPaths = [
    res.available_chips,
    res.chips_available,
    res.remaining_chips,
    res.chips?.available,
    res.chips?.remaining,
    res.chip_advisor?.available_chips,
    res.chip_advisor?.available,
  ];
  const usedPaths = [
    res.used_chips,
    res.chips_used,
    res.played_chips,
    res.chips?.used,
    res.chips?.played,
    res.chip_advisor?.used_chips,
    res.chip_advisor?.used,
  ];

  let availArr = availPaths.find((x) => Array.isArray(x)) || null;
  let usedArr = usedPaths.find((x) => Array.isArray(x)) || null;

  // Case 2: Raw FPL history `chips` array: [{ name: "wildcard", event: 6 }, ...]
  if (!usedArr && Array.isArray(res.chips)) {
    usedArr = res.chips;
    if (!availArr) {
      const usedSet = new Set(res.chips.map((c) => String(c.name || c.chip || "").toLowerCase()));
      const allBase = ["wildcard", "bboost", "3xc", "freehit"];
      availArr = allBase.filter((code) => !usedSet.has(code));
    }
  }

  // Case 3: Object map e.g. { wildcard: true, bboost: false }
  if (!availArr && res.chips && typeof res.chips === "object" && !Array.isArray(res.chips)) {
    const entries = Object.entries(res.chips);
    if (entries.some(([, v]) => typeof v === "boolean")) {
      availArr = entries.filter(([, v]) => v === true).map(([k]) => k);
      usedArr = entries.filter(([, v]) => v === false).map(([k]) => k);
    }
  }

  return {
    available: (availArr || []).map(formatChipLabel).filter(Boolean),
    used: (usedArr || []).map(formatChipLabel).filter(Boolean),
  };
}

function renderMyTeamReport(res) {
  const slot = byId("myTeamReportSlot");
  if (!slot) return;

  const barMap = {};
  (res.pos_bars || res.position_bars || res.bars || []).forEach((b) => {
    const k = b.pos || b.position;
    if (k) barMap[k] = b.efficiency_pct ?? b.pct ?? b.score ?? 75;
  });

  const barsHtml = ["GKP", "DEF", "MID", "FWD"]
    .map((pos) => {
      const rawPct = barMap[pos] ?? 75;
      const pct = Math.max(0, Math.min(100, Number(rawPct) || 0));
      return `
        <div class="pos-bar-row">
          <div class="pos-bar-meta"><span>${pos}</span><span class="num">${pct}%</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%;"></div></div>
        </div>`;
    })
    .join("");

  const activeMoves =
    TRANSFER_PLAN_MODE === "combined"
      ? res.combined_plan || res.transfers || []
      : res.pick_one_plan || res.single_transfers || res.combined_plan || [];

  const movesHtml = activeMoves.length
    ? activeMoves
        .map(
          (m) => `
          <div class="transfer-row">
            <div>
              <strong>${esc(m.out?.name || m.out_name || "Out")}</strong> (${esc(m.out?.team || "")} · £${Number(m.out?.price ?? m.out?.cost ?? 0).toFixed(1)}m)
              → <strong>${esc(m.in?.name || m.in_name || "In")}</strong> (${esc(m.in?.team || "")} · £${Number(m.in?.price ?? m.in?.cost ?? 0).toFixed(1)}m)
            </div>
            <div class="meta-inline">
              +${esc(m.gain_5gw ?? m.gain ?? 0)} xPts over 5 GWs · ${Number(m.hit_cost || 0) > 0 ? `-${esc(m.hit_cost)} pt hit` : "Free transfer"}
            </div>
          </div>`
        )
        .join("")
    : `<p class="body-muted">No urgent upgrade clears the net xPts threshold — rolling your transfer is viable.</p>`;

  const leagues = res.mini_leagues || res.leagues || [];
  const leaguesHtml = leagues.length
    ? leagues
        .map(
          (lg) => `
          <div class="transfer-row" style="flex-direction:row;justify-content:space-between;align-items:center;">
            <div>
              <strong>${esc(lg.name || lg.entry_name || "League")}</strong>
              <div class="meta-inline">ID: ${esc(lg.id || lg.league_id)} · Rank #${esc(lg.rank ?? lg.entry_rank ?? "-")}</div>
            </div>
            <button type="button" class="btn btn-secondary" onclick="inspectMiniLeague(${Number(lg.id || lg.league_id)})">Inspect</button>
          </div>`
        )
        .join("")
    : `<p class="body-muted">No classic private mini-leagues detected. Enter any League ID below.</p>`;

  const teamXi = normalizePlayerList(res.xi || res.starters || res.squad?.starters || []);
  const teamBench = normalizePlayerList(res.bench || res.squad?.bench || []);
  const formation = res.formation || getFormationLabel(teamXi);

  const squadXpts =
    res.squad_xpts ??
    res.starting_xpts ??
    res.xi_xpts ??
    res.total_xpts ??
    "--";
  const squadRating = res.squad_rating ?? res.rating ?? res.score ?? "--";
  const recCap = res.recommended_captain || res.captain || res.best_captain || null;
  const recCapLabel = recCap
    ? typeof recCap === "string"
      ? recCap
      : `${recCap.name || recCap.web_name || "Captain"}${recCap.xpts !== undefined ? ` (${Number(recCap.xpts).toFixed(1)})` : ""}`
    : "--";
  const recChip =
    res.recommended_chip ||
    res.chip ||
    res.chip_advisor?.recommended_chip ||
    res.chip_advisor?.recommendation ||
    "Hold";
  const chipAdviceText =
    res.chip_advice ||
    res.chip_advisor?.advice ||
    res.chip_advisor?.reason ||
    res.chip_advisor?.summary ||
    "";

  const chipsData = extractChipsData(res);
  const sellVal = res.sell_value ?? res.squad_value ?? res.team_value ?? 0;
  const bankVal = res.bank ?? res.in_the_bank ?? 0;

  slot.innerHTML = `
    <section class="section-block">
      <div class="section-header">
        <h2>${esc(res.team_name || "FPL Squad")} · ${esc(res.manager || res.player_name || "Manager")} (GW ${esc(res.gw ?? DASH?.gw ?? "--")})</h2>
        <button type="button" class="btn btn-secondary" onclick="copyTeamScorecard()">Copy Scorecard</button>
      </div>
      <div class="rmt-summary">
        <div class="grade-box">
          <span class="metric-label">Squad Grade</span>
          <div class="grade-letter">${esc(res.grade || "--")}</div>
          <span class="meta-inline num">${esc(squadRating)} / 100</span>
        </div>
        <div>
          <div class="stat-grid-4">
            <div><span>Projected Score (XI, 2x C)</span><strong class="num">${esc(squadXpts)} xPts</strong></div>
            <div><span>Sell Value + Bank</span><strong class="num">£${Number(sellVal || 0).toFixed(1)}m (£${Number(bankVal || 0).toFixed(1)}m ITB)</strong></div>
            <div><span>Recommended Captain</span><strong>${esc(recCapLabel)}</strong></div>
            <div><span>Recommended Chip</span><strong>${esc(recChip)}</strong></div>
          </div>
          ${barsHtml}
        </div>
      </div>
      ${
        (res.insights || []).length
          ? `<ul class="body-list" style="margin-top:16px;">${res.insights.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`
          : ""
      }
      <p id="teamScorecardStatus" class="status-note" role="status" aria-live="polite"></p>
    </section>

    <section class="section-block">
      <div class="section-header">
        <h2 style="display:inline-flex;align-items:center;gap:8px;">${iconSvg("i-football", "ic")}<span>Your Pitch &amp; Bench · ${esc(formation)}</span></h2>
      </div>
      ${renderPitchAndBench(teamXi, teamBench, {
        captainId: res.captain_id ?? (typeof recCap === "object" ? recCap?.id : null),
        viceId: res.vice_id,
        formationLabel: formation,
      })}
    </section>

    <section class="section-block">
      <div class="section-header">
        <h2>5-Gameweek Transfer Suggestions</h2>
        <div class="segmented-control" role="tablist">
          <button type="button" class="seg-tab" role="tab" aria-selected="${TRANSFER_PLAN_MODE === "combined"}" onclick="setTransferPlanMode('combined')">Combined Plan</button>
          <button type="button" class="seg-tab" role="tab" aria-selected="${TRANSFER_PLAN_MODE === "pick_one"}" onclick="setTransferPlanMode('pick_one')">Pick One</button>
        </div>
      </div>
      ${movesHtml}
    </section>

    <div class="two-col">
      <section class="section-block">
        <h2>Chip Advisor · ${esc(recChip)}</h2>
        ${chipAdviceText ? `<p class="body-muted" style="margin-top:8px;">${esc(chipAdviceText)}</p>` : ""}
        <div class="chip-summary">
          <div><strong>Available:</strong> ${chipsData.available.length ? chipsData.available.map(esc).join(", ") : "None remaining"}</div>
          <div><strong>Used:</strong> ${chipsData.used.length ? chipsData.used.map(esc).join(", ") : "None used yet"}</div>
        </div>
      </section>

      <section class="section-block">
        <h2>Mini-Leagues</h2>
        ${leaguesHtml}
        <form class="inline-form" onsubmit="event.preventDefault(); inspectMiniLeague();">
          <label for="customLeagueIdInput" class="sr-only">Mini-League ID</label>
          <input id="customLeagueIdInput" class="input" type="text" inputmode="numeric" placeholder="Enter League ID" />
          <button type="submit" class="btn btn-secondary">Load League</button>
        </form>
        <div id="miniLeagueDetail" style="margin-top:12px;"></div>
      </section>
    </div>`;
}

async function analyzeMyTeam() {
  const tid = (byId("teamIdInput")?.value || TEAM_ID || "").trim();
  const status = byId("myTeamStatus");
  if (!tid || !/^\d+$/.test(tid)) {
    if (status) status.textContent = "Please enter a valid numeric FPL Team ID.";
    return;
  }
  TEAM_ID = tid;
  writeStorage("chipped_team_id", TEAM_ID);
  if (status) status.textContent = "Grading your squad, 5-GW transfers, and mini-leagues...";

  try {
    const res = await fetchJson(`/api/my-team/${encodeURIComponent(tid)}${buildAuthQuery()}`);
    const hasTeamData = Boolean(
      res &&
        (res.ok === true ||
          res.team_name ||
          res.starters ||
          res.xi ||
          res.squad)
    );
    if (!hasTeamData) {
      if (status) {
        status.textContent =
          res?.error ||
          res?.detail ||
          "Sign in with Google or unlock Pro to analyze your FPL squad.";
      }
      if (res?.status === 401 || res?.detail === "Sign in required" || res?.auth_required) {
        openSignInModal("rate");
      } else if (res?.status === 402 || res?.status === 403 || (res?.locked && !isFreeMode())) {
        onUnlockPro();
      }
      return;
    }
    if (status) status.textContent = "";
    LAST_TEAM_REPORT = res;
    renderMyTeamReport(res);
  } catch (_) {
    if (status) status.textContent = "Network error loading FPL team.";
  }
}

function extractLeagueStandings(res) {
  if (!res || typeof res !== "object") return [];
  if (Array.isArray(res)) return res;

  const directKeys = [
    "standings",
    "results",
    "rows",
    "entries",
    "top_standings",
    "top_entries",
    "top_50",
    "managers",
    "teams",
    "leaderboard",
    "league_entries",
  ];
  for (const key of directKeys) {
    if (Array.isArray(res[key])) return res[key];
    if (res[key] && typeof res[key] === "object") {
      for (const sub of ["results", "entries", "rows", "standings", "items", "data"]) {
        if (Array.isArray(res[key][sub])) return res[key][sub];
      }
    }
  }

  // Deep scan up to 3 levels for any array of standing objects
  const queue = [res];
  let depth = 0;
  while (queue.length && depth < 3) {
    const nextQueue = [];
    for (const obj of queue) {
      if (!obj || typeof obj !== "object") continue;
      for (const val of Object.values(obj)) {
        if (
          Array.isArray(val) &&
          val.length > 0 &&
          val[0] &&
          typeof val[0] === "object" &&
          ("rank" in val[0] ||
            "entry_rank" in val[0] ||
            "entry_name" in val[0] ||
            "team_name" in val[0] ||
            "total" in val[0] ||
            "points" in val[0] ||
            "player_name" in val[0] ||
            "manager" in val[0])
        ) {
          return val;
        }
        if (val && typeof val === "object" && !Array.isArray(val)) {
          nextQueue.push(val);
        }
      }
    }
    queue.length = 0;
    queue.push(...nextQueue);
    depth += 1;
  }

  return [];
}

async function inspectMiniLeague(passedId = null) {
  const lid = String(passedId || byId("customLeagueIdInput")?.value || "").trim();
  const box = byId("miniLeagueDetail");
  if (!box || !lid) return;
  box.innerHTML = `<p class="meta-inline">Loading mini-league standings...</p>`;

  try {
    const res = await fetchJson(`/api/league/${encodeURIComponent(lid)}${buildAuthQuery({ team_id: TEAM_ID })}`);
    const standingsRaw = extractLeagueStandings(res);

    if (res?.ok === false && !standingsRaw.length) {
      box.innerHTML = `<p class="status-note">${esc(res.error || res.detail || "Could not load league.")}</p>`;
      return;
    }

    const leagueName =
      res?.league_name ||
      res?.league?.name ||
      res?.name ||
      `League ${lid}`;
    const sampleSize = res?.sample_size ?? standingsRaw.length;
    const rows = standingsRaw
      .map((r, idx) => {
        const rankVal = r.rank ?? r.entry_rank ?? r.last_rank ?? idx + 1;
        const teamVal = r.entry_name || r.team_name || r.team || r.name || r.entry || "Team";
        const mgrVal = r.player_name || r.manager || r.manager_name || "";
        const gwVal = r.event_total ?? r.gw_points ?? r.gw ?? r.event ?? "-";
        const totVal = r.total ?? r.total_points ?? r.points ?? "-";
        return `
          <tr>
            <td class="num">#${esc(rankVal)}</td>
            <td><strong>${esc(teamVal)}</strong>${mgrVal ? ` <span class="meta-inline">(${esc(mgrVal)})</span>` : ""}</td>
            <td class="num">${esc(gwVal)}</td>
            <td class="num"><strong>${esc(totVal)}</strong></td>
          </tr>`;
      })
      .join("");

    const debugNote =
      !rows && res && typeof res === "object"
        ? ` (keys: ${Object.keys(res).join(", ")})`
        : "";

    box.innerHTML = `
      <p class="meta-inline" style="margin-bottom:8px;"><strong>${esc(leagueName)}</strong> · Top ${esc(sampleSize)} shown</p>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Rank</th><th>Team</th><th class="num">GW</th><th class="num">Total</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="4" class="meta-inline">No standings returned.${esc(debugNote)}</td></tr>`}</tbody>
        </table>
      </div>`;
  } catch (_) {
    box.innerHTML = `<p class="status-note">Could not load mini-league standings.</p>`;
  }
}

function copyTeamScorecard() {
  if (!LAST_TEAM_REPORT) return;
  const r = LAST_TEAM_REPORT;
  const recCap = r.recommended_captain || r.captain || r.best_captain || null;
  const capName = typeof recCap === "string" ? recCap : recCap?.name || "N/A";
  const text = [
    `Rate My Team — ${r.team_name || "Squad"} (GW${r.gw ?? DASH?.gw ?? ""})`,
    `Grade ${r.grade || "--"} · ${r.squad_rating ?? r.rating ?? "--"}/100 (${r.squad_xpts ?? r.starting_xpts ?? "--"} xPts)`,
    `Captain: ${capName} | Chip: ${r.recommended_chip || r.chip || "Hold"}`,
    "chipped.co.ke",
  ].join("\n");

  const status = byId("teamScorecardStatus");
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(
      () => {
        if (status) status.textContent = "Copied Rate My Team scorecard.";
      },
      () => {
        if (status) status.textContent = text;
      }
    );
  } else if (status) {
    status.textContent = text;
  }
}

async function renderAccuracyView(container) {
  container.innerHTML = `
    <section class="stage-head">
      <div>
        <h1>Model Accuracy &amp; Track Record</h1>
        <p class="body-muted">Logged Gameweek captain recommendations compared against actual FPL returns.</p>
      </div>
    </section>
    <section class="section-block" id="accuracySlot">
      <p class="body-muted">Loading track record...</p>
    </section>`;

  try {
    const data = await fetchJson("/api/accuracy");
    const slot = byId("accuracySlot");
    if (!slot) return;
    const rows = (data.rows || [])
      .map(
        (r) => `
        <tr>
          <td class="num">GW ${esc(r.gw)}</td>
          <td><strong>${esc(r.player_name)}</strong></td>
          <td class="num">${esc(r.predicted_xpts)} xPts</td>
          <td class="num">${r.actual_points !== null && r.actual_points !== undefined ? `${esc(r.actual_points)} pts` : "Pending"}</td>
        </tr>`
      )
      .join("");

    slot.innerHTML = `
      <div class="stat-grid-4">
        <div><span>Settled Gameweeks</span><strong class="num">${esc(data.settled || 0)}</strong></div>
        <div><span>6+ Raw Points Hit Rate</span><strong class="num">${esc(data.hit_rate || 0)}%</strong></div>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>GW</th><th>Top Captain Pick</th><th class="num">Predicted</th><th class="num">Actual</th></tr></thead>
          <tbody>${rows || `<tr><td colspan="4" class="meta-inline">No settled Gameweeks logged yet.</td></tr>`}</tbody>
        </table>
      </div>`;
  } catch (_) {}
}

function renderGuideView(container) {
  const priceKes = DASH?.price_kes ?? 20;
  container.innerHTML = `
    <section class="stage-head">
      <div>
        <h1>How Chipped Works</h1>
        <p class="body-muted">Expected points modeling, Best XI optimization, and M-Pesa Gameweek Pro access.</p>
      </div>
    </section>

    <section class="section-block">
      <h2>Expected Points (xPts) Engine</h2>
      <ul class="body-list" style="margin-top:12px;">
        <li><strong>Minutes &amp; Role Baseline:</strong> Weights recent starts, appearance probability, and FPL injury/suspension flags.</li>
        <li><strong>Underlying Threat &amp; Creativity:</strong> Combines expected goals (xG), expected assists (xA), ICT index, and bonus point potential.</li>
        <li><strong>Fixture Difficulty Adjustment:</strong> Scales attacking and clean-sheet probabilities using home/away strength and official FDR ratings.</li>
        <li><strong>Best XI Solver:</strong> Evaluates valid FPL formations (3-4-3, 3-5-2, 4-3-3, 4-4-2, 4-5-1, 5-3-2, 5-4-1) within £100.0m and max 3 players per club.</li>
      </ul>
      <p class="attribution-note">Gameweek Pro unlocks full Best XI picks, differentials, captain rankings, and Rate My Team transfer plans for <strong>KES ${esc(priceKes)}</strong> via M-Pesa.</p>
    </section>`;
}

async function renderChangelogView(container) {
  container.innerHTML = `
    <section class="stage-head">
      <div>
        <h1>Changelog</h1>
        <p class="body-muted">Recent updates to Chipped FPL models and features.</p>
      </div>
    </section>
    <section class="section-block" id="changelogSlot">
      <p class="body-muted">Loading changelog...</p>
    </section>`;

  try {
    const data = await fetchJson("/api/changelog");
    const slot = byId("changelogSlot");
    if (!slot) return;
    slot.innerHTML = (data.entries || [])
      .map(
        (e) => `
        <div class="changelog-entry">
          <div class="section-header">
            <h3>${esc(e.version)} — ${esc(e.title)}</h3>
            <span class="meta-inline">${esc(e.date)}</span>
          </div>
          <ul class="body-list">${(e.items || []).map((item) => `<li>${esc(item)}</li>`).join("")}</ul>
        </div>`
      )
      .join("") || `<p class="body-muted">No changelog entries available.</p>`;
  } catch (_) {}
}

function renderPrivacyView(container) {
  container.innerHTML = `
    <section class="stage-head">
      <div>
        <h1>Privacy &amp; Data</h1>
        <p class="body-muted">Minimal data storage for Gameweek passes and saved FPL preferences.</p>
      </div>
    </section>
    <section class="section-block">
      <ul class="body-list">
        <li><strong>M-Pesa Verification:</strong> Your phone number and payment reference are used solely to verify your Gameweek Pro pass and restore access across sessions.</li>
        <li><strong>Public FPL Data:</strong> Entering your FPL Team ID reads publicly available squad and mini-league standings from the official Fantasy Premier League API.</li>
        <li><strong>Optional Google Sign-In:</strong> Used only to sync your saved Team ID and M-Pesa pass across devices.</li>
      </ul>
    </section>`;
}

function updateNavOverflowMasks() {
  const nav = byId("navLinks");
  if (!nav) return;
  const maxScroll = nav.scrollWidth - nav.clientWidth;
  nav.classList.toggle("no-overflow", maxScroll <= 2);
  nav.classList.toggle("scrolled-start", nav.scrollLeft > 4);
  nav.classList.toggle("at-end", maxScroll > 2 && nav.scrollLeft >= maxScroll - 4);
}

function renderView(routeName, pushHistory = true) {
  const route = ROUTES[routeName] ? routeName : "hub";
  ACTIVE_ROUTE = route;

  if (pushHistory) {
    const nextPath = ROUTES[route];
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ route }, "", nextPath);
    }
  }

  document.querySelectorAll(".nav-btn").forEach((btn) => {
    const isMatch = btn.getAttribute("data-route") === route;
    btn.classList.toggle("active", isMatch);
    if (isMatch) {
      btn.scrollIntoView({ behavior: "auto", inline: "center", block: "nearest" });
    }
  });

  updateNavOverflowMasks();

  const container = byId("viewContainer");
  if (!container) return;

  if (route === "hub") renderHubView(container);
  else if (route === "squad") renderSquadView(container);
  else if (route === "captains") renderCaptainsView(container);
  else if (route === "prices") renderPricesView(container);
  else if (route === "players") renderPlayersView(container);
  else if (route === "fixtures") renderFixturesView(container);
  else if (route === "my-team") renderMyTeamView(container);
  else if (route === "scout") renderScoutView(container);
  else if (route === "accuracy") renderAccuracyView(container);
  else if (route === "how-it-works") renderGuideView(container);
  else if (route === "changelog") renderChangelogView(container);
  else if (route === "privacy") renderPrivacyView(container);

  if (pushHistory) {
    window.scrollTo({ top: 0, behavior: "auto" });
  }
}

async function loadDashboard() {
  try {
    const raw = await fetchJson(`/api/dashboard${buildAuthQuery()}`);
    DASH = normalizeDashboard(raw);
  } catch (_) {
    syncHeaderChrome();
    return;
  }

  syncHeaderChrome();
  renderView(ACTIVE_ROUTE, false);
}

window.addEventListener(
  "scroll",
  () => {
    const topbar = byId("topbar");
    if (topbar) topbar.classList.toggle("scrolled", window.scrollY > 8);

    const fab = byId("themeFab");
    if (fab) {
      fab.classList.add("is-scrolling");
      clearTimeout(fabTimer);
      fabTimer = setTimeout(() => fab.classList.remove("is-scrolling"), 600);
    }
  },
  { passive: true }
);

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeModals();
});

window.addEventListener("popstate", () => {
  const route = PATH_TO_ROUTE[window.location.pathname] || "hub";
  renderView(route, false);
});

document.addEventListener("DOMContentLoaded", () => {
  applyTheme(getTheme(), false);

  const nav = byId("navLinks");
  if (nav) {
    nav.addEventListener("scroll", updateNavOverflowMasks, { passive: true });
    window.addEventListener("resize", updateNavOverflowMasks, { passive: true });
    updateNavOverflowMasks();
  }

  const initialRoute = PATH_TO_ROUTE[window.location.pathname] || "hub";
  renderView(initialRoute, false);
  loadAuthSession();
  loadDashboard();
});