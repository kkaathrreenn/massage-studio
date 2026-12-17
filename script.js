/* Supabase-backed public landing page. */

let SERVICES = [];
let PROMOS = [];
let SCHEDULE = [];
let REVIEWS = [];

/* =========================================
   STATE
========================================= */

const state = {
  activeScreen: 'home',
  forTwo: false,
  scheduleStartDate: toISODateLocal(new Date()),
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

  if (!serviceId && !isForTwo) return 'Выберите услугу.';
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

function buildSuccessMessage(details) {
  const { isForTwo, dayLabel, time, serviceName, nextTime } = details;
  if (isForTwo && nextTime) {
    return `Вы записаны на ${dayLabel}, ${time}–${nextTime}. Услуга: ${serviceName} (для двоих). Мы свяжемся с вами для подтверждения.`;
  }
  return `Вы записаны на ${dayLabel}, ${time}. Услуга: ${serviceName}. Мы свяжемся с вами для подтверждения.`;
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
  const days=getScheduleWindow(state.scheduleStartDate, 3);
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
async function handleBookingSubmit(event) {
  event.preventDefault();
  const err = $('formError');
  err.textContent = '';
  const validation = validateBookingForm();
  if (validation) { err.textContent = validation; return; }
  if (!studioClient) { err.textContent = 'Нет подключения к базе данных.'; return; }

  const selected = getSelectedSlot();
  const isForTwo = state.forTwo;
  const service = isForTwo
    ? SERVICES.find(item => item.name === 'Классический массаж')
    : getServiceById($('serviceSelect').value);
  if (!selected || !service) { err.textContent = 'Не удалось определить услугу или время.'; return; }

  const day = getScheduleDay(selected.dayId);
  const index = getSlotIndex(selected.dayId, selected.time);
  const times = isForTwo ? [day?.slots[index]?.time, day?.slots[index + 1]?.time] : [selected.time];
  if (times.some(time => !time)) { err.textContent = 'Недостаточно свободных соседних слотов.'; return; }

  const booking = {
    slot_date: selected.dayId,
    slot_time: selected.time,
    second_slot_time: isForTwo ? times[1] : null,
    is_for_two: isForTwo,
    guest1_name: isForTwo ? $('guestName1').value.trim() : $('guestName').value.trim(),
    guest2_name: isForTwo ? $('guestName2').value.trim() : null,
    service_title: service.name,
    contact: $('contactInput').value.trim(),
    comment: $('commentInput').value.trim() || null
  };

  const { error } = await studioClient.rpc('create_booking_atomic', { p_booking: booking });
  if (error) {
    err.textContent = error.message.includes('SLOT_UNAVAILABLE')
      ? 'Это время только что заняли. Выберите другое.'
      : 'Не удалось оформить запись: ' + error.message;
    try { await refreshSchedule(); renderSchedule(); renderSlotOptions(); } catch (refreshError) { console.error(refreshError); }
    return;
  }

  await refreshSchedule();
  renderSchedule();
  renderSlotOptions();
  openSuccessModal(buildSuccessMessage({
    isForTwo, dayLabel: selected.dayLabel, time: selected.time,
    nextTime: isForTwo ? times[1] : null, serviceName: service.name
  }));
  resetBookingForm({ keepMode: true });
}

async function handleReviewSubmit(event){
 event.preventDefault();const name=$('reviewName').value.trim(),content=$('reviewText').value.trim(),err=$('reviewError');err.textContent='';
 if(!studioClient){err.textContent='Нет подключения к базе данных.';return;}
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
