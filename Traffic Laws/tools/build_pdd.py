# -*- coding: utf-8 -*-
"""
Сборка базы ПДД РФ из консолидированного текста ГАРАНТ (base.garant.ru/1305770).

Вход : HTML консолидированного текста Постановления Правительства РФ от 23.10.1993 N 1090
Выход: pdd/pdd-rf.md   — читаемый текст (постановление, разделы 1-26, приложения, основные положения, перечень неисправностей)
       pdd/pdd-rf.json — структурированные данные для дашборда + метаданные редакции

Запуск: python tools/build_pdd.py [путь_к_кашируемому_HTML]
        (по умолчанию читает %TEMP%/opencode/garant_1090.html, при отсутствии качает сам)
"""
import html
import json
import os
import re
import sys
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "pdd"
CACHE = Path(os.environ.get("TEMP", "/tmp")) / "opencode" / "garant_1090.html"
URL = "https://base.garant.ru/1305770/"

SOURCE_META = {
    "act": "Постановление Совета Министров - Правительства РФ от 23 октября 1993 г. N 1090 "
           "\"О правилах дорожного движения\"",
    "consolidated_source": URL,
    "official_sources": [
        "http://publication.pravo.gov.ru/document/0001202608310048",  # изм. N 1088
        "http://publication.pravo.gov.ru/document/0001202611300047",  # изм. N 1622 (с 01.01.2027)
    ],
    "secondary_sources": [
        "https://www.consultant.ru/document/cons_doc_LAW_2709/",
        "https://base.garant.ru/1305770/",
    ],
    "effective_redaction": "2026-08-28",
    "effective_note": "Постановление Правительства РФ от 28.08.2026 N 1088, в силе с 08.09.2026 "
                      "(электронные документы через QR-код сервиса \"Госуслуги Авто\" в п. 2.1.1)",
    "pending_redaction": "2026-11-28",
    "pending_note": "Постановление Правительства РФ от 28.11.2026 N 1622, в силе с 01.01.2027 "
                    "(новые определения п. 1.2, перенумерация знаков и др.)",
    "checked_at": "2026-12-12",
}


