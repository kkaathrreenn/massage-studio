/**
 * Massage studio landing page
 * --------------------------------------------------
 * Mock data lives at the top of this file so it can be
 * replaced with Supabase/API calls later without touching
 * the rendering logic.
 */

/* =========================================
   MOCK DATA (replace with Supabase later)
========================================= */

let SERVICES = [
  {
    id: 'classic',
    name: 'Классический массаж',
    duration: '60 мин',
    durationMinutes: 60,
    price: 3000,
    priceLabel: '3 000 ₽',
  },
  {
    id: 'face',
    name: 'Массаж лица',
    duration: '30 мин',
    durationMinutes: 30,
    price: 1500,
    priceLabel: '1 500 ₽',
  },
  {
    id: 'back',
    name: 'Массаж спины',
    duration: '30 мин',
    durationMinutes: 30,
    price: 1500,
    priceLabel: '1 500 ₽',
  },
  {
    id: 'neck',
    name: 'Шейно-воротниковая зона',
    duration: '30 мин',
    durationMinutes: 30,
    price: 1500,
    priceLabel: '1 500 ₽',
  },
  {
    id: 'course-10',
    name: 'Курс классического массажа (10 сеансов)',
    duration: '',
    durationMinutes: null,
    price: 25500,
    priceLabel: '25 500 ₽',
  },
];

let PROMOS = [
  {
    id: 'promo-first',
    title: 'СКИДКА 10% НА ПЕРВОЕ ПОСЕЩЕНИЕ',
    text: '2700Р вместо 3000Р при первичной записи на классический массаж.',
  },
  {
    id: 'promo-friend',
    title: 'ПРИВЕДИ ДРУГА',
    text: 'Приведите с собой друга и получите скидку 50% на массаж. Друг оплачивает свой массаж по прайсу (3000Р), а вы идете со скидкой 50% (за 1500Р).',
  },
  {
    id: 'promo-review',
    title: 'СКИДКА ЗА ОТЗЫВ',
    text: 'Оставьте отзыв о массаже сразу после сеанса (пока не ушли из кабинета) и получите моментальную скидку 10% на следующий сеанс.',
  },
];

// Schedule for the demo. Times are stored as strings "HH:MM".
// isBooked marks unavailable slots. The booking form uses the same data.
let SCHEDULE = [
  {
    id: '2026-12-16',
    label: '16 декабря, ср',
    slots: [
      { time: '12:00', isBooked: false },
      { time: '13:00', isBooked: true },
      { time: '14:00', isBooked: false },
      { time: '15:00', isBooked: true },
      { time: '16:00', isBooked: false },
      { time: '17:00', isBooked: false },
      { time: '18:00', isBooked: true },
      { time: '19:00', isBooked: false },
      { time: '20:00', isBooked: false },
      { time: '20:30', isBooked: true },
    ],
  },
  {
    id: '2026-12-17',
    label: '17 декабря, чт',
    slots: [
      { time: '12:00', isBooked: true },
      { time: '13:00', isBooked: false },
      { time: '14:00', isBooked: false },
      { time: '15:00', isBooked: false },
      { time: '16:00', isBooked: true },
      { time: '17:00', isBooked: false },
      { time: '18:00', isBooked: false },
      { time: '19:00', isBooked: true },
      { time: '20:00', isBooked: false },
      { time: '20:30', isBooked: false },
    ],
  },
  {
    id: '2026-12-18',
    label: '18 декабря, пт',
    slots: [
      { time: '12:00', isBooked: false },
      { time: '13:00', isBooked: false },
      { time: '14:00', isBooked: true },
      { time: '15:00', isBooked: false },
      { time: '16:00', isBooked: false },
      { time: '17:00', isBooked: true },
      { time: '18:00', isBooked: false },
      { time: '19:00', isBooked: false },
      { time: '20:00', isBooked: true },
      { time: '20:30', isBooked: false },
    ],
  },
];

// Slot index rules for "for two" mode (needs two adjacent slots).
// Last two slots (20:00, 20:30) are not offered for couples.
const COUPLE_MAX_START_INDEX = 7; // index of 19:00 in a 10-slot day (0-based)

