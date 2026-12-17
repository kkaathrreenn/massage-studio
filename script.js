/**
 * Massage studio landing page (Supabase-backed).
 * Loads services/promos/reviews/schedule from Supabase and handles booking + reviews.
 */

const SLOT_TIMES = ["12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "20:30"];
const COUPLE_MAX_START_INDEX = 7; // 19:00
const WEEKDAYS_RU = ["??", "??", "??", "??", "??", "??", "??"];
const MONTHS_RU_GENITIVE = ["??????", "???????", "?????", "??????", "???", "????", "????", "???????", "????????", "???????", "??????", "???????"];

let SERVICES = [];
let PROMOS = [];
let SCHEDULE = []; // [{id:'YYYY-MM-DD', label:'', slots:[{time,isBooked}]}]
let REVIEWS = [];

const state = {
  activeScreen: "home",
  forTwo: false,
  scheduleStartDate: toISODateLocal(new Date()),
};

const studioClient = window.createStudioSupabase?.();
let scheduleChannel = null;

const $ = (id) => document.getElementById(id);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function pad2(n) { return String(n).padStart(2, "0"); }
function toISODateLocal(date) { return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate()); }
function parseISODateLocal(iso) { const [y, m, d] = String(iso).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); }
function formatDateDMY(date) { const d = new Date(date); return pad2(d.getDate()) + "." + pad2(d.getMonth() + 1) + "." + d.getFullYear(); }
function formatScheduleLabel(iso) { const d = parseISODateLocal(iso); return d.getDate() + " " + MONTHS_RU_GENITIVE[d.getMonth()] + ", " + WEEKDAYS_RU[d.getDay()]; }

function ensureClient() {
  if (!studioClient) throw new Error("Supabase ?? ???????????????. ????????? supabase.js ? ??????????? ????????.");
  return studioClient;
}
function normalizeAvailableSlots(value) {
  const raw = Array.isArray(value) ? value : [];
  const set = new Set(raw.map((x) => String(x)));
  return SLOT_TIMES.filter((t) => set.has(t));
}
function buildDayFromAvailableSlots(dayIso, availableSlots) {
  const free = new Set(normalizeAvailableSlots(availableSlots));
  return { id: dayIso, label: formatScheduleLabel(dayIso), slots: SLOT_TIMES.map((time) => ({ time, isBooked: !free.has(time) })) };
}
function mapScheduleRow(row) { return buildDayFromAvailableSlots(row.day, row.available_slots); }
function getScheduleDay(dayId) { return SCHEDULE.find((x) => x.id === dayId) || null; }
function getSlot(dayId, time) { const day = getScheduleDay(dayId); return day ? (day.slots.find((s) => s.time === time) || null) : null; }
function getSlotIndex(dayId, time) { const day = getScheduleDay(dayId); return day ? day.slots.findIndex((s) => s.time === time) : -1; }
function isSlotFree(dayId, time) { const slot = getSlot(dayId, time); return Boolean(slot && !slot.isBooked); }
function isCoupleSlotAvailable(dayId, time) {
  const day = getScheduleDay(dayId);
  const index = getSlotIndex(dayId, time);
  if (!day || index < 0 || index > COUPLE_MAX_START_INDEX) return false;
  const first = day.slots[index];
  const second = day.slots[index + 1];
  return Boolean(first && second && !first.isBooked && !second.isBooked);
}
function ensureLocalDay(isoDate) {
  let day = getScheduleDay(isoDate);
  if (day) return day;
  day = buildDayFromAvailableSlots(isoDate, []); // absent day => all booked/unavailable
  SCHEDULE.push(day);
  SCHEDULE.sort((a, b) => a.id.localeCompare(b.id));
  return day;
}
function getScheduleWindow(startIso, count) {
  const total = typeof count === "number" ? count : 3;
  const start = parseISODateLocal(startIso);
  const days = [];
  for (let i = 0; i < total; i += 1) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const iso = toISODateLocal(d);
    days.push(ensureLocalDay(iso));
  }
  return days;
}
function getAvailableSlots(forTwo) {
  const days = getScheduleWindow(state.scheduleStartDate, 3);
  const result = [];
  days.forEach((day) => {
    day.slots.forEach((slot) => {
      const available = forTwo ? isCoupleSlotAvailable(day.id, slot.time) : !slot.isBooked;
      if (available) {
        result.push({
          dayId: day.id,
          dayLabel: day.label,
          time: slot.time,
          value: day.id + "|" + slot.time,
          label: day.label + " ? " + slot.time,
        });
      }
    });
  });
  return result;
}

