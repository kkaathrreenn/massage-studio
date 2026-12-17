/**
 * Admin cabinet (Supabase-backed).
 * Auth + schedule/bookings/services/promos/reviews management.
 */

const SLOT_TIMES = ["12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "20:30"];
const WEEKDAYS_SHORT_RU = ["??", "??", "??", "??", "??", "??", "??"];
const MONTHS_RU_GENITIVE = ["??????","???????","?????","??????","???","????","????","???????","????????","???????","??????","???????"];
const MONTHS_RU_NOMINATIVE = ["??????","???????","????","??????","???","????","????","??????","????????","???????","??????","???????"];
const DEMO_TODAY_ISO = toISODateLocal(new Date());

const studioClient = window.createStudioSupabase?.();

const state = {
  activeTab: "schedule",
  monthCursor: { year: new Date().getFullYear(), month: new Date().getMonth() },
  scheduleAvailability: {}, // key YYYY-MM-DD|HH:MM -> boolean
  scheduleDirty: false,
  scheduleLoadedMonthKey: "",
  bookings: [],
  bookingFilter: "all",
  services: [],
  promos: [],
  reviews: [],
  savedSnapshots: { services: "", promos: "", reviews: "" },
  deletedServiceIds: [],
  deletedPromoIds: [],
  deletedReviewIds: [],
  currentUser: null,
};

const $ = (id) => document.getElementById(id);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function pad2(n) { return String(n).padStart(2, "0"); }
function toISODateLocal(date) { return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate()); }
function parseISODateLocal(iso) { const [y, m, d] = String(iso).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); }
function getDaysInMonth(year, monthIndex) { return new Date(year, monthIndex + 1, 0).getDate(); }
function formatMonthLabel(year, monthIndex) { return MONTHS_RU_NOMINATIVE[monthIndex] + " " + year + " ?."; }
function formatHumanDate(isoDate) { const d = parseISODateLocal(isoDate); return d.getDate() + " " + MONTHS_RU_GENITIVE[d.getMonth()] + ", " + WEEKDAYS_SHORT_RU[d.getDay()]; }
function formatHumanDateShort(isoDate) { const d = parseISODateLocal(isoDate); return d.getDate() + " " + MONTHS_RU_GENITIVE[d.getMonth()]; }
function slotKey(date, time) { return date + "|" + time; }
function getSlotIndex(time) { return SLOT_TIMES.indexOf(time); }
function getTimeByIndex(index) { return SLOT_TIMES[index] || null; }
function compareISODate(a, b) { return String(a).localeCompare(String(b)); }
function isUpcomingBooking(booking) { return compareISODate(booking.date, DEMO_TODAY_ISO) >= 0; }
function escapeHtml(value) { return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
function uid(prefix) { return prefix + "-" + Math.random().toString(36).slice(2, 8) + "-" + Date.now().toString(36).slice(-4); }
function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
function formatPriceInputValue(value) { if (value === "" || value === null || value === undefined) return ""; const num = Number(value); return Number.isFinite(num) ? String(num) : String(value); }

function ensureClient() {
  if (!studioClient) throw new Error("Supabase ?? ???????????????. ????????? supabase.js ? ??????????? ????????.");
  return studioClient;
}
function showToast(message) {
  const toast = $("toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("is-visible");
  window.clearTimeout(showToast._timer);
  showToast._timer = window.setTimeout(() => { toast.classList.remove("is-visible"); }, 2600);
}
function showError(prefix, error) {
  console.error(prefix, error);
  const msg = (error && error.message) ? error.message : String(error || "??????????? ??????");
  showToast(prefix + ": " + msg);
}

function normalizeContact(contactRaw) {
  const raw = String(contactRaw || "").trim();
  if (!raw) return { type: "empty", display: "?", href: "", copyValue: "" };
  const tgHandleMatch = raw.match(/^@([a-zA-Z0-9_]{4,})$/);
  if (tgHandleMatch) { const handle = tgHandleMatch[1]; return { type: "telegram", display: "@" + handle, href: "https://t.me/" + handle, copyValue: "@" + handle }; }
  const tgLinkMatch = raw.match(/^(?:https?:\/\/)?t\.me\/([a-zA-Z0-9_]{4,})\/?$/i);
  if (tgLinkMatch) { const handle = tgLinkMatch[1]; return { type: "telegram", display: "@" + handle, href: "https://t.me/" + handle, copyValue: "@" + handle }; }
  const phoneLike = raw.replace(/[^\d+]/g, "");
  if (phoneLike.length >= 10 && /^[+\d\s()\-]+$/.test(raw)) return { type: "phone", display: raw, href: "tel:" + phoneLike, copyValue: raw };
  if (/^https?:\/\//i.test(raw)) return { type: "link", display: raw, href: raw, copyValue: raw };
  return { type: "text", display: raw, href: "", copyValue: raw };
}
async function copyToClipboard(text) {
  const value = String(text || "");
  if (!value) return false;
  try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(value); return true; } } catch (_) {}
  const textarea = document.createElement("textarea");
  textarea.value = value; textarea.setAttribute("readonly", ""); textarea.style.position = "absolute"; textarea.style.left = "-9999px";
  document.body.appendChild(textarea); textarea.select();
  let ok = false; try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
  document.body.removeChild(textarea); return ok;
}

function getMonthRange(year, monthIndex) {
  const start = toISODateLocal(new Date(year, monthIndex, 1));
  const end = toISODateLocal(new Date(year, monthIndex + 1, 0));
  return { start, end };
}
function normalizeSlotsArray(arr) {
  const set = new Set((Array.isArray(arr) ? arr : []).map((x) => String(x)));
  return SLOT_TIMES.filter((t) => set.has(t));
}

/* AUTH */
async function checkIsAdmin(userId) {
  const client = ensureClient();
  const { data, error } = await client.from("admin_users").select("user_id").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return Boolean(data && data.user_id);
}
function showLogin(message) {
  const panel = $("loginPanel") || $("adminLogin");
  const content = $("adminContent") || $("adminApp");
  const logoutBtn = $("logoutBtn");
  if (panel) panel.hidden = false;
  if (content) content.hidden = true;
  if (logoutBtn) logoutBtn.hidden = true;
  const err = $("loginMessage") || $("adminLoginError");
  if (err) err.textContent = message || "";
}
function showAdmin() {
  const panel = $("loginPanel") || $("adminLogin");
  const content = $("adminContent") || $("adminApp");
  const logoutBtn = $("logoutBtn");
  if (panel) panel.hidden = true;
  if (content) content.hidden = false;
  if (logoutBtn) logoutBtn.hidden = false;
  const err = $("loginMessage") || $("adminLoginError");
  if (err) err.textContent = "";
}
async function restoreSession() {
  const client = ensureClient();
  const { data, error } = await client.auth.getSession();
  if (error) throw error;
  const user = data && data.session ? data.session.user : null;
  if (!user) { showLogin(""); return false; }
  const isAdmin = await checkIsAdmin(user.id);
  if (!isAdmin) {
    await client.auth.signOut();
    showLogin("???? ??????? ?? ?????? ? admin_users.");
    return false;
  }
  state.currentUser = user;
  showAdmin();
  return true;
}
async function handleLoginSubmit(event) {
  event.preventDefault();
  const errEl = $("loginMessage") || $("adminLoginError");
  if (errEl) errEl.textContent = "";
  try {
    const client = ensureClient();
    const email = $("adminEmail").value.trim();
    const password = $("adminPassword").value;
    const { data, error } = await client.auth.signInWithPassword({ email, password });
    if (error) throw error;
    const user = data && data.user ? data.user : (data && data.session ? data.session.user : null);
    if (!user) throw new Error("?? ??????? ???????? ???????????? ????? ?????.");
    const isAdmin = await checkIsAdmin(user.id);
    if (!isAdmin) {
      await client.auth.signOut();
      if (errEl) errEl.textContent = "???? ??????? ?? ???????? ???????????????.";
      return;
    }
    state.currentUser = user;
    showAdmin();
    await loadAllAdminData();
    showToast("???? ????????");
  } catch (e) {
    console.error(e);
    if (errEl) errEl.textContent = "?????? ?????: " + (e && e.message ? e.message : "??????????? ??????");
  }
}
async function handleLogout() {
  try {
    const client = ensureClient();
    await client.auth.signOut();
  } catch (e) {
    console.error(e);
  } finally {
    state.currentUser = null;
    showLogin("");
  }
}

/* SCHEDULE */
function monthKey(year, month) { return year + "-" + pad2(month + 1); }
function setSlotAvailability(date, time, isFree) { state.scheduleAvailability[slotKey(date, time)] = Boolean(isFree); }
function getSlotAvailability(date, time) { const key = slotKey(date, time); if (typeof state.scheduleAvailability[key] === "boolean") return state.scheduleAvailability[key]; return false; }
function buildEmptyMonthAvailability(year, monthIndex) {
  const daysInMonth = getDaysInMonth(year, monthIndex);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = toISODateLocal(new Date(year, monthIndex, day));
    SLOT_TIMES.forEach((time) => { state.scheduleAvailability[slotKey(iso, time)] = false; });
  }
}
async function loadScheduleMonth(year, monthIndex) {
  const client = ensureClient();
  const { start, end } = getMonthRange(year, monthIndex);
  const { data, error } = await client.from("schedule_days").select("day, available_slots").gte("day", start).lte("day", end).order("day", { ascending: true });
  if (error) throw error;
  buildEmptyMonthAvailability(year, monthIndex);
  (data || []).forEach((row) => {
    const free = new Set(normalizeSlotsArray(row.available_slots));
    SLOT_TIMES.forEach((time) => { setSlotAvailability(row.day, time, free.has(time)); });
  });
  state.scheduleLoadedMonthKey = monthKey(year, monthIndex);
  setScheduleDirty(false);
}
function renderScheduleMatrix() {
  const { year, month } = state.monthCursor;
  $("monthLabel").textContent = formatMonthLabel(year, month);
  const daysInMonth = getDaysInMonth(year, month);
  const dayHeaders = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, month, day);
    const iso = toISODateLocal(date);
    const weekday = WEEKDAYS_SHORT_RU[date.getDay()];
    const weekendClass = (date.getDay() === 0 || date.getDay() === 6) ? " is-weekend" : "";
    dayHeaders.push('<th class="schedule-matrix__day' + weekendClass + '" scope="col"><span class="schedule-matrix__day-num">' + pad2(day) + '</span><span class="schedule-matrix__day-week">' + weekday + '</span></th>');
  }
  const rowsHtml = SLOT_TIMES.map((time) => {
    const cells = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = toISODateLocal(new Date(year, month, day));
      const checked = getSlotAvailability(iso, time);
      const checkboxId = "slot-" + iso + "-" + time.replace(":", "");
      cells.push('<td class="schedule-matrix__cell"><div class="schedule-matrix__cell-inner"><label class="slot-check" for="' + checkboxId + '" title="' + escapeHtml(formatHumanDate(iso)) + ', ' + time + '"><input class="slot-checkbox" type="checkbox" id="' + checkboxId + '" data-date="' + iso + '" data-time="' + time + '" ' + (checked ? "checked" : "") + ' aria-label="' + escapeHtml(formatHumanDate(iso)) + ' ' + time + '"><span class="slot-checkbox__ui" aria-hidden="true"><svg width="10" height="8" viewBox="0 0 10 8" fill="none"><path d="M1 4l2.2 2.2L9 1" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span></label></div></td>');
    }
    return '<tr><th class="schedule-matrix__time" scope="row">' + time + '</th>' + cells.join("") + '</tr>';
  }).join("");
  $("scheduleMatrix").innerHTML = '<thead><tr><th class="schedule-matrix__corner" scope="col">?????</th>' + dayHeaders.join("") + '</tr></thead><tbody>' + rowsHtml + '</tbody>';
}
function setScheduleDirty(isDirty) {
  state.scheduleDirty = Boolean(isDirty);
  const status = $("scheduleSaveStatus");
  const text = status ? status.querySelector(".save-status__text") : null;
  if (status) { status.classList.toggle("is-dirty", state.scheduleDirty); status.classList.toggle("is-saved", !state.scheduleDirty); }
  if (text) text.textContent = state.scheduleDirty ? "???? ????????????? ?????????" : "??? ????????? ?????????";
}
function handleScheduleMatrixChange(event) {
  const checkbox = event.target.closest(".slot-checkbox");
  if (!checkbox) return;
  const date = checkbox.dataset.date;
  const time = checkbox.dataset.time;
  if (!date || !time) return;
  setSlotAvailability(date, time, checkbox.checked);
  setScheduleDirty(true);
}
async function saveScheduleChanges() {
  try {
    const client = ensureClient();
    const { year, month } = state.monthCursor;
    const daysInMonth = getDaysInMonth(year, month);
    const rows = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = toISODateLocal(new Date(year, month, day));
      const availableSlots = SLOT_TIMES.filter((time) => getSlotAvailability(iso, time));
      rows.push({ day: iso, available_slots: availableSlots, updated_at: new Date().toISOString() });
    }
    const { error } = await client.from("schedule_days").upsert(rows, { onConflict: "day" });
    if (error) throw error;
    setScheduleDirty(false);
    showToast("?????????? ?????????");
  } catch (e) {
    showError("?? ??????? ????????? ??????????", e);
  }
}
async function changeMonth(delta) {
  if (state.scheduleDirty) {
    const ok = window.confirm("???? ????????????? ????????? ? ??????????. ??????????? ????? ??? ???????????");
    if (!ok) return;
  }
  const next = new Date(state.monthCursor.year, state.monthCursor.month + delta, 1);
  state.monthCursor = { year: next.getFullYear(), month: next.getMonth() };
  try {
    await loadScheduleMonth(state.monthCursor.year, state.monthCursor.month);
    renderScheduleMatrix();
  } catch (e) {
    showError("?? ??????? ????????? ??????????", e);
  }
}