let REVIEWS = [
  {
    id: 'r1',
    name: 'Анна',
    date: '02.12.2026',
    text: 'Очень комфортный и бережный массаж. После сеанса ушло напряжение в спине и шее, появилось ощущение лёгкости. Атмосфера спокойная и приятная.',
  },
  {
    id: 'r2',
    name: 'Марина',
    date: '25.11.2026',
    text: 'Понравился индивидуальный подход и внимание к моим пожеланиям. Всё прошло расслабленно, деликатно и очень профессионально.',
  },
  {
    id: 'r3',
    name: 'Екатерина',
    date: '18.11.2026',
    text: 'Прекрасный мастер! После классического массажа почувствовала себя обновлённой. Обязательно запишусь ещё.',
  },
];

/* =========================================
   STATE
========================================= */

const state = {
  activeScreen: 'home',
  forTwo: false,
  scheduleStartDate: '2026-12-16',
};

/* =========================================
   DOM HELPERS
========================================= */

const $ = (id) => document.getElementById(id);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateDMY(date) {
  const d = new Date(date);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}.${month}.${year}`;
}

function getServiceById(id) {
  return SERVICES.find((service) => service.id === id) || null;
}

function getScheduleDay(dayId) {
  return SCHEDULE.find((day) => day.id === dayId) || null;
}

function getSlot(dayId, time) {
  const day = getScheduleDay(dayId);
  if (!day) return null;
  return day.slots.find((slot) => slot.time === time) || null;
}

function getSlotIndex(dayId, time) {
  const day = getScheduleDay(dayId);
  if (!day) return -1;
  return day.slots.findIndex((slot) => slot.time === time);
}

function isSlotFree(dayId, time) {
  const slot = getSlot(dayId, time);
  return Boolean(slot && !slot.isBooked);
}

function isCoupleSlotAvailable(dayId, time) {
  const day = getScheduleDay(dayId);
  if (!day) return false;
  const index = day.slots.findIndex((slot) => slot.time === time);
  if (index < 0) return false;
  if (index > COUPLE_MAX_START_INDEX) return false;
  const first = day.slots[index];
  const second = day.slots[index + 1];
  return Boolean(first && second && !first.isBooked && !second.isBooked);
}

function getAvailableSlots(forTwo) {
  // Ensure the currently displayed window exists (and any other existing days remain bookable).
  getScheduleWindow(state.scheduleStartDate, 3);

  const result = [];
  SCHEDULE.forEach((day) => {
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

const DEFAULT_SLOT_TIMES = ["12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00", "19:00", "20:00", "20:30"];
const WEEKDAYS_RU = ['вс','пн','вт','ср','чт','пт','сб'];
const MONTHS_RU_GENITIVE = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];

function pad2(n) {
  return String(n).padStart(2, "0");
}

function toISODateLocal(date) {
  return date.getFullYear() + "-" + pad2(date.getMonth() + 1) + "-" + pad2(date.getDate());
}

function parseISODateLocal(iso) {
  const parts = String(iso).split("-").map(Number);
  const y = parts[0];
  const m = parts[1] || 1;
  const d = parts[2] || 1;
  return new Date(y, m - 1, d);
}

function formatScheduleLabel(date) {
  const day = date.getDate();
  const month = MONTHS_RU_GENITIVE[date.getMonth()];
  const weekday = WEEKDAYS_RU[date.getDay()];
  return day + " " + month + ", " + weekday;
}

function createDefaultSlots() {
  return DEFAULT_SLOT_TIMES.map(function (time) {
    return { time: time, isBooked: false };
  });
}

function ensureScheduleDay(isoDate) {
  let day = getScheduleDay(isoDate);
  if (day) return day;

  const date = parseISODateLocal(isoDate);
  day = {
    id: isoDate,
    label: formatScheduleLabel(date),
    slots: createDefaultSlots(),
  };
  SCHEDULE.push(day);
  SCHEDULE.sort(function (a, b) { return a.id.localeCompare(b.id); });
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
    days.push(ensureScheduleDay(iso));
  }
  return days;
}

/* =========================================
   RENDERING
========================================= */

function renderServices() {
  const container = $('servicesTable');
  container.innerHTML = SERVICES.map((service) => {
    const duration = service.duration
      ? `<div class="service-row__duration">${escapeHtml(service.duration)}</div>`
      : '<div class="service-row__duration service-row__duration--empty" aria-hidden="true">—</div>';

    return `
      <div class="service-row">
        <div class="service-row__name">${escapeHtml(service.name)}</div>
        ${duration}
        <div class="service-row__price">${escapeHtml(service.priceLabel)}</div>
      </div>
    `;
  }).join('');
}

function renderPromos() {
  const container = $('promoList');
  container.innerHTML = PROMOS.map((promo) => `
    <article class="promo-card">
      <h3 class="promo-card__title">${escapeHtml(promo.title)}</h3>
      <p class="promo-card__text">${escapeHtml(promo.text)}</p>
    </article>
  `).join('');
}

function renderSchedule() {
  const container = $('scheduleList');
  const days = getScheduleWindow(state.scheduleStartDate, 3);

  const calendarIcon = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <rect x="3" y="5" width="18" height="16" rx="1.8" stroke="currentColor" stroke-width="1.2"/>
      <path d="M8 3v4M16 3v4M3 9h18" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
    </svg>
  `;

  container.innerHTML = days.map((day, index) => {
    const slotsHtml = day.slots.map((slot) => {
      const bookedClass = slot.isBooked ? 'slot--booked' : 'slot--free';
      const bookedLabel = slot.isBooked ? ' (занято)' : '';
      return `
        <span class="slot ${bookedClass}" aria-label="${escapeHtml(day.label)}, ${escapeHtml(slot.time)}${bookedLabel}">
          ${escapeHtml(slot.time)}
        </span>
      `;
    }).join('');

    const calendarControl = index === 0
      ? `
        <button type="button" class="schedule-day__calendar-btn" id="openScheduleCalendar" aria-label="Выбрать дату" title="Выбрать дату">
          ${calendarIcon}
        </button>
      `
      : '';

    return `
      <section class="schedule-day" aria-label="${escapeHtml(day.label)}">
        <div class="schedule-day__header">
          <span>${escapeHtml(day.label)}</span>
          ${calendarControl}
        </div>
        <div class="schedule-day__grid">
          ${slotsHtml}
        </div>
      </section>
    `;
  }).join('');

  bindScheduleCalendarControl();
}

