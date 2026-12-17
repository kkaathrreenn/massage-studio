const studioClient = window.createStudioSupabase ? window.createStudioSupabase() : null;

const DEFAULT_SLOT_TIMES = ['12:00', '13:00', '14:00', '15:00', '16:00', '17:00', '18:00', '19:00', '20:00', '20:30'];
const COUPLE_MAX_START_INDEX = 7;
const WEEKDAYS_RU = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const MONTHS_RU_GENITIVE = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
];

let SERVICES = [];
let PROMOS = [];
let REVIEWS = [];
let SCHEDULE = [];
let scheduleChannel = null;

const state = {
  activeScreen: 'home',
  forTwo: false,
  scheduleStartDate: '',
};

function byId(id) {
  return document.getElementById(id);
}

function allBy(selector, root) {
  return Array.from((root || document).querySelectorAll(selector));
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toISODateLocal(date) {
  return date.getFullYear() + '-' + pad2(date.getMonth() + 1) + '-' + pad2(date.getDate());
}

function parseISODateLocal(iso) {
  const parts = String(iso).split('-').map(Number);
  return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
}

function formatDateDMY(date) {
  const d = new Date(date);
  return pad2(d.getDate()) + '.' + pad2(d.getMonth() + 1) + '.' + d.getFullYear();
}

function formatScheduleLabel(iso) {
  const d = parseISODateLocal(iso);
  return d.getDate() + ' ' + MONTHS_RU_GENITIVE[d.getMonth()] + ', ' + WEEKDAYS_RU[d.getDay()];
}

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function mapScheduleRow(row) {
  const free = Array.isArray(row.available_slots) ? row.available_slots : [];
  return {
    id: row.day,
    label: formatScheduleLabel(row.day),
    slots: DEFAULT_SLOT_TIMES.map(function (time) {
      return {
        time: time,
        isBooked: !free.includes(time),
      };
    }),
  };
}

function getServiceById(id) {
  return SERVICES.find(function (s) { return s.id === id; }) || null;
}

function getScheduleDay(id) {
  return SCHEDULE.find(function (x) { return x.id === id; }) || null;
}

function getSlot(dayId, time) {
  const d = getScheduleDay(dayId);
  return d ? d.slots.find(function (x) { return x.time === time; }) || null : null;
}

function getSlotIndex(dayId, time) {
  const d = getScheduleDay(dayId);
  return d ? d.slots.findIndex(function (x) { return x.time === time; }) : -1;
}

function isSlotFree(dayId, time) {
  const s = getSlot(dayId, time);
  return Boolean(s && !s.isBooked);
}

function isCoupleSlotAvailable(dayId, time) {
  const i = getSlotIndex(dayId, time);
  const d = getScheduleDay(dayId);
  if (i < 0 || i > COUPLE_MAX_START_INDEX || !d) return false;
  return Boolean(d.slots[i] && !d.slots[i].isBooked && d.slots[i + 1] && !d.slots[i + 1].isBooked);
}

function getScheduleWindow(startDate, count) {
  const total = count || 3;
  const start = parseISODateLocal(startDate);
  const days = [];
  for (let i = 0; i < total; i += 1) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    const iso = toISODateLocal(d);
    let day = getScheduleDay(iso);
    if (!day) {
      day = {
        id: iso,
        label: formatScheduleLabel(iso),
        slots: DEFAULT_SLOT_TIMES.map(function (time) { return { time: time, isBooked: true }; }),
      };
      SCHEDULE.push(day);
    }
    days.push(day);
  }
  return days;
}

function getAvailableSlots(forTwo) {
  getScheduleWindow(state.scheduleStartDate, 30);
  const todayIso = toISODateLocal(new Date());
  const result = [];
  SCHEDULE.filter(function (d) { return d.id >= todayIso; })
    .sort(function (a, b) { return a.id.localeCompare(b.id); })
    .forEach(function (day) {
      day.slots.forEach(function (slot) {
        const ok = forTwo ? isCoupleSlotAvailable(day.id, slot.time) : !slot.isBooked;
        if (ok) {
          result.push({
            dayId: day.id,
            dayLabel: day.label,
            time: slot.time,
            value: day.id + '|' + slot.time,
            label: day.label + ' — ' + slot.time,
          });
        }
      });
    });
  return result;
}

