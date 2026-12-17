/**
 * Admin cabinet (frontend only, mock data).
 * Clean structure: config/mock data, state, utilities, schedule, bookings, editors, tabs/init.
 * No backend connection on this stage.
 */

const SLOT_TIMES = ['12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '20:30'];
const WEEKDAYS_SHORT_RU = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const MONTHS_RU_GENITIVE = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const MONTHS_RU_NOMINATIVE = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const DEMO_TODAY_ISO = toISODateLocal(new Date());

const INITIAL_SERVICES = [
  { id: 'svc-1', name: 'Классический массаж', duration: '60 мин', price: 3000 },
  { id: 'svc-2', name: 'Массаж лица', duration: '30 мин', price: 1500 },
  { id: 'svc-3', name: 'Массаж спины', duration: '30 мин', price: 1500 },
  { id: 'svc-4', name: 'Шейно-воротниковая зона', duration: '30 мин', price: 1500 },
  { id: 'svc-5', name: 'Курс классического массажа (10 сеансов)', duration: '', price: 25500 }
];

const INITIAL_PROMOS = [
  { id: 'promo-1', title: 'СКИДКА 10% НА ПЕРВОЕ ПОСЕЩЕНИЕ', text: '2700Р вместо 3000Р при первичной записи на классический массаж.' },
  { id: 'promo-2', title: 'ПРИВЕДИ ДРУГА', text: 'Приведите с собой друга и получите скидку 50% на массаж. Друг оплачивает свой массаж по прайсу (3000Р), а вы идете со скидкой 50% (за 1500Р).' },
  { id: 'promo-3', title: 'СКИДКА ЗА ОТЗЫВ', text: 'Оставьте отзыв о массаже сразу после сеанса (пока не ушли из кабинета) и получите моментальную скидку 10% на следующий сеанс.' }
];

const INITIAL_REVIEWS = [
  { id: 'rev-1', name: 'Анна', date: '02.12.2026', text: 'Очень комфортный и бережный массаж. После сеанса ушло напряжение в спине и шее, появилось ощущение лёгкости. Атмосфера спокойная и приятная.' },
  { id: 'rev-2', name: 'Марина', date: '25.11.2026', text: 'Понравился индивидуальный подход и внимание к моим пожеланиям. Всё прошло расслабленно, деликатно и очень профессионально.' },
  { id: 'rev-3', name: 'Екатерина', date: '18.11.2026', text: 'Прекрасный мастер! После классического массажа почувствовала себя обновлённой. Обязательно запишусь ещё.' }
];

const INITIAL_BOOKINGS = [
  { id: 'bk-1001', date: '2026-12-16', time: '16:00', durationSlots: 2, isCouple: true, guest1: 'Иванова Анна Сергеевна', guest2: 'Петрова Мария Олеговна', service: 'Классический массаж', contact: '@anna_ivanova', comment: 'Просьба не использовать ароматические масла. У гость 2 чувствительная кожа.' },
  { id: 'bk-1002', date: '2026-12-16', time: '13:00', durationSlots: 1, isCouple: false, guest1: 'Смирнов Алексей', guest2: '', service: 'Массаж спины', contact: '+7 (999) 123-45-67', comment: 'Болит поясница после сидячей работы.' },
  { id: 'bk-1003', date: '2026-12-17', time: '12:00', durationSlots: 1, isCouple: false, guest1: 'Кузнецова Елена', guest2: '', service: 'Массаж лица', contact: 't.me/elena_kuz', comment: '' },
  { id: 'bk-1004', date: '2026-12-18', time: '14:00', durationSlots: 1, isCouple: false, guest1: 'Дмитрий Волков', guest2: '', service: 'Шейно-воротниковая зона', contact: '@d_volkov', comment: 'Есть напряжение в шее, работа за компьютером.' },
  { id: 'bk-1005', date: '2026-12-20', time: '18:00', durationSlots: 2, isCouple: true, guest1: 'Морозова Ольга', guest2: 'Морозов Игорь', service: 'Классический массаж', contact: '+7 (921) 555-10-20', comment: 'Хотим записаться вдвоём, подряд.' }
];

const adminClient = window.createStudioSupabase?.();
const state = {
  activeTab: 'schedule',
  monthCursor: { year: new Date().getFullYear(), month: new Date().getMonth() },
  scheduleAvailability: {},
  scheduleDirty: false,
  bookings: [],
  bookingFilter: 'all',
  services: [],
  promos: [],
  reviews: [],
  savedSnapshots: { services: '', promos: '', reviews: '' }
};

const $ = (id) => document.getElementById(id);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

function uid(prefix) { return prefix + '-' + Math.random().toString(36).slice(2, 8) + '-' + Date.now().toString(36).slice(-4); }
function clone(obj) { return JSON.parse(JSON.stringify(obj)); }
function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function pad2(n) { return String(n).padStart(2, '0'); }
function toISODateLocal(date) { return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()); }
function parseISODateLocal(iso) { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); }
function getDaysInMonth(year, monthIndex) { return new Date(year, monthIndex + 1, 0).getDate(); }
function formatMonthLabel(year, monthIndex) { return MONTHS_RU_NOMINATIVE[monthIndex] + ' ' + year + ' г.'; }
function formatHumanDate(isoDate) {
  const date = parseISODateLocal(isoDate);
  return date.getDate() + ' ' + MONTHS_RU_GENITIVE[date.getMonth()] + ', ' + WEEKDAYS_SHORT_RU[date.getDay()];
}
function formatHumanDateShort(isoDate) { const d = parseISODateLocal(isoDate); return d.getDate() + ' ' + MONTHS_RU_GENITIVE[d.getMonth()]; }
function slotKey(date, time) { return date + '|' + time; }
function getSlotIndex(time) { return SLOT_TIMES.indexOf(time); }
function getTimeByIndex(index) { return SLOT_TIMES[index] || null; }
function compareISODate(a, b) { return String(a).localeCompare(String(b)); }
function isUpcomingBooking(booking) { return compareISODate(booking.date, DEMO_TODAY_ISO) >= 0; }
function getBookingTimeRangeLabel(booking) {
  if (booking.isCouple && Number(booking.durationSlots) > 1) {
    const startIndex = getSlotIndex(booking.time);
    const afterNext = getTimeByIndex(startIndex + 2);
    if (afterNext) return booking.time + ' – ' + afterNext;
    const next = getTimeByIndex(startIndex + 1);
    if (next) {
      const parts = next.split(':').map(Number);
      const endMins = parts[0] * 60 + parts[1] + 60;
      return booking.time + ' – ' + pad2(Math.floor(endMins / 60)) + ':' + pad2(endMins % 60);
    }
  }
  return booking.time;
}
function normalizeContact(contactRaw) {
  const raw = String(contactRaw || '').trim();
  if (!raw) return { type: 'empty', display: '—', href: '', copyValue: '' };
  const tgHandleMatch = raw.match(/^@([a-zA-Z0-9_]{4,})$/);
  if (tgHandleMatch) { const handle = tgHandleMatch[1]; return { type: 'telegram', display: '@' + handle, href: 'https://t.me/' + handle, copyValue: '@' + handle }; }
  const tgLinkMatch = raw.match(/^(?:https?:\/\/)?t\.me\/([a-zA-Z0-9_]{4,})\/?$/i);
  if (tgLinkMatch) { const handle = tgLinkMatch[1]; return { type: 'telegram', display: '@' + handle, href: 'https://t.me/' + handle, copyValue: '@' + handle }; }
  const phoneLike = raw.replace(/[^\d+]/g, '');
  if (phoneLike.length >= 10 && /^[+\d\s()\-]+$/.test(raw)) return { type: 'phone', display: raw, href: 'tel:' + phoneLike, copyValue: raw };
  if (/^https?:\/\//i.test(raw)) return { type: 'link', display: raw, href: raw, copyValue: raw };
  return { type: 'text', display: raw, href: '', copyValue: raw };
}
async function copyToClipboard(text) {
  const value = String(text || '');
  if (!value) return false;
  try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(value); return true; } } catch (_) {}
  const textarea = document.createElement('textarea');
  textarea.value = value; textarea.setAttribute('readonly', ''); textarea.style.position = 'absolute'; textarea.style.left = '-9999px';
  document.body.appendChild(textarea); textarea.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
  document.body.removeChild(textarea); return ok;
}
function showToast(message) {
  const toast = $('toast');
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(showToast._timer);
  showToast._timer = window.setTimeout(() => { toast.classList.remove('is-visible'); }, 2200);
}
function formatPriceInputValue(value) { if (value === '' || value === null || value === undefined) return ''; const num = Number(value); return Number.isFinite(num) ? String(num) : String(value); }

