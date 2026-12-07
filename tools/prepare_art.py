"""승인 원화의 좌표를 유지하면서 화면과 조작 영역을 무손실로 나눈다."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
art = Image.open(root / "design/assets/references/04_young_male_home_ui_fixed.png").convert("RGB")
assert art.size == (1024, 1536)
public = root / "client/public"
parts = [
    ("ui/rain/header.webp", (0, 0, 1024, 99)),
    ("themes/rain/room.webp", (0, 99, 1024, 1056)),
    ("ui/rain/actions.webp", (0, 1056, 1024, 1368)),
    ("ui/rain/nav.webp", (0, 1368, 1024, 1536)),
]
for name, box in parts:
    target = public / name
    target.parent.mkdir(parents=True, exist_ok=True)
    art.crop(box).save(target, lossless=True, method=6)

