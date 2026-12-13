'use strict';

/* Lumen Dental Studio - demo booking app.
   Everything lives in localStorage. There are no network requests. */

var STORE_KEY = 'lumen-demo-v1';

var CLINIC = {
  name: 'Lumen Dental Studio',
  phoneDisplay: '+20 100 000 0000',
  phoneIntl: '201000000000',      /* dummy number for the WhatsApp link */
  openMin: 10 * 60,
  lastSlotMin: 19 * 60 + 30,
  slotMin: 30,
  closedWeekday: 5,               /* Friday */
  leadMin: 45                     /* how soon a same-day slot can be booked */
};

var SERVICES = [
  { id: 'checkup',   name: 'Check-up & clean',     mins: 30, price: 400,  note: 'Exam, scale and polish. Start here if you are not sure what you need.' },
  { id: 'filling',   name: 'Tooth-coloured filling', mins: 45, price: 900, note: 'Composite filling for a cavity or a chipped front tooth.' },
  { id: 'rootcanal', name: 'Root canal session',    mins: 60, price: 2500, note: 'One session under local anaesthetic. Most teeth take two visits.' },
  { id: 'whitening', name: 'In-chair whitening',    mins: 45, price: 3000, note: 'One visit, result the same day. We check sensitivity first.' },
  { id: 'emergency', name: 'Emergency toothache',   mins: 30, price: 500,  note: 'Pain relief and an X-ray, booked into the first free gap.' }
];

var DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ---------- small helpers ---------- */

function pad2(n) { return n < 10 ? '0' + n : '' + n; }

function dateKey(d) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function fromKey(k) {
  var p = k.split('-');
  return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
}

function addDays(d, n) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
}

function fmtTime(mins) {
  var h = Math.floor(mins / 60), m = mins % 60;
  var ap = h >= 12 ? 'PM' : 'AM';
  var hh = h % 12; if (hh === 0) hh = 12;
  return hh + ':' + pad2(m) + ' ' + ap;
}