/* BOOKINGS */
function mapBookingRow(row) {
  const isCouple = Boolean(row.is_for_two);
  const hasSecond = isCouple && row.second_slot_time;
  return {
    id: String(row.id),
    date: row.slot_date,
    time: row.slot_time,
    secondTime: row.second_slot_time || null,
    durationSlots: hasSecond ? 2 : 1,
    isCouple,
    guest1: row.guest1_name || "",
    guest2: row.guest2_name || "",
    service: row.service_title || "",
    contact: row.contact || "",
    comment: row.comment || "",
  };
}
async function loadBookings() {
  const client = ensureClient();
  const { data, error } = await client.from("bookings").select("*").order("slot_date", { ascending: true }).order("slot_time", { ascending: true }).order("id", { ascending: true });
  if (error) throw error;
  state.bookings = (data || []).map(mapBookingRow);
}
function getFilteredBookings() {
  const items = state.bookings.slice().sort((a, b) => {
    const dateCmp = compareISODate(a.date, b.date);
    if (dateCmp !== 0) return dateCmp;
    return (getSlotIndex(a.time) - getSlotIndex(b.time)) || String(a.id).localeCompare(String(b.id));
  });
  if (state.bookingFilter === "upcoming") return items.filter(isUpcomingBooking);
  if (state.bookingFilter === "couple") return items.filter((b) => b.isCouple);
  return items;
}
function updateBookingsBadge() { const el = $("bookingsCountBadge"); if (el) el.textContent = String(state.bookings.length); }
function getBookingTimeRangeLabel(booking) {
  if (booking.isCouple && booking.secondTime) return booking.time + " ? " + booking.secondTime;
  if (booking.isCouple && Number(booking.durationSlots) > 1) {
    const startIndex = getSlotIndex(booking.time);
    const afterNext = getTimeByIndex(startIndex + 2);
    if (afterNext) return booking.time + " ? " + afterNext;
  }
  return booking.time;
}
function renderBookings() {
  const container = $("bookingsList");
  const bookings = getFilteredBookings();
  updateBookingsBadge();
  if (!bookings.length) {
    const emptyText = state.bookingFilter === "all" ? "???? ??? ???????." : "?? ?????????? ??????? ??????? ???.";
    container.innerHTML = '<div class="empty-state">' + escapeHtml(emptyText) + '</div>';
    return;
  }
  container.innerHTML = bookings.map((booking) => {
    const dateLabel = formatHumanDate(booking.date);
    const timeLabel = getBookingTimeRangeLabel(booking);
    const coupleBadge = booking.isCouple ? '<span class="badge badge--couple">??? ?????</span>' : '';
    const typeBadge = booking.isCouple ? '' : '<span class="badge badge--muted">????????? ??????</span>';
    const guestsValue = booking.isCouple ? '????? 1: ' + (booking.guest1 || '?') + '\n????? 2: ' + (booking.guest2 || '?') : (booking.guest1 || '?');
    const contact = normalizeContact(booking.contact);
    let contactHtml = '<span class="booking-field__value">' + escapeHtml(contact.display) + '</span>';
    if (contact.type === "telegram" || contact.type === "phone" || contact.type === "link") {
      const safeHref = escapeHtml(contact.href);
      const linkAttrs = (contact.type === "telegram" || contact.type === "link") ? ' target="_blank" rel="noopener noreferrer"' : '';
      contactHtml = '<div class="contact-row"><a class="contact-link" href="' + safeHref + '"' + linkAttrs + '>' + escapeHtml(contact.display) + '</a>' +
        '<button class="copy-btn" type="button" data-copy="' + escapeHtml(contact.copyValue) + '" aria-label="??????????? ???????">' +
        '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M7 15H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v1" stroke="currentColor" stroke-width="1.5"/></svg>' +
        '<span>???????????</span></button></div>';
    } else if (contact.type === "text") {
      contactHtml = '<div class="contact-row"><span class="booking-field__value">' + escapeHtml(contact.display) + '</span><button class="copy-btn" type="button" data-copy="' + escapeHtml(contact.copyValue) + '"><span>???????????</span></button></div>';
    }
    const commentBlock = booking.comment && booking.comment.trim()
      ? '<div class="booking-card__comment"><span class="booking-card__comment-label">???????????</span><p class="booking-card__comment-text">' + escapeHtml(booking.comment) + '</p></div>'
      : '';
    return '' +
      '<article class="booking-card" data-booking-id="' + escapeHtml(booking.id) + '">' +
        '<div class="booking-card__top">' +
          '<div class="booking-card__datetime">' +
            '<p class="booking-card__date">' + escapeHtml(dateLabel) + ' ? ' + escapeHtml(timeLabel) + '</p>' +
            '<div class="booking-card__meta">' + coupleBadge + typeBadge + '<span class="booking-card__id">#' + escapeHtml(booking.id) + '</span></div>' +
          '</div>' +
          '<div class="booking-card__actions-top"><button class="btn btn--secondary" type="button" data-action="cancel-booking" data-booking-id="' + escapeHtml(booking.id) + '">???????? ??????</button></div>' +
        '</div>' +
        '<div class="booking-card__grid">' +
          '<div class="booking-field"><span class="booking-field__label">' + (booking.isCouple ? '?????' : '???') + '</span><div class="booking-field__value booking-field__value--strong">' + escapeHtml(guestsValue) + '</div></div>' +
          '<div class="booking-field"><span class="booking-field__label">??????</span><div class="booking-field__value">' + escapeHtml(booking.service || '?') + '</div></div>' +
          '<div class="booking-field"><span class="booking-field__label">?????? ?????</span><div class="booking-field__value">' + contactHtml + '</div></div>' +
        '</div>' +
        commentBlock +
      '</article>';
  }).join("");
}
function setBookingFilter(filter) {
  state.bookingFilter = filter;
  $$('.filter-btn[data-booking-filter]').forEach((btn) => { const isActive = btn.dataset.bookingFilter === filter; btn.classList.toggle('is-active', isActive); btn.setAttribute('aria-pressed', String(isActive)); });
  renderBookings();
}
async function cancelBooking(bookingId) {
  const booking = state.bookings.find((item) => item.id === bookingId);
  if (!booking) return;
  const label = formatHumanDateShort(booking.date) + ', ' + getBookingTimeRangeLabel(booking);
  const who = booking.isCouple ? (booking.guest1 + ' / ' + booking.guest2) : booking.guest1;
  const ok = window.confirm('???????? ???????\n\n' + label + '\n' + who);
  if (!ok) return;
  try {
    const client = ensureClient();
    const { error: delErr } = await client.from("bookings").delete().eq("id", Number(booking.id));
    if (delErr) throw delErr;

    const timesToRestore = [booking.time];
    if (booking.isCouple && booking.secondTime) timesToRestore.push(booking.secondTime);
    else if (booking.isCouple && Number(booking.durationSlots) > 1) {
      const next = getTimeByIndex(getSlotIndex(booking.time) + 1);
      if (next) timesToRestore.push(next);
    }

    const { data: dayRow, error: readErr } = await client.from("schedule_days").select("available_slots").eq("day", booking.date).maybeSingle();
    if (readErr) throw readErr;
    const set = new Set(normalizeSlotsArray(dayRow && dayRow.available_slots));
    timesToRestore.forEach((t) => { if (t) set.add(t); });
    const merged = SLOT_TIMES.filter((t) => set.has(t));
    const { error: upErr } = await client.from("schedule_days").upsert({ day: booking.date, available_slots: merged, updated_at: new Date().toISOString() }, { onConflict: "day" });
    if (upErr) throw upErr;

    state.bookings = state.bookings.filter((item) => item.id !== bookingId);
    renderBookings();
    // refresh schedule matrix if same month is visible
    const d = parseISODateLocal(booking.date);
    if (d.getFullYear() === state.monthCursor.year && d.getMonth() === state.monthCursor.month) {
      timesToRestore.forEach((t) => { if (t) setSlotAvailability(booking.date, t, true); });
      renderScheduleMatrix();
      setScheduleDirty(false); // already saved to DB
    }
    showToast("?????? ????????, ???? ??????????");
  } catch (e) {
    showError("?? ??????? ???????? ??????", e);
  }
}
async function handleBookingsListClick(event) {
  const copyBtn = event.target.closest("[data-copy]");
  if (copyBtn) {
    const value = copyBtn.getAttribute("data-copy") || "";
    const ok = await copyToClipboard(value);
    if (ok) {
      copyBtn.classList.add("copied");
      const label = copyBtn.querySelector("span");
      const original = label ? label.textContent : "";
      if (label) label.textContent = "???????????";
      window.setTimeout(() => { copyBtn.classList.remove("copied"); if (label) label.textContent = original || "???????????"; }, 1200);
    } else { showToast("?? ??????? ???????????"); }
    return;
  }
  const cancelBtn = event.target.closest('[data-action="cancel-booking"]');
  if (cancelBtn) { const bookingId = cancelBtn.dataset.bookingId; if (bookingId) await cancelBooking(bookingId); }
}