/* SCHEDULE */
function buildDefaultMonthAvailability(year, monthIndex) {
  const daysInMonth = getDaysInMonth(year, monthIndex);
  const availability = {};
  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = toISODateLocal(new Date(year, monthIndex, day));
    const weekday = new Date(year, monthIndex, day).getDay();
    SLOT_TIMES.forEach((time, index) => {
      let isFree = true;
      if (weekday === 0) isFree = false;
      else if (weekday === 6) isFree = index >= 0 && index <= 5;
      else { const blocked = (day % 5 === 0 && index === 2) || (day % 4 === 0 && index === 7); isFree = !blocked; }
      availability[slotKey(iso, time)] = isFree;
    });
  }
  return availability;
}
function ensureMonthAvailability(year, monthIndex) {
  const daysInMonth = getDaysInMonth(year, monthIndex);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const iso = toISODateLocal(new Date(year, monthIndex, day));
    SLOT_TIMES.forEach((time) => {
      const key = slotKey(iso, time);
      if (typeof state.scheduleAvailability[key] !== 'boolean') {
        const weekday = new Date(year, monthIndex, day).getDay();
        state.scheduleAvailability[key] = weekday !== 0;
      }
    });
  }
}
function setSlotAvailability(date, time, isFree) { state.scheduleAvailability[slotKey(date, time)] = Boolean(isFree); }
function getSlotAvailability(date, time) { const key = slotKey(date, time); if (typeof state.scheduleAvailability[key] === 'boolean') return state.scheduleAvailability[key]; return parseISODateLocal(date).getDay() !== 0; }
function applyBookingsToSchedule() {
  state.bookings.forEach((booking) => {
    const count = Math.max(1, Number(booking.durationSlots) || 1);
    const startIndex = getSlotIndex(booking.time);
    if (startIndex < 0) return;
    for (let i = 0; i < count; i += 1) { const time = getTimeByIndex(startIndex + i); if (time) setSlotAvailability(booking.date, time, false); }
  });
}
function renderScheduleMatrix() {
  const { year, month } = state.monthCursor;
  ensureMonthAvailability(year, month);
  $('monthLabel').textContent = formatMonthLabel(year, month);
  const daysInMonth = getDaysInMonth(year, month);
  const dayHeaders = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, month, day);
    const iso = toISODateLocal(date);
    const weekday = WEEKDAYS_SHORT_RU[date.getDay()];
    const weekendClass = (date.getDay() === 0 || date.getDay() === 6) ? ' is-weekend' : '';
    dayHeaders.push('<th class="schedule-matrix__day' + weekendClass + '" scope="col"><span class="schedule-matrix__day-num">' + pad2(day) + '</span><span class="schedule-matrix__day-week">' + weekday + '</span></th>');
  }
  const rowsHtml = SLOT_TIMES.map((time) => {
    const cells = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = toISODateLocal(new Date(year, month, day));
      const checked = getSlotAvailability(iso, time);
      const checkboxId = 'slot-' + iso + '-' + time.replace(':', '');
      cells.push('<td class="schedule-matrix__cell"><div class="schedule-matrix__cell-inner"><label class="slot-check" for="' + checkboxId + '" title="' + escapeHtml(formatHumanDate(iso)) + ', ' + time + '"><input class="slot-checkbox" type="checkbox" id="' + checkboxId + '" data-date="' + iso + '" data-time="' + time + '" ' + (checked ? 'checked' : '') + ' aria-label="' + escapeHtml(formatHumanDate(iso)) + ' ' + time + '"><span class="slot-checkbox__ui" aria-hidden="true"><svg width="10" height="8" viewBox="0 0 10 8" fill="none"><path d="M1 4l2.2 2.2L9 1" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span></label></div></td>');
    }
    return '<tr><th class="schedule-matrix__time" scope="row">' + time + '</th>' + cells.join('') + '</tr>';
  }).join('');
  $('scheduleMatrix').innerHTML = '<thead><tr><th class="schedule-matrix__corner" scope="col">Время</th>' + dayHeaders.join('') + '</tr></thead><tbody>' + rowsHtml + '</tbody>';
}
function setScheduleDirty(isDirty) {
  state.scheduleDirty = Boolean(isDirty);
  const status = $('scheduleSaveStatus');
  const text = status.querySelector('.save-status__text');
  status.classList.toggle('is-dirty', state.scheduleDirty);
  status.classList.toggle('is-saved', !state.scheduleDirty);
  text.textContent = state.scheduleDirty ? 'Есть несохраненные изменения' : 'Все изменения сохранены';
}
function handleScheduleMatrixChange(event) {
  const checkbox = event.target.closest('.slot-checkbox');
  if (!checkbox) return;
  const date = checkbox.dataset.date;
  const time = checkbox.dataset.time;
  if (!date || !time) return;
  setSlotAvailability(date, time, checkbox.checked);
  setScheduleDirty(true);
}
function saveScheduleChanges() { setScheduleDirty(false); showToast('Расписание сохранено'); }
function changeMonth(delta) { const next = new Date(state.monthCursor.year, state.monthCursor.month + delta, 1); state.monthCursor = { year: next.getFullYear(), month: next.getMonth() }; renderScheduleMatrix(); }