function renderReviews() {
  const container = $('reviewsList');

  if (!REVIEWS.length) {
    container.innerHTML = '<p class="reviews__empty">Пока нет отзывов. Будьте первым.</p>';
    return;
  }

  container.innerHTML = REVIEWS.map((review) => `
    <article class="review">
      <p class="review__meta">${escapeHtml(review.name)} | ${escapeHtml(review.date)}</p>
      <p class="review__text">${escapeHtml(review.text)}</p>
    </article>
  `).join('');
}

function renderServiceOptions() {
  const select = $('serviceSelect');
  const currentValue = select.value;
  const bookableServices = SERVICES.filter((service) => service.id !== 'course-10');

  const options = ['<option value="" disabled selected>Выберите услугу</option>']
    .concat(
      bookableServices.map((service) => {
        return `<option value="${escapeHtml(service.id)}">${escapeHtml(service.name)}</option>`;
      })
    );

  select.innerHTML = options.join('');

  // Restore selection if it is still valid (and not locked by "for two" mode)
  if (currentValue && getServiceById(currentValue) && !state.forTwo) {
    select.value = currentValue;
  }
}

function renderSlotOptions() {
  const select = $('slotSelect');
  const previousValue = select.value;
  const available = getAvailableSlots(state.forTwo);

  const placeholder = '<option value="" disabled selected>Выберите дату</option>';
  const options = available.map((slot) => {
    return `<option value="${escapeHtml(slot.value)}">${escapeHtml(slot.label)}</option>`;
  });

  select.innerHTML = [placeholder].concat(options).join('');

  // Keep selection if it's still available under current mode.
  const stillAvailable = available.some((slot) => slot.value === previousValue);
  if (stillAvailable) {
    select.value = previousValue;
  } else {
    select.value = '';
  }

  const note = $('slotNote');
  if (state.forTwo) {
    note.textContent = available.length
      ? 'Для записи вдвоём нужны два свободных слота подряд.'
      : 'Сейчас нет двух свободных слотов подряд. Выберите другой день позже.';
  } else {
    note.textContent = '';
  }
}