async function loadClientData() {
  const client = ensureClient();
  const [servicesRes, promosRes, reviewsRes, scheduleRes] = await Promise.all([
    client.from("services").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true }),
    client.from("promos").select("*").order("sort_order", { ascending: true }).order("id", { ascending: true }),
    client.from("reviews").select("*").order("created_at", { ascending: false }),
    client.from("schedule_days").select("*").order("day", { ascending: true }),
  ]);
  for (const r of [servicesRes, promosRes, reviewsRes, scheduleRes]) {
    if (r.error) throw r.error;
  }

  SERVICES = (servicesRes.data || []).map((x) => ({
    id: String(x.id),
    name: x.title || "",
    duration: x.duration || "",
    durationMinutes: parseInt(x.duration, 10) || null,
    price: Number(x.price || 0),
    priceLabel: Number(x.price || 0).toLocaleString("ru-RU") + " ?",
  }));

  PROMOS = (promosRes.data || []).map((x) => ({
    id: String(x.id),
    title: x.title || "",
    text: x.description || "",
  }));

  REVIEWS = (reviewsRes.data || []).map((x) => ({
    id: String(x.id),
    name: x.author_name || "",
    date: x.review_date || "",
    text: x.content || "",
  }));

  SCHEDULE = (scheduleRes.data || []).map(mapScheduleRow);

  // default to today; if there is a nearest future/current available day, prefer it when today has no free slots
  const today = toISODateLocal(new Date());
  state.scheduleStartDate = today;
  const todayDay = SCHEDULE.find((d) => d.id === today);
  const todayHasFree = todayDay && todayDay.slots.some((s) => !s.isBooked);
  if (!todayHasFree) {
    const next = SCHEDULE.find((d) => d.id >= today && d.slots.some((s) => !s.isBooked));
    if (next) state.scheduleStartDate = next.id;
  }
}

async function refreshScheduleWindow() {
  const client = ensureClient();
  const from = state.scheduleStartDate;
  const endDate = parseISODateLocal(from);
  endDate.setDate(endDate.getDate() + 2);
  const to = toISODateLocal(endDate);
  const { data, error } = await client.from("schedule_days").select("*").gte("day", from).lte("day", to).order("day", { ascending: true });
  if (error) throw error;
  SCHEDULE = SCHEDULE.filter((x) => x.id < from || x.id > to).concat((data || []).map(mapScheduleRow));
  SCHEDULE.sort((a, b) => a.id.localeCompare(b.id));
}