/* BOOKINGS */
function getFilteredBookings() {
  const items = state.bookings.slice().sort((a, b) => { const dateCmp = compareISODate(a.date, b.date); if (dateCmp !== 0) return dateCmp; return (getSlotIndex(a.time) - getSlotIndex(b.time)) || String(a.id).localeCompare(String(b.id)); });
  if (state.bookingFilter === 'upcoming') return items.filter(isUpcomingBooking);
  if (state.bookingFilter === 'couple') return items.filter((b) => b.isCouple);
  return items;
}
function updateBookingsBadge() { $('bookingsCountBadge').textContent = String(state.bookings.length); }
function renderBookings() {
  const container = $('bookingsList');
  const bookings = getFilteredBookings();
  updateBookingsBadge();
  if (!bookings.length) {
    const emptyText = state.bookingFilter === 'all' ? 'Пока нет записей.' : 'По выбранному фильтру записей нет.';
    container.innerHTML = '<div class="empty-state">' + escapeHtml(emptyText) + '</div>';
    return;
  }
  container.innerHTML = bookings.map((booking) => {
    const dateLabel = formatHumanDate(booking.date);
    const timeLabel = getBookingTimeRangeLabel(booking);
    const coupleBadge = booking.isCouple ? '<span class="badge badge--couple">ДЛЯ ДВОИХ</span>' : '';
    const typeBadge = booking.isCouple ? '' : '<span class="badge badge--muted">Одиночная запись</span>';
    const guestsValue = booking.isCouple ? 'Гость 1: ' + (booking.guest1 || '—') + '\nГость 2: ' + (booking.guest2 || '—') : (booking.guest1 || '—');
    const contact = normalizeContact(booking.contact);
    let contactHtml = '<span class="booking-field__value">' + escapeHtml(contact.display) + '</span>';
    if (contact.type === 'telegram' || contact.type === 'phone' || contact.type === 'link') {
      const safeHref = escapeHtml(contact.href);
      const linkAttrs = (contact.type === 'telegram' || contact.type === 'link') ? ' target="_blank" rel="noopener noreferrer"' : '';
      contactHtml = '<div class="contact-row"><a class="contact-link" href="' + safeHref + '"' + linkAttrs + '>' + escapeHtml(contact.display) + '</a>' +
        '<button class="copy-btn" type="button" data-copy="' + escapeHtml(contact.copyValue) + '" aria-label="Скопировать контакт">' +
        '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" stroke="currentColor" stroke-width="1.5"/><path d="M7 15H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v1" stroke="currentColor" stroke-width="1.5"/></svg>' +
        '<span>Скопировать</span></button></div>';
    } else if (contact.type === 'text') {
      contactHtml = '<div class="contact-row"><span class="booking-field__value">' + escapeHtml(contact.display) + '</span><button class="copy-btn" type="button" data-copy="' + escapeHtml(contact.copyValue) + '"><span>Скопировать</span></button></div>';
    }
    const commentBlock = booking.comment && booking.comment.trim()
      ? '<div class="booking-card__comment"><span class="booking-card__comment-label">Комментарий</span><p class="booking-card__comment-text">' + escapeHtml(booking.comment) + '</p></div>'
      : '';
    return '' +
      '<article class="booking-card" data-booking-id="' + escapeHtml(booking.id) + '">' +
        '<div class="booking-card__top">' +
          '<div class="booking-card__datetime">' +
            '<p class="booking-card__date">' + escapeHtml(dateLabel) + ' — ' + escapeHtml(timeLabel) + '</p>' +
            '<div class="booking-card__meta">' + coupleBadge + typeBadge + '<span class="booking-card__id">#' + escapeHtml(booking.id) + '</span></div>' +
          '</div>' +
          '<div class="booking-card__actions-top"><button class="btn btn--secondary" type="button" data-action="cancel-booking" data-booking-id="' + escapeHtml(booking.id) + '">Отменить запись</button></div>' +
        '</div>' +
        '<div class="booking-card__grid">' +
          '<div class="booking-field"><span class="booking-field__label">' + (booking.isCouple ? 'Гости' : 'ФИО') + '</span><div class="booking-field__value booking-field__value--strong">' + escapeHtml(guestsValue) + '</div></div>' +
          '<div class="booking-field"><span class="booking-field__label">Услуга</span><div class="booking-field__value">' + escapeHtml(booking.service || '—') + '</div></div>' +
          '<div class="booking-field"><span class="booking-field__label">Способ связи</span><div class="booking-field__value">' + contactHtml + '</div></div>' +
        '</div>' +
        commentBlock +
      '</article>';
  }).join('');
}
function setBookingFilter(filter) {
  state.bookingFilter = filter;
  $$('.filter-btn[data-booking-filter]').forEach((btn) => { const isActive = btn.dataset.bookingFilter === filter; btn.classList.toggle('is-active', isActive); btn.setAttribute('aria-pressed', String(isActive)); });
  renderBookings();
}
function cancelBooking(bookingId) {
  const booking = state.bookings.find((item) => item.id === bookingId);
  if (!booking) return;
  const label = formatHumanDateShort(booking.date) + ', ' + getBookingTimeRangeLabel(booking);
  const who = booking.isCouple ? (booking.guest1 + ' / ' + booking.guest2) : booking.guest1;
  const ok = window.confirm('Отменить запись?\n\n' + label + '\n' + who);
  if (!ok) return;
  state.bookings = state.bookings.filter((item) => item.id !== bookingId);
  const count = Math.max(1, Number(booking.durationSlots) || 1);
  const startIndex = getSlotIndex(booking.time);
  for (let i = 0; i < count; i += 1) {
    const time = getTimeByIndex(startIndex + i);
    if (!time) continue;
    const stillOccupied = state.bookings.some((other) => {
      if (other.date !== booking.date) return false;
      const otherStart = getSlotIndex(other.time);
      const otherCount = Math.max(1, Number(other.durationSlots) || 1);
      for (let j = 0; j < otherCount; j += 1) { if (getTimeByIndex(otherStart + j) === time) return true; }
      return false;
    });
    if (!stillOccupied) setSlotAvailability(booking.date, time, true);
  }
  renderBookings(); renderScheduleMatrix(); setScheduleDirty(true);
  showToast('Запись отменена, слот освобождён');
}
async function handleBookingsListClick(event) {
  const copyBtn = event.target.closest('[data-copy]');
  if (copyBtn) {
    const value = copyBtn.getAttribute('data-copy') || '';
    const ok = await copyToClipboard(value);
    if (ok) {
      copyBtn.classList.add('copied');
      const label = copyBtn.querySelector('span');
      const original = label ? label.textContent : '';
      if (label) label.textContent = 'Скопировано';
      window.setTimeout(() => { copyBtn.classList.remove('copied'); if (label) label.textContent = original || 'Копировать'; }, 1200);
    } else { showToast('Не удалось скопировать'); }
    return;
  }
  const cancelBtn = event.target.closest('[data-action="cancel-booking"]');
  if (cancelBtn) { const bookingId = cancelBtn.dataset.bookingId; if (bookingId) cancelBooking(bookingId); }
}

