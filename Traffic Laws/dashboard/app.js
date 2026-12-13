/* ПДД РФ — офлайн-дашборд тренировки и экзамена.
   Данные: window.PDD_QUESTIONS (1600 вопросов), window.PDD_TEXT (текст ПДД). */
"use strict";

const QUESTIONS = window.PDD_QUESTIONS || [];
const PDD = window.PDD_TEXT || { sections: [] };
const IMG_ROOT = "../";            // dashboard/ -> Traffic Laws/
const K_PROGRESS = "pdd_progress_v1";
const K_EXAMS = "pdd_exams_v1";

/* ============================ утилиты ============================ */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const sample = (arr, n) => shuffle(arr).slice(0, n);

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch (e) { return fallback; }
}
function save(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* приватный режим */ }
}

let progress = load(K_PROGRESS, {});
let examsHistory = load(K_EXAMS, []);

function bump(q, correct) {
  const rec = progress[q.id] || { c: 0, w: 0, s: 0, t: 0 };
  if (correct) { rec.c++; rec.s = (rec.s || 0) + 1; }
  else { rec.w++; rec.s = 0; }
  rec.t = Date.now();
  progress[q.id] = rec;
  save(K_PROGRESS, progress);
}
const isMastered = (id) => (progress[id] && progress[id].s >= 3);
const attempted = (id) => !!progress[id] && (progress[id].c + progress[id].w) > 0;

/* ============================ навигация ============================ */
$$(".tab").forEach((tab) => tab.addEventListener("click", () => showView(tab.dataset.view)));

function showView(name) {
  $$(".tab").forEach((t) => t.classList.toggle("is-active", t.dataset.view === name));
  $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === "view-" + name));
  if (name === "stats") renderStats();
  window.scrollTo({ top: 0 });
}

/* ============================ справочники ============================ */
const TOPICS = Array.from(new Set(QUESTIONS.flatMap((q) => q.topics))).sort((a, b) => a.localeCompare(b, "ru"));
const CAT_LABEL = { ABM: "A, B, M", CD: "C, D", ALL: "Все" };

/* тематические блоки экзамена ГИБДД */
const BLOCK_TOPICS = [
  ["Общие положения", "Общие обязанности водителей", "Применение специальных сигналов",
   "Обязанности пешеходов", "Обязанности пассажиров"],
  ["Сигналы светофора и регулировщика", "Проезд перекрестков",
   "Пешеходные переходы и места остановок маршрутных транспортных средств",
   "Движение через железнодорожные пути", "Приоритет маршрутных транспортных средств",
   "Дорожные знаки"],
  ["Расположение транспортных средств на проезжей части", "Скорость движения",
   "Обгон, опережение, встречный разъезд", "Остановка и стоянка", "Дорожная разметка"],
  ["Начало движения, маневрирование", "Применение аварийной сигнализации и знака аварийной остановки",
   "Движение по автомагистралям", "Движение в жилых зонах",
   "Пользование внешними световыми приборами и звуковыми сигналами",
   "Буксировка механических транспортных средств",
   "Учебная езда и дополнительные требования к движению велосипедистов",
   "Перевозка людей и грузов",
   "Неисправности и условия допуска транспортных средств к эксплуатации",
   "Безопасность движения и техника управления автомобилем",
   "Оказание доврачебной медицинской помощи", "Ответственность водителя"],
];

function blockOf(q) {
  for (let b = 0; b < 4; b++) {
    if ((q.topics || []).some((t) => BLOCK_TOPICS[b].includes(t))) return b;
  }
  return 3;
}

/* ============================ связь вопрос ↔ ПДД ============================ */
const SECTION_BY_TOPIC = {
  "Общие положения": "s1", "Общие обязанности водителей": "s2",
  "Применение специальных сигналов": "s3", "Обязанности пешеходов": "s4",
  "Обязанности пассажиров": "s5", "Сигналы светофора и регулировщика": "s6",
  "Применение аварийной сигнализации и знака аварийной остановки": "s7",
  "Начало движения, маневрирование": "s8",
  "Расположение транспортных средств на проезжей части": "s9",
  "Скорость движения": "s10", "Обгон, опережение, встречный разъезд": "s11",
  "Остановка и стоянка": "s12", "Проезд перекрестков": "s13",
  "Пешеходные переходы и места остановок маршрутных транспортных средств": "s14",
  "Движение через железнодорожные пути": "s15", "Движение по автомагистралям": "s16",
  "Движение в жилых зонах": "s17", "Приоритет маршрутных транспортных средств": "s18",
  "Пользование внешними световыми приборами и звуковыми сигналами": "s19",
  "Буксировка механических транспортных средств": "s20", "Учебная езда": "s21",
  "Перевозка людей и грузов": "s22",
  "Учебная езда и дополнительные требования к движению велосипедистов": "s24",
  "Дорожные знаки": "app1", "Дорожная разметка": "app2",
  "Неисправности и условия допуска транспортных средств к эксплуатации": "mal",
};

