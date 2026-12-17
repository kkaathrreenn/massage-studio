const adminClient = window.createStudioSupabase ? window.createStudioSupabase() : null;

const SLOT_TIMES = ['12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '20:30'];
const WEEKDAYS_SHORT_RU = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const MONTHS_RU_GENITIVE = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const MONTHS_RU_NOMINATIVE = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];

const nowDate = new Date();
const state = {
  activeTab: 'schedule',
  monthCursor: { year: nowDate.getFullYear(), month: nowDate.getMonth() },
  scheduleAvailability: {},
  dirtyDates: new Set(),
  scheduleDirty: false,
  bookings: [],
  bookingFilter: 'all',
  services: [],
  deletedServiceIds: [],
  promos: [],
  deletedPromoIds: [],
  reviews: [],
  deletedReviewIds: []
};

function byId(id) { return document.getElementById(id); }
function allBy(selector, root) { return Array.from((root || document).querySelectorAll(selector)); }
function uid(prefix) { return prefix + '-' + Math.random().toString(36).slice(2, 8); }
function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function pad2(n) { return String(n).padStart(2, '0'); }
function toISODateLocal(date) { return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate()); }
function parseISODateLocal(iso) { const parts = String(iso).split('-').map(Number); return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1); }
function getDaysInMonth(year, monthIndex) { return new Date(year, monthIndex + 1, 0).getDate(); }
function formatMonthLabel(year, monthIndex) { return MONTHS_RU_NOMINATIVE[monthIndex] + ' ' + year + ' г.'; }
function formatHumanDate(isoDate) { const d = parseISODateLocal(isoDate); return d.getDate() + ' ' + MONTHS_RU_GENITIVE[d.getMonth()] + ', ' + WEEKDAYS_SHORT_RU[d.getDay()]; }
function formatHumanDateShort(isoDate) { const d = parseISODateLocal(isoDate); return d.getDate() + ' ' + MONTHS_RU_GENITIVE[d.getMonth()]; }
function slotKey(date, time) { return date + '|' + time; }
function getSlotIndex(time) { return SLOT_TIMES.indexOf(time); }
function getTimeByIndex(index) { return SLOT_TIMES[index] || null; }
function isUpcomingBooking(booking) { return String(booking.slot_date).localeCompare(toISODateLocal(new Date())) >= 0; }

function getBookingTimeRangeLabel(booking) {
  if (booking.is_for_two && booking.second_slot_time) {
    const secondIdx = getSlotIndex(booking.second_slot_time);
    const afterSecond = getTimeByIndex(secondIdx + 1);
    if (afterSecond) return booking.slot_time + ' – ' + afterSecond;
    const parts = booking.second_slot_time.split(':').map(Number);
    const endMins = parts[0] * 60 + parts[1] + 60;
    return booking.slot_time + ' – ' + pad2(Math.floor(endMins / 60)) + ':' + pad2(endMins % 60);
  }
  return booking.slot_time;
}

function normalizeContact(contactRaw) {
  const raw = String(contactRaw || '').trim();
  if (!raw) return { type: 'empty', display: '—', href: '', copyValue: '' };
  const tgHandleMatch = raw.match(/^@([a-zA-Z0-9_]{4,})$/);
  if (tgHandleMatch) { const h = tgHandleMatch[1]; return { type: 'telegram', display: '@' + h, href: 'https://t.me' + h, copyValue: '@' + h }; }
  const tgLinkMatch = raw.match(/^(?:https?:\/\/)?t\.me\/([a-zA-Z0-9_]{4,})\/?$/i);
  if (tgLinkMatch) { const h = tgLinkMatch[1]; return { type: 'telegram', display: '@' + h, href: 'https://t.me' + h, copyValue: '@' + h }; }
  const phoneLike = raw.replace(/[^\d+]/g, '');
  if (phoneLike.length >= 10 && /^[+\d\s()\-]+$/.test(raw)) return { type: 'phone', display: raw, href: 'tel:' + phoneLike, copyValue: raw };
  if (/^https?:\/\//i.test(raw)) return { type: 'link', display: raw, href: raw, copyValue: raw };
  return { type: 'text', display: raw, href: '', copyValue: raw };
}

async function copyToClipboard(text) {
  const value = String(text || '');
  if (!value) return false;
  try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(value); return true; } } catch (_) {}
  const ta = document.createElement('textarea');
  ta.value = value; ta.setAttribute('readonly', ''); ta.style.position = 'absolute'; ta.style.left = '-9999px';
  document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (_) {}
  document.body.removeChild(ta);
  return ok;
}