/* SERVICES */
function renderServicesEditor() {
  const container = $('servicesEditor');
  if (!state.services.length) { container.innerHTML = '<div class="empty-state">Услуг пока нет. Добавьте первую услугу.</div>'; return; }
  container.innerHTML = state.services.map((service) => '' +
    '<div class="service-row" data-service-id="' + escapeHtml(service.id) + '">' +
      '<div class="service-row__field"><label class="field-label sr-only" for="svc-name-' + escapeHtml(service.id) + '">Название услуги</label>' +
      '<input class="input input--sm" type="text" id="svc-name-' + escapeHtml(service.id) + '" data-service-id="' + escapeHtml(service.id) + '" data-field="name" value="' + escapeHtml(service.name) + '" placeholder="Название услуги"></div>' +
      '<div class="service-row__field"><label class="field-label sr-only" for="svc-duration-' + escapeHtml(service.id) + '">Длительность</label>' +
      '<input class="input input--sm" type="text" id="svc-duration-' + escapeHtml(service.id) + '" data-service-id="' + escapeHtml(service.id) + '" data-field="duration" value="' + escapeHtml(service.duration) + '" placeholder="Например, 60 мин"></div>' +
      '<div class="service-row__field"><label class="field-label sr-only" for="svc-price-' + escapeHtml(service.id) + '">Цена</label>' +
      '<input class="input input--sm" type="number" min="0" step="50" id="svc-price-' + escapeHtml(service.id) + '" data-service-id="' + escapeHtml(service.id) + '" data-field="price" value="' + escapeHtml(formatPriceInputValue(service.price)) + '" placeholder="3000"></div>' +
      '<div class="service-row__actions"><button class="icon-btn icon-btn--danger" type="button" data-action="delete-service" data-service-id="' + escapeHtml(service.id) + '" aria-label="Удалить услугу" title="Удалить услугу">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M9 7V5h6v2M7 7l1 12h8l1-12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 11v5M14 11v5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></div>' +
    '</div>'
  ).join('');
}
function addService() { state.services.push({ id: uid('svc'), name: '', duration: '', price: '' }); renderServicesEditor(); markServicesDirty(); const last = state.services[state.services.length - 1]; const el = document.getElementById('svc-name-' + last.id); if (el) el.focus(); }
function deleteService(serviceId) { const service = state.services.find((s) => s.id === serviceId); if (!service) return; const name = service.name ? '"' + service.name + '"' : 'эту услугу'; if (!window.confirm('Удалить ' + name + '?')) return; state.services = state.services.filter((s) => s.id !== serviceId); renderServicesEditor(); markServicesDirty(); }
function updateServiceField(serviceId, field, value) { const service = state.services.find((s) => s.id === serviceId); if (!service) return; if (field === 'price') service.price = value === '' ? '' : Number(value); else service[field] = value; markServicesDirty(); }
function markServicesDirty() { $('servicesSaveHint').textContent = snapshotServices() === state.savedSnapshots.services ? '' : 'Есть несохраненные изменения'; }
function snapshotServices() { return JSON.stringify(state.services); }
function saveServices() { state.services = state.services.map((s) => ({ ...s, name: String(s.name || '').trim(), duration: String(s.duration || '').trim(), price: s.price === '' || s.price === null || s.price === undefined ? '' : Number(s.price) })); state.savedSnapshots.services = snapshotServices(); renderServicesEditor(); $('servicesSaveHint').textContent = 'Сохранено'; showToast('Услуги сохранены'); window.setTimeout(() => { if ($('servicesSaveHint').textContent === 'Сохранено') $('servicesSaveHint').textContent = ''; }, 2000); }

