// ── State ──
const DAYS = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
let _id = Date.now();
const newId = () => 'id' + (++_id);

let state = {
  courses: [
    {
      id: 'c1', name: 'Course A',
      foods: [
        { id: 'f1', name: 'Grilled Chicken', per: 1, unit: 'portion' },
        { id: 'f2', name: 'Mushroom Soup', per: 6, unit: 'pot' },
      ]
    },
    {
      id: 'c2', name: 'Course B',
      foods: [
        { id: 'f3', name: 'Salmon Fillet', per: 1, unit: 'portion' },
        { id: 'f4', name: 'Garden Salad', per: 6, unit: 'bowl' },
      ]
    }
  ],
  // reservations[weekKey][dayIndex] = [ { id, table, guests, courseId }, ... ]
  reservations: {},
  weekOffset: 0,
  selectedDay: 0,  // 0=Mon ... 6=Sun
  dailyDay: 0
};

// ── Persistence ──
function save() { localStorage.setItem('ckp', JSON.stringify(state)); }
function load() {
  try { const d = localStorage.getItem('ckp'); if (d) state = JSON.parse(d); } catch(e) {}
}

// ── Week helpers ──
function getMonday(off) {
  const d = new Date();
  const day = d.getDay();
  d.setDate(d.getDate() - day + (day === 0 ? -6 : 1) + off * 7);
  d.setHours(0,0,0,0);
  return d;
}

function weekKey() { return getMonday(state.weekOffset).toISOString().slice(0,10); }

function weekDates() {
  const m = getMonday(state.weekOffset);
  return Array.from({length:7}, (_,i) => { const d = new Date(m); d.setDate(m.getDate()+i); return d; });
}

function fmt(d) { return d.toLocaleDateString('en-US',{month:'short',day:'numeric'}); }

function updateWeekLabel() {
  const dd = weekDates();
  document.getElementById('weekLabel').textContent = fmt(dd[0]) + ' – ' + fmt(dd[6]);
}

function changeWeek(dir) { state.weekOffset += dir; save(); updateWeekLabel(); renderRes(); renderDaily(); renderShop(); }
function goThisWeek() { state.weekOffset = 0; save(); updateWeekLabel(); renderRes(); renderDaily(); renderShop(); }

// ── Tab switching ──
function switchTab(id, btn) {
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tabs button').forEach(b => b.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  btn.classList.add('active');
  if (id === 'reservations') renderRes();
  if (id === 'daily') renderDaily();
  if (id === 'shopping') renderShop();
}

// ── Escape HTML ──
function esc(s) { const e = document.createElement('span'); e.textContent = s; return e.innerHTML; }

// ── Course CRUD ──
function addCourse() {
  state.courses.push({ id: newId(), name: 'New Course', foods: [] });
  save(); renderCourses();
}

function delCourse(id) {
  if (!confirm('Delete this course?')) return;
  state.courses = state.courses.filter(c => c.id !== id);
  save(); renderCourses();
}

function editCourseName(id, name) {
  const c = state.courses.find(c => c.id === id);
  if (c) { c.name = name; save(); }
}

function addFood(cid) {
  const c = state.courses.find(c => c.id === cid);
  if (c) { c.foods.push({ id: newId(), name: 'New Item', per: 1, unit: 'portion' }); save(); renderCourses(); }
}

function delFood(cid, fid) {
  const c = state.courses.find(c => c.id === cid);
  if (c) { c.foods = c.foods.filter(f => f.id !== fid); save(); renderCourses(); }
}

function editFood(cid, fid, field, val) {
  const c = state.courses.find(c => c.id === cid);
  if (!c) return;
  const f = c.foods.find(f => f.id === fid);
  if (!f) return;
  if (field === 'per') val = parseInt(val) || 1;
  f[field] = val;
  save();
}

// ── Reservation helpers ──
function getDayTables(dayIdx) {
  const wk = weekKey();
  return (state.reservations[wk] && state.reservations[wk][dayIdx]) || [];
}