/* SERVICES */
function mapServiceRow(row) { return { id: String(row.id), dbId: row.id, name: row.title || "", duration: row.duration || "", price: row.price ?? "", sort_order: row.sort_order ?? 0 }; }
async function loadServices() {
  const client = ensureClient();
  const { data, error } = await client.from("services").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true });
  if (error) throw error;
  state.services = (data || []).map(mapServiceRow);
  state.deletedServiceIds = [];
  state.savedSnapshots.services = snapshotServices();
}
function renderServicesEditor() {
  const container = $("servicesEditor");
  if (!state.services.length) { container.innerHTML = '<div class="empty-state">????? ???? ???. ???????? ?????? ??????.</div>'; return; }
  container.innerHTML = state.services.map((service) => '' +
    '<div class="service-row" data-service-id="' + escapeHtml(service.id) + '">' +
      '<div class="service-row__field"><label class="field-label sr-only" for="svc-name-' + escapeHtml(service.id) + '">???????? ??????</label>' +
      '<input class="input input--sm" type="text" id="svc-name-' + escapeHtml(service.id) + '" data-service-id="' + escapeHtml(service.id) + '" data-field="name" value="' + escapeHtml(service.name) + '" placeholder="???????? ??????"></div>' +
      '<div class="service-row__field"><label class="field-label sr-only" for="svc-duration-' + escapeHtml(service.id) + '">????????????</label>' +
      '<input class="input input--sm" type="text" id="svc-duration-' + escapeHtml(service.id) + '" data-service-id="' + escapeHtml(service.id) + '" data-field="duration" value="' + escapeHtml(service.duration) + '" placeholder="????????, 60 ???"></div>' +
      '<div class="service-row__field"><label class="field-label sr-only" for="svc-price-' + escapeHtml(service.id) + '">????</label>' +
      '<input class="input input--sm" type="number" min="0" step="50" id="svc-price-' + escapeHtml(service.id) + '" data-service-id="' + escapeHtml(service.id) + '" data-field="price" value="' + escapeHtml(formatPriceInputValue(service.price)) + '" placeholder="3000"></div>' +
      '<div class="service-row__actions"><button class="icon-btn icon-btn--danger" type="button" data-action="delete-service" data-service-id="' + escapeHtml(service.id) + '" aria-label="??????? ??????" title="??????? ??????">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M9 7V5h6v2M7 7l1 12h8l1-12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 11v5M14 11v5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></div>' +
    '</div>'
  ).join("");
}
function addService() {
  state.services.push({ id: uid("new-svc"), dbId: null, name: "", duration: "", price: "", sort_order: state.services.length });
  renderServicesEditor(); markServicesDirty();
  const last = state.services[state.services.length - 1];
  const el = document.getElementById("svc-name-" + last.id);
  if (el) el.focus();
}
function deleteService(serviceId) {
  const service = state.services.find((s) => s.id === serviceId);
  if (!service) return;
  const name = service.name ? '"' + service.name + '"' : "??? ??????";
  if (!window.confirm("??????? " + name + "?")) return;
  if (service.dbId != null) state.deletedServiceIds.push(service.dbId);
  state.services = state.services.filter((s) => s.id !== serviceId);
  renderServicesEditor(); markServicesDirty();
}
function updateServiceField(serviceId, field, value) {
  const service = state.services.find((s) => s.id === serviceId);
  if (!service) return;
  if (field === "price") service.price = value === "" ? "" : Number(value);
  else service[field] = value;
  markServicesDirty();
}
function markServicesDirty() { $("servicesSaveHint").textContent = snapshotServices() === state.savedSnapshots.services ? "" : "???? ????????????? ?????????"; }
function snapshotServices() { return JSON.stringify({ services: state.services, deleted: state.deletedServiceIds }); }
async function saveServices() {
  try {
    const client = ensureClient();
    // delete removed
    if (state.deletedServiceIds.length) {
      const { error } = await client.from("services").delete().in("id", state.deletedServiceIds);
      if (error) throw error;
    }
    // upsert/update existing and insert new
    for (let i = 0; i < state.services.length; i += 1) {
      const s = state.services[i];
      const payload = { title: String(s.name || "").trim(), duration: String(s.duration || "").trim(), price: s.price === "" || s.price === null || s.price === undefined ? 0 : Number(s.price), sort_order: i };
      if (s.dbId != null) {
        const { error } = await client.from("services").update(payload).eq("id", s.dbId);
        if (error) throw error;
      } else {
        const { data, error } = await client.from("services").insert(payload).select("*").single();
        if (error) throw error;
        s.dbId = data.id; s.id = String(data.id);
      }
      s.name = payload.title; s.duration = payload.duration; s.price = payload.price; s.sort_order = i;
    }
    state.deletedServiceIds = [];
    state.savedSnapshots.services = snapshotServices();
    renderServicesEditor();
    $("servicesSaveHint").textContent = "?????????";
    showToast("?????? ?????????");
    window.setTimeout(() => { if ($("servicesSaveHint").textContent === "?????????") $("servicesSaveHint").textContent = ""; }, 2000);
  } catch (e) { showError("?? ??????? ????????? ??????", e); }
}