/* =========================================
   NAVIGATION (SPA)
========================================= */

function showScreen(screenName, options = {}) {
  const { updateHash = true } = options;
  const target = document.querySelector(`.screen[data-screen="${screenName}"]`);
  if (!target) return;

  $$('.screen').forEach((screen) => {
    const isActive = screen === target;
    screen.classList.toggle('screen--active', isActive);
    screen.setAttribute('aria-hidden', String(!isActive));
  });

  state.activeScreen = screenName;

  if (updateHash) {
    const hash = screenName === 'home' ? '#home' : `#${screenName}`;
    if (window.location.hash !== hash) {
      window.history.replaceState(null, '', hash);
    }
  }

  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });

  if (screenName === 'booking') {
    syncBookingFormMode();
    renderSlotOptions();
  }
}

function handleHashChange() {
  const raw = (window.location.hash || '#home').replace('#', '').trim().toLowerCase();
  const allowed = new Set(['home', 'services', 'promos', 'schedule', 'about', 'booking']);
  const screen = allowed.has(raw) ? raw : 'home';
  showScreen(screen, { updateHash: false });
}

function setupNavigation() {
  document.addEventListener('click', (event) => {
    const navTrigger = event.target.closest('[data-nav]');
    if (!navTrigger) return;
    const target = navTrigger.getAttribute('data-nav');
    if (!target) return;
    event.preventDefault();
    showScreen(target);
  });

  window.addEventListener('hashchange', handleHashChange);
}

/* =========================================
   BOOKING FORM
========================================= */

function syncBookingFormMode() {
  const isForTwo = Boolean($('forTwoToggle').checked);
  state.forTwo = isForTwo;

  const guestsBlock = $('guestsBlock');
  const singleRow = $('rowNameSingle');
  const serviceSelect = $('serviceSelect');
  const serviceWrap = $('serviceSelectWrap');
  const serviceNote = $('serviceNote');

  guestsBlock.classList.toggle('is-visible', isForTwo);
  guestsBlock.setAttribute('aria-hidden', String(!isForTwo));
  singleRow.hidden = isForTwo;

  if (isForTwo) {
    $('guestName').value = '';
  } else {
    $('guestName1').value = '';
    $('guestName2').value = '';
  }

  if (isForTwo) {
    serviceSelect.value = (SERVICES.find(x => x.name.trim().toLowerCase() === 'классический массаж') || {}).id || '';
    serviceSelect.disabled = true;
    serviceWrap.classList.add('is-locked');
    serviceNote.textContent = 'Для записи вдвоём доступен классический массаж.';
  } else {
    serviceSelect.disabled = false;
    serviceWrap.classList.remove('is-locked');
    serviceNote.textContent = '';
  }

  renderSlotOptions();
}

function getSelectedSlot() {
  const value = $('slotSelect').value;
  if (!value) return null;
  const [dayId, time] = value.split('|');
  if (!dayId || !time) return null;
  const day = getScheduleDay(dayId);
  const slot = getSlot(dayId, time);
  if (!day || !slot) return null;
  return { dayId, dayLabel: day.label, time, value };
}

function validateBookingForm() {
  const isForTwo = state.forTwo;
  const nameSingle = $('guestName').value.trim();
  const name1 = $('guestName1').value.trim();
  const name2 = $('guestName2').value.trim();
  const serviceId = $('serviceSelect').value;
  const slotValue = $('slotSelect').value;
  const contact = $('contactInput').value.trim();

  if (isForTwo) {
    if (!name1) return 'Укажите имя первого гостя.';
    if (!name2) return 'Укажите имя второго гостя.';
  } else {
    if (!nameSingle) return 'Укажите ваше ФИО.';
  }

  if (!serviceId) return 'Выберите услугу.';
  if (!slotValue) return 'Выберите дату и время.';
  if (!contact) return 'Укажите способ связи.';

  const selected = getSelectedSlot();
  if (!selected) return 'Выбранный слот недоступен. Пожалуйста, выберите другое время.';

  if (isForTwo) {
    if (!isCoupleSlotAvailable(selected.dayId, selected.time)) {
      return 'Этот слот уже недоступен для записи вдвоём. Выберите другое время.';
    }
  } else {
    if (!isSlotFree(selected.dayId, selected.time)) {
      return 'Этот слот уже занят. Пожалуйста, выберите другое время.';
    }
  }

  return '';
}

