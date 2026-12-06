// ===== GLOBAL STATE =====
let QUESTIONS = [];
const STORAGE_KEY = 'social_9_11_master_v1';
const state = {
  solvedMap: {},
  wrongNotes: [],
  currentQueue: [],
  currentIndex: 0,
  sessionCorrect: 0,
  sessionTotal: 0,
  filterUnit: 'ALL',
  filterType: 'ALL',
  streak: 0,
  isAnswered: false,
  sessionTitle: ''
};

// ===== HELPERS =====
function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normalizeForMatch(str) {
  return String(str)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function removeFromWrongNotes(id) {
  const idx = state.wrongNotes.indexOf(id);
  if (idx >= 0) state.wrongNotes.splice(idx, 1);
}

// ===== PERSISTENCE =====
function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      solvedMap: state.solvedMap,
      wrongNotes: state.wrongNotes,
      streak: state.streak,
      session: {
        currentQueue: state.currentQueue,
        currentIndex: state.currentIndex,
        sessionCorrect: state.sessionCorrect,
        sessionTotal: state.sessionTotal,
        sessionTitle: state.sessionTitle
      }
    }));
  } catch (e) {}
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    state.solvedMap = (s.solvedMap && typeof s.solvedMap === 'object') ? s.solvedMap : {};
    state.wrongNotes = Array.isArray(s.wrongNotes) ? s.wrongNotes : [];
    state.streak = Number(s.streak) || 0;
    if (s.session && Array.isArray(s.session.currentQueue) && s.session.currentQueue.length > 0) {
      state.currentQueue = s.session.currentQueue;
      state.currentIndex = Math.min(Math.max(Number(s.session.currentIndex) || 0, 0), s.session.currentQueue.length - 1);
      state.sessionCorrect = Number(s.session.sessionCorrect) || 0;
      state.sessionTotal = Number(s.session.sessionTotal) || 0;
      state.sessionTitle = s.session.sessionTitle || '학습 세션';
    }
  } catch (e) {}
}

// ===== TOAST =====
let toastTimer;
function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 1800);
}

// ===== HOME STATS =====
function updateHomeStats() {
  const solved = Object.keys(state.solvedMap).length;
  document.getElementById('totalSolvedPercent').textContent = solved + '%';
  document.getElementById('totalSolvedText').textContent = solved + ' / 100 완료';
  document.getElementById('totalProgressBar').style.width = solved + '%';

  [9, 10, 11].forEach(u => {
    const list = QUESTIONS.filter(q => q.unit === u);
    const doneList = list.filter(q => state.solvedMap[q.id]);
    const correctCount = doneList.filter(q => state.solvedMap[q.id].isCorrect).length;

    const statEl = document.getElementById('u' + u + 'Stat');
    if (statEl) statEl.textContent = doneList.length + ' / ' + list.length;

    const accEl = document.getElementById('u' + u + 'Acc');
    if (accEl) {
      accEl.textContent = doneList.length
        ? '정답률 ' + Math.round((correctCount / doneList.length) * 100) + '%'
        : '정답률 -';
    }
  });

  document.getElementById('wrongBadgeCount').textContent = state.wrongNotes.length;
  document.getElementById('streakCount').textContent = state.streak;
  const badge = document.getElementById('streakBadge');
  if (state.streak > 0) {
    badge.classList.remove('hidden');
    badge.classList.add('flex');
  } else {
    badge.classList.add('hidden');
    badge.classList.remove('flex');
  }
}

// ===== FILTERS =====
function filterQuestions(unit, type) {
  return QUESTIONS.filter(q => {
    if (unit !== 'ALL' && q.unit !== parseInt(unit, 10)) return false;
    if (type === 'ALL') return true;
    if (type === 'ESSAY') return q.type === 'ESSAY';
    if (type === 'OX') return q.type === 'OX';
    return q.diff === parseInt(type, 10);
  });
}

function updateFilterPreview() {
  const f = filterQuestions(state.filterUnit, state.filterType);
  document.getElementById('filteredCountPreview').textContent = f.length + '문제 선택됨';
}

