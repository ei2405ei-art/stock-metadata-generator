"""Сборка печатной копии: фото WebP -> JPEG (чтобы Chrome не раздувал PDF)."""
import sys
sys.stdout.reconfigure(encoding='utf-8', errors='replace')

src = open('Красная книга.html', encoding='utf-8').read()
for n in ['intro', 'image2', 'image3', 'image4', 'image5', 'image6', 'image7']:
    src = src.replace('assets/%s.webp' % n, 'assets/%s.jpg' % n)
open('Красная книга (печать).html', 'w', encoding='utf-8').write(src)
print('собрано: Красная книга (печать).html', len(src), 'символов')