function findParagraph(num) {
  const prefix = num + ".";
  for (const s of PDD.sections) {
    const i = s.paragraphs.findIndex((p) => p.startsWith(prefix));
    if (i >= 0) return { section: s, index: i };
  }
  return null;
}

function extractPddNum(tip) {
  const m = String(tip || "").match(/(?:пункт[а-яё]*|п\.)\s*(\d{1,2}\.\d{1,2}(?:\.\d{1,2})?)/i);
  return m ? m[1] : null;
}

/* ============================ рендер вопроса ============================ */
function renderQuestion(host, q, opts) {
  const { mode, shuffleAnswers, onAnswer } = opts;
  const rec = progress[q.id];
  const badges = [
    `<span class="badge badge--cat">${CAT_LABEL[q.category] || q.category}</span>`,
    q.ticket ? `<span class="badge">Билет ${q.ticket}</span>` : "",
    (q.topics || []).map((t) => `<span class="badge">${esc(t)}</span>`).join(""),
    rec ? `<span class="badge">решено: ${rec.c} ✓ / ${rec.w} ✗</span>` : "",
  ].join("");

  let idxMap = q.answers.map((_, i) => i);
  if (shuffleAnswers) idxMap = shuffle(idxMap);

  const answersHtml = idxMap.map((ai, pos) => {
    const a = q.answers[ai];
    return `<button class="answer" data-ai="${ai}">
      <span class="answer__key">${String.fromCharCode(1040 + pos)}.</span>
      <span>${esc(a.text)}</span></button>`;
  }).join("");

  const img = q.image
    ? `<img class="qcard__img" src="${IMG_ROOT + q.image}" alt="Иллюстрация к вопросу"
         onerror="this.style.display='none'">`
    : "";

  host.innerHTML = `
    <div class="qcard">
      <div class="qcard__badges">${badges}</div>
      ${img}
      <div class="qcard__text">${esc(q.question)}</div>
      <div class="answers">${answersHtml}</div>
      <div id="qFeedback"></div>
    </div>`;

  const buttons = Array.from(host.querySelectorAll(".answer"));
  buttons.forEach((btn) => btn.addEventListener("click", () => {
    const chosen = Number(btn.dataset.ai);
    const correct = q.answers[chosen] && q.answers[chosen].correct;
    buttons.forEach((b) => {
      b.disabled = true;
      const ai = Number(b.dataset.ai);
      if (q.answers[ai].correct) b.classList.add("is-correct");
      else if (ai === chosen) b.classList.add("is-wrong");
      else b.classList.add("is-muted");
    });
    showFeedback(host, q, !!correct, mode, opts.forceTip);
    if (onAnswer) onAnswer(!!correct);
  }));
}

function showFeedback(host, q, correct, mode, forceTip) {
  const fb = host.querySelector("#qFeedback");
  const num = extractPddNum(q.tip);
  const sectionId = SECTION_BY_TOPIC[(q.topics || [])[0]] || null;
  const link = num
    ? `<span class="tip__link" data-pdd="${esc(num)}">Открыть пункт ${esc(num)} ПДД →</span>`
    : (sectionId ? `<span class="tip__link" data-sec="${sectionId}">Открыть раздел ПДД →</span>` : "");

  const showTip = mode === "learn" || forceTip;
  const tipHtml = q.tip
    ? `<div class="tip" id="qTip" ${showTip ? "" : 'style="display:none"'}>
         <strong>Пояснение:</strong> ${esc(q.tip)}
         ${link ? `<div>${link}</div>` : ""}
       </div>` : "";

  fb.innerHTML = `
    <div class="feedback ${correct ? "feedback--ok" : "feedback--bad"}">
      <strong>${correct ? "Правильно!" : "Неправильно."}</strong>
      ${correct ? "" : " Правильный ответ: " + esc(correctAnswerText(q)) + "."}
    </div>
    ${tipHtml}`;

  const linkEl = fb.querySelector("[data-pdd]");
  if (linkEl) linkEl.addEventListener("click", () => { showView("pdd"); openParagraph(linkEl.dataset.pdd); });
  const secEl = fb.querySelector("[data-sec]");
  if (secEl) secEl.addEventListener("click", () => { showView("pdd"); openSection(secEl.dataset.sec); });
}

