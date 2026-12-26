# 그린 그림(.local/pictures)을 사이트용 JPG로 줄이고 목록을 만든다. 사용: python scripts/pack-pictures.py
import json, os
from PIL import Image
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); src = os.path.join(root, '.local', 'pictures'); out = os.path.join(root, 'public', 'pictures'); os.makedirs(out, exist_ok=True)
with open(os.path.join(root, 'scripts', 'scenes.json'), encoding='utf-8') as f: keys = [(k + '-1', k) for k in json.load(f)]
with open(os.path.join(root, 'scripts', 'scenes-more.json'), encoding='utf-8') as f: keys += [(f'{k}-{n}', f'{k}_{n}') for k, l in json.load(f).items() for n in range(2, len(l) + 2)]  # 2~4번째 장
done = []
for raw, k in keys:
    a, b = os.path.join(src, raw + '.png'), os.path.join(out, k + '.jpg')
    if os.path.exists(a) and (not os.path.exists(b) or os.path.getmtime(a) > os.path.getmtime(b)): Image.open(a).convert('RGB').save(b, quality=82, optimize=True, progressive=True)
    if os.path.exists(b): done.append(k)
with open(os.path.join(out, 'list.json'), 'w', encoding='utf-8') as f: json.dump(sorted(done), f)
print(len(done), '장', round(sum(os.path.getsize(os.path.join(out, k + '.jpg')) for k in done) / 1e6, 1), 'MB')