function setDayTables(dayIdx, tables) {
  const wk = weekKey();
  if (!state.reservations[wk]) state.reservations[wk] = {};
  state.reservations[wk][dayIdx] = tables;
  save();
}

function addTable() {
  const day = state.selectedDay;
  const tables = getDayTables(day);
  const defaultCourse = state.courses.length ? state.courses[0].id : '';
  tables.push({ id: newId(), table: 'T' + (tables.length + 1), guests: 1, courseId: defaultCourse });
  setDayTables(day, tables);
  renderDayContent();
}

function delTable(tid) {
  const day = state.selectedDay;
  let tables = getDayTables(day).filter(t => t.id !== tid);
  setDayTables(day, tables);
  renderDayContent();
}

function editTable(tid, field, val) {
  const day = state.selectedDay;
  const tables = getDayTables(day);
  const t = tables.find(t => t.id === tid);
  if (!t) return;
  if (field === 'guests') val = parseInt(val) || 0;
  t[field] = val;
  setDayTables(day, tables);
  // Don't re-render on every keystroke for text fields
  if (field === 'guests' || field === 'courseId') renderDayContent();
}

function editTableName(tid, val) {
  const day = state.selectedDay;
  const tables = getDayTables(day);
  const t = tables.find(t => t.id === tid);
  if (t) { t.table = val; setDayTables(day, tables); }
}

function acceptTable(tid) {
  const day = state.selectedDay;
  const tables = getDayTables(day);
  const t = tables.find(t => t.id === tid);
  if (t) { t.accepted = !t.accepted; setDayTables(day, tables); renderDayContent(); }
}

function clearDay() {
  if (!confirm('Clear all tables for this day?')) return;
  setDayTables(state.selectedDay, []);
  renderDayContent();
}

function selectDay(dayIdx) {
  state.selectedDay = dayIdx;
  save();
  renderRes();
}

// ── Render: Courses ──
function renderCourses() {
  const el = document.getElementById('coursesList');
  if (!state.courses.length) { el.innerHTML = '<p class="empty">No courses. Click "+ Add Course".</p>'; return; }

  el.innerHTML = state.courses.map(c => `
    <div class="course">
      <div class="course-header">
        <input value="${esc(c.name)}" onchange="editCourseName('${c.id}',this.value)">
        <button onclick="delCourse('${c.id}')">Delete</button>
      </div>
      ${c.foods.map(f => `
        <div class="food-row">
          <input type="text" class="fname" value="${esc(f.name)}" onchange="editFood('${c.id}','${f.id}','name',this.value)">
          <select onchange="editFood('${c.id}','${f.id}','per',this.value)">
            <option value="1" ${f.per===1?'selected':''}>1 per person</option>
            <option value="2" ${f.per===2?'selected':''}>1 per 2 persons</option>
            <option value="6" ${f.per===6?'selected':''}>1 for ≤6 persons</option>
          </select>
          <input type="text" class="funit" value="${esc(f.unit)}" onchange="editFood('${c.id}','${f.id}','unit',this.value)" placeholder="unit">
          <button class="del" onclick="delFood('${c.id}','${f.id}')">✕</button>
        </div>
      `).join('')}
      <button class="add-food" onclick="addFood('${c.id}')">+ Add Food</button>
    </div>
  `).join('');
}

// ── Render: Reservations ──
function renderRes() {
  const dates = weekDates();

  // Day tabs
  const tabsEl = document.getElementById('dayTabs');
  tabsEl.innerHTML = dates.map((d, i) => {
    const count = getDayTables(i).length;
    const badge = count ? ` (${count})` : '';
    return `<button class="${i === state.selectedDay ? 'active' : ''}" onclick="selectDay(${i})">${DAYS[i]}${badge}<br><small>${fmt(d)}</small></button>`;
  }).join('');

  renderDayContent();
}