/* PROMOS */
function renderPromosEditor() {
  const container = $('promosEditor');
  if (!state.promos.length) { container.innerHTML = '<div class="empty-state">Акций пока нет. Добавьте первую акцию.</div>'; return; }
  container.innerHTML = state.promos.map((promo, index) => '' +
    '<article class="promo-editor-card" data-promo-id="' + escapeHtml(promo.id) + '">' +
      '<div class="promo-editor-card__top">' +
        '<div class="promo-editor-card__title-wrap">' +
          '<p class="promo-editor-card__index">Акция ' + (index + 1) + '</p>' +
          '<label class="field-label" for="promo-title-' + escapeHtml(promo.id) + '">Заголовок акции</label>' +
          '<input class="input" type="text" id="promo-title-' + escapeHtml(promo.id) + '" data-promo-id="' + escapeHtml(promo.id) + '" data-field="title" value="' + escapeHtml(promo.title) + '" placeholder="Например: СКИДКА 10% НА ПЕРВОЕ ПОСЕЩЕНИЕ">' +
        '</div>' +
        '<button class="icon-btn icon-btn--danger" type="button" data-action="delete-promo" data-promo-id="' + escapeHtml(promo.id) + '" aria-label="Удалить акцию" title="Удалить акцию"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 7h16" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M9 7V5h6v2M7 7l1 12h8l1-12" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 11v5M14 11v5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>' +
      '</div>' +
      '<div class="promo-editor-card__body"><label class="field-label" for="promo-text-' + escapeHtml(promo.id) + '">Описание условий</label>' +
      '<textarea class="textarea" id="promo-text-' + escapeHtml(promo.id) + '" data-promo-id="' + escapeHtml(promo.id) + '" data-field="text" placeholder="Опишите условия акции">' + escapeHtml(promo.text) + '</textarea></div>' +
    '</article>'
  ).join('');
}
function addPromo() { state.promos.push({ id: uid('promo'), title: '', text: '' }); renderPromosEditor(); markPromosDirty(); const last = state.promos[state.promos.length - 1]; const el = document.getElementById('promo-title-' + last.id); if (el) el.focus(); }
function deletePromo(promoId) { const promo = state.promos.find((x) => x.id === promoId); if (!promo) return; const name = promo.title ? '"' + promo.title + '"' : 'эту акцию'; if (!window.confirm('Удалить ' + name + '?')) return; state.promos = state.promos.filter((x) => x.id !== promoId); renderPromosEditor(); markPromosDirty(); }
function updatePromoField(promoId, field, value) { const promo = state.promos.find((x) => x.id === promoId); if (!promo) return; promo[field] = value; markPromosDirty(); }
function markPromosDirty() { $('promosSaveHint').textContent = snapshotPromos() === state.savedSnapshots.promos ? '' : 'Есть несохраненные изменения'; }
function snapshotPromos() { return JSON.stringify(state.promos); }
function savePromos() { state.promos = state.promos.map((p) => ({ ...p, title: String(p.title || '').trim(), text: String(p.text || '').trim() })); state.savedSnapshots.promos = snapshotPromos(); renderPromosEditor(); $('promosSaveHint').textContent = 'Сохранено'; showToast('Акции сохранены'); window.setTimeout(() => { if ($('promosSaveHint').textContent === 'Сохранено') $('promosSaveHint').textContent = ''; }, 2000); }

