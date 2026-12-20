import sys, re, base64, os
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

SRC = 'Красная книга.html'
OUT = 'Красная книга (для отправки).html'

html = open(SRC, encoding='utf-8').read()

MIME = {
    '.webp': 'image/webp',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
}

refs = re.findall(r'src="(assets/[^"]+)"', html)
missing = [r for r in set(refs) if not os.path.exists(r)]
if missing:
    print('НЕ НАЙДЕНЫ:', missing)
    sys.exit(1)

def embed(m):
    path = m.group(1)
    ext = os.path.splitext(path)[1].lower()
    mime = MIME.get(ext, 'application/octet-stream')
    data = open(path, 'rb').read()
    b64 = base64.b64encode(data).decode('ascii')
    return 'src="data:%s;base64,%s"' % (mime, b64)

new_html, n = re.subn(r'src="(assets/[^"]+)"', embed, html)

open(OUT, 'w', encoding='utf-8').write(new_html)
size = os.path.getsize(OUT)
print('встроено картинок: %d' % n)
print('осталось ссылок на assets:', len(re.findall(r'src="assets/', new_html)))
print('файл: %s — %.1f МБ' % (OUT, size / 1024 / 1024))