function selectFilter(type, val) {
  if (type === 'unit') state.filterUnit = val;
  else state.filterType = val;

  document.querySelectorAll('.filter-unit-btn').forEach(b => {
    const on = b.dataset.val === state.filterUnit;
    b.className = 'filter-unit-btn py-2.5 rounded-xl text-xs font-bold ' +
      (on ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 border border-slate-200');
  });
  document.querySelectorAll('.filter-type-btn').forEach(b => {
    const on = b.dataset.val === state.filterType;
    b.className = 'filter-type-btn py-2.5 rounded-xl text-xs font-bold ' +
      (on ? 'bg-indigo-600 text-white' : 'bg-white text-slate-700 border border-slate-200');
  });
  updateFilterPreview();
}

// ===== VIEWS =====
function showView(id) {
  ['homeView', 'quizView', 'resultView'].forEach(v => {
    const el = document.getElementById(v);
    if (el) el.classList.toggle('hidden', v !== id);
  });
  document.getElementById('homeBtn').classList.toggle('hidden', id === 'homeView');
}

function goHome() {
  showView('homeView');
  updateHomeStats();
  updateFilterPreview();
}

// ===== QUIZ START =====
function startQuiz(opts) {
  let ids = opts.ids;
  if (!ids) {
    let pool = QUESTIONS;
    if (opts.unit && opts.unit !== 'ALL') pool = pool.filter(q => q.unit === parseInt(opts.unit, 10));
    if (opts.filter && opts.filter !== 'ALL') {
      if (opts.filter === 'ESSAY') pool = pool.filter(q => q.type === 'ESSAY');
      else if (opts.filter === 'OX') pool = pool.filter(q => q.type === 'OX');
      else pool = pool.filter(q => q.diff === parseInt(opts.filter, 10));
    }
    ids = pool.map(q => q.id);
  }
  if (!ids.length) return showToast('조건에 맞는 문제가 없습니다.');

  state.currentQueue = ids;
  state.currentIndex = 0;
  state.sessionCorrect = 0;
  state.sessionTotal = 0;
  state.sessionTitle = opts.title || '학습 세션';
  saveState();

  document.getElementById('quizModeLabel').textContent = state.sessionTitle;
  showView('quizView');
  renderQuestion();
}

function startMockExam() {
  const s = [...QUESTIONS].sort(() => Math.random() - 0.5).slice(0, 20);
  startQuiz({ ids: s.map(q => q.id), title: '실전 모의고사 20제' });
}

function startWrongNoteQuiz() {
  if (!state.wrongNotes.length) return showToast('오답노트가 비어 있습니다.');
  startQuiz({ ids: [...state.wrongNotes], title: '오답노트 집중 복습' });
}

function startCustomFilteredQuiz() {
  const list = filterQuestions(state.filterUnit, state.filterType);
  if (!list.length) return showToast('조건에 맞는 문제가 없습니다.');
  const u = state.filterUnit === 'ALL' ? '전체' : state.filterUnit + '단원';
  const t = state.filterType === 'ALL' ? '전체 유형'
    : state.filterType === 'ESSAY' ? '서술형'
    : state.filterType === 'OX' ? 'O/X'
    : '난이도 ' + state.filterType;
  startQuiz({ ids: list.map(q => q.id), title: u + ' · ' + t });
}

// ===== RENDER QUESTION =====
function getCurrentQuestion() {
  return QUESTIONS.find(q => q.id === state.currentQueue[state.currentIndex]);
}

function renderQuestion() {
  const q = getCurrentQuestion();
  if (!q) return finishSession();

  state.isAnswered = false;
  saveState();

  const total = state.currentQueue.length;
  const idx = state.currentIndex;
  document.getElementById('quizModeLabel').textContent = state.sessionTitle || '학습 세션';
  document.getElementById('currentIndexLabel').textContent = idx + 1;
  document.getElementById('totalQueueLabel').textContent = total;
  document.getElementById('quizProgressBar').style.width = (((idx + 1) / total) * 100) + '%';
  document.getElementById('qNumberBadge').textContent = '#' + q.id;
  document.getElementById('qUnitBadge').textContent = q.unit + '단원';
  document.getElementById('qDiffBadge').textContent =
    q.type === 'ESSAY' ? '서술형' : q.type === 'OX' ? 'O/X' : '난이도 ' + q.diff;
  document.getElementById('qTypeBadge').textContent =
    q.type === 'MC' ? '객관식' : q.type === 'OX' ? 'O/X' : '서술형';

  document.getElementById('questionPrompt').textContent = q.prompt;
  const p = document.getElementById('questionPassage');
  if (q.passage) {
    p.textContent = q.passage;
    p.classList.remove('hidden');
  } else {
    p.classList.add('hidden');
  }

  const bm = document.getElementById('bookmarkBtn');
  const inW = state.wrongNotes.includes(q.id);
  bm.textContent = inW ? '★ 오답노트 저장됨' : '☆ 오답노트 저장';
  bm.className = 'ml-auto px-2.5 py-0.5 rounded-md border text-xs font-bold transition ' +
    (inW ? 'border-amber-400 bg-amber-50 text-amber-700' : 'border-slate-300 text-slate-600');

  const oc = document.getElementById('optionsContainer');
  const ec = document.getElementById('essayContainer');
  const fb = document.getElementById('feedbackBox');
  fb.classList.add('hidden');
  document.getElementById('essayResultDetails').classList.add('hidden');

  if (q.type === 'ESSAY') {
    oc.classList.add('hidden');
    ec.classList.remove('hidden');
    document.getElementById('essayInput').value = '';
    document.getElementById('essayInput').disabled = false;
    document.getElementById('gradeEssayBtn').classList.remove('hidden');
  } else {
    ec.classList.add('hidden');
    oc.classList.remove('hidden');
    oc.innerHTML = '';
    q.options.forEach((opt, i) => {
      const btn = document.createElement('button');
      btn.className = 'option-btn w-full text-left p-3.5 rounded-xl border-2 border-slate-200 bg-white text-sm font-medium text-slate-800 hover:border-indigo-300';
      const tag = q.type === 'OX'
        ? '<span class="inline-flex items-center justify-center w-7 h-7 rounded-full bg-slate-100 font-extrabold mr-2">' + (i === 0 ? 'O' : 'X') + '</span>'
        : '<span class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-100 font-bold text-xs mr-2">' + (i + 1) + '</span>';
      btn.innerHTML = tag + escHtml(opt);
      btn.onclick = () => selectAnswer(i);
      oc.appendChild(btn);
    });
  }

  document.getElementById('prevBtn').disabled = idx === 0;
  document.getElementById('nextBtn').textContent = idx === total - 1 ? '결과 보기 →' : '다음 문제 →';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ===== SELECT ANSWER (MC / OX) =====
function selectAnswer(sel) {
  const q = getCurrentQuestion();
  if (!q || state.isAnswered) return;
  state.isAnswered = true;

  const ok = sel === q.answer;
  state.sessionTotal++;
  if (ok) {
    state.sessionCorrect++;
    state.streak++;
    removeFromWrongNotes(q.id);
  } else {
    state.streak = 0;
    if (!state.wrongNotes.includes(q.id)) state.wrongNotes.push(q.id);
  }

  state.solvedMap[q.id] = { isCorrect: ok, userAnswer: sel, answeredAt: Date.now() };
  saveState();

  const bm = document.getElementById('bookmarkBtn');
  const inW = state.wrongNotes.includes(q.id);
  bm.textContent = inW ? '★ 오답노트 저장됨' : '☆ 오답노트 저장';
  bm.className = 'ml-auto px-2.5 py-0.5 rounded-md border text-xs font-bold transition ' +
    (inW ? 'border-amber-400 bg-amber-50 text-amber-700' : 'border-slate-300 text-slate-600');

  document.querySelectorAll('#optionsContainer > button').forEach((b, i) => {
    b.disabled = true;
    if (i === q.answer) b.className = 'w-full text-left p-3.5 rounded-xl border-2 border-emerald-400 bg-emerald-50 text-sm font-medium';
    else if (i === sel) b.className = 'w-full text-left p-3.5 rounded-xl border-2 border-rose-400 bg-rose-50 text-sm font-medium';
    else b.className = 'w-full text-left p-3.5 rounded-xl border-2 border-slate-200 bg-white text-sm font-medium text-slate-500';
  });

  const fb = document.getElementById('feedbackBox');
  fb.classList.remove('hidden');
  fb.className = 'mt-5 rounded-2xl border p-4 space-y-3 ' +
    (ok ? 'border-emerald-200 bg-emerald-50' : 'border-rose-200 bg-rose-50');
  const st = document.getElementById('feedbackStatus');
  st.textContent = ok ? '✅ 정답입니다!' : '❌ 오답입니다';
  st.className = 'text-base font-extrabold ' + (ok ? 'text-emerald-700' : 'text-rose-700');
  document.getElementById('conceptTag').textContent = q.concept || '';
  document.getElementById('explanationText').textContent = q.explanation || '';
  updateHomeStats();
}

// ===== ESSAY =====
function gradeEssay() {
  const q = getCurrentQuestion();
  if (!q) return;
  const txt = document.getElementById('essayInput').value.trim();
  if (txt.length < 2) return showToast('답안을 조금 더 작성해 주세요.');

  const normAnswer = normalizeForMatch(txt);
  const chips = document.getElementById('keywordChips');
  chips.innerHTML = '';

  (q.keywords || []).forEach(k => {
    const hit = normAnswer.includes(normalizeForMatch(k));
    const s = document.createElement('span');
    s.className = 'px-2 py-0.5 rounded-full text-xs font-bold ' +
      (hit ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700');
    s.textContent = (hit ? '✓ ' : '✗ ') + k;
    chips.appendChild(s);
  });

  document.getElementById('modelAnswerText').textContent = q.modelAnswer || '';
  document.getElementById('rubricText').textContent = q.rubric || '';
  document.getElementById('essayResultDetails').classList.remove('hidden');

  const fb = document.getElementById('feedbackBox');
  fb.classList.remove('hidden');
  fb.className = 'mt-5 rounded-2xl border p-4 space-y-3 border-indigo-200 bg-indigo-50';
  document.getElementById('feedbackStatus').textContent = '📝 서술형 자가 채점';
  document.getElementById('conceptTag').textContent = q.concept || '';
  document.getElementById('explanationText').textContent = q.explanation || '';
  document.getElementById('essayInput').disabled = true;
  document.getElementById('gradeEssayBtn').classList.add('hidden');
  state.isAnswered = true;
}

function markEssaySelf(ok) {
  const q = getCurrentQuestion();
  if (!q) return;
  state.sessionTotal++;
  if (ok) {
    state.sessionCorrect++;
    state.streak++;
    removeFromWrongNotes(q.id);
  } else {
    state.streak = 0;
    if (!state.wrongNotes.includes(q.id)) state.wrongNotes.push(q.id);
  }
  state.solvedMap[q.id] = {
    isCorrect: ok,
    userAnswer: document.getElementById('essayInput').value,
    answeredAt: Date.now()
  };
  saveState();
  updateHomeStats();
  showToast(ok ? '완료 처리되었습니다.' : '오답노트에 저장되었습니다.');
  nextQuestion();
}

// ===== NAVIGATION =====
function prevQuestion() {
  if (state.currentIndex > 0) {
    state.currentIndex--;
    renderQuestion();
  }
}

function nextQuestion() {
  if (state.currentIndex < state.currentQueue.length - 1) {
    state.currentIndex++;
    renderQuestion();
  } else {
    finishSession();
  }
}

function finishSession() {
  const pct = state.sessionTotal ? Math.round((state.sessionCorrect / state.sessionTotal) * 100) : 0;
  document.getElementById('resultScoreText').textContent = state.sessionCorrect + ' / ' + state.sessionTotal;
  document.getElementById('resultPercentText').textContent = pct + '%';
  document.getElementById('resultTitle').textContent = pct >= 80 ? '🎉 훌륭한 성적입니다!' : '학습 세션을 완료했습니다!';
  document.getElementById('resultTotalSolved').textContent = Object.keys(state.solvedMap).length + ' / 100';
  document.getElementById('resultWrongCount').textContent = state.wrongNotes.length + '문제';

  state.currentQueue = [];
  state.currentIndex = 0;
  saveState();
  showView('resultView');
}

// ===== WRONG NOTE =====
function toggleCurrentWrongNote() {
  const q = getCurrentQuestion();
  if (!q) return;
  const i = state.wrongNotes.indexOf(q.id);
  if (i >= 0) {
    state.wrongNotes.splice(i, 1);
    showToast('오답노트에서 제거했습니다.');
  } else {
    state.wrongNotes.push(q.id);
    showToast('오답노트에 저장했습니다.');
  }
  saveState();
  updateHomeStats();

  const inW = state.wrongNotes.includes(q.id);
  const bm = document.getElementById('bookmarkBtn');
  bm.textContent = inW ? '★ 오답노트 저장됨' : '☆ 오답노트 저장';
  bm.className = 'ml-auto px-2.5 py-0.5 rounded-md border text-xs font-bold transition ' +
    (inW ? 'border-amber-400 bg-amber-50 text-amber-700' : 'border-slate-300 text-slate-600');
}

function removeWrongNote(id) {
  removeFromWrongNotes(id);
  saveState();
  updateHomeStats();
  openWrongModal();
}

function openWrongModal() {
  const c = document.getElementById('wrongListContainer');
  c.innerHTML = '';
  if (!state.wrongNotes.length) {
    c.innerHTML = '<p class="text-center text-sm text-slate-500 py-8">오답노트가 비어 있습니다.</p>';
  } else {
    state.wrongNotes.forEach(id => {
      const q = QUESTIONS.find(x => x.id === id);
      if (!q) return;
      const d = document.createElement('div');
      d.className = 'p-3 rounded-xl border border-slate-200 bg-white flex items-start justify-between gap-2';

      const left = document.createElement('div');
      left.className = 'flex-1';

      const meta = document.createElement('div');
      meta.className = 'text-xs text-slate-500 font-bold mb-1';
      meta.textContent = '#' + q.id + ' · ' + q.unit + '단원';

      const prompt = document.createElement('div');
      prompt.className = 'text-sm font-semibold text-slate-800';
      prompt.textContent = q.prompt.length > 60 ? q.prompt.slice(0, 60) + '...' : q.prompt;

      left.appendChild(meta);
      left.appendChild(prompt);

      const delBtn = document.createElement('button');
      delBtn.className = 'text-rose-500 text-lg leading-none px-1';
      delBtn.textContent = '✕';
      delBtn.onclick = () => removeWrongNote(q.id);

      d.appendChild(left);
      d.appendChild(delBtn);
      c.appendChild(d);
    });
  }
  document.getElementById('wrongModal').classList.remove('hidden');
}

function closeWrongModal() {
  document.getElementById('wrongModal').classList.add('hidden');
}

// ===== JUMP MODAL =====
function openQuestionJumpModal() {
  const g = document.getElementById('jumpGrid');
  g.innerHTML = '';
  state.currentQueue.forEach((id, i) => {
    const solved = state.solvedMap[id];
    const b = document.createElement('button');
    let cls = 'py-2 rounded-lg text-xs font-bold ';
    if (solved) cls += solved.isCorrect ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700';
    else cls += 'bg-slate-100 text-slate-600';
    if (i === state.currentIndex) cls += ' ring-2 ring-indigo-500';
    b.className = cls;
    b.textContent = i + 1;
    b.onclick = () => {
      state.currentIndex = i;
      closeQuestionJumpModal();
      renderQuestion();
    };
    g.appendChild(b);
  });
  document.getElementById('jumpModal').classList.remove('hidden');
}

function closeQuestionJumpModal() {
  document.getElementById('jumpModal').classList.add('hidden');
}

// ===== RESET =====
function resetAllProgress() {
  if (!confirm('모든 학습 기록과 오답노트를 초기화하시겠습니까?')) return;
  state.solvedMap = {};
  state.wrongNotes = [];
  state.streak = 0;
  state.currentQueue = [];
  state.currentIndex = 0;
  saveState();
  updateHomeStats();
  showToast('학습 기록이 초기화되었습니다.');
}

// ===== INIT =====
async function init() {
  try {
    const res = await fetch('./questions.json');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    QUESTIONS = await res.json();
  } catch (err) {
    document.getElementById('app').innerHTML =
      '<div style="padding:3rem 1.5rem;text-align:center;font-family:sans-serif;">' +
      '<h2 style="font-size:1.2rem;font-weight:800;color:#be123c;">데이터를 불러오지 못했습니다</h2>' +
      '<p style="margin-top:1rem;color:#475569;line-height:1.6;">questions.json 파일을 불러올 수 없습니다.<br>' +
      '· <b>GitHub Pages</b> 또는 <b>로컬 서버</b>에서 실행해 주세요.<br>' +
      '· <code>index.html</code>을 파일 탐색기에서 직접 열면(fetch 제한) 작동하지 않습니다.<br>' +
      '· 로컬 테스트: <code>python -m http.server</code> 실행 후 <code>http://localhost:8000</code> 접속</p>' +
      '</div>';
    return;
  }

  loadState();
  updateHomeStats();
  updateFilterPreview();

  if (state.currentQueue.length > 0) {
    showView('quizView');
    renderQuestion();
  } else {
    showView('homeView');
  }
}

window.goHome = goHome;
window.startQuiz = startQuiz;
window.startMockExam = startMockExam;
window.startWrongNoteQuiz = startWrongNoteQuiz;
window.startCustomFilteredQuiz = startCustomFilteredQuiz;
window.selectFilter = selectFilter;
window.resetAllProgress = resetAllProgress;
window.toggleCurrentWrongNote = toggleCurrentWrongNote;
window.gradeEssay = gradeEssay;
window.markEssaySelf = markEssaySelf;
window.prevQuestion = prevQuestion;
window.nextQuestion = nextQuestion;
window.openQuestionJumpModal = openQuestionJumpModal;
window.closeQuestionJumpModal = closeQuestionJumpModal;
window.openWrongModal = openWrongModal;
window.closeWrongModal = closeWrongModal;
window.removeWrongNote = removeWrongNote;

document.addEventListener('DOMContentLoaded', init);