function showToast(message) {
  const toast = byId('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(showToast._timer);
  showToast._timer = window.setTimeout(function () { toast.classList.remove('is-visible'); }, 2400);
}

function setLoggedIn(isIn) {
  const loginEl = byId('loginPanel') || byId('adminLogin');
  const appEl = byId('adminContent') || byId('adminApp');
  const logoutBtn = byId('logoutBtn') || byId('adminLogoutBtn');
  if (loginEl) loginEl.hidden = isIn;
  if (appEl) appEl.hidden = !isIn;
  if (logoutBtn) logoutBtn.hidden = !isIn;
}

async function initAuth() {
  const msgEl = byId('loginMessage') || byId('adminLoginMessage');
  if (!adminClient) {
    if (msgEl) msgEl.textContent = 'Не найден клиент Supabase. Проверьте supabase.js';
    return;
  }
  const res = await adminClient.auth.getSession();
  if (res.data && res.data.session) await verifyAndLoadAdmin();
  else setLoggedIn(false);

  adminClient.auth.onAuthStateChange(function (_event, sessionNow) {
    if (!sessionNow) setLoggedIn(false);
  });
}

async function verifyAndLoadAdmin() {
  const msgEl = byId('loginMessage') || byId('adminLoginMessage');
  const userRes = await adminClient.auth.getUser();
  const user = userRes.data && userRes.data.user;
  if (!user) { setLoggedIn(false); return; }

  const checkRes = await adminClient.from('admin_users').select('user_id').eq('user_id', user.id).maybeSingle();
  if (checkRes.error || !checkRes.data) {
    await adminClient.auth.signOut();
    setLoggedIn(false);
    if (msgEl) msgEl.textContent = 'У этой учётной записи нет прав администратора.';
    return;
  }

  if (msgEl) msgEl.textContent = '';
  setLoggedIn(true);
  await Promise.all([loadMonthSchedule(), loadBookings(), loadServices(), loadPromos(), loadReviews()]);
}

async function loadMonthSchedule() {
  const { year, month } = state.monthCursor;
  byId('monthLabel').textContent = formatMonthLabel(year, month);
  const daysCount = getDaysInMonth(year, month);
  const startIso = toISODateLocal(new Date(year, month, 1));
  const endIso = toISODateLocal(new Date(year, month, daysCount));

  const res = await adminClient.from('schedule_days').select('day, available_slots').gte('day', startIso).lte('day', endIso);
  if (res.error) { showToast('Ошибка загрузки расписания: ' + res.error.message); return; }

  for (let d = 1; d <= daysCount; d += 1) {
    const iso = toISODateLocal(new Date(year, month, d));
    SLOT_TIMES.forEach(function (time) { state.scheduleAvailability[slotKey(iso, time)] = false; });
  }
  (res.data || []).forEach(function (row) {
    (Array.isArray(row.available_slots) ? row.available_slots : []).forEach(function (time) {
      state.scheduleAvailability[slotKey(row.day, time)] = true;
    });
  });

  state.dirtyDates.clear();
  setScheduleDirty(false);
  renderScheduleMatrix();
}

function getSlotAvailability(date, time) { return Boolean(state.scheduleAvailability[slotKey(date, time)]); }
function setSlotAvailability(date, time, isFree) { state.scheduleAvailability[slotKey(date, time)] = Boolean(isFree); state.dirtyDates.add(date); }

function renderScheduleMatrix() {
  const { year, month } = state.monthCursor;
  const daysInMonth = getDaysInMonth(year, month);
  const dayHeaders = [];
  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, month, day);
    const weekday = WEEKDAYS_SHORT_RU[date.getDay()];
    const weekendClass = (date.getDay() === 0 || date.getDay() === 6) ? ' is-weekend' : '';
    dayHeaders.push('<th class="schedule-matrix__day' + weekendClass + '" scope="col"><span class="schedule-matrix__day-num">' + pad2(day) + '</span><span class="schedule-matrix__day-week">' + weekday + '</span></th>');
  }

  const rowsHtml = SLOT_TIMES.map(function (time) {
    const cells = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = toISODateLocal(new Date(year, month, day));
      const checked = getSlotAvailability(iso, time);
      const checkboxId = 'slot-' + iso + '-' + time.replace(':', '');
      cells.push('<td class="schedule-matrix__cell"><div class="schedule-matrix__cell-inner"><label class="slot-check" for="' + checkboxId + '"><input class="slot-checkbox" type="checkbox" id="' + checkboxId + '" data-date="' + iso + '" data-time="' + time + '" ' + (checked ? 'checked' : '') + '><span class="slot-checkbox__ui" aria-hidden="true"><svg width="10" height="8" viewBox="0 0 10 8" fill="none"><path d="M1 4l2.2 2.2L9 1" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span></label></div></td>');
    }
    return '<tr><th class="schedule-matrix__time" scope="row">' + time + '</th>' + cells.join('') + '</tr>';
  }).join('');

  byId('scheduleMatrix').innerHTML = '<thead><tr><th class="schedule-matrix__corner" scope="col">Время</th>' + dayHeaders.join('') + '</tr></thead><tbody>' + rowsHtml + '</tbody>';
}