function markSlotsAsBooked(dayId, startTime, count) {
  const day = getScheduleDay(dayId);
  if (!day) return;
  const startIndex = day.slots.findIndex((slot) => slot.time === startTime);
  if (startIndex < 0) return;

  for (let i = 0; i < count; i += 1) {
    const slot = day.slots[startIndex + i];
    if (slot) slot.isBooked = true;
  }
}

function buildSuccessMessage(details) {
  const { isForTwo, dayLabel, time, serviceName, nextTime } = details;
  if (isForTwo && nextTime) {
    return `Вы записаны на ${dayLabel}, ${time}–${nextTime}. Услуга: ${serviceName} (для двоих). Мы свяжемся с вами для подтверждения.`;
  }
  return `Вы записаны на ${dayLabel}, ${time}. Услуга: ${serviceName}. Мы свяжемся с вами для подтверждения.`;
}

function handleBookingSubmit(event) {
  event.preventDefault();

  const errorEl = $('formError');
  errorEl.textContent = '';

  const error = validateBookingForm();
  if (error) {
    errorEl.textContent = error;
    return;
  }

  const isForTwo = state.forTwo;
  const selected = getSelectedSlot();
  const service = getServiceById($('serviceSelect').value);

  if (!selected || !service) {
    errorEl.textContent = 'Не удалось оформить запись. Проверьте данные.';
    return;
  }

  const day = getScheduleDay(selected.dayId);
  const startIndex = getSlotIndex(selected.dayId, selected.time);
  const nextSlot = isForTwo && day ? day.slots[startIndex + 1] : null;

  markSlotsAsBooked(selected.dayId, selected.time, isForTwo ? 2 : 1);

  renderSchedule();
  renderSlotOptions();

  const message = buildSuccessMessage({
    isForTwo,
    dayLabel: selected.dayLabel,
    time: selected.time,
    nextTime: nextSlot ? nextSlot.time : null,
    serviceName: service.name,
  });

  openSuccessModal(message);
  resetBookingForm({ keepMode: true });
}

function resetBookingForm({ keepMode = true } = {}) {
  $('guestName').value = '';
  $('guestName1').value = '';
  $('guestName2').value = '';
  $('contactInput').value = '';
  $('commentInput').value = '';
  $('formError').textContent = '';

  if (!keepMode) {
    $('forTwoToggle').checked = false;
  }

  syncBookingFormMode();

  if (!state.forTwo) {
    $('serviceSelect').value = '';
  }

  $('slotSelect').value = '';
}

/* =========================================
   REVIEW MODAL
========================================= */

let lastFocusedBeforeModal = null;

function openReviewModal() {
  const modal = $('reviewModal');
  lastFocusedBeforeModal = document.activeElement;
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  $('reviewError').textContent = '';
  $('reviewName').value = '';
  $('reviewText').value = '';

  window.requestAnimationFrame(() => {
    $('reviewName').focus({ preventScroll: true });
  });
}

function closeReviewModal() {
  const modal = $('reviewModal');
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  releaseBodyScrollIfNoModal();

  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
    lastFocusedBeforeModal.focus({ preventScroll: true });
  }
}

function handleReviewSubmit(event) {
  event.preventDefault();
  const nameEl = $('reviewName');
  const textEl = $('reviewText');
  const errorEl = $('reviewError');

  const name = nameEl.value.trim();
  const text = textEl.value.trim();

  errorEl.textContent = '';

  if (!name) {
    errorEl.textContent = 'Пожалуйста, укажите ваше имя.';
    nameEl.focus();
    return;
  }

  if (!text) {
    errorEl.textContent = 'Пожалуйста, напишите текст отзыва.';
    textEl.focus();
    return;
  }

  const newReview = {
    id: `r${Date.now()}`,
    name,
    date: formatDateDMY(new Date()),
    text,
  };

  REVIEWS.unshift(newReview);
  renderReviews();
  closeReviewModal();
}