/* RENDERING */
function renderServices() {
  const container = $("servicesTable");
  container.innerHTML = SERVICES.map((service) => {
    const duration = service.duration
      ? '<div class="service-row__duration">' + escapeHtml(service.duration) + '</div>'
      : '<div class="service-row__duration service-row__duration--empty" aria-hidden="true">?</div>';
    return '<div class="service-row">' +
      '<div class="service-row__name">' + escapeHtml(service.name) + '</div>' +
      duration +
      '<div class="service-row__price">' + escapeHtml(service.priceLabel) + '</div>' +
    '</div>';
  }).join("");
}
function renderPromos() {
  const container = $("promoList");
  container.innerHTML = PROMOS.map((promo) => (
    '<article class="promo-card">' +
      '<h3 class="promo-card__title">' + escapeHtml(promo.title) + '</h3>' +
      '<p class="promo-card__text">' + escapeHtml(promo.text) + '</p>' +
    '</article>'
  )).join("");
}
function renderSchedule() {
  const container = $("scheduleList");
  const days = getScheduleWindow(state.scheduleStartDate, 3);
  const calendarIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false"><rect x="3" y="5" width="18" height="16" rx="1.8" stroke="currentColor" stroke-width="1.2"/><path d="M8 3v4M16 3v4M3 9h18" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';
  container.innerHTML = days.map((day, index) => {
    const slotsHtml = day.slots.map((slot) => {
      const bookedClass = slot.isBooked ? "slot--booked" : "slot--free";
      const bookedLabel = slot.isBooked ? " (??????)" : "";
      return '<span class="slot ' + bookedClass + '" aria-label="' + escapeHtml(day.label) + ', ' + escapeHtml(slot.time) + bookedLabel + '">' + escapeHtml(slot.time) + '</span>';
    }).join("");
    const calendarControl = index === 0
      ? '<button type="button" class="schedule-day__calendar-btn" id="openScheduleCalendar" aria-label="??????? ????" title="??????? ????">' + calendarIcon + '</button>'
      : "";
    return '<section class="schedule-day" aria-label="' + escapeHtml(day.label) + '">' +
      '<div class="schedule-day__header"><span>' + escapeHtml(day.label) + '</span>' + calendarControl + '</div>' +
      '<div class="schedule-day__grid">' + slotsHtml + '</div>' +
    '</section>';
  }).join("");
  bindScheduleCalendarControl();
}
function renderReviews() {
  const container = $("reviewsList");
  if (!REVIEWS.length) {
    container.innerHTML = '<p class="reviews__empty">???? ??? ???????. ?????? ??????.</p>';
    return;
  }
  container.innerHTML = REVIEWS.map((review) => (
    '<article class="review">' +
      '<p class="review__meta">' + escapeHtml(review.name) + ' | ' + escapeHtml(review.date) + '</p>' +
      '<p class="review__text">' + escapeHtml(review.text) + '</p>' +
    '</article>'
  )).join("");
}
function renderServiceOptions() {
  const select = $("serviceSelect");
  const currentValue = select.value;
  const bookableServices = SERVICES.filter((service) => service.name.trim().toLowerCase() !== "???? ????????????? ??????? (10 ???????)");
  const options = ['<option value="" disabled selected>???????? ??????</option>']
    .concat(bookableServices.map((service) => '<option value="' + escapeHtml(service.id) + '">' + escapeHtml(service.name) + '</option>'));
  select.innerHTML = options.join("");
  if (currentValue && bookableServices.some((s) => s.id === currentValue) && !state.forTwo) {
    select.value = currentValue;
  }
}
function renderSlotOptions() {
  const select = $("slotSelect");
  const previousValue = select.value;
  const available = getAvailableSlots(state.forTwo);
  const placeholder = '<option value="" disabled selected>???????? ????</option>';
  select.innerHTML = [placeholder].concat(available.map((slot) => '<option value="' + escapeHtml(slot.value) + '">' + escapeHtml(slot.label) + '</option>')).join("");
  if (available.some((slot) => slot.value === previousValue)) select.value = previousValue;
  else select.value = "";
  const note = $("slotNote");
  if (state.forTwo) note.textContent = available.length ? "??? ?????? ?????? ????? ??? ????????? ????? ??????." : "?????? ??? ???? ????????? ?????? ??????. ???????? ?????? ???? ?????.";
  else note.textContent = "";
}

/* NAV */
function showScreen(screenName, options) {
  const opts = options || {};
  const updateHash = opts.updateHash !== false;
  const target = document.querySelector('.screen[data-screen="' + screenName + '"]');
  if (!target) return;
  $$(".screen").forEach((screen) => {
    const isActive = screen === target;
    screen.classList.toggle("screen--active", isActive);
    screen.setAttribute("aria-hidden", String(!isActive));
  });
  state.activeScreen = screenName;
  if (updateHash) {
    const hash = screenName === "home" ? "#home" : "#" + screenName;
    if (window.location.hash !== hash) window.history.replaceState(null, "", hash);
  }
  window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  if (screenName === "booking") {
    syncBookingFormMode();
    renderSlotOptions();
  }
}
function handleHashChange() {
  const raw = (window.location.hash || "#home").replace("#", "").trim().toLowerCase();
  const allowed = new Set(["home", "services", "promos", "schedule", "about", "booking"]);
  showScreen(allowed.has(raw) ? raw : "home", { updateHash: false });
}
function setupNavigation() {
  document.addEventListener("click", (event) => {
    const navTrigger = event.target.closest("[data-nav]");
    if (!navTrigger) return;
    const target = navTrigger.getAttribute("data-nav");
    if (!target) return;
    event.preventDefault();
    showScreen(target);
  });
  window.addEventListener("hashchange", handleHashChange);
}