function setScheduleDirty(isDirty) {
  state.scheduleDirty = Boolean(isDirty);
  const status = byId('scheduleSaveStatus');
  if (!status) return;
  status.classList.toggle('is-dirty', state.scheduleDirty);
  status.classList.toggle('is-saved', !state.scheduleDirty);
  const txt = status.querySelector('.save-status__text');
  if (txt) txt.textContent = state.scheduleDirty ? 'Есть несохраненные изменения' : 'Все изменения сохранены';
}

function handleScheduleMatrixChange(event) {
  const checkbox = event.target.closest('.slot-checkbox');
  if (!checkbox) return;
  setSlotAvailability(checkbox.dataset.date, checkbox.dataset.time, checkbox.checked);
  setScheduleDirty(true);
}

async function saveScheduleChanges() {
  if (!state.dirtyDates.size) { showToast('Нет изменений для сохранения'); return; }
  const btn = byId('saveScheduleBtn');
  btn.disabled = true;
  try {
    const payload = Array.from(state.dirtyDates).map(function (day) {
      return {
        day: day,
        available_slots: SLOT_TIMES.filter(function (time) { return getSlotAvailability(day, time); }),
        updated_at: new Date().toISOString()
      };
    });
    const res = await adminClient.from('schedule_days').upsert(payload, { onConflict: 'day' });
    if (res.error) throw res.error;
    state.dirtyDates.clear();
    setScheduleDirty(false);
    showToast('Расписание сохранено');
  } catch (err) {
    console.error(err);
    showToast('Ошибка сохранения: ' + err.message);
  } finally {
    btn.disabled = false;
  }
}

async function changeMonth(delta) {
  if (state.scheduleDirty && !window.confirm('Есть несохраненные изменения. Переключить месяц без сохранения?')) return;
  const next = new Date(state.monthCursor.year, state.monthCursor.month + delta, 1);
  state.monthCursor = { year: next.getFullYear(), month: next.getMonth() };
  await loadMonthSchedule();
}
async function loadBookings() {
  const res = await adminClient.from('bookings').select('*').order('slot_date', { ascending: true }).order('slot_time', { ascending: true });
  if (res.error) { showToast('Ошибка загрузки записей: ' + res.error.message); return; }
  state.bookings = res.data || [];
  renderBookings();
}

function getFilteredBookings() {
  let items = state.bookings.slice();
  if (state.bookingFilter === 'upcoming') items = items.filter(isUpcomingBooking);
  if (state.bookingFilter === 'couple') items = items.filter(function (b) { return b.is_for_two; });
  return items;
}