/* =========================================
   SUCCESS MODAL
========================================= */

function openSuccessModal(message) {
  const modal = $('successModal');
  const textEl = $('successModalText');
  lastFocusedBeforeModal = document.activeElement;

  textEl.textContent = message;
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  window.requestAnimationFrame(() => {
    $('successModalClose').focus({ preventScroll: true });
  });
}

function closeSuccessModal() {
  const modal = $('successModal');
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  releaseBodyScrollIfNoModal();

  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
    lastFocusedBeforeModal.focus({ preventScroll: true });
  }
}

function releaseBodyScrollIfNoModal() {
  const anyOpen = $$('.modal.is-open').length > 0;
  if (!anyOpen) {
    document.body.style.overflow = '';
  }
}

function closeAnyOpenModal() {
  if ($('reviewModal').classList.contains('is-open')) {
    closeReviewModal();
    return true;
  }
  if ($('successModal').classList.contains('is-open')) {
    closeSuccessModal();
    return true;
  }
  return false;
}

/* =========================================
   EVENT WIRING / INIT
========================================= */

function bindScheduleCalendarControl() {
  const btn = $('openScheduleCalendar');
  const input = $('scheduleDatePicker');
  if (!btn || !input) return;

  btn.addEventListener('click', () => {
    // Sync input value with current schedule start before opening.
    input.value = state.scheduleStartDate;
    if (typeof input.showPicker === 'function') {
      input.showPicker();
    } else {
      input.click();
    }
  });
}

function setupSchedulePicker() {
  const input = $('scheduleDatePicker');
  if (!input) return;

  input.value = state.scheduleStartDate;

  input.addEventListener('change', () => {
    if (!input.value) return;
    state.scheduleStartDate = input.value;
    renderSchedule();
    // Keep booking slot options in sync (in case user navigates to booking next).
    renderSlotOptions();
  });
}

function bindEvents() {
  $('forTwoToggle').addEventListener('change', () => {
    syncBookingFormMode();
  });

  $('bookingForm').addEventListener('submit', handleBookingSubmit);

  $('openReviewModal').addEventListener('click', openReviewModal);
  $('closeReviewModal').addEventListener('click', closeReviewModal);
  $('reviewModalBackdrop').addEventListener('click', closeReviewModal);
  $('reviewForm').addEventListener('submit', handleReviewSubmit);

  $('successModalClose').addEventListener('click', closeSuccessModal);
  $('successModalBackdrop').addEventListener('click', closeSuccessModal);

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeAnyOpenModal();
    }
  });

  $('serviceSelect').addEventListener('change', () => {
    $('formError').textContent = '';
  });
  $('slotSelect').addEventListener('change', () => {
    $('formError').textContent = '';
  });
}


const studioClient = window.createStudioSupabase?.();

let scheduleChannel = null;