function renderDayContent() {
  const el = document.getElementById('dayContent');
  const day = state.selectedDay;
  const tables = getDayTables(day);

  if (!state.courses.length) {
    el.innerHTML = '<p class="empty">Add courses first in the Courses tab.</p>';
    return;
  }

  let h = '';

  if (!tables.length) {
    h += '<p class="empty">No tables for this day. Click "+ Add Table".</p>';
  } else {
    tables.forEach(t => {
      const course = state.courses.find(c => c.id === t.courseId);
      h += `
        <div class="table-entry${t.accepted ? ' accepted' : ''}">
          <button class="btn-accept ${t.accepted ? 'on' : ''}" onclick="acceptTable('${t.id}')" title="${t.accepted ? 'Accepted' : 'Click to accept'}">${t.accepted ? '✔' : '○'}</button>
          <label>Table</label>
          <input type="text" class="t-name" value="${esc(t.table)}" onchange="editTableName('${t.id}',this.value)">
          <label>Guests</label>
          <input type="number" class="t-guests" min="1" value="${t.guests}" onchange="editTable('${t.id}','guests',this.value)">
          <label>Course</label>
          <select onchange="editTable('${t.id}','courseId',this.value)">
            ${state.courses.map(c => `<option value="${c.id}" ${c.id===t.courseId?'selected':''}>${esc(c.name)}</option>`).join('')}
          </select>
          <button class="del" onclick="delTable('${t.id}')">✕</button>
        </div>`;
    });

    // Day summary
    let totalGuests = 0;
    const courseCounts = {};
    tables.forEach(t => {
      totalGuests += t.guests;
      const cname = (state.courses.find(c => c.id === t.courseId) || {}).name || '?';
      if (!courseCounts[cname]) courseCounts[cname] = 0;
      courseCounts[cname] += t.guests;
    });
    const summary = Object.entries(courseCounts).map(([n, g]) => `${n}: ${g} pax`).join(' · ');
    h += `<div class="day-summary">${tables.length} tables · ${totalGuests} total guests · ${summary}</div>`;
  }

  h += `<div class="row" style="margin-top:10px;">
    <button onclick="addTable()">+ Add Table</button>
    ${tables.length ? '<button onclick="clearDay()">Clear Day</button>' : ''}
  </div>`;

  el.innerHTML = h;
}

// ── Render: Shopping List ──
function renderShop() {
  const el = document.getElementById('shoppingContent');

  // Gather ALL table reservations for the week
  const allTables = [];
  for (let d = 0; d < 7; d++) {
    getDayTables(d).forEach(t => {
      allTables.push({ ...t, day: d });
    });
  }

  if (!allTables.length) {
    el.innerHTML = '<p class="empty">No reservations entered yet.</p>';
    return;
  }

  // Calculate per table: for each food in the course, servings = ceil(guests / per)
  // Then aggregate by food
  const foodTotals = {}; // key: foodName|unit → { food, unit, servings, details[] }

  allTables.forEach(t => {
    const course = state.courses.find(c => c.id === t.courseId);
    if (!course) return;

    course.foods.forEach(f => {
      const servings = Math.ceil(t.guests / f.per);
      const key = f.name.toLowerCase() + '|' + f.unit.toLowerCase();

      if (!foodTotals[key]) {
        foodTotals[key] = { food: f.name, unit: f.unit, total: 0, details: [] };
      }
      foodTotals[key].total += servings;
      foodTotals[key].details.push({
        day: DAYS[t.day],
        table: t.table,
        guests: t.guests,
        course: course.name,
        per: f.per,
        servings
      });
    });
  });

  // Detail table
  let h = '<h3>Breakdown by Table</h3>';
  h += '<div class="table-wrap"><table><thead><tr><th>Day</th><th>Table</th><th>Guests</th><th>Course</th><th>Food</th><th>Ratio</th><th>Servings</th><th>Unit</th></tr></thead><tbody>';

  allTables.forEach(t => {
    const course = state.courses.find(c => c.id === t.courseId);
    if (!course) return;
    course.foods.forEach((f, fi) => {
      const servings = Math.ceil(t.guests / f.per);
      h += `<tr>
        ${fi === 0 ? `<td rowspan="${course.foods.length}">${DAYS[t.day]}</td><td rowspan="${course.foods.length}">${esc(t.table)}</td><td rowspan="${course.foods.length}">${t.guests}</td><td rowspan="${course.foods.length}">${esc(course.name)}</td>` : ''}
        <td>${esc(f.name)}</td>
        <td>1 per ${f.per}</td>
        <td class="highlight">${servings}</td>
        <td>${esc(f.unit)}</td>
      </tr>`;
    });
  });
  h += '</tbody></table></div>';

  // Consolidated totals
  const items = Object.values(foodTotals);
  h += '<h3 style="margin-top:20px;">Total to Buy (Week)</h3>';
  h += '<table><thead><tr><th>Item</th><th>Total Servings</th><th>Unit</th></tr></thead><tbody>';
  items.forEach(it => {
    h += `<tr><td>${esc(it.food)}</td><td class="highlight">${it.total}</td><td>${esc(it.unit)}</td></tr>`;
  });
  h += '</tbody></table>';

  el.innerHTML = h;
}