function renderBookings() {
  const container = byId('bookingsList');
  if (!container) return;
  const bookings = getFilteredBookings();
  const badge = byId('bookingsCountBadge');
  if (badge) badge.textContent = String(state.bookings.length);

  if (!bookings.length) {
    container.innerHTML = '<div class="empty-state">' + (state.bookingFilter === 'all' ? 'Пока нет записей.' : 'По выбранному фильтру записей нет.') + '</div>';
    return;
  }

  container.innerHTML = bookings.map(function (booking) {
    const dateLabel = formatHumanDate(booking.slot_date);
    const timeLabel = getBookingTimeRangeLabel(booking);
    const coupleBadge = booking.is_for_two ? '<span class="badge badge--couple">ДЛЯ ДВОИХ</span>' : '';
    const typeBadge = booking.is_for_two ? '' : '<span class="badge badge--muted">Одиночная запись</span>';
    const guestsValue = booking.is_for_two ? ('Гость 1: ' + (booking.guest1_name || '—') + '\nГость 2: ' + (booking.guest2_name || '—')) : (booking.guest1_name || '—');

    const contact = normalizeContact(booking.contact);
    let contactHtml = '<span class="booking-field__value">' + escapeHtml(contact.display) + '</span>';
    if (contact.type === 'telegram' || contact.type === 'phone' || contact.type === 'link') {
      const attrs = (contact.type === 'telegram' || contact.type === 'link') ? ' target="_blank" rel="noopener noreferrer"' : '';
      contactHtml = '<div class="contact-row"><a class="contact-link" href="' + escapeHtml(contact.href) + '"' + attrs + '>' + escapeHtml(contact.display) + '</a><button class="copy-btn" type="button" data-copy="' + escapeHtml(contact.copyValue) + '"><span>Скопировать</span></button></div>';
    } else if (contact.type === 'text') {
      contactHtml = '<div class="contact-row"><span class="booking-field__value">' + escapeHtml(contact.display) + '</span><button class="copy-btn" type="button" data-copy="' + escapeHtml(contact.copyValue) + '"><span>Скопировать</span></button></div>';
    }

    const commentBlock = booking.comment && booking.comment.trim()
      ? '<div class="booking-card__comment"><span class="booking-card__comment-label">Комментарий</span><p class="booking-card__comment-text">' + escapeHtml(booking.comment) + '</p></div>'
      : '';

    return '<article class="booking-card"><div class="booking-card__top"><div class="booking-card__datetime"><p class="booking-card__date">' + escapeHtml(dateLabel) + ' — ' + escapeHtml(timeLabel) + '</p><div class="booking-card__meta">' + coupleBadge + typeBadge + '<span class="booking-card__id">#' + booking.id + '</span></div></div><div class="booking-card__actions-top"><button class="btn btn--secondary" type="button" data-action="cancel-booking" data-booking-id="' + booking.id + '">Отменить запись</button></div></div><div class="booking-card__grid"><div class="booking-field"><span class="booking-field__label">' + (booking.is_for_two ? 'Гости' : 'ФИО') + '</span><div class="booking-field__value booking-field__value--strong">' + escapeHtml(guestsValue) + '</div></div><div class="booking-field"><span class="booking-field__label">Услуга</span><div class="booking-field__value">' + escapeHtml(booking.service_title || '—') + '</div></div><div class="booking-field"><span class="booking-field__label">Способ связи</span><div class="booking-field__value">' + contactHtml + '</div></div></div>' + commentBlock + '</article>';
  }).join('');
}

function setBookingFilter(filter) {
  state.bookingFilter = filter;
  allBy('.filter-btn[data-booking-filter]').forEach(function (btn) {
    const isActive = btn.dataset.bookingFilter === filter;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });
  renderBookings();
}