const correctAnswerText = (q) => (q.answers.find((a) => a.correct) || {}).text || "";

/* ============================ тренировка ============================ */
const testState = { cat: "ABM", source: "random", mode: "learn", shuffle: false,
                    list: [], idx: 0, answered: 0, correct: 0, wrongList: [], label: "" };

function chipGroup(sel, onPick) {
  $$(sel + " .chip").forEach((c) => c.addEventListener("click", () => {
    $$(sel + " .chip").forEach((x) => x.classList.remove("is-active"));
    c.classList.add("is-active");
    onPick(c.dataset.val);
  }));
}

chipGroup("#testCategory", (v) => { testState.cat = v; updateTestSetup(); });
chipGroup("#testSource", (v) => { testState.source = v; updateTestSetup(); });
chipGroup("#testMode", (v) => { testState.mode = v; });
chipGroup("#examCategory", (v) => { examSetup.cat = v; });

function updateTestSetup() {
  const s = testState.source;
  $("#testTicket").classList.toggle("hidden", s !== "ticket");
  $("#testTopic").classList.toggle("hidden", s !== "topic");
  $("#testHint").textContent = "Доступно вопросов: " + buildTestList(true).length;
}

function poolByCat(cat) {
  return cat === "ALL" ? QUESTIONS : QUESTIONS.filter((q) => q.category === cat);
}

function buildTestList(countOnly) {
  const pool = poolByCat(testState.cat);
  let list = [];
  switch (testState.source) {
    case "random": list = sample(pool, 20); break;
    case "ticket": {
      const t = Number($("#testTicket").value || 1);
      list = pool.filter((q) => q.ticket === t); break;
    }
    case "topic": {
      const t = $("#testTopic").value;
      list = pool.filter((q) => (q.topics || []).includes(t)); break;
    }
    case "errors":
      list = pool.filter((q) => attempted(q.id) && !isMastered(q.id) && (progress[q.id].w > 0));
      list.sort((a, b) => (progress[b.id].w - progress[a.id].w));
      list = list.slice(0, 20); break;
    case "hard":
      list = pool.filter((q) => attempted(q.id) && (progress[q.id].c + progress[q.id].w) >= 2)
        .map((q) => ({ q, acc: progress[q.id].c / (progress[q.id].c + progress[q.id].w) }))
        .filter((x) => x.acc < 0.7).sort((a, b) => a.acc - b.acc).map((x) => x.q);
      list = list.slice(0, 20); break;
    case "marathon": list = pool.slice(); break;
  }
  if (countOnly) return list;
  return list;
}

function startTest() {
  const list = buildTestList(false);
  if (!list.length) {
    $("#testHint").textContent = testState.source === "errors"
      ? "Ошибок пока нет — сначала порешайте вопросы."
      : testState.source === "hard"
        ? "Недостаточно данных: нужно минимум 2 решения вопроса с точностью ниже 70%."
        : "Нет вопросов по выбранному фильтру.";
    return;
  }
  const labels = { random: "Случайные 20", ticket: "Билет " + $("#testTicket").value,
                   topic: $("#testTopic").value, errors: "Мои ошибки",
                   hard: "Сложные вопросы", marathon: "Марафон" };
  testState.list = list;
  testState.label = `${labels[testState.source]} · ${CAT_LABEL[testState.cat]} · ${
    testState.mode === "learn" ? "обучение" : "самопроверка"}`;
  testState.idx = 0; testState.answered = 0; testState.correct = 0; testState.wrongList = [];

  $("#testSetup").classList.add("hidden");
  $("#testResult").classList.add("hidden");
  $("#testFlow").classList.remove("hidden");
  renderTestQuestion();
}

function renderTestQuestion() {
  const q = testState.list[testState.idx];
  const total = testState.list.length;
  $("#testProgress").style.width = (testState.idx / total * 100) + "%";
  $("#testCounter").textContent = `Вопрос ${testState.idx + 1} из ${total}`;
  $("#testScore").textContent = `Верно: ${testState.correct}`;
  $("#testNext").classList.add("hidden");
  $("#testShowTip").classList.add("hidden");

  renderQuestion($("#testQuestion"), q, {
    mode: testState.mode,
    shuffleAnswers: testState.shuffle,
    forceTip: testState.tipAlways,
    onAnswer: (correct) => {
      testState.answered++;
      if (correct) testState.correct++;
      else testState.wrongList.push(q);
      bump(q, correct);
      $("#testScore").textContent = `Верно: ${testState.correct}`;
      if (testState.mode === "check" && q.tip) $("#testShowTip").classList.remove("hidden");
      $("#testNext").classList.remove("hidden");
      $("#testNext").textContent = testState.idx + 1 >= total ? "Завершить" : "Далее";
    },
  });
}