/* BOOKING */
function getServiceById(id) { return SERVICES.find((service) => service.id === id) || null; }
function getClassicService() { return SERVICES.find((s) => s.name.trim().toLowerCase() === "???????????? ??????") || null; }
function syncBookingFormMode() {
  const isForTwo = Boolean($("forTwoToggle").checked);
  state.forTwo = isForTwo;
  const guestsBlock = $("guestsBlock");
  const singleRow = $("rowNameSingle");
  const serviceSelect = $("serviceSelect");
  const serviceWrap = $("serviceSelectWrap");
  const serviceNote = $("serviceNote");
  guestsBlock.classList.toggle("is-visible", isForTwo);
  guestsBlock.setAttribute("aria-hidden", String(!isForTwo));
  singleRow.hidden = isForTwo;
  if (isForTwo) { $("guestName").value = ""; } else { $("guestName1").value = ""; $("guestName2").value = ""; }
  const classic = getClassicService();
  if (isForTwo) {
    if (classic) serviceSelect.value = classic.id;
    serviceSelect.disabled = true;
    serviceWrap.classList.add("is-locked");
    serviceNote.textContent = "??? ?????? ?????? ???????? ???????????? ??????.";
  } else {
    serviceSelect.disabled = false;
    serviceWrap.classList.remove("is-locked");
    serviceNote.textContent = "";
  }
  renderSlotOptions();
}
function getSelectedSlot() {
  const value = $("slotSelect").value;
  if (!value) return null;
  const parts = value.split("|");
  const dayId = parts[0];
  const time = parts[1];
  if (!dayId || !time) return null;
  const day = getScheduleDay(dayId);
  const slot = getSlot(dayId, time);
  if (!day || !slot) return null;
  return { dayId, dayLabel: day.label, time, value };
}
function validateBookingForm() {
  const isForTwo = state.forTwo;
  const nameSingle = $("guestName").value.trim();
  const name1 = $("guestName1").value.trim();
  const name2 = $("guestName2").value.trim();
  const serviceId = $("serviceSelect").value;
  const slotValue = $("slotSelect").value;
  const contact = $("contactInput").value.trim();
  if (isForTwo) {
    if (!name1) return "??????? ??? ??????? ?????.";
    if (!name2) return "??????? ??? ??????? ?????.";
  } else {
    if (!nameSingle) return "??????? ???? ???.";
  }
  if (!serviceId) return "???????? ??????.";
  if (!slotValue) return "???????? ???? ? ?????.";
  if (!contact) return "??????? ?????? ?????.";
  const selected = getSelectedSlot();
  if (!selected) return "????????? ???? ??????????. ??????????, ???????? ?????? ?????.";
  if (isForTwo) {
    if (!isCoupleSlotAvailable(selected.dayId, selected.time)) return "???? ???? ??? ?????????? ??? ?????? ??????. ???????? ?????? ?????.";
  } else {
    if (!isSlotFree(selected.dayId, selected.time)) return "???? ???? ??? ?????. ??????????, ???????? ?????? ?????.";
  }
  return "";
}
function buildSuccessMessage(details) {
  if (details.isForTwo && details.nextTime) {
    return "?? ???????? ?? " + details.dayLabel + ", " + details.time + "?" + details.nextTime + ". ??????: " + details.serviceName + " (??? ?????). ?? ???????? ? ???? ??? ?????????????.";
  }
  return "?? ???????? ?? " + details.dayLabel + ", " + details.time + ". ??????: " + details.serviceName + ". ?? ???????? ? ???? ??? ?????????????.";
}
async function handleBookingSubmit(event) {
  event.preventDefault();
  const errorEl = $("formError");
  errorEl.textContent = "";
  const error = validateBookingForm();
  if (error) { errorEl.textContent = error; return; }
  const client = ensureClient();
  const isForTwo = state.forTwo;
  const selected = getSelectedSlot();
  const service = getServiceById($("serviceSelect").value);
  if (!selected || !service) { errorEl.textContent = "?? ??????? ???????? ??????. ????????? ??????."; return; }

  const day = getScheduleDay(selected.dayId);
  const startIndex = getSlotIndex(selected.dayId, selected.time);
  const nextSlot = isForTwo && day ? day.slots[startIndex + 1] : null;
  const times = isForTwo ? [selected.time, nextSlot ? nextSlot.time : null].filter(Boolean) : [selected.time];
  if (isForTwo && times.length !== 2) { errorEl.textContent = "?? ??????? ????????? ??? ????? ??????. ???????? ?????? ?????."; return; }

  try {
    const { data: dayRow, error: readErr } = await client.from("schedule_days").select("available_slots").eq("day", selected.dayId).maybeSingle();
    if (readErr) throw readErr;
    const currentFree = normalizeAvailableSlots(dayRow && dayRow.available_slots);
    if (!times.every((t) => currentFree.includes(t))) {
      errorEl.textContent = "??? ????? ?????? ??? ??????. ???????? ??????.";
      await refreshScheduleWindow();
      renderSchedule();
      renderSlotOptions();
      return;
    }
    const remaining = currentFree.filter((t) => !times.includes(t));
    const { data: updatedRow, error: reserveErr } = await client
      .from("schedule_days")
      .update({ available_slots: remaining, updated_at: new Date().toISOString() })
      .eq("day", selected.dayId)
      .contains("available_slots", times)
      .select("day")
      .maybeSingle();
    if (reserveErr) throw reserveErr;
    if (!updatedRow) {
      errorEl.textContent = "??? ????? ?????? ??? ??????. ???????? ??????.";
      await refreshScheduleWindow();
      renderSchedule();
      renderSlotOptions();
      return;
    }

    const payload = {
      slot_date: selected.dayId,
      slot_time: selected.time,
      second_slot_time: isForTwo ? times[1] : null,
      is_for_two: isForTwo,
      guest1_name: isForTwo ? $("guestName1").value.trim() : $("guestName").value.trim(),
      guest2_name: isForTwo ? $("guestName2").value.trim() : null,
      service_title: service.name,
      contact: $("contactInput").value.trim(),
      comment: $("commentInput").value.trim() || null,
    };
    const { error: insertErr } = await client.from("bookings").insert(payload);
    if (insertErr) {
      // rollback slots best-effort
      const { data: latest } = await client.from("schedule_days").select("available_slots").eq("day", selected.dayId).maybeSingle();
      const restoreSet = new Set(normalizeAvailableSlots(latest && latest.available_slots));
      times.forEach((t) => restoreSet.add(t));
      await client.from("schedule_days").update({ available_slots: SLOT_TIMES.filter((t) => restoreSet.has(t)), updated_at: new Date().toISOString() }).eq("day", selected.dayId);
      throw insertErr;
    }

    await refreshScheduleWindow();
    renderSchedule();
    renderSlotOptions();
    openSuccessModal(buildSuccessMessage({
      isForTwo,
      dayLabel: selected.dayLabel,
      time: selected.time,
      nextTime: isForTwo ? times[1] : null,
      serviceName: service.name,
    }));
    resetBookingForm({ keepMode: true });
  } catch (e) {
    console.error(e);
    errorEl.textContent = "?? ??????? ????????? ??????: " + (e && e.message ? e.message : "??????????? ??????");
  }
}
function resetBookingForm(opts) {
  const keepMode = !opts || opts.keepMode !== false;
  $("guestName").value = "";
  $("guestName1").value = "";
  $("guestName2").value = "";
  $("contactInput").value = "";
  $("commentInput").value = "";
  $("formError").textContent = "";
  if (!keepMode) $("forTwoToggle").checked = false;
  syncBookingFormMode();
  if (!state.forTwo) $("serviceSelect").value = "";
  $("slotSelect").value = "";
}