async function cancelBooking(bookingId) {
  const booking = state.bookings.find(function (item) { return String(item.id) === String(bookingId); });
  if (!booking) return;
  const label = formatHumanDateShort(booking.slot_date) + ', ' + getBookingTimeRangeLabel(booking);
  const who = booking.is_for_two ? (booking.guest1_name + ' / ' + booking.guest2_name) : booking.guest1_name;
  if (!window.confirm('Отменить запись?\n\n' + label + '\n' + who)) return;

  try {
    const delRes = await adminClient.from('bookings').delete().eq('id', booking.id);
    if (delRes.error) throw delRes.error;

    const fetchRes = await adminClient.from('schedule_days').select('available_slots').eq('day', booking.slot_date).maybeSingle();
    if (fetchRes.error) throw fetchRes.error;

    const slotSet = new Set(Array.isArray(fetchRes.data && fetchRes.data.available_slots) ? fetchRes.data.available_slots : []);
    slotSet.add(booking.slot_time);
    if (booking.is_for_two && booking.second_slot_time) slotSet.add(booking.second_slot_time);

    const sortedSlots = SLOT_TIMES.filter(function (t) { return slotSet.has(t); });
    const upsertRes = await adminClient.from('schedule_days').upsert({ day: booking.slot_date, available_slots: sortedSlots, updated_at: new Date().toISOString() }, { onConflict: 'day' });
    if (upsertRes.error) throw upsertRes.error;

    state.bookings = state.bookings.filter(function (item) { return String(item.id) !== String(bookingId); });
    renderBookings();
    await loadMonthSchedule();
    showToast('Запись отменена, слоты снова свободны');
  } catch (err) {
    console.error(err);
    showToast('Ошибка при отмене: ' + err.message);
  }
}

async function handleBookingsListClick(event) {
  const copyBtn = event.target.closest('[data-copy]');
  if (copyBtn) {
    const ok = await copyToClipboard(copyBtn.getAttribute('data-copy') || '');
    if (ok) {
      copyBtn.classList.add('copied');
      const label = copyBtn.querySelector('span');
      if (label) label.textContent = 'Скопировано';
      window.setTimeout(function () { copyBtn.classList.remove('copied'); if (label) label.textContent = 'Скопировать'; }, 1200);
    }
    return;
  }
  const cancelBtn = event.target.closest('[data-action="cancel-booking"]');
  if (cancelBtn) await cancelBooking(cancelBtn.dataset.bookingId);
}

async function loadServices() {
  const res = await adminClient.from('services').select('*').order('sort_order', { ascending: true }).order('id', { ascending: true });
  if (res.error) { showToast('Ошибка загрузки услуг: ' + res.error.message); return; }
  state.services = (res.data || []).map(function (row) { return { id: String(row.id), isNew: false, name: row.title || '', duration: row.duration || '', price: row.price != null ? row.price : '' }; });
  state.deletedServiceIds = [];
  renderServicesEditor();
}

function renderServicesEditor() {
  const container = byId('servicesEditor');
  if (!container) return;
  if (!state.services.length) { container.innerHTML = '<div class="empty-state">Услуг пока нет. Добавьте первую услугу.</div>'; return; }
  container.innerHTML = state.services.map(function (s) { return '<div class="service-row"><div class="service-row__field"><input class="input input--sm" type="text" data-service-id="' + escapeHtml(s.id) + '" data-field="name" value="' + escapeHtml(s.name) + '" placeholder="Название услуги"></div><div class="service-row__field"><input class="input input--sm" type="text" data-service-id="' + escapeHtml(s.id) + '" data-field="duration" value="' + escapeHtml(s.duration) + '" placeholder="Например, 60 мин"></div><div class="service-row__field"><input class="input input--sm" type="number" min="0" step="50" data-service-id="' + escapeHtml(s.id) + '" data-field="price" value="' + escapeHtml(s.price) + '" placeholder="3000"></div><div class="service-row__actions"><button class="icon-btn icon-btn--danger" type="button" data-action="delete-service" data-service-id="' + escapeHtml(s.id) + '" title="Удалить"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12M10 11v5M14 11v5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></div></div>'; }).join('');
}

function addService() { state.services.push({ id: uid('new-svc'), isNew: true, name: '', duration: '', price: '' }); renderServicesEditor(); byId('servicesSaveHint').textContent = 'Есть несохраненные изменения'; }
function deleteService(serviceId) {
  const s = state.services.find(function (x) { return x.id === serviceId; });
  if (!s || !window.confirm('Удалить "' + (s.name || 'услугу') + '"?')) return;
  if (!s.isNew) state.deletedServiceIds.push(Number(s.id));
  state.services = state.services.filter(function (x) { return x.id !== serviceId; });
  renderServicesEditor();
  byId('servicesSaveHint').textContent = 'Есть несохраненные изменения';
}