function fmtDay(k) {
  var d = fromKey(k);
  return DAY_NAMES[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
}

function fmtDayShort(k) {
  var d = fromKey(k);
  return DOW[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()];
}

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function money(n) { return 'EGP ' + Number(n).toLocaleString('en-US'); }

function nb(s) { return String(s).replace(/ /g, '&nbsp;'); }

function serviceById(id) {
  for (var i = 0; i < SERVICES.length; i++) { if (SERVICES[i].id === id) return SERVICES[i]; }
  return null;
}

function makeRef() {
  var abc = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  var out = '';
  var buf = new Uint32Array(5);
  if (window.crypto && window.crypto.getRandomValues) { window.crypto.getRandomValues(buf); }
  else { for (var j = 0; j < 5; j++) buf[j] = Math.floor(Math.random() * 4294967295); }
  for (var i = 0; i < 5; i++) out += abc.charAt(buf[i] % abc.length);
  return 'LDS-' + out;
}

/* ---------- state ---------- */

var state = loadState();

var ui = {
  step: 1,
  serviceId: null,
  date: null,
  time: null,
  staffDate: dateKey(new Date()),
  lastBooking: null
};

function loadState() {
  try {
    var raw = window.localStorage.getItem(STORE_KEY);
    if (raw) {
      var data = JSON.parse(raw);
      if (data && Array.isArray(data.bookings)) return data;
    }
  } catch (e) { /* corrupted or blocked storage: fall through to a fresh seed */ }
  return { bookings: seedBookings() };
}

function saveState() {
  try { window.localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
}

/* A couple of demo appointments so the first visitor sees a realistic day. */
function seedBookings() {
  var now = new Date();
  var today = dateKey(now);
  var nowMin = now.getHours() * 60 + now.getMinutes();
  var seeds = [
    { day: 0, time: 11 * 60,      service: 'checkup',   name: 'Mariam Fouad', phone: '0100 000 0001', status: 'arrived' },
    { day: 0, time: 16 * 60 + 30, service: 'filling',   name: 'Omar El-Sayed', phone: '0100 000 0002', status: 'booked' },
    { day: 1, time: 10 * 60 + 30, service: 'whitening', name: 'Salma Adel',    phone: '0100 000 0003', status: 'booked' }
  ];
  var out = [];
  for (var i = 0; i < seeds.length; i++) {
    var s = seeds[i];
    var d = addDays(now, s.day);
    if (d.getDay() === CLINIC.closedWeekday) continue;
    if (s.day === 0 && s.time < nowMin + CLINIC.leadMin) continue;
    out.push({
      ref: makeRef(),
      serviceId: s.service,
      date: dateKey(d),
      time: s.time,
      name: s.name,
      phone: s.phone,
      notes: '',
      status: s.status,
      createdAt: new Date().toISOString()
    });
  }
  return out;
}

/* ---------- availability ---------- */

function isTaken(dateK, mins) {
  for (var i = 0; i < state.bookings.length; i++) {
    var b = state.bookings[i];
    if (b.date === dateK && b.time === mins && b.status !== 'cancelled') return true;
  }
  return false;
}

function slotsFor(dateK) {
  var d = fromKey(dateK);
  if (d.getDay() === CLINIC.closedWeekday) return [];
  var now = new Date();
  var todayK = dateKey(now);
  var nowMin = now.getHours() * 60 + now.getMinutes();
  var out = [];
  for (var m = CLINIC.openMin; m <= CLINIC.lastSlotMin; m += CLINIC.slotMin) {
    if (dateK === todayK && m < nowMin + CLINIC.leadMin) continue;
    out.push(m);
  }
  return out;
}

function freeSlots(dateK) {
  var all = slotsFor(dateK);
  var out = [];
  for (var i = 0; i < all.length; i++) { if (!isTaken(dateK, all[i])) out.push(all[i]); }
  return out;
}

function upcomingDays(count) {
  var out = [];
  var now = new Date();
  for (var i = 0; i < count; i++) out.push(dateKey(addDays(now, i)));
  return out;
}

/* ---------- book view ---------- */

var el = {};

function cacheEls() {
  el.hero = document.getElementById('hero');
  el.viewBook = document.getElementById('view-book');
  el.viewStaff = document.getElementById('view-staff');
  el.steps = document.getElementById('steps');
  el.step1 = document.getElementById('step1');
  el.step2 = document.getElementById('step2');
  el.step3 = document.getElementById('step3');
  el.step4 = document.getElementById('step4');
  el.serviceList = document.getElementById('serviceList');
  el.dayList = document.getElementById('dayList');
  el.slotArea = document.getElementById('slotArea');
  el.summary = document.getElementById('summary');
  el.confirmCard = document.getElementById('confirmCard');
  el.formError = document.getElementById('formError');
  el.name = document.getElementById('name');
  el.phone = document.getElementById('phone');
  el.notes = document.getElementById('notes');
  el.actionbar = document.getElementById('actionbar');
  el.actionMeta = document.getElementById('actionMeta');
  el.primaryBtn = document.getElementById('primaryBtn');
  el.backBtn = document.getElementById('backBtn');
  el.staffDays = document.getElementById('staffDays');
  el.staffStats = document.getElementById('staffStats');
  el.apptList = document.getElementById('apptList');
  el.tabs = document.querySelectorAll('.tab');
}

function renderServices() {
  var html = '';
  for (var i = 0; i < SERVICES.length; i++) {
    var s = SERVICES[i];
    var sel = ui.serviceId === s.id;
    html += '<button type="button" class="service' + (sel ? ' is-selected' : '') + '"' +
      ' role="radio" aria-checked="' + sel + '" data-service="' + s.id + '">' +
        '<span class="service__main">' +
          '<span class="service__name">' + esc(s.name) + '</span>' +
          '<span class="service__note">' + esc(s.note) + '</span>' +
        '</span>' +
        '<span class="service__meta">' +
          '<span class="service__price">' + money(s.price) + '</span>' +
          '<span class="service__mins">' + s.mins + ' min</span>' +
        '</span>' +
      '</button>';
  }
  el.serviceList.innerHTML = html;
}

function renderDays() {
  if (!ui.date) {
    /* preselect the first day that still has a free slot */
    var days0 = upcomingDays(10);
    for (var i = 0; i < days0.length; i++) {
      if (freeSlots(days0[i]).length) { ui.date = days0[i]; break; }
    }
    if (!ui.date) ui.date = days0[0];
  }
  var days = upcomingDays(10);
  var html = '';
  for (var j = 0; j < days.length; j++) {
    var k = days[j];
    var d = fromKey(k);
    var closed = d.getDay() === CLINIC.closedWeekday;
    var free = closed ? 0 : freeSlots(k).length;
    var active = k === ui.date;
    html += '<button type="button" class="day' + (active ? ' is-active' : '') + (closed ? ' is-closed' : '') + '"' +
      ' role="tab" aria-selected="' + active + '" data-date="' + k + '"' + (closed ? ' disabled' : '') + '>' +
        '<span class="day__dow">' + DOW[d.getDay()] + '</span>' +
        '<span class="day__num">' + d.getDate() + '</span>' +
        '<span class="day__free">' + (closed ? 'Closed' : (free === 1 ? '1 free' : free + ' free')) + '</span>' +
      '</button>';
  }
  el.dayList.innerHTML = html;
}

function renderSlots() {
  var all = slotsFor(ui.date);
  var d = fromKey(ui.date);
  if (!all.length) {
    el.slotArea.innerHTML = '<div class="empty">' + (d.getDay() === CLINIC.closedWeekday
      ? 'We are closed on Fridays. Pick another day.'
      : 'No slots left today. Try tomorrow.') + '</div>';
    return;
  }
  var groups = [
    { title: 'Morning', from: 0, to: 12 * 60 },
    { title: 'Afternoon', from: 12 * 60, to: 17 * 60 },
    { title: 'Evening', from: 17 * 60, to: 24 * 60 }
  ];
  var html = '';
  for (var g = 0; g < groups.length; g++) {
    var grp = groups[g];
    var cells = '';
    for (var i = 0; i < all.length; i++) {
      var m = all[i];
      if (m < grp.from || m >= grp.to) continue;
      var taken = isTaken(ui.date, m);
      var sel = ui.time === m;
      cells += '<button type="button" class="slot' + (sel ? ' is-selected' : '') + '"' +
        ' data-time="' + m + '" aria-pressed="' + sel + '"' + (taken ? ' disabled' : '') + '>' +
        fmtTime(m) + (taken ? '<span class="slot__note">Booked</span>' : '') +
        '</button>';
    }
    if (!cells) continue;
    html += '<div class="slotgroup"><p class="slotgroup__title">' + grp.title + '</p>' +
      '<div class="slots">' + cells + '</div></div>';
  }
  var free = freeSlots(ui.date).length;
  html += '<p class="hint">' + free + (free === 1 ? ' slot' : ' slots') + ' free on ' + fmtDayShort(ui.date) +
    '. Greyed slots are already taken.</p>';
  el.slotArea.innerHTML = html;
}

function renderSummary() {
  var s = serviceById(ui.serviceId);
  if (!s || !ui.time) { el.summary.innerHTML = ''; return; }
  el.summary.innerHTML =
    '<div class="summary__row"><span class="summary__k">Treatment</span><span class="summary__v">' + esc(s.name) + '</span></div>' +
    '<div class="summary__row"><span class="summary__k">When</span><span class="summary__v">' + fmtDay(ui.date) + ', ' + fmtTime(ui.time) + '</span></div>' +
    '<div class="summary__row"><span class="summary__k">Takes</span><span class="summary__v">' + s.mins + ' minutes</span></div>' +
    '<div class="summary__row summary__total"><span class="summary__k">Pay at the clinic</span><span class="summary__v">' + money(s.price) + '</span></div>';
}

function renderConfirm() {
  var b = ui.lastBooking;
  if (!b) { el.confirmCard.innerHTML = ''; return; }
  var s = serviceById(b.serviceId);
  var wa = whatsappUrl(b);
  el.confirmCard.innerHTML =
    '<div class="confirm">' +
      '<div class="confirm__tick" aria-hidden="true">&#10003;</div>' +
      '<p class="confirm__title">See you ' + fmtDayShort(b.date) + '</p>' +
      '<p class="confirm__sub">We saved your slot at ' + fmtTime(b.time) + '. Show this reference at the desk.</p>' +
      '<div class="confirm__ref"><span class="confirm__refk">Booking reference</span>' +
        '<span class="confirm__refv">' + esc(b.ref) + '</span></div>' +
      '<div class="confirm__lines">' +
        line('Patient', esc(b.name)) +
        line('Phone', esc(b.phone)) +
        line('Treatment', esc(s ? s.name : '') + (s ? ' &middot; ' + s.mins + ' min' : '')) +
        line('Price', s ? money(s.price) + ' at the clinic' : '') +
      '</div>' +
      '<div class="confirm__actions">' +
        '<a class="btn btn--wa" href="' + wa + '" target="_blank" rel="noopener">Send confirmation on WhatsApp</a>' +
        '<button class="btn btn--ghost" type="button" id="bookAnother">Book another appointment</button>' +
      '</div>' +
      '<p class="notice">Demo: the WhatsApp button opens a chat with a dummy number and a pre-filled message. ' +
      'Nothing is sent, and this booking exists only in this browser.</p>' +
    '</div>';
}

function line(k, v) {
  return '<div class="confirm__line"><span class="summary__k">' + k + '</span><span class="summary__v">' + v + '</span></div>';
}

function whatsappUrl(b) {
  var s = serviceById(b.serviceId);
  var text = 'Hello Lumen Dental Studio (demo). I booked online.\n' +
    'Reference: ' + b.ref + '\n' +
    'Treatment: ' + (s ? s.name : '') + '\n' +
    'When: ' + fmtDay(b.date) + ' at ' + fmtTime(b.time) + '\n' +
    'Name: ' + b.name + '\n' +
    'Phone: ' + b.phone;
  return 'https://wa.me/' + CLINIC.phoneIntl + '?text=' + encodeURIComponent(text);
}

function renderBook() {
  el.hero.hidden = ui.step !== 1;
  el.step1.hidden = ui.step !== 1;
  el.step2.hidden = ui.step !== 2;
  el.step3.hidden = ui.step !== 3;
  el.step4.hidden = ui.step !== 4;
  var items = el.steps.querySelectorAll('li');
  for (var i = 0; i < items.length; i++) {
    var n = Number(items[i].getAttribute('data-step'));
    items[i].className = n === ui.step ? 'is-current' : (n < ui.step ? 'is-done' : '');
  }
  if (ui.step === 1) renderServices();
  if (ui.step === 2) { renderDays(); renderSlots(); }
  if (ui.step === 3) { renderSummary(); }
  if (ui.step === 4) renderConfirm();
  renderActionbar();
}

function renderActionbar() {
  var isStaff = location.hash.indexOf('#/staff') === 0;
  if (isStaff || ui.step === 4) { el.actionbar.hidden = true; return; }
  el.actionbar.hidden = false;
  el.backBtn.hidden = ui.step === 1;
  var s = serviceById(ui.serviceId);
  if (ui.step === 1) {
    el.actionMeta.innerHTML = s ? '<b>' + esc(s.name) + '</b>' + money(s.price) + ' &middot; ' + s.mins + ' min'
                               : 'Step 1 of 3 &middot; pick a treatment';
    el.primaryBtn.textContent = 'Choose a time';
    el.primaryBtn.disabled = !s;
  } else if (ui.step === 2) {
    el.actionMeta.innerHTML = ui.time != null
      ? '<b>' + fmtDayShort(ui.date) + ' &middot; ' + nb(fmtTime(ui.time)) + '</b>' + (s ? esc(s.name) : '')
      : 'Step 2 of 3 &middot; pick a free slot';
    el.primaryBtn.textContent = 'Add your details';
    el.primaryBtn.disabled = ui.time == null;
  } else {
    el.actionMeta.innerHTML = '<b>' + (s ? esc(s.name) : '') + '</b>' +
      (ui.time != null ? fmtDayShort(ui.date) + ' &middot; ' + nb(fmtTime(ui.time)) : '');
    el.primaryBtn.textContent = 'Confirm booking';
    el.primaryBtn.disabled = false;
  }
}

/* ---------- staff view ---------- */

function bookingsFor(dateK) {
  var out = [];
  for (var i = 0; i < state.bookings.length; i++) {
    if (state.bookings[i].date === dateK) out.push(state.bookings[i]);
  }
  out.sort(function (a, b) { return a.time - b.time; });
  return out;
}

function renderStaff() {
  var days = upcomingDays(7);
  if (days.indexOf(ui.staffDate) === -1) ui.staffDate = days[0];
  var html = '';
  for (var i = 0; i < days.length; i++) {
    var k = days[i];
    var d = fromKey(k);
    var active = k === ui.staffDate;
    html += '<button type="button" class="day' + (active ? ' is-active' : '') + '" role="tab"' +
      ' aria-selected="' + active + '" data-sdate="' + k + '">' +
      '<span class="day__dow">' + DOW[d.getDay()] + '</span>' +
      '<span class="day__num">' + d.getDate() + '</span>' +
      '<span class="day__free">' + (k === dateKey(new Date()) ? 'today' : bookingsFor(k).length + ' booked') + '</span>' +
      '</button>';
  }
  el.staffDays.innerHTML = html;

  var list = bookingsFor(ui.staffDate);
  var booked = 0, arrived = 0, cancelled = 0;
  for (var j = 0; j < list.length; j++) {
    if (list[j].status === 'arrived') arrived++;
    else if (list[j].status === 'cancelled') cancelled++;
    else booked++;
  }
  var free = freeSlots(ui.staffDate).length;
  el.staffStats.innerHTML =
    stat(booked, 'booked') + stat(arrived, 'arrived') + stat(cancelled, 'cancelled') + stat(free, 'slots free');

  if (!list.length) {
    el.apptList.innerHTML = '<li class="staff-empty">Nothing booked for ' + fmtDayShort(ui.staffDate) +
      ' yet. Book one from the Book tab and it shows up here.</li>';
    return;
  }
  var rows = '';
  for (var n = 0; n < list.length; n++) {
    var b = list[n];
    var s = serviceById(b.serviceId);
    var cls = b.status === 'arrived' ? ' is-arrived' : (b.status === 'cancelled' ? ' is-cancelled' : '');
    var chip = b.status === 'arrived' ? '<span class="chip chip--arrived">Arrived</span>'
      : b.status === 'cancelled' ? '<span class="chip chip--cancelled">Cancelled &middot; slot free</span>'
      : '<span class="chip chip--booked">Booked</span>';
    var actions = '';
    if (b.status === 'booked') {
      actions += '<button class="minibtn minibtn--ok" type="button" data-act="arrive" data-ref="' + esc(b.ref) + '">Mark arrived</button>';
    }
    if (b.status !== 'cancelled') {
      actions += '<button class="minibtn minibtn--cancel" type="button" data-act="cancel" data-ref="' + esc(b.ref) + '">Cancel</button>';
    }
    rows += '<li class="appt' + cls + '">' +
      '<span class="appt__time">' + fmtTime(b.time) + '</span>' +
      '<div>' +
        '<p class="appt__name">' + esc(b.name) + chip + '</p>' +
        '<p class="appt__meta">' + esc(s ? s.name : '') + ' &middot; ' + (s ? s.mins : '') + ' min &middot; ' +
          (s ? money(s.price) : '') + '</p>' +
        '<p class="appt__ref">' + esc(b.ref) + ' &middot; <a href="tel:' + esc(b.phone.replace(/\s/g, '')) + '">' + esc(b.phone) + '</a>' +
          (b.notes ? ' &middot; ' + esc(b.notes) : '') + '</p>' +
      '</div>' +
      '<div class="appt__actions">' + actions + '</div>' +
    '</li>';
  }
  el.apptList.innerHTML = rows;
}

function stat(n, label) {
  return '<div class="stat"><b>' + n + '</b><span>' + label + '</span></div>';
}

/* ---------- booking ---------- */

function normalisePhone(raw) {
  var digits = String(raw).replace(/[^\d+]/g, '');
  if (digits.indexOf('+20') === 0) digits = '0' + digits.slice(3);
  else if (digits.indexOf('0020') === 0) digits = '0' + digits.slice(4);
  else if (digits.indexOf('20') === 0 && digits.length === 12) digits = '0' + digits.slice(2);
  return digits;
}

function prettyPhone(local) {
  if (local.length === 11) return local.slice(0, 4) + ' ' + local.slice(4, 7) + ' ' + local.slice(7);
  return local;
}

function validateForm() {
  var name = el.name.value.trim();
  var phone = normalisePhone(el.phone.value);
  var msg = '';
  el.name.parentNode.classList.remove('is-invalid');
  el.phone.parentNode.classList.remove('is-invalid');
  if (name.length < 2) {
    msg = 'Please add your full name.';
    el.name.parentNode.classList.add('is-invalid');
  } else if (!/^01[0125]\d{8}$/.test(phone)) {
    msg = 'That mobile number does not look right. Use 11 digits starting 010, 011, 012 or 015.';
    el.phone.parentNode.classList.add('is-invalid');
  }
  if (msg) {
    el.formError.textContent = msg;
    el.formError.hidden = false;
    return null;
  }
  el.formError.hidden = true;
  return { name: name, phone: prettyPhone(phone) };
}

function createBooking(data) {
  if (isTaken(ui.date, ui.time)) {
    el.formError.textContent = 'That slot was just taken. Please pick another time.';
    el.formError.hidden = false;
    ui.time = null;
    goStep(2);
    return;
  }
  var booking = {
    ref: makeRef(),
    serviceId: ui.serviceId,
    date: ui.date,
    time: ui.time,
    name: data.name,
    phone: data.phone,
    notes: el.notes.value.trim().slice(0, 140),
    status: 'booked',
    createdAt: new Date().toISOString()
  };
  state.bookings.push(booking);
  saveState();
  ui.lastBooking = booking;
  el.name.value = '';
  el.phone.value = '';
  el.notes.value = '';
  goStep(4);
}

function goStep(n) {
  ui.step = n;
  renderBook();
  var target = [el.step1, el.step2, el.step3, el.step4][n - 1];
  var title = target.querySelector('.panel__title');
  if (title) title.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function resetFlow() {
  ui.step = 1;
  ui.serviceId = null;
  ui.date = null;
  ui.time = null;
  ui.lastBooking = null;
  renderBook();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- routing + events ---------- */

function route() {
  var isStaff = location.hash.indexOf('#/staff') === 0;
  el.viewBook.hidden = isStaff;
  el.viewStaff.hidden = !isStaff;
  for (var i = 0; i < el.tabs.length; i++) {
    var t = el.tabs[i];
    var on = (t.getAttribute('data-tab') === 'staff') === isStaff;
    t.className = on ? 'tab is-active' : 'tab';
  }
  if (isStaff) { renderStaff(); el.actionbar.hidden = true; }
  else { renderBook(); }
}

function bind() {
  el.serviceList.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-service]');
    if (!btn) return;
    ui.serviceId = btn.getAttribute('data-service');
    ui.time = null;
    renderServices();
    renderActionbar();
  });

  el.dayList.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-date]');
    if (!btn || btn.disabled) return;
    ui.date = btn.getAttribute('data-date');
    ui.time = null;
    renderDays();
    renderSlots();
    renderActionbar();
  });

  el.slotArea.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-time]');
    if (!btn || btn.disabled) return;
    ui.time = Number(btn.getAttribute('data-time'));
    renderSlots();
    renderActionbar();
  });

  el.primaryBtn.addEventListener('click', function () {
    if (ui.step === 1) {
      if (ui.serviceId) goStep(2);
    } else if (ui.step === 2) {
      if (ui.time != null) goStep(3);
    } else if (ui.step === 3) {
      var data = validateForm();
      if (data) createBooking(data);
    }
  });

  el.backBtn.addEventListener('click', function () {
    if (ui.step > 1) goStep(ui.step - 1);
  });

  el.confirmCard.addEventListener('click', function (e) {
    if (e.target && e.target.id === 'bookAnother') resetFlow();
  });

  el.staffDays.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-sdate]');
    if (!btn) return;
    ui.staffDate = btn.getAttribute('data-sdate');
    renderStaff();
  });

  el.apptList.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-act]');
    if (!btn) return;
    var ref = btn.getAttribute('data-ref');
    var act = btn.getAttribute('data-act');
    for (var i = 0; i < state.bookings.length; i++) {
      if (state.bookings[i].ref !== ref) continue;
      state.bookings[i].status = act === 'arrive' ? 'arrived' : 'cancelled';
      saveState();
      break;
    }
    renderStaff();
  });

  document.getElementById('resetDemo').addEventListener('click', function () {
    if (!window.confirm('Reset all demo bookings back to the starting state?')) return;
    state = { bookings: seedBookings() };
    saveState();
    ui.staffDate = dateKey(new Date());
    ui.time = null;
    ui.lastBooking = null;
    renderStaff();
  });

  window.addEventListener('hashchange', route);
  window.addEventListener('storage', function (e) {
    if (e.key !== STORE_KEY) return;
    state = loadState();
    route();
  });
}

function init() {
  cacheEls();
  bind();
  route();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
