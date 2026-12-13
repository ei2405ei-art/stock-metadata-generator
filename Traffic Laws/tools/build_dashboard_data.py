# -*- coding: utf-8 -*-
"""
Генерация данных для офлайн-дашборда (работает при открытии index.html через file://).

Выход:
  dashboard/data/questions.js — window.PDD_QUESTIONS = [...]
  dashboard/data/pdd.js        — window.PDD_TEXT = {...}

Запуск: python tools/build_dashboard_data.py
"""
import json
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "dashboard" / "data"


def js(name, var, obj):
    text = f"window.{var} = {json.dumps(obj, ensure_ascii=False, separators=(',', ':'))};\n"
    p = OUT / name
    p.write_text(text, encoding="utf-8")
    print(f"  -> {p} ({len(text):,} символов)")


def main():
    OUT.mkdir(parents=True, exist_ok=True)

    questions = json.loads((ROOT / "question-bank" / "questions.json").read_text(encoding="utf-8"))
    pdd = json.loads((ROOT / "pdd" / "pdd-rf.json").read_text(encoding="utf-8"))

    # лёгкая версия ПДД для дашборда (без служебных полей)
    pdd_light = {
        "meta": pdd["meta"],
        "sections": pdd["sections"],
        "appendix_1_signs": pdd["appendix_1_signs"],
        "appendix_2_marking": pdd["appendix_2_marking"],
        "basic_provisions": pdd["basic_provisions"],
        "malfunction_list": pdd["malfunction_list"],
        "stats": pdd["stats"],
    }

    js("questions.js", "PDD_QUESTIONS", questions)
    js("pdd.js", "PDD_TEXT", pdd_light)

    # картинки лежат рядом с dashboard/, поправим пути под структуру дашборда
    print(f"OK: вопросов {len(questions)}, разделов ПДД {len(pdd['sections'])}")


if __name__ == "__main__":
    main()