async function saveServices() {
  const btn = byId('saveServicesBtn'); btn.disabled = true;
  try {
    if (state.deletedServiceIds.length) {
      const delRes = await adminClient.from('services').delete().in('id', state.deletedServiceIds);
      if (delRes.error) throw delRes.error;
      state.deletedServiceIds = [];
    }
    for (let i = 0; i < state.services.length; i += 1) {
      const s = state.services[i];
      const title = String(s.name || '').trim();
      if (!title) continue;
      const payload = { title: title, duration: String(s.duration || '').trim(), price: Number(s.price) || 0, sort_order: i + 1 };
      const res = s.isNew ? await adminClient.from('services').insert(payload) : await adminClient.from('services').update(payload).eq('id', Number(s.id));
      if (res.error) throw res.error;
    }
    await loadServices();
    byId('servicesSaveHint').textContent = 'Сохранено';
    showToast('Услуги и прайс сохранены');
    window.setTimeout(function () { byId('servicesSaveHint').textContent = ''; }, 2000);
  } catch (err) { console.error(err); showToast('Ошибка: ' + err.message); }
  finally { btn.disabled = false; }
}

async function loadPromos() {
  const res = await adminClient.from('promos').select('*').order('sort_order', { ascending: true }).order('id', { ascending: true });
  if (res.error) { showToast('Ошибка загрузки акций: ' + res.error.message); return; }
  state.promos = (res.data || []).map(function (row) { return { id: String(row.id), isNew: false, title: row.title || '', text: row.description || '' }; });
  state.deletedPromoIds = [];
  renderPromosEditor();
}

function renderPromosEditor() {
  const container = byId('promosEditor');
  if (!container) return;
  if (!state.promos.length) { container.innerHTML = '<div class="empty-state">Акций пока нет. Добавьте первую акцию.</div>'; return; }
  container.innerHTML = state.promos.map(function (p, idx) {
    return '<article class="promo-editor-card"><div class="promo-editor-card__top"><div class="promo-editor-card__title-wrap"><p class="promo-editor-card__index">Акция ' + (idx + 1) + '</p><label class="field-label">Заголовок акции</label><input class="input" type="text" data-promo-id="' + escapeHtml(p.id) + '" data-field="title" value="' + escapeHtml(p.title) + '"></div><button class="icon-btn icon-btn--danger" type="button" data-action="delete-promo" data-promo-id="' + escapeHtml(p.id) + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M4 7h16M9 7V5h6v2M7 7l1 12h8l1-12M10 11v5M14 11v5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></div><div class="promo-editor-card__body"><label class="field-label">Описание условий</label><textarea class="textarea" data-promo-id="' + escapeHtml(p.id) + '" data-field="text">' + escapeHtml(p.text) + '</textarea></div></article>';
  }).join('');
}

function addPromo() { state.promos.push({ id: uid('new-promo'), isNew: true, title: '', text: '' }); renderPromosEditor(); byId('promosSaveHint').textContent = 'Есть несохраненные изменения'; }
function deletePromo(promoId) {
  const p = state.promos.find(function (x) { return x.id === promoId; });
  if (!p || !window.confirm('Удалить "' + (p.title || 'акцию') + '"?')) return;
  if (!p.isNew) state.deletedPromoIds.push(Number(p.id));
  state.promos = state.promos.filter(function (x) { return x.id !== promoId; });
  renderPromosEditor();
  byId('promosSaveHint').textContent = 'Есть несохраненные изменения';
}