async function loadAllData() {
  if (!studioClient) {
    console.error('Supabase не подключен. Проверьте supabase.js');
    return;
  }

  const todayIso = toISODateLocal(new Date());

  try {
    const res = await studioClient
      .from('schedule_days')
      .select('*')
      .gte('day', todayIso)
      .order('day', { ascending: true });
    if (res.error) throw res.error;
    SCHEDULE = (res.data || []).map(mapScheduleRow);
  } catch (e) {
    console.error('Ошибка загрузки расписания:', e);
  }

  try {
    const res = await studioClient
      .from('services')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });
    if (res.error) throw res.error;
    SERVICES = (res.data || []).map(function (x) {
      return {
        id: String(x.id),
        name: x.title,
        duration: x.duration || '',
        price: x.price,
        priceLabel: Number(x.price).toLocaleString('ru-RU') + ' ₽',
      };
    });
  } catch (e) {
    console.error('Ошибка загрузки услуг:', e);
  }

  try {
    const res = await studioClient
      .from('promos')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });
    if (res.error) throw res.error;
    PROMOS = (res.data || []).map(function (x) {
      return {
        id: String(x.id),
        title: x.title,
        text: x.description || '',
      };
    });
  } catch (e) {
    console.error('Ошибка загрузки акций:', e);
  }

  try {
    const res = await studioClient
      .from('reviews')
      .select('*')
      .order('id', { ascending: false });
    if (res.error) throw res.error;
    REVIEWS = (res.data || []).map(function (x) {
      return {
        id: String(x.id),
        name: x.author_name,
        date: x.review_date,
        text: x.content,
      };
    });
  } catch (e) {
    console.error('Ошибка загрузки отзывов:', e);
  }
}

async function refreshSchedule() {
  if (!studioClient) return;
  const todayIso = toISODateLocal(new Date());
  const res = await studioClient
    .from('schedule_days')
    .select('*')
    .gte('day', todayIso)
    .order('day', { ascending: true });
  if (res.error) throw res.error;
  SCHEDULE = (res.data || []).map(mapScheduleRow);
}

function renderServices() {
  const container = byId('servicesTable');
  if (!container) return;
  if (!SERVICES.length) {
    container.innerHTML = '<p class="reviews__empty">Список услуг скоро появится.</p>';
    return;
  }
  container.innerHTML = SERVICES.map(function (service) {
    const duration = service.duration
      ? '<div class="service-row__duration">' + escapeHtml(service.duration) + '</div>'
      : '<div class="service-row__duration service-row__duration--empty" aria-hidden="true">—</div>';
    return '<div class="service-row"><div class="service-row__name">' + escapeHtml(service.name) + '</div>' + duration + '<div class="service-row__price">' + escapeHtml(service.priceLabel) + '</div></div>';
  }).join('');
}

function renderPromos() {
  const container = byId('promoList');
  if (!container) return;
  if (!PROMOS.length) {
    container.innerHTML = '<p class="reviews__empty">Актуальные акции скоро появятся.</p>';
    return;
  }
  container.innerHTML = PROMOS.map(function (promo) {
    return '<article class="promo-card"><h3 class="promo-card__title">' + escapeHtml(promo.title) + '</h3><p class="promo-card__text">' + escapeHtml(promo.text) + '</p></article>';
  }).join('');
}

function renderSchedule() {
  const container = byId('scheduleList');
  if (!container) return;
  const days = getScheduleWindow(state.scheduleStartDate, 3);
  const calendarIcon = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="1.8" stroke="currentColor" stroke-width="1.2"/><path d="M8 3v4M16 3v4M3 9h18" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';

  container.innerHTML = days.map(function (day, index) {
    const slotsHtml = day.slots.map(function (slot) {
      const cls = slot.isBooked ? 'slot--booked' : 'slot--free';
      return '<span class="slot ' + cls + '">' + escapeHtml(slot.time) + '</span>';
    }).join('');

    const calendarBtn = index === 0
      ? '<button type="button" class="schedule-day__calendar-btn" id="openScheduleCalendar" aria-label="Выбрать дату" title="Выбрать дату">' + calendarIcon + '</button>'
      : '';

    return '<section class="schedule-day"><div class="schedule-day__header"><span>' + escapeHtml(day.label) + '</span>' + calendarBtn + '</div><div class="schedule-day__grid">' + slotsHtml + '</div></section>';
  }).join('');

  bindScheduleCalendarControl();
}