/* REVIEWS */
let lastFocusedBeforeModal = null;
function openReviewModal() {
  const modal = $("reviewModal");
  lastFocusedBeforeModal = document.activeElement;
  modal.classList.add("is-open");
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  $("reviewError").textContent = "";
  $("reviewName").value = "";
  $("reviewText").value = "";
  window.requestAnimationFrame(() => { $("reviewName").focus({ preventScroll: true }); });
}
function closeReviewModal() {
  const modal = $("reviewModal");
  modal.classList.remove("is-open");
  modal.setAttribute("aria-hidden", "true");
  releaseBodyScrollIfNoModal();
  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === "function") lastFocusedBeforeModal.focus({ preventScroll: true });
}
async function handleReviewSubmit(event) {
  event.preventDefault();
  const nameEl = $("reviewName");
  const textEl = $("reviewText");
  const errorEl = $("reviewError");
  const name = nameEl.value.trim();
  const text = textEl.value.trim();
  errorEl.textContent = "";
  if (!name) { errorEl.textContent = "??????????, ??????? ???? ???."; nameEl.focus(); return; }
  if (!text) { errorEl.textContent = "??????????, ???????? ????? ??????."; textEl.focus(); return; }
  try {
    const client = ensureClient();
    const reviewDate = formatDateDMY(new Date());
    const { data, error } = await client.from("reviews").insert({ author_name: name, review_date: reviewDate, content: text }).select("*").single();
    if (error) throw error;
    REVIEWS.unshift({ id: String(data.id), name: data.author_name || name, date: data.review_date || reviewDate, text: data.content || text });
    renderReviews();
    closeReviewModal();
  } catch (e) {
    console.error(e);
    errorEl.textContent = "?? ??????? ???????????? ?????: " + (e && e.message ? e.message : "??????????? ??????");
  }
}