async function savePromos() {
  const btn = byId('savePromosBtn'); btn.disabled = true;
  try {
    if (state.deletedPromoIds.length) {
      const delRes = await adminClient.from('promos').delete().in('id', state.deletedPromoIds);
      if (delRes.error) throw delRes.error;
      state.deletedPromoIds = [];
    }
    for (let i = 0; i < state.promos.length; i += 1) {
      const p = state.promos[i];
      const title = String(p.title || '').trim();
      if (!title) continue;
      const payload = { title: title, description: String(p.text || '').trim(), sort_order: i + 1 };
      const res = p.isNew ? await adminClient.from('promos').insert(payload) : await adminClient.from('promos').update(payload).eq('id', Number(p.id));
      if (res.error) throw res.error;
    }
    await loadPromos();
    byId('promosSaveHint').textContent = 'Сохранено';
    showToast('Акции сохранены');
    window.setTimeout(function () { byId('promosSaveHint').textContent = ''; }, 2000);
  } catch (err) { console.error(err); showToast('Ошибка: ' + err.message); }
  finally { btn.disabled = false; }
}

async function loadReviews() {
  const res = await adminClient.from('reviews').select('*').order('id', { ascending: false });
  if (res.error) { showToast('Ошибка загрузки отзывов: ' + res.error.message); return; }
  state.reviews = (res.data || []).map(function (row) { return { id: String(row.id), name: row.author_name || '', date: row.review_date || '', text: row.content || '' }; });
  state.deletedReviewIds = [];
  renderReviewsEditor();
}

function renderReviewsEditor() {
  const container = byId('reviewsEditor');
  if (!container) return;
  if (!state.reviews.length) { container.innerHTML = '<div class="empty-state">Отзывов пока нет.</div>'; return; }
  container.innerHTML = state.reviews.map(function (r) {
    return '<article class="review-editor-card"><div class="review-editor-card__grid"><div><label class="field-label">Имя автора</label><input class="input" type="text" data-review-id="' + escapeHtml(r.id) + '" data-field="name" value="' + escapeHtml(r.name) + '"></div><div><label class="field-label">Дата</label><input class="input" type="text" data-review-id="' + escapeHtml(r.id) + '" data-field="date" value="' + escapeHtml(r.date) + '"></div></div><div><label class="field-label">Текст отзыва</label><textarea class="textarea" data-review-id="' + escapeHtml(r.id) + '" data-field="text">' + escapeHtml(r.text) + '</textarea></div><div class="review-editor-card__footer"><button class="btn btn--danger-text" type="button" data-action="delete-review" data-review-id="' + escapeHtml(r.id) + '">Удалить отзыв</button></div></article>';
  }).join('');
}

function deleteReview(reviewId) {
  const r = state.reviews.find(function (x) { return x.id === reviewId; });
  if (!r || !window.confirm('Удалить отзыв от "' + (r.name || 'клиента') + '"?')) return;
  state.deletedReviewIds.push(Number(r.id));
  state.reviews = state.reviews.filter(function (x) { return x.id !== reviewId; });
  renderReviewsEditor();
  byId('reviewsSaveHint').textContent = 'Есть несохраненные изменения';
}

async function saveReviews() {
  const btn = byId('saveReviewsBtn'); btn.disabled = true;
  try {
    if (state.deletedReviewIds.length) {
      const delRes = await adminClient.from('reviews').delete().in('id', state.deletedReviewIds);
      if (delRes.error) throw delRes.error;
      state.deletedReviewIds = [];
    }
    for (let i = 0; i < state.reviews.length; i += 1) {
      const r = state.reviews[i];
      const res = await adminClient.from('reviews').update({ author_name: String(r.name || '').trim(), review_date: String(r.date || '').trim(), content: String(r.text || '').trim() }).eq('id', Number(r.id));
      if (res.error) throw res.error;
    }
    await loadReviews();
    byId('reviewsSaveHint').textContent = 'Сохранено';
    showToast('Отзывы сохранены');
    window.setTimeout(function () { byId('reviewsSaveHint').textContent = ''; }, 2000);
  } catch (err) { console.error(err); showToast('Ошибка: ' + err.message); }
  finally { btn.disabled = false; }
}

function setActiveTab(tabName) {
  state.activeTab = tabName;
  allBy('.tab[data-tab]').forEach(function (btn) { const isActive = btn.dataset.tab === tabName; btn.classList.toggle('is-active', isActive); btn.setAttribute('aria-selected', String(isActive)); });
  allBy('.tab-panel[data-tab-panel]').forEach(function (panel) { const isActive = panel.dataset.tabPanel === tabName; panel.classList.toggle('is-active', isActive); panel.hidden = !isActive; });
}