function renderReviews() {
  const container = byId('reviewsList');
  if (!container) return;
  if (!REVIEWS.length) {
    container.innerHTML = '<p class="reviews__empty">Пока нет отзывов. Будьте первым.</p>';
    return;
  }
  container.innerHTML = REVIEWS.map(function (review) {
    return '<article class="review"><p class="review__meta">' + escapeHtml(review.name) + ' | ' + escapeHtml(review.date) + '</p><p class="review__text">' + escapeHtml(review.text) + '</p></article>';
  }).join('');
}

function renderServiceOptions() {
  const select = byId('serviceSelect');
  if (!select) return;
  const currentValue = select.value;
  const bookable = SERVICES.filter(function (s) { return !s.name.toLowerCase().includes('курс'); });
  select.innerHTML = ['<option value="" disabled selected>Выберите услугу</option>']
    .concat(bookable.map(function (s) { return '<option value="' + escapeHtml(s.id) + '">' + escapeHtml(s.name) + '</option>'; }))
    .join('');

  if (state.forTwo) {
 const classic = SERVICES.find(function (x) { return x.name.trim().toLowerCase() === 'классический массаж'; }) || SERVICES[0];
    if (classic) select.value = classic.id;
  } else if (currentValue && getServiceById(currentValue)) {
    select.value = currentValue;
  }
}

function renderSlotOptions() {
  const el = byId('slotSelect');
  if (!el) return;
  const old = el.value;
  const available = getAvailableSlots(state.forTwo);
  el.innerHTML = ['<option value="" disabled selected>Выберите дату</option>']
    .concat(available.map(function (x) { return '<option value="' + escapeHtml(x.value) + '">' + escapeHtml(x.label) + '</option>'; }))
    .join('');
  if (available.some(function (x) { return x.value === old; })) el.value = old;
  const note = byId('slotNote');
  if (note) {
    note.textContent = state.forTwo ? 'Для записи вдвоём нужны два свободных слота подряд (последний слот — 19:00).' : '';
  }
}

