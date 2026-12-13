// Проверка покрытия тем дашбордом (темы → блоки экзамена, темы → разделы ПДД)
const fs = require("fs");
const path = require("path");
const ROOT = path.resolve(__dirname, "..");
global.window = {};
require(path.join(ROOT, "dashboard/data/questions.js"));
require(path.join(ROOT, "dashboard/data/pdd.js"));
const Q = window.PDD_QUESTIONS;
const PDD = window.PDD_TEXT;

const src = fs.readFileSync(path.join(ROOT, "dashboard/app.js"), "utf8");

// извлекаем BLOCK_TOPICS и SECTION_BY_TOPIC из app.js
const blocksSrc = src.slice(src.indexOf("const BLOCK_TOPICS"), src.indexOf("function blockOf"));
const BLOCK_TOPICS = eval("(" + blocksSrc.replace("const BLOCK_TOPICS =", "").replace(/;\s*$/, "") + ")");
const secSrc = src.slice(src.indexOf("const SECTION_BY_TOPIC"), src.indexOf("function findParagraph"));
const SECTION_BY_TOPIC = eval("(" + secSrc.replace("const SECTION_BY_TOPIC =", "").replace(/;\s*$/, "") + ")");

const topics = [...new Set(Q.flatMap((q) => q.topics))].sort((a, b) => a.localeCompare(b, "ru"));
let noBlock = [], noSec = [];
for (const t of topics) {
  if (!BLOCK_TOPICS.some((b) => b.includes(t))) noBlock.push(t);
  if (!(t in SECTION_BY_TOPIC)) noSec.push(t);
}
console.log("тем всего:", topics.length);
console.log("без блока экзамена:", noBlock);
console.log("без раздела ПДД:", noSec);

// сколько вопросов попадает в дефолтный блок 4
const blockOf = (q) => {
  for (let b = 0; b < 4; b++) if ((q.topics || []).some((t) => BLOCK_TOPICS[b].includes(t))) return b;
  return 3;
};
const cnt = [0, 0, 0, 0];
Q.forEach((q) => cnt[blockOf(q)]++);
console.log("распределение по блокам:", cnt);

// проверка ссылок «Пункт N» в пояснениях
let withRef = 0, noRef = 0, badRef = 0;
const secNums = new Set(PDD.sections.map((s) => s.number));
for (const q of Q) {
  const m = (q.tip || "").match(/(?:пункт[а-яё]*|п\.)\s*(\d{1,2}\.\d{1,2}(?:\.\d{1,2})?)/i);
  if (!m) { noRef++; continue; }
  const n = Number(m[1].split(".")[0]);
  if (secNums.has(n)) withRef++; else badRef++;
}
console.log(`пояснения: со ссылкой на раздел ПДД ${withRef}, без ссылки ${noRef}, битая ссылка ${badRef}`);