/* REVIEWS */
function renderReviewsEditor() {
  const container = $('reviewsEditor');
  if (!state.reviews.length) { container.innerHTML = '<div class="empty-state">Отзывов пока нет.</div>'; return; }
  container.innerHTML = state.reviews.map((review) => '' +
    '<article class="review-editor-card" data-review-id="' + escapeHtml(review.id) + '">' +
      '<div class="review-editor-card__grid">' +
        '<div><label class="field-label" for="review-name-' + escapeHtml(review.id) + '">Имя автора</label>' +
        '<input class="input" type="text" id="review-name-' + escapeHtml(review.id) + '" data-review-id="' + escapeHtml(review.id) + '" data-field="name" value="' + escapeHtml(review.name) + '" placeholder="Имя"></div>' +
        '<div><label class="field-label" for="review-date-' + escapeHtml(review.id) + '">Дата</label>' +
        '<input class="input" type="text" id="review-date-' + escapeHtml(review.id) + '" data-review-id="' + escapeHtml(review.id) + '" data-field="date" value="' + escapeHtml(review.date) + '" placeholder="ДД.ММ.ГГГГ"></div>' +
      '</div>' +
      '<div><label class="field-label" for="review-text-' + escapeHtml(review.id) + '">Текст отзыва</label>' +
      '<textarea class="textarea" id="review-text-' + escapeHtml(review.id) + '" data-review-id="' + escapeHtml(review.id) + '" data-field="text" placeholder="Текст отзыва">' + escapeHtml(review.text) + '</textarea></div>' +
      '<div class="review-editor-card__footer"><button class="btn btn--danger-text" type="button" data-action="delete-review" data-review-id="' + escapeHtml(review.id) + '">Удалить отзыв</button></div>' +
    '</article>'
  ).join('');
}
function deleteReview(reviewId) { const review = state.reviews.find((r) => r.id === reviewId); if (!review) return; const name = review.name ? '"' + review.name + '"' : 'этот отзыв'; if (!window.confirm('Удалить ' + name + '?')) return; state.reviews = state.reviews.filter((r) => r.id !== reviewId); renderReviewsEditor(); markReviewsDirty(); }
function updateReviewField(reviewId, field, value) { const review = state.reviews.find((r) => r.id === reviewId); if (!review) return; review[field] = value; markReviewsDirty(); }
function markReviewsDirty() { $('reviewsSaveHint').textContent = snapshotReviews() === state.savedSnapshots.reviews ? '' : 'Есть несохраненные изменения'; }
function snapshotReviews() { return JSON.stringify(state.reviews); }
function saveReviews() { state.reviews = state.reviews.map((r) => ({ ...r, name: String(r.name || '').trim(), date: String(r.date || '').trim(), text: String(r.text || '').trim() })); state.savedSnapshots.reviews = snapshotReviews(); renderReviewsEditor(); $('reviewsSaveHint').textContent = 'Сохранено'; showToast('Отзывы сохранены'); window.setTimeout(() => { if ($('reviewsSaveHint').textContent === 'Сохранено') $('reviewsSaveHint').textContent = ''; }, 2000); }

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

/* EVENTS / INIT */
function bindEvents() {
  const tabsContainer = document.querySelector('.tabs');
  tabsContainer.addEventListener('click', handleTabClick);
  tabsContainer.addEventListener('keydown', handleTabKeydown);

  $('prevMonthBtn').addEventListener('click', () => changeMonth(-1));
  $('nextMonthBtn').addEventListener('click', () => changeMonth(1));
  $('saveScheduleBtn').addEventListener('click', saveScheduleChanges);
  $('scheduleMatrix').addEventListener('change', handleScheduleMatrixChange);

  $('bookingsList').addEventListener('click', handleBookingsListClick);
  $$('.filter-btn[data-booking-filter]').forEach((btn) => { btn.addEventListener('click', () => setBookingFilter(btn.dataset.bookingFilter)); });

  $('addServiceBtn').addEventListener('click', addService);
  $('saveServicesBtn').addEventListener('click', saveServices);
  $('servicesEditor').addEventListener('input', (event) => { const fieldEl = event.target.closest('[data-service-id][data-field]'); if (!fieldEl) return; updateServiceField(fieldEl.dataset.serviceId, fieldEl.dataset.field, fieldEl.value); });
  $('servicesEditor').addEventListener('click', (event) => { const del = event.target.closest('[data-action="delete-service"]'); if (del) deleteService(del.dataset.serviceId); });

  $('addPromoBtn').addEventListener('click', addPromo);
  $('savePromosBtn').addEventListener('click', savePromos);
  $('promosEditor').addEventListener('input', (event) => { const fieldEl = event.target.closest('[data-promo-id][data-field]'); if (!fieldEl) return; updatePromoField(fieldEl.dataset.promoId, fieldEl.dataset.field, fieldEl.value); });
  $('promosEditor').addEventListener('click', (event) => { const del = event.target.closest('[data-action="delete-promo"]'); if (del) deletePromo(del.dataset.promoId); });

  $('saveReviewsBtn').addEventListener('click', saveReviews);
  $('reviewsEditor').addEventListener('input', (event) => { const fieldEl = event.target.closest('[data-review-id][data-field]'); if (!fieldEl) return; updateReviewField(fieldEl.dataset.reviewId, fieldEl.dataset.field, fieldEl.value); });
  $('reviewsEditor').addEventListener('click', (event) => { const del = event.target.closest('[data-action="delete-review"]'); if (del) deleteReview(del.dataset.reviewId); });
}