/* PROMOS */
function mapPromoRow(row) { return { id: String(row.id), dbId: row.id, title: row.title || "", text: row.description || "", sort_order: row.sort_order ?? 0 }; }
async function loadPromos() {
  const client = ensureClient();
  const { data, error } = await client.from("promos").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true });
  if (error) throw error;
  state.promos = (data || []).map(mapPromoRow);
  state.deletedPromoIds = [];
  state.savedSnapshots.promos = snapshotPromos();
}
function renderPromosEditor() {
  const container = $("promosEditor");
  if (!state.promos.length) { container.innerHTML = '<div class="empty-state">????? ???? ???. ???????? ?????? ?????.</div>'; return; }
  container.innerHTML = state.promos.map((promo, index) => '' +
    '<article class="promo-editor-card" data-promo-id="' + escapeHtml(promo.id) + '">' +
      '<div class="promo-editor-card__top">' +
        '<div class="promo-editor-card__title-wrap">' +
          '<p class="promo-editor-card__index">????? ' + (index + 1) + '</p>' +
          '<label class="field-label" for="promo-title-' + escapeHtml(promo.id) + '">????????? ?????</label>' +
          '<input class="input" type="text" id="promo-title-' + escapeHtml(promo.id) + '" data-promo-id="' + escapeHtml(promo.id) + '" data-field="title" value="' + escapeHtml(promo.title) + '" placeholder="????????: ?????? 10% ?? ?????? ?????????">' +
        '</div>' +
        '<button class="icon-btn icon-btn--danger" type="button" data-action="delete-promo" data-promo-id="' + escapeHtml(promo.id) + '" aria-label="??????? ?????" title="??????? ?????"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M9 7V5h6v2M7 7l1 12h8l1-12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 11v5M14 11v5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>' +
      '</div>' +
      '<div class="promo-editor-card__body"><label class="field-label" for="promo-text-' + escapeHtml(promo.id) + '">???????? ???????</label>' +
      '<textarea class="textarea" id="promo-text-' + escapeHtml(promo.id) + '" data-promo-id="' + escapeHtml(promo.id) + '" data-field="text" placeholder="??????? ??????? ?????">' + escapeHtml(promo.text) + '</textarea></div>' +
    '</article>'
  ).join("");
}
function addPromo() { state.promos.push({ id: uid("new-promo"), dbId: null, title: "", text: "", sort_order: state.promos.length }); renderPromosEditor(); markPromosDirty(); const last = state.promos[state.promos.length - 1]; const el = document.getElementById("promo-title-" + last.id); if (el) el.focus(); }
function deletePromo(promoId) { const promo = state.promos.find((x) => x.id === promoId); if (!promo) return; const name = promo.title ? '"' + promo.title + '"' : "??? ?????"; if (!window.confirm("??????? " + name + "?")) return; if (promo.dbId != null) state.deletedPromoIds.push(promo.dbId); state.promos = state.promos.filter((x) => x.id !== promoId); renderPromosEditor(); markPromosDirty(); }
function updatePromoField(promoId, field, value) { const promo = state.promos.find((x) => x.id === promoId); if (!promo) return; promo[field] = value; markPromosDirty(); }
function markPromosDirty() { $("promosSaveHint").textContent = snapshotPromos() === state.savedSnapshots.promos ? "" : "???? ????????????? ?????????"; }
function snapshotPromos() { return JSON.stringify({ promos: state.promos, deleted: state.deletedPromoIds }); }
async function savePromos() {
  try {
    const client = ensureClient();
    if (state.deletedPromoIds.length) { const { error } = await client.from("promos").delete().in("id", state.deletedPromoIds); if (error) throw error; }
    for (let i = 0; i < state.promos.length; i += 1) {
      const pItem = state.promos[i];
      const payload = { title: String(pItem.title || "").trim(), description: String(pItem.text || "").trim(), sort_order: i };
      if (pItem.dbId != null) { const { error } = await client.from("promos").update(payload).eq("id", pItem.dbId); if (error) throw error; }
      else { const { data, error } = await client.from("promos").insert(payload).select("*").single(); if (error) throw error; pItem.dbId = data.id; pItem.id = String(data.id); }
      pItem.title = payload.title; pItem.text = payload.description; pItem.sort_order = i;
    }
    state.deletedPromoIds = [];
    state.savedSnapshots.promos = snapshotPromos();
    renderPromosEditor();
    $("promosSaveHint").textContent = "?????????";
    showToast("????? ?????????");
    window.setTimeout(() => { if ($("promosSaveHint").textContent === "?????????") $("promosSaveHint").textContent = ""; }, 2000);
  } catch (e) { showError("?? ??????? ????????? ?????", e); }
}