/* SUCCESS MODAL */
function openSuccessModal(message) {
  const modal = $("successModal");
  const textEl = $("successModalText");
  lastFocusedBeforeModal = document.activeElement;
  textEl.textContent = message;
  modal.classList.add("is-open");
  modal.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";
  window.requestAnimationFrame(() => { $("successModalClose").focus({ preventScroll: true }); });
}
function closeSuccessModal() {
  const modal = $("successModal");
  modal.classList.remove("is-open");
  modal.setAttribute("aria-hidden", "true");
  releaseBodyScrollIfNoModal();
  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === "function") lastFocusedBeforeModal.focus({ preventScroll: true });
}
function releaseBodyScrollIfNoModal() {
  const anyOpen = $$(".modal.is-open").length > 0;
  if (!anyOpen) document.body.style.overflow = "";
}
function closeAnyOpenModal() {
  if ($("reviewModal").classList.contains("is-open")) { closeReviewModal(); return true; }
  if ($("successModal").classList.contains("is-open")) { closeSuccessModal(); return true; }
  return false;
}

/* SCHEDULE PICKER */
function bindScheduleCalendarControl() {
  const btn = $("openScheduleCalendar");
  const input = $("scheduleDatePicker");
  if (!btn || !input) return;
  btn.addEventListener("click", () => {
    input.value = state.scheduleStartDate;
    if (typeof input.showPicker === "function") input.showPicker();
    else input.click();
  });
}
function setupSchedulePicker() {
  const input = $("scheduleDatePicker");
  if (!input) return;
  input.value = state.scheduleStartDate;
  input.addEventListener("change", async () => {
    if (!input.value) return;
    state.scheduleStartDate = input.value;
    try {
      await refreshScheduleWindow();
    } catch (e) {
      console.error(e);
    }
    renderSchedule();
    renderSlotOptions();
  });
}

function bindEvents() {
  $("forTwoToggle").addEventListener("change", () => { syncBookingFormMode(); });
  $("bookingForm").addEventListener("submit", handleBookingSubmit);
  $("openReviewModal").addEventListener("click", openReviewModal);
  $("closeReviewModal").addEventListener("click", closeReviewModal);
  $("reviewModalBackdrop").addEventListener("click", closeReviewModal);
  $("reviewForm").addEventListener("submit", handleReviewSubmit);
  $("successModalClose").addEventListener("click", closeSuccessModal);
  $("successModalBackdrop").addEventListener("click", closeSuccessModal);
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeAnyOpenModal(); });
  $("serviceSelect").addEventListener("change", () => { $("formError").textContent = ""; });
  $("slotSelect").addEventListener("change", () => { $("formError").textContent = ""; });
}

async function subscribeToSchedule() {
  if (!studioClient || scheduleChannel) return;
  scheduleChannel = studioClient
    .channel("public-schedule-days")
    .on("postgres_changes", { event: "*", schema: "public", table: "schedule_days" }, async () => {
      try {
        await refreshScheduleWindow();
        renderSchedule();
        renderSlotOptions();
      } catch (e) {
        console.error("Realtime schedule refresh error:", e);
      }
    })
    .subscribe();
}

async function init() {
  bindEvents();
  setupNavigation();
  setupSchedulePicker();
  try {
    await loadClientData();
  } catch (e) {
    console.error(e);
    const err = $("formError");
    if (err) err.textContent = "?? ??????? ????????? ?????? ?? Supabase: " + (e && e.message ? e.message : "??????");
  }
  renderServices();
  renderPromos();
  renderSchedule();
  renderReviews();
  renderServiceOptions();
  renderSlotOptions();
  handleHashChange();
  syncBookingFormMode();
  subscribeToSchedule();
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();
