# -*- coding: utf-8 -*-
"""
Нормализация банка вопросов etspring/pdd_russia в единый файл
question-bank/questions.json для дашборда.

Запуск: python tools/build_bank.py
"""
import json
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
BANK = ROOT / "question-bank" / "etspring-pdd_russia"
OUT = ROOT / "question-bank" / "questions.json"

CATS = {"A_B": "ABM", "C_D": "CD"}


def load_ticket(path: Path):
    data = json.loads(path.read_text(encoding="utf-8"))
    return data if isinstance(data, list) else data.get("questions", [])


def convert(item, category):
    answers = item.get("answers", [])
    correct_index = None
    for i, a in enumerate(answers):
        if a.get("is_correct"):
            correct_index = i
            break
    if correct_index is None:  # фолбэк по полю "Правильный ответ: N"
        m = re.search(r"(\d+)", item.get("correct_answer", ""))
        correct_index = int(m.group(1)) - 1 if m else 0

    ticket = item.get("ticket_number") or ""
    m = re.search(r"(\d+)", ticket)
    image = item.get("image") or ""
    if image.startswith("./"):
        image = "question-bank/etspring-pdd_russia/" + image[2:]

    return {
        "id": item.get("id"),
        "category": category,
        "ticket": int(m.group(1)) if m else None,
        "topics": item.get("topic") or [],
        "question": item.get("question", ""),
        "image": image if image and "no_image" not in image else None,
        "answers": [{"text": a.get("answer_text", ""), "correct": bool(a.get("is_correct"))}
                    for a in answers],
        "tip": item.get("answer_tip") or "",
        "correct_index": correct_index,
    }


def main():
    out = []
    for folder, cat in CATS.items():
        tdir = BANK / "questions" / folder / "tickets"
        files = sorted(tdir.glob("*.json"),
                       key=lambda p: int(re.search(r"(\d+)", p.stem).group(1)))
        for f in files:
            for item in load_ticket(f):
                out.append(convert(item, cat))

    ids = {q["id"] for q in out}
    no_tip = sum(1 for q in out if not q["tip"])
    no_img = sum(1 for q in out if not q["image"])

    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"OK: {len(out)} вопросов (ABM: {sum(1 for q in out if q['category']=='ABM')}, "
          f"CD: {sum(1 for q in out if q['category']=='CD')})")
    print(f"  уникальных id: {len(ids)}, без пояснения: {no_tip}, без картинки: {no_img}")
    print(f"  -> {OUT}")


if __name__ == "__main__":
    main()