// ── Render: Daily Prep ──
function selectDailyDay(dayIdx) {
  state.dailyDay = dayIdx;
  save();
  renderDaily();
}

function renderDaily() {
  const dates = weekDates();

  // Day tabs
  const tabsEl = document.getElementById('dailyDayTabs');
  if (!tabsEl) return;
  tabsEl.innerHTML = dates.map((d, i) => {
    const count = getDayTables(i).length;
    const badge = count ? ` (${count})` : '';
    return `<button class="${i === state.dailyDay ? 'active' : ''}" onclick="selectDailyDay(${i})">${DAYS[i]}${badge}<br><small>${fmt(d)}</small></button>`;
  }).join('');

  const el = document.getElementById('dailyContent');
  const tables = getDayTables(state.dailyDay);

  if (!tables.length) {
    el.innerHTML = '<p class="empty">No reservations for this day.</p>';
    return;
  }

  // Calculate food needed for this day, per table
  const foodTotals = {};

  tables.forEach(t => {
    const course = state.courses.find(c => c.id === t.courseId);
    if (!course) return;
    course.foods.forEach(f => {
      const servings = Math.ceil(t.guests / f.per);
      const key = f.name.toLowerCase() + '|' + f.unit.toLowerCase();
      if (!foodTotals[key]) {
        foodTotals[key] = { food: f.name, unit: f.unit, total: 0 };
      }
      foodTotals[key].total += servings;
    });
  });

  // Per-table breakdown
  let h = '<h3>Food per Table</h3>';
  h += '<div class="table-wrap"><table><thead><tr><th>Table</th><th>Guests</th><th>Course</th><th>Food</th><th>Servings</th><th>Unit</th></tr></thead><tbody>';

  tables.forEach(t => {
    const course = state.courses.find(c => c.id === t.courseId);
    if (!course || !course.foods.length) return;
    course.foods.forEach((f, fi) => {
      const servings = Math.ceil(t.guests / f.per);
      h += '<tr>';
      if (fi === 0) {
        h += `<td rowspan="${course.foods.length}">${esc(t.table)}</td>`;
        h += `<td rowspan="${course.foods.length}">${t.guests}</td>`;
        h += `<td rowspan="${course.foods.length}">${esc(course.name)}</td>`;
      }
      h += `<td>${esc(f.name)}</td><td class="highlight">${servings}</td><td>${esc(f.unit)}</td></tr>`;
    });
  });
  h += '</tbody></table></div>';

  // Day total
  const items = Object.values(foodTotals);
  h += '<h3 style="margin-top:16px;">Total for the Day</h3>';
  h += '<table><thead><tr><th>Item</th><th>Total Servings</th><th>Unit</th></tr></thead><tbody>';
  items.forEach(it => {
    h += `<tr><td>${esc(it.food)}</td><td class="highlight">${it.total}</td><td>${esc(it.unit)}</td></tr>`;
  });
  h += '</tbody></table>';

  el.innerHTML = h;
}

// ── Init ──
load();
updateWeekLabel();
renderCourses();