function bindEvents() {
  const loginForm = byId('loginForm') || byId('adminLoginForm');
  if (loginForm) {
    loginForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!adminClient) return;
      const msgEl = byId('loginMessage') || byId('adminLoginMessage');
      if (msgEl) msgEl.textContent = 'Выполняется вход...';
      const emailEl = byId('loginEmail') || byId('adminEmail');
      const passEl = byId('loginPassword') || byId('adminPassword');
      const res = await adminClient.auth.signInWithPassword({ email: emailEl.value.trim(), password: passEl.value });
      if (res.error) { if (msgEl) msgEl.textContent = 'Неверный email или пароль'; return; }
      await verifyAndLoadAdmin();
    });
  }

  const logoutBtn = byId('logoutBtn') || byId('adminLogoutBtn');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async function () {
      if (state.scheduleDirty && !window.confirm('Есть несохраненные изменения. Выйти без сохранения?')) return;
      await adminClient.auth.signOut();
      setLoggedIn(false);
    });
  }

  const tabsEl = document.querySelector('.tabs');
  if (tabsEl) {
    tabsEl.addEventListener('click', function (e) {
      const btn = e.target.closest('.tab[data-tab]');
      if (btn) setActiveTab(btn.dataset.tab);
    });
  }

  byId('prevMonthBtn').addEventListener('click', function () { changeMonth(-1); });
  byId('nextMonthBtn').addEventListener('click', function () { changeMonth(1); });
  byId('saveScheduleBtn').addEventListener('click', saveScheduleChanges);
  byId('scheduleMatrix').addEventListener('change', handleScheduleMatrixChange);

  byId('bookingsList').addEventListener('click', handleBookingsListClick);
  allBy('.filter-btn[data-booking-filter]').forEach(function (btn) { btn.addEventListener('click', function () { setBookingFilter(btn.dataset.bookingFilter); }); });

  byId('addServiceBtn').addEventListener('click', addService);
  byId('saveServicesBtn').addEventListener('click', saveServices);
  byId('servicesEditor').addEventListener('input', function (e) {
    const el = e.target.closest('[data-service-id][data-field]');
    if (!el) return;
    const svc = state.services.find(function (s) { return s.id === el.dataset.serviceId; });
    if (svc) svc[el.dataset.field] = el.value;
    byId('servicesSaveHint').textContent = 'Есть несохраненные изменения';
  });
  byId('servicesEditor').addEventListener('click', function (e) {
    const del = e.target.closest('[data-action="delete-service"]');
    if (del) deleteService(del.dataset.serviceId);
  });

  byId('addPromoBtn').addEventListener('click', addPromo);
  byId('savePromosBtn').addEventListener('click', savePromos);
  byId('promosEditor').addEventListener('input', function (e) {
    const el = e.target.closest('[data-promo-id][data-field]');
    if (!el) return;
    const p = state.promos.find(function (x) { return x.id === el.dataset.promoId; });
    if (p) p[el.dataset.field] = el.value;
    byId('promosSaveHint').textContent = 'Есть несохраненные изменения';
  });
  byId('promosEditor').addEventListener('click', function (e) {
    const del = e.target.closest('[data-action="delete-promo"]');
    if (del) deletePromo(del.dataset.promoId);
  });

  byId('saveReviewsBtn').addEventListener('click', saveReviews);
  byId('reviewsEditor').addEventListener('input', function (e) {
    const el = e.target.closest('[data-review-id][data-field]');
    if (!el) return;
    const r = state.reviews.find(function (x) { return x.id === el.dataset.reviewId; });
    if (r) r[el.dataset.field] = el.value;
    byId('reviewsSaveHint').textContent = 'Есть несохраненные изменения';
  });
  byId('reviewsEditor').addEventListener('click', function (e) {
    const del = e.target.closest('[data-action="delete-review"]');
    if (del) deleteReview(del.dataset.reviewId);
  });
}

function init() {
  bindEvents();
  initAuth();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