function showScreen(screenName, options) {
  const opts = options || {};
  const updateHash = opts.updateHash !== false;
  const target = document.querySelector('.screen[data-screen="' + screenName + '"]');
  if (!target) return;

  allBy('.screen').forEach(function (screen) {
    const isActive = screen === target;
    screen.classList.toggle('screen--active', isActive);
    screen.setAttribute('aria-hidden', String(!isActive));
  });

  state.activeScreen = screenName;
  if (updateHash) {
    const hash = screenName === 'home' ? '#home' : '#' + screenName;
    if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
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
  showScreen(allowed.has(raw) ? raw : 'home', { updateHash: false });
}

function setupNavigation() {
  document.addEventListener('click', function (event) {
    const navTrigger = event.target.closest('[data-nav]');
    if (!navTrigger) return;
    const target = navTrigger.getAttribute('data-nav');
    if (!target) return;
    event.preventDefault();
    showScreen(target);
  });
  window.addEventListener('hashchange', handleHashChange);
}

function syncBookingFormMode() {
  const toggle = byId('forTwoToggle');
  if (!toggle) return;
  const isForTwo = Boolean(toggle.checked);
  state.forTwo = isForTwo;

  const guestsBlock = byId('guestsBlock');
  const singleRow = byId('rowNameSingle');
  const serviceSelect = byId('serviceSelect');
  const serviceWrap = byId('serviceSelectWrap');
  const serviceNote = byId('serviceNote');

  guestsBlock.classList.toggle('is-visible', isForTwo);
  guestsBlock.setAttribute('aria-hidden', String(!isForTwo));
  singleRow.hidden = isForTwo;

  if (isForTwo) {
    byId('guestName').value = '';
    const classic = SERVICES.find(function (x) { return x.name.trim().toLowerCase() === 'классический массаж'; }) || SERVICES[0];
    serviceSelect.value = classic ? classic.id : '';
    serviceSelect.disabled = true;
    serviceWrap.classList.add('is-locked');
    serviceNote.textContent = 'Для записи вдвоём доступен классический массаж.';
  } else {
    byId('guestName1').value = '';
    byId('guestName2').value = '';
    serviceSelect.disabled = false;
    serviceWrap.classList.remove('is-locked');
    serviceNote.textContent = '';
  }

  renderSlotOptions();
}

function getSelectedSlot() {
  const val = byId('slotSelect').value || '';
  const parts = val.split('|');
  const dayId = parts[0];
  const time = parts[1];
  const d = getScheduleDay(dayId);
  return d && time ? { dayId: dayId, time: time, dayLabel: d.label, value: dayId + '|' + time } : null;
}

function validateBookingForm() {
  if (state.forTwo) {
    if (!byId('guestName1').value.trim()) return 'Укажите имя первого гостя.';
    if (!byId('guestName2').value.trim()) return 'Укажите имя второго гостя.';
  } else if (!byId('guestName').value.trim()) {
    return 'Укажите ваше ФИО.';
  }
  if (!byId('serviceSelect').value) return 'Выберите услугу.';
  if (!byId('slotSelect').value) return 'Выберите дату и время.';
  if (!byId('contactInput').value.trim()) return 'Укажите способ связи.';
  return '';
}

async function handleBookingSubmit(event) {
  event.preventDefault();
  const err = byId('formError');
  err.textContent = '';
  const message = validateBookingForm();
  if (message) {
    err.textContent = message;
    return;
  }
  if (!studioClient) {
    err.textContent = 'Ошибка подключения к базе данных.';
    return;
  }

  const selected = getSelectedSlot();
  const two = state.forTwo;
  const service = getServiceById(byId('serviceSelect').value);
  if (!selected || !service) {
    err.textContent = 'Проверьте выбранные данные.';
    return;
  }

  const i = getSlotIndex(selected.dayId, selected.time);
  const day = getScheduleDay(selected.dayId);
  const times = two ? [day.slots[i].time, day.slots[i + 1].time] : [selected.time];

  const payload = {
    slot_date: selected.dayId,
    slot_time: selected.time,
    second_slot_time: two ? times[1] : null,
    is_for_two: two,
    guest1_name: two ? byId('guestName1').value.trim() : byId('guestName').value.trim(),
    guest2_name: two ? byId('guestName2').value.trim() : null,
    service_title: service.name,
    contact: byId('contactInput').value.trim(),
    comment: byId('commentInput').value.trim() || null,
  };

  const readRes = await studioClient
    .from('schedule_days')
    .select('available_slots')
    .eq('day', selected.dayId)
    .maybeSingle();

  if (readRes.error) {
    err.textContent = 'Не удалось проверить расписание: ' + readRes.error.message;
    return;
  }

  const currentFree = Array.isArray(readRes.data && readRes.data.available_slots) ? readRes.data.available_slots : [];
  if (!times.every(function (t) { return currentFree.includes(t); })) {
    err.textContent = 'Это время только что заняли. Выберите другое.';
    await refreshSchedule();
    renderSlotOptions();
    return;
  }

  const remaining = currentFree.filter(function (t) { return !times.includes(t); });
  const reserveRes = await studioClient
    .from('schedule_days')
    .update({ available_slots: remaining, updated_at: new Date().toISOString() })
    .eq('day', selected.dayId);

  if (reserveRes.error) {
    err.textContent = 'Не удалось обновить расписание: ' + reserveRes.error.message;
    return;
  }

  const insertRes = await studioClient.from('bookings').insert(payload);
  if (insertRes.error) {
    err.textContent = 'Не удалось сохранить запись: ' + insertRes.error.message;
    return;
  }

  await refreshSchedule();
  renderSchedule();
  renderSlotOptions();

  const successMsg = two && times[1]
    ? 'Вы записаны на ' + selected.dayLabel + ', ' + selected.time + '–' + times[1] + '. Услуга: ' + service.name + ' (для двоих).'
    : 'Вы записаны на ' + selected.dayLabel + ', ' + selected.time + '. Услуга: ' + service.name + '.';

  byId('successModalText').textContent = successMsg;
  byId('successModal').classList.add('is-open');
  byId('successModal').setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';

  byId('guestName').value = '';
  byId('guestName1').value = '';
  byId('guestName2').value = '';
  byId('contactInput').value = '';
  byId('commentInput').value = '';
  byId('slotSelect').value = '';
  syncBookingFormMode();
}

async function handleReviewSubmit(event) {
  event.preventDefault();
  const name = byId('reviewName').value.trim();
  const content = byId('reviewText').value.trim();
  const err = byId('reviewError');
  err.textContent = '';

  if (!name) { err.textContent = 'Пожалуйста, укажите ваше имя.'; return; }
  if (!content) { err.textContent = 'Пожалуйста, напишите текст отзыва.'; return; }
  if (!studioClient) { err.textContent = 'Ошибка подключения к базе.'; return; }

  const review_date = formatDateDMY(new Date());
  const res = await studioClient
    .from('reviews')
    .insert({ author_name: name, review_date: review_date, content: content })
    .select()
    .single();

  if (res.error) {
    err.textContent = 'Не удалось опубликовать отзыв: ' + res.error.message;
    return;
  }

  REVIEWS.unshift({ id: String(res.data.id), name: res.data.author_name, date: res.data.review_date, text: res.data.content });
  renderReviews();
  byId('reviewModal').classList.remove('is-open');
  byId('reviewModal').setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
}

function bindScheduleCalendarControl() {
  const btn = byId('openScheduleCalendar');
  const input = byId('scheduleDatePicker');
  if (!btn || !input) return;
  btn.addEventListener('click', function () {
    input.value = state.scheduleStartDate;
    if (typeof input.showPicker === 'function') input.showPicker();
    else input.click();
  });
}

function setupSchedulePicker() {
  const input = byId('scheduleDatePicker');
  if (!input) return;
  input.value = state.scheduleStartDate;
  input.addEventListener('change', function () {
    if (!input.value) return;
    state.scheduleStartDate = input.value;
    renderSchedule();
    renderSlotOptions();
  });
}

function bindEvents() {
  byId('forTwoToggle').addEventListener('change', syncBookingFormMode);
  byId('bookingForm').addEventListener('submit', handleBookingSubmit);

  byId('openReviewModal').addEventListener('click', function () {
    byId('reviewModal').classList.add('is-open');
    byId('reviewModal').setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    byId('reviewError').textContent = '';
    byId('reviewName').value = '';
    byId('reviewText').value = '';
  });

  function closeRev() {
    byId('reviewModal').classList.remove('is-open');
    byId('reviewModal').setAttribute('aria-hidden', 'true');
document.body.style.overflow = '';
  }
  byId('closeReviewModal').addEventListener('click', closeRev);
  byId('reviewModalBackdrop').addEventListener('click', closeRev);
  byId('reviewForm').addEventListener('submit', handleReviewSubmit);

  function closeSucc() {
    byId('successModal').classList.remove('is-open');
    byId('successModal').setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }
  byId('successModalClose').addEventListener('click', closeSucc);
  byId('successModalBackdrop').addEventListener('click', closeSucc);
}

async function init() {
  state.scheduleStartDate = toISODateLocal(new Date());
  setupNavigation();
  bindEvents();
  setupSchedulePicker();
  handleHashChange();

  await loadAllData();

  renderServices();
  renderPromos();
  renderSchedule();
  renderReviews();
  renderServiceOptions();
  renderSlotOptions();
  syncBookingFormMode();

  if (studioClient) {
    scheduleChannel = studioClient
      .channel('public-schedule')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'schedule_days' }, async function () {
        try {
          await refreshSchedule();
          renderSchedule();
          renderSlotOptions();
        } catch (e) {
          console.error(e);
        }
      })
      .subscribe();
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