function mapScheduleRow(row) {
  const free = Array.isArray(row.available_slots) ? row.available_slots : [];
  return { id: row.day, label: formatScheduleLabel(row.day), slots: DEFAULT_SLOT_TIMES.map(time => ({time, isBooked: !free.includes(time)})) };
}
function formatScheduleLabel(iso) {
  const d = parseISODateLocal(iso);
  return `${d.getDate()} ${MONTHS_RU_GENITIVE[d.getMonth()]}, ${WEEKDAYS_RU[d.getDay()]}`;
}
function getScheduleWindow(startDate, count=3) {
  const start = parseISODateLocal(startDate);
  const days=[];
  for(let i=0;i<count;i++){const d=new Date(start);d.setDate(d.getDate()+i);const iso=toISODateLocal(d);let day=SCHEDULE.find(x=>x.id===iso);if(!day){day={id:iso,label:formatScheduleLabel(iso),slots:DEFAULT_SLOT_TIMES.map(time=>({time,isBooked:true}))};SCHEDULE.push(day);}days.push(day);}
  return days;
}
async function loadClientData() {
  if (!studioClient) throw new Error('Supabase не инициализирован. Проверьте URL и ключ в supabase.js.');
  const [services,promos,reviews,schedule] = await Promise.all([
    studioClient.from('services').select('*').order('sort_order').order('id'),
    studioClient.from('promos').select('*').order('sort_order').order('id'),
    studioClient.from('reviews').select('*').order('created_at',{ascending:false}),
    studioClient.from('schedule_days').select('*').gte('day',toISODateLocal(new Date())).order('day')
  ]);
  for(const r of [services,promos,reviews,schedule]) if(r.error) throw r.error;
  SERVICES=services.data.map(x=>({id:String(x.id),name:x.title,duration:x.duration||'',durationMinutes:parseInt(x.duration,10)||null,price:x.price,priceLabel:Number(x.price).toLocaleString('ru-RU')+' ₽'}));
  PROMOS=promos.data.map(x=>({id:String(x.id),title:x.title,text:x.description||''}));
  REVIEWS=reviews.data.map(x=>({id:String(x.id),name:x.author_name,date:x.review_date,text:x.content}));
  SCHEDULE=schedule.data.map(mapScheduleRow);
}
function getScheduleDay(id){return SCHEDULE.find(x=>x.id===id)||null;}
function getSlot(dayId,time){const d=getScheduleDay(dayId);return d?.slots.find(x=>x.time===time)||null;}
function getSlotIndex(dayId,time){const d=getScheduleDay(dayId);return d?d.slots.findIndex(x=>x.time===time):-1;}
function isSlotFree(dayId,time){return Boolean(getSlot(dayId,time)&&!getSlot(dayId,time).isBooked);}
function isCoupleSlotAvailable(dayId,time){const i=getSlotIndex(dayId,time),d=getScheduleDay(dayId);return i>=0&&i<=7&&Boolean(d?.slots[i]&&!d.slots[i].isBooked&&d.slots[i+1]&&!d.slots[i+1].isBooked);}
function getAvailableSlots(forTwo){
  const days=getScheduleWindow(state.scheduleStartDate, Math.max(3, Math.ceil((90)/1)));
  const result=[];
  days.forEach(day=>day.slots.forEach(slot=>{
    if(forTwo?isCoupleSlotAvailable(day.id,slot.time):!slot.isBooked)
      result.push({dayId:day.id,dayLabel:day.label,time:slot.time,value:day.id+'|'+slot.time,label:day.label+' — '+slot.time});
  }));
  return result;
}