function nextTest() {
  testState.idx++;
  if (testState.idx >= testState.list.length) finishTest();
  else renderTestQuestion();
}

function finishTest() {
  const total = testState.answered;
  const ok = testState.correct;
  const pct = total ? Math.round(ok / total * 100) : 0;
  $("#testFlow").classList.add("hidden");
  const host = $("#testResult");
  host.classList.remove("hidden");
  host.innerHTML = `
    <div class="card result">
      <div class="result__mark ${pct >= 80 ? "ok" : "bad"}">${pct}%</div>
      <div>Тренировка завершена: <b>${ok}</b> из <b>${total}</b> верно</div>
      <div class="result__stats">
        <div class="result__stat"><b>${ok}</b><span>верных ответов</span></div>
        <div class="result__stat"><b>${total - ok}</b><span>ошибок</span></div>
        <div class="result__stat"><b>${pct}%</b><span>точность</span></div>
      </div>
      <div class="setup__actions" style="justify-content:center">
        <button class="btn btn--primary" id="againBtn">Ещё раз</button>
        ${testState.wrongList.length ? '<button class="btn" id="retryBtn">Работа над ошибками</button>' : ""}
        <button class="btn btn--ghost" id="menuBtn">В меню</button>
      </div>
      ${reviewHtml(testState.wrongList)}
    </div>`;

  $("#againBtn").addEventListener("click", startTest);
  $("#menuBtn").addEventListener("click", resetTestSetup);
  const rb = $("#retryBtn");
  if (rb) rb.addEventListener("click", () => {
    testState.list = testState.wrongList.slice();
    testState.label = "Работа над ошибками";
    testState.idx = 0; testState.answered = 0; testState.correct = 0; testState.wrongList = [];
    $("#testResult").classList.add("hidden");
    $("#testFlow").classList.remove("hidden");
    renderTestQuestion();
  });
}

function reviewHtml(list) {
  if (!list.length) return "";
  return `<div class="review"><h3>Разбор ошибок</h3>` + list.map((q) => `
    <div class="review__item">
      <div class="review__q">${esc(q.question)}</div>
      <div class="review__a"><span class="no">✗ Ваш ответ</span> — правильный:
        <span class="yes">${esc(correctAnswerText(q))}</span></div>
      ${q.tip ? `<div class="review__a hint">${esc(q.tip)}</div>` : ""}
    </div>`).join("") + `</div>`;
}

function resetTestSetup() {
  $("#testFlow").classList.add("hidden");
  $("#testResult").classList.add("hidden");
  $("#testSetup").classList.remove("hidden");
  updateTestSetup();
}

/* ============================ экзамен ============================ */
const examSetup = { cat: "ABM" };
const exam = { blocks: [], b: 0, i: 0, errors: 0, blockErrors: [0, 0, 0, 0],
               used: new Set(), answered: 0, extras: 0, timeLeft: 0, timer: null,
               started: 0, active: false };

function buildExam(cat) {
  const pool = poolByCat(cat);
  const used = new Set();
  const blocks = [];
  for (let b = 0; b < 4; b++) {
    const own = shuffle(pool.filter((q) => blockOf(q) === b && !used.has(q.id)));
    const need = 5 - own.length;
    let fill = [];
    if (need > 0) {
      fill = shuffle(pool.filter((q) => !used.has(q.id))).slice(0, need);
    }
    const pick = own.slice(0, 5).concat(fill);
    pick.forEach((q) => used.add(q.id));
    blocks.push(pick);
  }
  return { blocks, used };
}

function startExam() {
  const { blocks, used } = buildExam(examSetup.cat);
  exam.blocks = blocks; exam.used = used;
  exam.b = 0; exam.i = 0; exam.errors = 0; exam.blockErrors = [0, 0, 0, 0];
  exam.answered = 0; exam.extras = 0;
  exam.timeLeft = 20 * 60; exam.started = Date.now(); exam.active = true;

  $("#examSetup").classList.add("hidden");
  $("#examResult").classList.add("hidden");
  $("#examFlow").classList.remove("hidden");

  clearInterval(exam.timer);
  exam.timer = setInterval(tickExam, 1000);
  renderExamQuestion();
}