async function requireAdminSession(){
  const login=$('adminLogin'), app=$('adminApp');
  if(!adminClient){$('adminLoginError').textContent='Supabase не настроен. Укажите URL проекта в supabase.js.';return;}
  const {data:{session}}=await adminClient.auth.getSession();
  if(!session){login.hidden=false;app.hidden=true;return;}
  const {data:allowed,error}=await adminClient.from('admin_users').select('user_id').eq('user_id',session.user.id).maybeSingle();
  if(error||!allowed){await adminClient.auth.signOut();login.hidden=false;app.hidden=true;$('adminLoginError').textContent='У этой учётной записи нет доступа к админ-панели.';return;}
  login.hidden=true;app.hidden=false;
  await loadAdminData();
  bindEvents();renderScheduleMatrix();renderBookings();renderServicesEditor();renderPromosEditor();renderReviewsEditor();setActiveTab(state.activeTab);
}
async function loadAdminData(){
 const {year,month}=state.monthCursor;
 const from=toISODateLocal(new Date(year,month,1)),to=toISODateLocal(new Date(year,month+1,0));
 const [days,bookings,services,promos,reviews]=await Promise.all([
  adminClient.from('schedule_days').select('*').gte('day',from).lte('day',to),
  adminClient.from('bookings').select('*').order('slot_date').order('slot_time'),
  adminClient.from('services').select('*').order('sort_order').order('id'),
  adminClient.from('promos').select('*').order('sort_order').order('id'),
  adminClient.from('reviews').select('*').order('created_at',{ascending:false})
 ]);
 for(const r of [days,bookings,services,promos,reviews])if(r.error)throw r.error;
 state.scheduleAvailability={};
 for(let d=1;d<=getDaysInMonth(year,month);d++){
  const iso=toISODateLocal(new Date(year,month,d)),row=days.data.find(x=>x.day===iso),free=Array.isArray(row?.available_slots)?row.available_slots:[];
  SLOT_TIMES.forEach(t=>state.scheduleAvailability[slotKey(iso,t)]=free.includes(t));
 }
 state.bookings=bookings.data.map(x=>({id:String(x.id),date:x.slot_date,time:x.slot_time,secondTime:x.second_slot_time,isCouple:x.is_for_two,durationSlots:x.is_for_two?2:1,guest1:x.guest1_name,guest2:x.guest2_name||'',service:x.service_title,contact:x.contact,comment:x.comment||''}));
 state.services=services.data.map(x=>({id:String(x.id),name:x.title,duration:x.duration||'',price:x.price}));
 state.promos=promos.data.map(x=>({id:String(x.id),title:x.title,text:x.description||''}));
 state.reviews=reviews.data.map(x=>({id:String(x.id),name:x.author_name,date:x.review_date,text:x.content}));
 state.savedSnapshots.services=snapshotServices();state.savedSnapshots.promos=snapshotPromos();state.savedSnapshots.reviews=snapshotReviews();
 state.scheduleDirty=false;
}
function buildDefaultMonthAvailability(year,monthIndex){
 const out={};for(let d=1;d<=getDaysInMonth(year,monthIndex);d++){const iso=toISODateLocal(new Date(year,monthIndex,d));SLOT_TIMES.forEach(t=>out[slotKey(iso,t)]=false);}return out;
}
function ensureMonthAvailability(year,monthIndex){
 for(let d=1;d<=getDaysInMonth(year,monthIndex);d++){const iso=toISODateLocal(new Date(year,monthIndex,d));SLOT_TIMES.forEach(t=>{const k=slotKey(iso,t);if(typeof state.scheduleAvailability[k]!=='boolean')state.scheduleAvailability[k]=false;});}
}
function saveScheduleChanges(){
 (async()=>{try{
  const {year,month}=state.monthCursor,rows=[];
  for(let d=1;d<=getDaysInMonth(year,month);d++){const iso=toISODateLocal(new Date(year,month,d));rows.push({day:iso,available_slots:SLOT_TIMES.filter(t=>getSlotAvailability(iso,t)),updated_at:new Date().toISOString()});}
  const {error}=await adminClient.from('schedule_days').upsert(rows,{onConflict:'day'});if(error)throw error;
  setScheduleDirty(false);showToast('Расписание сохранено');
 }catch(e){showToast('Ошибка сохранения: '+e.message);console.error(e);}})();
}
function getBookingTimeRangeLabel(b){return b.isCouple&&b.secondTime?b.time+' – '+b.secondTime:b.time;}
async function cancelBooking(bookingId){
 const b=state.bookings.find(x=>x.id===bookingId);if(!b)return;
 if(!confirm('Отменить запись?\n\n'+formatHumanDateShort(b.date)+', '+getBookingTimeRangeLabel(b)+'\n'+b.guest1))return;
 try{
  const {data:row,error:readError}=await adminClient.from('schedule_days').select('available_slots').eq('day',b.date).maybeSingle();if(readError)throw readError;
  const free=new Set(Array.isArray(row?.available_slots)?row.available_slots:[]);
  free.add(b.time);if(b.isCouple&&b.secondTime)free.add(b.secondTime);
  const {error:deleteError}=await adminClient.from('bookings').delete().eq('id',bookingId);if(deleteError)throw deleteError;
  const {error:updateError}=await adminClient.from('schedule_days').upsert({day:b.date,available_slots:SLOT_TIMES.filter(t=>free.has(t)),updated_at:new Date().toISOString()},{onConflict:'day'});if(updateError)throw updateError;
  state.bookings=state.bookings.filter(x=>x.id!==bookingId);
  if(b.date.startsWith(String(state.monthCursor.year)+'-'+pad2(state.monthCursor.month+1))) {setSlotAvailability(b.date,b.time,true);if(b.secondTime)setSlotAvailability(b.date,b.secondTime,true);}
  renderBookings();renderScheduleMatrix();showToast('Запись отменена, слоты освобождены');
 }catch(e){showToast('Не удалось отменить запись: '+e.message);console.error(e);}
}
async function saveServices(){
 try{
  const {data:old,error:fetchError}=await adminClient.from('services').select('id');if(fetchError)throw fetchError;
  const rows=state.services.map((x,i)=>({...( /^\d+$/.test(String(x.id))?{id:Number(x.id)}:{}),title:String(x.name||'').trim(),duration:String(x.duration||'').trim(),price:Number(x.price)||0,sort_order:i}));
  if(rows.some(x=>!x.title))throw new Error('Заполните названия всех услуг.');
  const {error}=await adminClient.from('services').upsert(rows);if(error)throw error;
  const keep=rows.filter(x=>x.id).map(x=>String(x.id));for(const x of old)if(!keep.includes(String(x.id))){const r=await adminClient.from('services').delete().eq('id',x.id);if(r.error)throw r.error;}
  const {data}=await adminClient.from('services').select('*').order('sort_order').order('id');state.services=data.map(x=>({id:String(x.id),name:x.title,duration:x.duration||'',price:x.price}));
  state.savedSnapshots.services=snapshotServices();renderServicesEditor();$('servicesSaveHint').textContent='Сохранено';showToast('Услуги сохранены');
 }catch(e){showToast('Ошибка сохранения: '+e.message);console.error(e);}
}
async function savePromos(){
 try{
  const {data:old,error:fetchError}=await adminClient.from('promos').select('id');if(fetchError)throw fetchError;
  const rows=state.promos.map((x,i)=>({...( /^\d+$/.test(String(x.id))?{id:Number(x.id)}:{}),title:String(x.title||'').trim(),description:String(x.text||'').trim(),sort_order:i}));
  if(rows.some(x=>!x.title))throw new Error('Заполните заголовки всех акций.');
  const {error}=await adminClient.from('promos').upsert(rows);if(error)throw error;
  const keep=rows.filter(x=>x.id).map(x=>String(x.id));for(const x of old)if(!keep.includes(String(x.id))){const r=await adminClient.from('promos').delete().eq('id',x.id);if(r.error)throw r.error;}
  const {data}=await adminClient.from('promos').select('*').order('sort_order').order('id');state.promos=data.map(x=>({id:String(x.id),title:x.title,text:x.description||''}));
  state.savedSnapshots.promos=snapshotPromos();renderPromosEditor();$('promosSaveHint').textContent='Сохранено';showToast('Акции сохранены');
 }catch(e){showToast('Ошибка сохранения: '+e.message);console.error(e);}
}
async function saveReviews(){
 try{
  const {data:old,error:fetchError}=await adminClient.from('reviews').select('id');if(fetchError)throw fetchError;
  const rows=state.reviews.map(x=>({...( /^\d+$/.test(String(x.id))?{id:Number(x.id)}:{}),author_name:String(x.name||'').trim(),review_date:String(x.date||'').trim(),content:String(x.text||'').trim()}));
  if(rows.some(x=>!x.author_name||!x.content))throw new Error('Заполните имя и текст каждого отзыва.');
  const {error}=await adminClient.from('reviews').upsert(rows);if(error)throw error;
  const keep=rows.filter(x=>x.id).map(x=>String(x.id));for(const x of old)if(!keep.includes(String(x.id))){const r=await adminClient.from('reviews').delete().eq('id',x.id);if(r.error)throw r.error;}
  const {data}=await adminClient.from('reviews').select('*').order('created_at',{ascending:false});state.reviews=data.map(x=>({id:String(x.id),name:x.author_name,date:x.review_date,text:x.content}));
  state.savedSnapshots.reviews=snapshotReviews();renderReviewsEditor();$('reviewsSaveHint').textContent='Сохранено';showToast('Отзывы сохранены');
 }catch(e){showToast('Ошибка сохранения: '+e.message);console.error(e);}
}
async function changeMonth(delta){
 const d=new Date(state.monthCursor.year,state.monthCursor.month+delta,1);state.monthCursor={year:d.getFullYear(),month:d.getMonth()};
 try{await loadAdminData();renderScheduleMatrix();}catch(e){showToast('Не удалось загрузить месяц: '+e.message);}
}
function bindAuthEvents(){
 $('adminLoginForm').addEventListener('submit',async e=>{
  e.preventDefault();$('adminLoginError').textContent='';
  try{
   const {data,error}=await adminClient.auth.signInWithPassword({email:$('adminEmail').value.trim(),password:$('adminPassword').value});
   if(error)throw error;
   const {data:row,error:checkError}=await adminClient.from('admin_users').select('user_id').eq('user_id',data.user.id).maybeSingle();
   if(checkError||!row){await adminClient.auth.signOut();throw new Error('У этой учётной записи нет прав администратора.');}
   await requireAdminSession();
  }catch(err){$('adminLoginError').textContent=err.message||'Ошибка входа';}
 });
 $('logoutBtn').addEventListener('click',async()=>{await adminClient.auth.signOut();$('adminApp').hidden=true;$('adminLogin').hidden=false;});
}
function init(){
 bindAuthEvents();
 requireAdminSession().catch(e=>{console.error(e);$('adminLoginError').textContent='Ошибка загрузки: '+e.message;});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