/* REVIEWS */
function mapReviewRow(row) { return { id: String(row.id), dbId: row.id, name: row.author_name || "", date: row.review_date || "", text: row.content || "" }; }
async function loadReviews() {
  const client = ensureClient();
  const { data, error } = await client.from("reviews").select("*").order("created_at", { ascending: false }).order("id", { ascending: false });
  if (error) throw error;
  state.reviews = (data || []).map(mapReviewRow);
  state.deletedReviewIds = [];
  state.savedSnapshots.reviews = snapshotReviews();
}
function renderReviewsEditor() {
  const container = $("reviewsEditor");
  if (!state.reviews.length) { container.innerHTML = '<div class="empty-state">??????? ???? ???.</div>'; return; }
  container.innerHTML = state.reviews.map((review) => '' +
    '<article class="review-editor-card" data-review-id="' + escapeHtml(review.id) + '">' +
      '<div class="review-editor-card__grid">' +
        '<div><label class="field-label" for="review-name-' + escapeHtml(review.id) + '">??? ??????</label>' +
        '<input class="input" type="text" id="review-name-' + escapeHtml(review.id) + '" data-review-id="' + escapeHtml(review.id) + '" data-field="name" value="' + escapeHtml(review.name) + '" placeholder="???"></div>' +
        '<div><label class="field-label" for="review-date-' + escapeHtml(review.id) + '">????</label>' +
        '<input class="input" type="text" id="review-date-' + escapeHtml(review.id) + '" data-review-id="' + escapeHtml(review.id) + '" data-field="date" value="' + escapeHtml(review.date) + '" placeholder="??.??.????"></div>' +
      '</div>' +
      '<div><label class="field-label" for="review-text-' + escapeHtml(review.id) + '">????? ??????</label>' +
      '<textarea class="textarea" id="review-text-' + escapeHtml(review.id) + '" data-review-id="' + escapeHtml(review.id) + '" data-field="text" placeholder="????? ??????">' + escapeHtml(review.text) + '</textarea></div>' +
      '<div class="review-editor-card__footer"><button class="btn btn--danger-text" type="button" data-action="delete-review" data-review-id="' + escapeHtml(review.id) + '">??????? ?????</button></div>' +
    '</article>'
  ).join("");
}
function deleteReview(reviewId) {
  const review = state.reviews.find((r) => r.id === reviewId);
  if (!review) return;
  const name = review.name ? '"' + review.name + '"' : "???? ?????";
  if (!window.confirm("??????? " + name + "?")) return;
  if (review.dbId != null) state.deletedReviewIds.push(review.dbId);
  state.reviews = state.reviews.filter((r) => r.id !== reviewId);
  renderReviewsEditor(); markReviewsDirty();
}
function updateReviewField(reviewId, field, value) {
  const review = state.reviews.find((r) => r.id === reviewId);
  if (!review) return;
  review[field] = value;
  markReviewsDirty();
}
function markReviewsDirty() { $("reviewsSaveHint").textContent = snapshotReviews() === state.savedSnapshots.reviews ? "" : "???? ????????????? ?????????"; }
function snapshotReviews() { return JSON.stringify({ reviews: state.reviews, deleted: state.deletedReviewIds }); }
async function saveReviews() {
  try {
    const client = ensureClient();
    if (state.deletedReviewIds.length) { const { error } = await client.from("reviews").delete().in("id", state.deletedReviewIds); if (error) throw error; }
    for (let i = 0; i < state.reviews.length; i += 1) {
      const r = state.reviews[i];
      const payload = { author_name: String(r.name || "").trim(), review_date: String(r.date || "").trim(), content: String(r.text || "").trim() };
      if (r.dbId != null) { const { error } = await client.from("reviews").update(payload).eq("id", r.dbId); if (error) throw error; }
      else { /* reviews are usually created by clients; no add UI, but support insert just in case */ }
      r.name = payload.author_name; r.date = payload.review_date; r.text = payload.content;
    }
    state.deletedReviewIds = [];
    state.savedSnapshots.reviews = snapshotReviews();
    renderReviewsEditor();
    $("reviewsSaveHint").textContent = "?????????";
    showToast("?????? ?????????");
    window.setTimeout(() => { if ($("reviewsSaveHint").textContent === "?????????") $("reviewsSaveHint").textContent = ""; }, 2000);
  } catch (e) { showError("?? ??????? ????????? ??????", e); }
}

