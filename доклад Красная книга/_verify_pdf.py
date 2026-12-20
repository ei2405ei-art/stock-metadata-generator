import sys
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
import pymupdf

d = pymupdf.open('Красная книга.pdf')
print('страница | верх | низ | лево | право | высота контента %')
for i, p in enumerate(d, 1):
    r = p.rect
    boxes = []
    for b in p.get_text('blocks'):
        boxes.append(pymupdf.Rect(b[:4]))
    for dr in p.get_drawings():
        rc = dr['rect']
        if rc.width * rc.height > 0.85 * r.width * r.height:
            continue  # фон слайда — не считаем
        boxes.append(rc)
    if not boxes:
        print(i, 'нет объектов')
        continue
    u = boxes[0]
    for b in boxes[1:]:
        u |= b
    top = u.y0 - r.y0
    bot = r.y1 - u.y1
    left = u.x0 - r.x0
    right = r.x1 - u.x1
    fill = (u.y1 - u.y0) / r.height * 100
    print(f'{i:2} | {top:6.1f} | {bot:6.1f} | {left:6.1f} | {right:6.1f} | {fill:5.1f}%')

for n in (1, 2, 7, 12):
    pix = d[n - 1].get_pixmap(dpi=110)
    pix.save('_pdf_page%d.png' % n)
print('рендеры: _pdf_page1/2/7/12.png')