function tickExam() {
  exam.timeLeft--;
  const el = $("#examTimer");
  const m = Math.floor(Math.max(0, exam.timeLeft) / 60);
  const s = Math.max(0, exam.timeLeft) % 60;
  el.textContent = `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  el.classList.toggle("is-warn", exam.timeLeft <= 300 && exam.timeLeft > 60);
  el.classList.toggle("is-crit", exam.timeLeft <= 60);
  if (exam.timeLeft <= 0) finishExam(false, "Время вышло");
}

function currentExamQuestion() {
  const block = exam.blocks[exam.b];
  if (!block) return null;
  if (exam.i >= block.length) return null;
  return block[exam.i];
}

function renderExamQuestion() {
  const q = currentExamQuestion();
  if (!q) { // блок пройден — переходим к следующему
    exam.b++; exam.i = 0;
    if (exam.b > 3) { finishExam(true); return; }
    return renderExamQuestion();
  }
  const total = 20 + exam.extras;
  $("#examProgress").style.width = (exam.answered / total * 100) + "%";
  $("#examBlock").textContent = `Блок ${exam.b + 1} из 4 · вопрос ${exam.i + 1} из ${exam.blocks[exam.b].length}`;
  $("#examErrors").innerHTML = `Ошибок: ${exam.errors} (в блоке: ${exam.blockErrors[exam.b]})`;

  renderQuestion($("#examQuestion"), q, {
    mode: "exam",
    shuffleAnswers: false,
    onAnswer: (correct) => onExamAnswer(q, correct),
  });
}

function onExamAnswer(q, correct) {
  exam.answered++;
  bump(q, correct);
  if (correct) {
    $("#examQuestion").querySelectorAll(".answer").forEach((b) => (b.disabled = true));
    setTimeout(() => {
      if (!exam.active) return;
      exam.i++;
      if (exam.i >= exam.blocks[exam.b].length) { exam.b++; exam.i = 0; }
      if (exam.b > 3) finishExam(true);
      else renderExamQuestion();
    }, 700);
    return;
  }

  exam.errors++;
  exam.blockErrors[exam.b]++;
  $("#examErrors").textContent = `Ошибок: ${exam.errors} (в блоке: ${exam.blockErrors[exam.b]})`;

  if (exam.blockErrors[exam.b] >= 2) { finishExam(false, "Две ошибки в одном блоке"); return; }
  if (exam.errors > 2) { finishExam(false, "Более двух ошибок"); return; }

  // дополнительный вопрос из того же блока (+1 минута)
  const extra = pickExtra(q);
  exam.extras++;
  exam.timeLeft += 60;
  if (extra) exam.blocks[exam.b].push(extra);
  setTimeout(() => {
    if (!exam.active) return;
    exam.i++; renderExamQuestion();
  }, 900);
}

function pickExtra(wrongQ) {
  const pool = poolByCat(examSetup.cat).filter((q) => !exam.used.has(q.id));
  if (!pool.length) return null;
  const sameTopic = pool.filter((q) => (q.topics || []).some((t) => (wrongQ.topics || []).includes(t)));
  const cand = sameTopic.length ? sameTopic : pool.filter((q) => blockOf(q) === exam.b);
  const pick = (cand.length ? cand : pool)[0];
  exam.used.add(pick.id);
  return pick;
}

function finishExam(pass, reason) {
  if (!exam.active) return;
  exam.active = false;
  clearInterval(exam.timer);
  const duration = Math.round((Date.now() - exam.started) / 1000);
  const record = { date: new Date().toISOString(), cat: examSetup.cat, ok: pass,
                   errors: exam.errors, answered: exam.answered, duration };
  examsHistory.unshift(record);
  examsHistory = examsHistory.slice(0, 50);
  save(K_EXAMS, examsHistory);

  $("#examFlow").classList.add("hidden");
  const host = $("#examResult");
  host.classList.remove("hidden");
  const mm = Math.floor(duration / 60), ss = duration % 60;

  const wrongList = collectExamWrong();
  host.innerHTML = `
    <div class="card result">
      <div class="result__mark ${pass ? "ok" : "bad"}">${pass ? "ЗАЧЁТ" : "НЕЗАЧЁТ"}</div>
      <div class="hint">${pass ? "Экзамен сдан." : esc(reason || "Экзамен не сдан.")}</div>
      <div class="result__stats">
        <div class="result__stat"><b>${exam.answered}</b><span>вопросов зафиксировано</span></div>
        <div class="result__stat"><b>${exam.errors}</b><span>ошибок</span></div>
        <div class="result__stat"><b>${exam.extras}</b><span>доп. вопросов</span></div>
        <div class="result__stat"><b>${mm}:${String(ss).padStart(2, "0")}</b><span>время</span></div>
      </div>
      <div class="setup__actions" style="justify-content:center">
        <button class="btn btn--primary" id="examAgain">Новый экзамен</button>
        <button class="btn btn--ghost" id="examMenu">В меню</button>
      </div>
      ${reviewHtml(wrongList)}
    </div>`;

  $("#examAgain").addEventListener("click", resetExamSetup);
  $("#examMenu").addEventListener("click", resetExamSetup);
}

function collectExamWrong() {
  const all = exam.blocks.flat();
  return all.filter((q) => progress[q.id] && progress[q.id].w > 0 && progress[q.id].s === 0);
}

function resetExamSetup() {
  exam.active = false;
  clearInterval(exam.timer);
  $("#examFlow").classList.add("hidden");
  $("#examResult").classList.add("hidden");
  $("#examSetup").classList.remove("hidden");
  $("#examTimer").textContent = "20:00";
  $("#examTimer").className = "exam-timer";
}

/* ============================ ПДД ============================ */
let pddIndex = [];   // {sectionId, secN, secTitle, paraIndex, text}
let pddActive = null;

function buildPddIndex() {
  pddIndex = [];
  PDD.sections.forEach((s) => {
    s.paragraphs.forEach((p, i) => pddIndex.push({
      sectionId: "s" + s.number, secN: s.number, secTitle: s.title, paraIndex: i, text: p,
    }));
  });
  const extra = [
    { id: "app1", title: "Приложение 1. Дорожные знаки", paras: PDD.appendix_1_signs || [] },
    { id: "app2", title: "Приложение 2. Дорожная разметка", paras: PDD.appendix_2_marking || [] },
    { id: "osn", title: "Основные положения по допуску ТС", paras: PDD.basic_provisions || [] },
    { id: "mal", title: "Перечень неисправностей", paras: PDD.malfunction_list || [] },
  ];
  extra.forEach((e) => e.paras.forEach((p, i) => pddIndex.push({
    sectionId: e.id, secN: null, secTitle: e.title, paraIndex: i, text: p,
  })));
}

function renderToc() {
  const toc = $("#pddToc");
  let html = `<div class="toc-item toc-item--sub">Разделы ПДД</div>`;
  PDD.sections.forEach((s) => {
    html += `<button class="toc-item" data-sec="s${s.number}">${s.number}. ${esc(s.title)}</button>`;
  });
  html += `<div class="toc-item toc-item--sub">Приложения и положения</div>`;
  [["app1", "Приложение 1. Дорожные знаки"], ["app2", "Приложение 2. Дорожная разметка"],
   ["osn", "Основные положения по допуску ТС"],
   ["mal", "Перечень неисправностей"]].forEach(([id, title]) => {
    html += `<button class="toc-item" data-sec="${id}">${esc(title)}</button>`;
  });
  toc.innerHTML = html;
  toc.querySelectorAll(".toc-item[data-sec]").forEach((b) =>
    b.addEventListener("click", () => openSection(b.dataset.sec)));
}

function paraHtml(p) {
  const m = p.match(/^(\d{1,2}\.\d{1,2}(?:\.\d{1,2})?)\.\s*([\s\S]*)$/);
  if (m) return `<div class="para" id="p-${m[1]}"><span class="para__num">${m[1]}.</span> ${esc(m[2])}</div>`;
  if (/^"/.test(p) || /^«/.test(p)) return `<div class="para">${esc(p)}</div>`;
  return `<div class="para">${esc(p)}</div>`;
}

function openSection(id) {
  $$(".toc-item").forEach((t) => t.classList.toggle("is-active", t.dataset.sec === id));
  const host = $("#pddText");
  let title = "", paras = [];
  const sec = PDD.sections.find((s) => "s" + s.number === id);
  if (sec) { title = `${sec.number}. ${sec.title}`; paras = sec.paragraphs; }
  else {
    const map = {
      app1: ["Приложение 1. Дорожные знаки (по ГОСТ Р 52289-2019 и ГОСТ Р 52290-2004)", PDD.appendix_1_signs],
      app2: ["Приложение 2. Дорожная разметка и ее характеристики", PDD.appendix_2_marking],
      osn: ["Основные положения по допуску транспортных средств к эксплуатации", PDD.basic_provisions],
      mal: ["Перечень неисправностей и условий, при которых запрещается эксплуатация ТС", PDD.malfunction_list],
    };
    const m = map[id]; if (!m) return;
    title = m[0]; paras = m[1];
  }
  host.innerHTML = `
    <h2 class="pdd-h">${esc(title)}</h2>
    <div class="pdd-sub">${paras.length} абзацев · действующая редакция от 28.08.2026</div>
    <div id="pddParas">${paras.map(paraHtml).join("")}</div>`;
  pddActive = id;
  host.scrollTop = 0;
}

function openParagraph(num) {
  const hit = findParagraph(num);
  if (!hit) {
    // может быть, пункт из основных положений / приложения
    const inIndex = pddIndex.find((e) => e.text.startsWith(num + "."));
    if (inIndex) { openSection(inIndex.sectionId); highlightPara(num); }
    return;
  }
  openSection("s" + hit.section.number);
  highlightPara(num);
}

function highlightPara(num) {
  const el = document.getElementById("p-" + num);
  if (!el) return;
  $$(".para.is-target").forEach((x) => x.classList.remove("is-target"));
  el.classList.add("is-target");
  el.scrollIntoView({ behavior: "smooth", block: "center" });
}

function highlightParaIndex(sectionId, index) {
  const paras = document.querySelectorAll("#pddParas .para");
  const el = paras[index];
  if (!el) return;
  $$(".para.is-target").forEach((x) => x.classList.remove("is-target"));
  el.classList.add("is-target");
  el.scrollIntoView({ behavior: "smooth", block: "center" });
}

function pddSearch(query) {
  const box = $("#pddSearchResults");
  const q = query.trim().toLowerCase();
  if (q.length < 2) { box.classList.add("hidden"); box.innerHTML = ""; return; }
  const hits = pddIndex.filter((e) => e.text.toLowerCase().includes(q)).slice(0, 30);
  box.classList.remove("hidden");
  box.innerHTML = hits.length
    ? hits.map((h, i) => {
        const pos = h.text.toLowerCase().indexOf(q);
        const from = Math.max(0, pos - 40);
        const snip = (from > 0 ? "…" : "") + h.text.slice(from, pos + q.length + 70) + "…";
        return `<button class="pdd-hit" data-i="${i}">
          <b>${h.secN ? h.secN + ". " : ""}${esc(h.secTitle)}</b><br>${esc(snip)}</button>`;
      }).join("")
    : `<div class="hint" style="padding:8px">Ничего не найдено.</div>`;
  box.querySelectorAll(".pdd-hit").forEach((b) => b.addEventListener("click", () => {
    const h = hits[Number(b.dataset.i)];
    openSection(h.sectionId);
    const num = (h.text.match(/^(\d{1,2}\.\d{1,2}(?:\.\d{1,2})?)\./) || [])[1];
    if (num) highlightPara(num);
    else highlightParaIndex(h.sectionId, h.paraIndex);
    box.classList.add("hidden");
    $("#pddSearch").value = "";
  }));
}

/* ============================ статистика ============================ */
function renderStats() {
  const ids = Object.keys(progress);
  const totalAttempts = ids.reduce((n, id) => n + progress[id].c + progress[id].w, 0);
  const totalCorrect = ids.reduce((n, id) => n + progress[id].c, 0);
  const accuracy = totalAttempts ? Math.round(totalCorrect / totalAttempts * 100) : 0;
  const mastered = ids.filter(isMastered).length;
  const wrongTotal = ids.reduce((n, id) => n + progress[id].w, 0);

  const byTopic = {};
  QUESTIONS.forEach((q) => {
    const rec = progress[q.id]; if (!rec) return;
    (q.topics || ["(без темы)"]).forEach((t) => {
      const b = byTopic[t] || (byTopic[t] = { c: 0, w: 0, seen: 0 });
      b.c += rec.c; b.w += rec.w; b.seen++;
    });
  });
  const topicRows = Object.entries(byTopic)
    .map(([t, b]) => ({ t, ...b, acc: b.c + b.w ? Math.round(b.c / (b.c + b.w) * 100) : 0 }))
    .sort((a, b) => a.acc - b.acc);

  const weak = topicRows.filter((r) => r.acc < 70 && (r.c + r.w) >= 4);
  const lastExam = examsHistory[0];

  $("#statsContent").innerHTML = `
    <div class="stat-cards">
      <div class="stat-card"><b>${ids.length}</b><span>вопросов в работе</span></div>
      <div class="stat-card"><b>${accuracy}%</b><span>общая точность (${totalAttempts} ответов)</span></div>
      <div class="stat-card"><b>${mastered}</b><span>изучено (3 верных подряд)</span></div>
      <div class="stat-card"><b>${wrongTotal}</b><span>допущено ошибок</span></div>
      <div class="stat-card"><b>${examsHistory.length}</b><span>экзаменов пройдено${
        lastExam ? `<br>последний: ${lastExam.ok ? "зачёт" : "незачёт"} (${new Date(lastExam.date).toLocaleDateString("ru-RU")})` : ""}</span></div>
    </div>

    ${weak.length ? `<h3>Слабые темы (точность ниже 70%)</h3>
      <p class="hint">${weak.map((w) => esc(w.t) + " — " + w.acc + "%").join("; ")}</p>` : ""}

    <h3>Прогресс по темам</h3>
    <div class="card" style="padding:0;overflow:auto">
      <table>
        <thead><tr><th>Тема</th><th>Решено</th><th>Верно</th><th>Точность</th><th>Прогресс</th></tr></thead>
        <tbody>${topicRows.map((r) => `
          <tr>
            <td>${esc(r.t)}</td>
            <td>${r.seen}</td>
            <td>${r.c}</td>
            <td>${r.acc}%</td>
            <td><div class="bar"><i class="${r.acc < 70 ? "low" : r.acc < 90 ? "mid" : ""}"
                 style="width:${r.acc}%"></i></div></td>
          </tr>`).join("")}</tbody>
      </table>
    </div>

    <h3>История экзаменов</h3>
    <div class="card" style="padding:0;overflow:auto">
      ${examsHistory.length ? `
      <table>
        <thead><tr><th>Дата</th><th>Категория</th><th>Результат</th><th>Ошибок</th><th>Вопросов</th><th>Время</th></tr></thead>
        <tbody>${examsHistory.map((e) => {
          const d = new Date(e.date);
          const t = `${Math.floor(e.duration / 60)}:${String(e.duration % 60).padStart(2, "0")}`;
          return `<tr>
            <td>${d.toLocaleDateString("ru-RU")} ${d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}</td>
            <td>${CAT_LABEL[e.cat] || e.cat}</td>
            <td style="color:${e.ok ? "var(--ok)" : "var(--bad)"};font-weight:600">${e.ok ? "ЗАЧЁТ" : "НЕЗАЧЁТ"}</td>
            <td>${e.errors}</td><td>${e.answered}</td><td>${t}</td>
          </tr>`; }).join("")}</tbody>
      </table>` : `<div style="padding:16px" class="hint">Экзаменов пока не было.</div>`}
    </div>

    <div class="setup__actions">
      <button class="btn btn--danger" id="resetProgress">Сбросить прогресс</button>
      <span class="hint">Прогресс хранится локально в этом браузере.</span>
    </div>`;

  $("#resetProgress").addEventListener("click", () => {
    if (!confirm("Удалить весь прогресс и историю экзаменов?")) return;
    progress = {}; examsHistory = [];
    save(K_PROGRESS, progress); save(K_EXAMS, examsHistory);
    renderStats();
  });
}

/* ============================ инициализация ============================ */
function init() {
  // метаданные
  const meta = (PDD.meta || {});
  $("#topMeta").innerHTML = `ПДД: ред. от 28.08.2026<br>вопросов: ${QUESTIONS.length}`;
  $("#footerMeta").textContent = `Источник ПДД: ${meta.consolidated_source || ""} · проверено 12.12.2026`;

  // селекты тренировки
  const ticketSel = $("#testTicket");
  ticketSel.innerHTML = Array.from({ length: 40 }, (_, i) =>
    `<option value="${i + 1}">Билет ${i + 1}</option>`).join("");
  const topicSel = $("#testTopic");
  topicSel.innerHTML = TOPICS.map((t) =>
    `<option value="${esc(t)}">${esc(t)}</option>`).join("");

  $("#testShuffle").addEventListener("change", (e) => { testState.shuffle = e.target.checked; });
  $("#testTipAlways").addEventListener("change", (e) => { testState.tipAlways = e.target.checked; });
  $("#testStart").addEventListener("click", startTest);
  $("#testNext").addEventListener("click", nextTest);
  $("#testShowTip").addEventListener("click", () => {
    const tip = $("#qTip"); if (tip) tip.style.display = "";
    $("#testShowTip").classList.add("hidden");
  });
  $("#testAbort").addEventListener("click", resetTestSetup);

  $("#examStart").addEventListener("click", startExam);
  $("#examAbort").addEventListener("click", () => {
    if (confirm("Прервать экзамен? Результат не будет засчитан.")) resetExamSetup();
  });

  $("#pddSearch").addEventListener("input", (e) => pddSearch(e.target.value));

  buildPddIndex();
  renderToc();
  updateTestSetup();
}

init();