function renderSlotOptions(){
 const el=$('slotSelect'),old=el.value,available=getAvailableSlots(state.forTwo);
 el.innerHTML='<option value="" disabled selected>Выберите дату</option>'+available.map(x=>`<option value="${escapeHtml(x.value)}">${escapeHtml(x.label)}</option>`).join('');
 if(available.some(x=>x.value===old))el.value=old;
 $('slotNote').textContent=state.forTwo?'Для записи вдвоём нужны два свободных слота подряд.':'';
}
function getSelectedSlot(){const [dayId,time]=($('slotSelect').value||'').split('|');const d=getScheduleDay(dayId);return d&&time?{dayId,time,dayLabel:d.label,value:dayId+'|'+time}:null;}
async function handleBookingSubmit(event){
 event.preventDefault();const err=$('formError');err.textContent='';
 const message=validateBookingForm();if(message){err.textContent=message;return;}
 const selected=getSelectedSlot(),two=state.forTwo,service=getServiceById($('serviceSelect').value);
 const i=getSlotIndex(selected.dayId,selected.time),day=getScheduleDay(selected.dayId);
 const times=two?[day.slots[i].time,day.slots[i+1].time]:[selected.time];
 const free=day.slots.filter(x=>times.includes(x.time)&&!x.isBooked).length===times.length;
 if(!free){err.textContent='Это время уже занято. Обновите расписание и выберите другое.';return;}
 const payload={slot_date:selected.dayId,slot_time:selected.time,second_slot_time:two?times[1]:null,is_for_two:two,guest1_name:two?$('guestName1').value.trim():$('guestName').value.trim(),guest2_name:two?$('guestName2').value.trim():null,service_title:service.name,contact:$('contactInput').value.trim(),comment:$('commentInput').value.trim()||null};
 const {data:currentDay,error:readError}=await studioClient.from('schedule_days').select('available_slots').eq('day',selected.dayId).maybeSingle();
 if(readError){err.textContent='Не удалось проверить расписание: '+readError.message;return;}
 const currentFree=Array.isArray(currentDay?.available_slots)?currentDay.available_slots:[];
 if(!times.every(t=>currentFree.includes(t))){err.textContent='Это время только что заняли. Выберите другое.';await refreshSchedule();renderSlotOptions();return;}
 const remaining=currentFree.filter(t=>!times.includes(t));
 const {data:row,error:reserveError}=await studioClient.from('schedule_days')
   .update({available_slots:remaining,updated_at:new Date().toISOString()})
   .eq('day',selected.dayId).contains('available_slots',times).select('day').maybeSingle();
 if(reserveError){err.textContent='Не удалось обновить расписание: '+reserveError.message;return;}
 if(!row){err.textContent='Это время только что заняли. Выберите другое.';await refreshSchedule();renderSlotOptions();return;}
 const {error:insertError}=await studioClient.from('bookings').insert(payload);
 if(insertError){
   const {data:latest}=await studioClient.from('schedule_days').select('available_slots').eq('day',selected.dayId).maybeSingle();
   const restore=new Set(Array.isArray(latest?.available_slots)?latest.available_slots:[]);times.forEach(t=>restore.add(t));
   await studioClient.from('schedule_days').update({available_slots:DEFAULT_SLOT_TIMES.filter(t=>restore.has(t)),updated_at:new Date().toISOString()}).eq('day',selected.dayId);
   err.textContent='Не удалось сохранить запись: '+insertError.message;await refreshSchedule();renderSlotOptions();return;
 }
 await refreshSchedule();renderSlotOptions();
 const next=two?times[1]:null;openSuccessModal(buildSuccessMessage({isForTwo:two,dayLabel:selected.dayLabel,time:selected.time,nextTime:next,serviceName:service.name}));
 resetBookingForm({keepMode:true});
}
async function handleReviewSubmit(event){
 event.preventDefault();const name=$('reviewName').value.trim(),content=$('reviewText').value.trim(),err=$('reviewError');err.textContent='';
 if(!name){err.textContent='Пожалуйста, укажите ваше имя.';return;}if(!content){err.textContent='Пожалуйста, напишите текст отзыва.';return;}
 const review_date=formatDateDMY(new Date());
 const {data,error}=await studioClient.from('reviews').insert({author_name:name,review_date,content}).select().single();
 if(error){err.textContent='Не удалось опубликовать отзыв: '+error.message;return;}
 REVIEWS.unshift({id:String(data.id),name:data.author_name,date:data.review_date,text:data.content});renderReviews();closeReviewModal();
}
async function refreshSchedule(){
 const from=state.scheduleStartDate,to=toISODateLocal(new Date(parseISODateLocal(from).getFullYear(),parseISODateLocal(from).getMonth(),parseISODateLocal(from).getDate()+2));
 const {data,error}=await studioClient.from('schedule_days').select('*').gte('day',from).lte('day',to).order('day');
 if(error)throw error;
 SCHEDULE=SCHEDULE.filter(x=>x.id<from||x.id>to).concat(data.map(mapScheduleRow));
}
async function init(){
 state.scheduleStartDate = toISODateLocal(new Date());
 SERVICES=[];PROMOS=[];SCHEDULE=[];REVIEWS=[];
 try{await loadClientData();}catch(e){console.error(e);const target=$('formError');if(target)target.textContent='Не удалось загрузить данные. '+e.message;}
 renderServices();renderPromos();renderSchedule();renderReviews();renderServiceOptions();renderSlotOptions();
 setupNavigation();bindEvents();setupSchedulePicker();handleHashChange();syncBookingFormMode();
 if(studioClient){scheduleChannel=studioClient.channel('public-schedule').on('postgres_changes',{event:'*',schema:'public',table:'schedule_days'},async()=>{try{await refreshSchedule();renderSchedule();renderSlotOptions();}catch(e){console.error(e);}}).subscribe();}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