/* TABS */
function setActiveTab(tabName) {
  state.activeTab = tabName;
  $$('.tab[data-tab]').forEach((btn) => { const isActive = btn.dataset.tab === tabName; btn.classList.toggle('is-active', isActive); btn.setAttribute('aria-selected', String(isActive)); btn.setAttribute('tabindex', isActive ? '0' : '-1'); });
  $$('.tab-panel[data-tab-panel]').forEach((panel) => { const isActive = panel.dataset.tabPanel === tabName; panel.classList.toggle('is-active', isActive); panel.hidden = !isActive; });
}
function handleTabClick(event) { const btn = event.target.closest('.tab[data-tab]'); if (!btn) return; setActiveTab(btn.dataset.tab); }
function handleTabKeydown(event) {
  const tabs = $$('.tab[data-tab]');
  const currentIndex = tabs.findIndex((tab) => tab.dataset.tab === state.activeTab);
  if (currentIndex < 0) return;
  let nextIndex = null;
  if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
  if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
  if (event.key === 'Home') nextIndex = 0;
  if (event.key === 'End') nextIndex = tabs.length - 1;
  if (nextIndex === null) return;
  event.preventDefault();
  const nextTab = tabs[nextIndex];
  setActiveTab(nextTab.dataset.tab);
  nextTab.focus();
}