class BlockParser(HTMLParser):
    """Собирает текстовые блоки <p>/<h4>, отделяя «Информация об изменениях»
    и пропуская служебные комментарии ГАРАНТ."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.blocks = []              # (kind, text): kind = p | change
        self._stack = []              # по div: {"skip": bool, "change": bool}
        self._buf = []
        self._tag = None              # p | h4
        self._pcls = ""

    # --- режим ------------------------------------------------------------
    def _skip(self):
        return any(x["skip"] for x in self._stack)

    def _change(self):
        if any(x["change"] for x in self._stack):
            return True
        return "s_22" in self._pcls.split()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        cls = (a.get("class") or "").split()
        if tag == "div":
            parent_skip = self._skip()
            parent_change = any(x["change"] for x in self._stack)
            self._stack.append({
                "skip": parent_skip or "garantCommentWrap" in cls,
                "change": parent_change or "s_22" in cls,
            })
            return
        if self._skip():
            return
        if tag in ("p", "h4"):
            self._buf = []
            self._tag = tag
            self._pcls = a.get("class") or ""
        elif tag == "br" and self._tag:
            self._buf.append(" ")

    def handle_endtag(self, tag):
        if tag == "div":
            if self._stack:
                self._stack.pop()
            return
        if tag in ("p", "h4") and self._tag == tag:
            raw = html.unescape("".join(self._buf)).strip()
            raw = re.sub(r"[ \t]{2,}", " ", raw)
            if raw and raw != "Информация об изменениях:":
                self.blocks.append(("change" if self._change() else "p", raw))
            self._tag = None
            self._pcls = ""
            self._buf = []

    def handle_data(self, data):
        if self._tag and not self._skip():
            self._buf.append(data)


def load_html(argv):
    if len(argv) > 1:
        return Path(argv[1]).read_bytes()
    if CACHE.exists():
        return CACHE.read_bytes()
    req = urllib.request.Request(URL, headers={"User-Agent": "Mozilla/5.0"})
    data = urllib.request.urlopen(req, timeout=60).read()
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_bytes(data)
    return data


def clean(t: str) -> str:
    t = html.unescape(t).replace("\xa0", " ")
    t = re.sub(r"\s*\*\(\d+\)\s*", " ", t)             # маркеры сносок ГАРАНТ *(1)
    t = re.sub(r"[ \t]{2,}", " ", t)
    return re.sub(r"\s*\n\s*", "\n", t).strip()


CHANGE_RE = re.compile(
    r"^.+? (изменен|изменено|изменена|изменены|дополнен|дополнено|дополнена|дополнены|"
    r"утратил\w*|введен\w*|введено|наименован\w+|переименован\w+) с \d")


def collect_changes(doc):
    """Возвращает (все изменения, будущие изменения) в виде строк."""
    out, i = [], 0
    while i < len(doc):
        kind, text = doc[i]
        if kind == "change" and CHANGE_RE.match(text):
            chunk, j = [text], i + 1
            while j < len(doc) and doc[j][0] == "change" and not CHANGE_RE.match(doc[j][1]):
                chunk.append(doc[j][1])
                j += 1
            out.append(" ".join(chunk))
            i = j
        else:
            i += 1
    pending = [c for c in out
               if re.search(r"с (\d{1,2} \w+ |\d{1,2}\.\d{1,2}\.)202[7-9]\b", c)]
    return out, pending


def segment(doc):
    """Делит документ на части и разделы 1-26."""
    parts = {k: [] for k in ("post", "app1", "app2", "app3", "osn", "per")}
    sections = []
    phase, expect = "post", 1
    sect_re = re.compile(r"^(\d{1,2})\. (.+)$")

    for kind, text in doc:
        if kind == "change":
            continue
        if text.startswith("С изменениями и дополнениями от:"):
            continue

        # --- переходы между частями документа -------------------------------
        if phase == "post" and text.startswith("1. Общие положения"):
            phase = "pdd"
            sections.append({"number": 1, "title": "Общие положения", "paragraphs": []})
            expect = 2
            continue
        if phase in ("post", "pdd") and text.startswith("Приложение 1"):
            phase = "app1"
        elif phase == "app1" and text.startswith("Приложение 2"):
            phase = "app2"
        elif phase == "app2" and text.startswith("Приложение N 3"):
            phase = "app3"
        elif phase in ("app2", "app3") and text.startswith("Основные положения"):
            phase = "osn"
        elif phase == "osn" and text.startswith("1. Тормозные системы"):
            phase = "per"

        # --- содержимое -----------------------------------------------------
        if phase == "pdd":
            m = sect_re.match(text)
            if m and int(m.group(1)) == expect:
                sections.append({"number": expect, "title": m.group(2).strip(),
                                 "paragraphs": []})
                expect += 1
                continue
            if sections:
                sections[-1]["paragraphs"].append(text)
            continue

        parts[phase if phase != "post" else "post"].append(text)

    return parts, sections


def main(argv):
    raw = load_html(argv)
    try:
        text_html = raw.decode("cp1251")
    except UnicodeDecodeError:
        text_html = raw.decode("utf-8", "replace")

    parser = BlockParser()
    parser.feed(text_html)

    blocks = []
    for kind, value in parser.blocks:
        value = clean(value)
        if value:
            blocks.append((kind, value))

    start = next(i for i, (_, t) in enumerate(blocks)
                 if t.startswith("В целях обеспечения порядка и безопасности"))
    end = next(i for i, (_, t) in enumerate(blocks)
               if t.startswith("С 1 июля 1994 г. вводятся в действие"))
    doc = blocks[start:end]

    all_changes, pending = collect_changes(doc)
    parts, sections = segment(doc)

    # ---- markdown ---------------------------------------------------------
    def md_part(title, paras, level=2):
        out = [f"{'#' * level} {title}", ""]
        out += [p + "\n" for p in paras]
        return out

    md = ["# Правила дорожного движения Российской Федерации (ПДД РФ)\n",
          f"**Акт:** {SOURCE_META['act']}  ",
          f"**Действующая редакция:** {SOURCE_META['effective_redaction']} — "
          f"{SOURCE_META['effective_note']}  ",
          f"**Источник консолидированного текста:** {SOURCE_META['consolidated_source']}  ",
          f"**Проверено:** {SOURCE_META['checked_at']}\n",
          f"> Ожидаемая редакция: {SOURCE_META['pending_redaction']} — "
          f"{SOURCE_META['pending_note']}\n"]
    md += md_part("Постановление Правительства РФ от 23.10.1993 N 1090", parts["post"])
    for s in sections:
        md += md_part(f"{s['number']}. {s['title']}", s["paragraphs"])
    md += md_part("Приложение 1. Дорожные знаки (по ГОСТ Р 52289-2019 и ГОСТ Р 52290-2004)",
                  parts["app1"])
    md += md_part("Приложение 2. Дорожная разметка и ее характеристики "
                  "(по ГОСТ Р 51256-2018 и ГОСТ Р 52289-2019)", parts["app2"])
    if parts["app3"]:
        md += md_part("Приложение N 3. Особенности организации дорожного движения "
                      "в период Олимпиады-2014 в Сочи (утратило силу)", parts["app3"])
    md += md_part("Основные положения по допуску транспортных средств к эксплуатации",
                  parts["osn"])
    md += md_part("Перечень неисправностей и условий, при которых запрещается эксплуатация "
                  "транспортных средств", parts["per"])
    md_text = "\n".join(md) + "\n"

    # ---- json -------------------------------------------------------------
    data = {
        "meta": SOURCE_META,
        "pending_changes": pending,
        "changes_count": len(all_changes),
        "resolution": parts["post"],
        "sections": sections,
        "appendix_1_signs": parts["app1"],
        "appendix_2_marking": parts["app2"],
        "appendix_3_void": parts["app3"],
        "basic_provisions": parts["osn"],
        "malfunction_list": parts["per"],
        "stats": {
            "sections": len(sections),
            "paragraphs_total": sum(len(s["paragraphs"]) for s in sections),
            "pending_changes": len(pending),
            "changes_total": len(all_changes),
        },
    }

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUT_DIR / "pdd-rf.md").write_text(md_text, encoding="utf-8")
    (OUT_DIR / "pdd-rf.json").write_text(
        json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")

    print(f"OK: разделов {len(sections)}, абзацев {data['stats']['paragraphs_total']}, "
          f"изменений {len(all_changes)} (будущих: {len(pending)})")
    print(f"  -> {OUT_DIR / 'pdd-rf.md'} ({len(md_text)} знаков)")
    print(f"  -> {OUT_DIR / 'pdd-rf.json'}")


if __name__ == "__main__":
    main(sys.argv)