/* LOAD / BIND / INIT */
async function loadAllAdminData() {
  const tasks = [
    { name: "??????????", run: async () => { await loadScheduleMonth(state.monthCursor.year, state.monthCursor.month); renderScheduleMatrix(); } },
    { name: "???????", run: async () => { await loadBookings(); renderBookings(); } },
    { name: "?????", run: async () => { await loadServices(); renderServicesEditor(); } },
    { name: "?????", run: async () => { await loadPromos(); renderPromosEditor(); } },
    { name: "???????", run: async () => { await loadReviews(); renderReviewsEditor(); } },
  ];
  for (const task of tasks) {
    try {
      await task.run();
    } catch (e) {
      console.error("?????? ???????? " + task.name, e);
      showToast("?? ??????? ????????? ?????? " + task.name);
    }
  }
  setActiveTab(state.activeTab);
}

function bindEvents() {
  $("adminLoginForm").addEventListener("submit", handleLoginSubmit);
  $("logoutBtn").addEventListener("click", handleLogout);

  const tabsContainer = document.querySelector(".tabs");
  tabsContainer.addEventListener("click", handleTabClick);
  tabsContainer.addEventListener("keydown", handleTabKeydown);

  $("prevMonthBtn").addEventListener("click", () => { changeMonth(-1); });
  $("nextMonthBtn").addEventListener("click", () => { changeMonth(1); });
  $("saveScheduleBtn").addEventListener("click", saveScheduleChanges);
  $("scheduleMatrix").addEventListener("change", handleScheduleMatrixChange);

  $("bookingsList").addEventListener("click", handleBookingsListClick);
  $$('.filter-btn[data-booking-filter]').forEach((btn) => { btn.addEventListener('click', () => setBookingFilter(btn.dataset.bookingFilter)); });

  $("addServiceBtn").addEventListener("click", addService);
  $("saveServicesBtn").addEventListener("click", saveServices);
  $("servicesEditor").addEventListener("input", (event) => { const fieldEl = event.target.closest('[data-service-id][data-field]'); if (!fieldEl) return; updateServiceField(fieldEl.dataset.serviceId, fieldEl.dataset.field, fieldEl.value); });
  $("servicesEditor").addEventListener("click", (event) => { const del = event.target.closest('[data-action="delete-service"]'); if (del) deleteService(del.dataset.serviceId); });

  $("addPromoBtn").addEventListener("click", addPromo);
  $("savePromosBtn").addEventListener("click", savePromos);
  $("promosEditor").addEventListener("input", (event) => { const fieldEl = event.target.closest('[data-promo-id][data-field]'); if (!fieldEl) return; updatePromoField(fieldEl.dataset.promoId, fieldEl.dataset.field, fieldEl.value); });
  $("promosEditor").addEventListener("click", (event) => { const del = event.target.closest('[data-action="delete-promo"]'); if (del) deletePromo(del.dataset.promoId); });

  $("saveReviewsBtn").addEventListener("click", saveReviews);
  $("reviewsEditor").addEventListener("input", (event) => { const fieldEl = event.target.closest('[data-review-id][data-field]'); if (!fieldEl) return; updateReviewField(fieldEl.dataset.reviewId, fieldEl.dataset.field, fieldEl.value); });
  $("reviewsEditor").addEventListener("click", (event) => { const del = event.target.closest('[data-action="delete-review"]'); if (del) deleteReview(del.dataset.reviewId); });
}

async function init() {
  bindEvents();
  try {
    ensureClient();
    const ok = await restoreSession();
    if (ok) await loadAllAdminData();
  } catch (e) {
    console.error(e);
    showLogin("?????? ?????????????: " + (e && e.message ? e.message : "??????????? ??????"));
  }
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
