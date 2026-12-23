#!/usr/bin/env python3
"""앱 아이콘과 스플래시를 생성한다. (뼈대는 microapp-starter 의 make-icons.py)

    pip install pillow
    python scripts/make-icons.py

마크는 components/VehicleSilhouette.tsx 의 Model 3 경로를 읽어 그대로 그린다.
인앱 실루엣을 고쳤으면 이 스크립트를 다시 돌려 아이콘도 맞춘다.
"""

import math
import os
import re

from PIL import Image, ImageDraw

# app.json 의 android.adaptiveIcon.backgroundColor, expo-splash-screen 플러그인의
# backgroundColor 와 같아야 한다
BRAND = (0xE8, 0x21, 0x27)
WHITE = (0xFF, 0xFF, 0xFF)

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
IMAGES = os.path.join(ROOT, "assets", "images")
SILHOUETTE = os.path.join(ROOT, "components", "VehicleSilhouette.tsx")

# PIL 에 도형 안티에일리어싱이 없어서 이 배율로 그린 뒤 축소한다.
SS = 4
# 곡선 하나를 나누는 선분 수
STEPS = 64
# 적응형 아이콘은 108dp 중 가운데 지름 66dp 원만 어떤 마스크에서도 잘리지 않는다.
SAFE_ZONE = 66 / 108


def flatten(path):
    """절대 좌표 M/L/C/A/Z 만 쓰는 SVG path 를 다각형 꼭짓점으로 바꾼다."""
    pts = []
    for cmd, args in re.findall(r"([A-Za-z])([^A-Za-z]*)", path):
        n = [float(v) for v in args.split()]
        if cmd in "ML":
            pts.append((n[0], n[1]))
        elif cmd == "C":
            p = [pts[-1], (n[0], n[1]), (n[2], n[3]), (n[4], n[5])]
            for i in range(1, STEPS + 1):
                t = i / STEPS
                w = ((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3)
                pts.append(tuple(sum(k * q[a] for k, q in zip(w, p)) for a in (0, 1)))
        elif cmd == "A":
            r, ry, _, large, sweep, x2, y2 = n
            assert r == ry, "원호만 지원한다: " + args
            x1, y1 = pts[-1]
            dx, dy = (x1 - x2) / 2, (y1 - y2) / 2
            k = math.sqrt(max(0, r * r / (dx * dx + dy * dy) - 1))
            if large == sweep:
                k = -k
            cx, cy = (x1 + x2) / 2 + k * dy, (y1 + y2) / 2 - k * dx
            start = math.atan2(y1 - cy, x1 - cx)
            turn = (math.atan2(y2 - cy, x2 - cx) - start) % (2 * math.pi)
            if not sweep:
                turn -= 2 * math.pi
            for i in range(1, STEPS + 1):
                a = start + turn * i / STEPS
                pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        else:
            assert cmd == "Z", "지원하지 않는 명령: " + cmd
    return pts


def load_model3():
    with open(SILHOUETTE, encoding="utf-8") as f:
        block = re.search(r"\n  model3: \{(.*?\n)  \},", f.read(), re.S).group(1)

    def paths(key):
        value = re.search(key + r": (\[.*?\]|'.*?'),\n", block, re.S).group(1)
        return [flatten(d) for d in re.findall(r"'(.*?)'", value)]

    def numbers(key):
        value = re.search(key + r": \[?([\d., ]+?)\]?,\n", block).group(1)
        return [float(v) for v in value.split(",")]

    return {
        "body": paths("body"),
        "cutouts": paths("cutouts"),
        "covers": paths("pillars") + paths("mirror"),
        "wheels": numbers("wheels"),
        "wheel_y": numbers("wheelY")[0],
        "wheel_r": numbers("wheelR")[0],
    }


CAR = load_model3()


def draw_mark(size, width):
    """한 변이 size 인 정사각 마스크 가운데에 폭 width 의 차를 그린다.

    인앱 컴포넌트와 같은 순서로 칠하고, 배경색으로 덮는 자리는 0 으로 뚫는다.
    """
    wy, wr = CAR["wheel_y"], CAR["wheel_r"]
    xs, ys = zip(*CAR["body"][0])
    left, right, top, bottom = min(xs), max(xs), min(ys), wy + wr
    scale = width / (right - left)

    mask = Image.new("L", (size, size), 0)
    d = ImageDraw.Draw(mask)

    def px(p):
        return (size / 2 + (p[0] - (left + right) / 2) * scale,
                size / 2 + (p[1] - (top + bottom) / 2) * scale)

    def circle(cx, r, fill):
        d.ellipse([px((cx - r, wy - r)), px((cx + r, wy + r))], fill=fill)

    for key, fill in (("body", 255), ("cutouts", 0), ("covers", 255)):
        for poly in CAR[key]:
            d.polygon([px(p) for p in poly], fill=fill)

    for cx in CAR["wheels"]:
        circle(cx, wr, 255)
        circle(cx, wr * 0.7, 0)
        for i in range(5):
            a = i * 2 * math.pi / 5
            ux, uy = math.sin(a), -math.cos(a)
            h, end = wr * 0.17 / 2, wr * 0.75
            d.polygon([px(p) for p in (
                (cx - uy * h, wy + ux * h),
                (cx - uy * h + ux * end, wy + ux * h + uy * end),
                (cx + uy * h + ux * end, wy - ux * h + uy * end),
                (cx + uy * h, wy - ux * h),
            )], fill=255)

    return mask, math.hypot(right - left, bottom - top) * scale


def render(name, size, mark_ratio, bg=None, safe_zone=1.0):
    """정사각 PNG 하나를 만든다. bg=None 이면 투명 배경."""
    mask, diagonal = draw_mark(size * SS, size * SS * mark_ratio)
    assert diagonal <= size * SS * safe_zone, name + ": 마크가 안전 영역을 벗어난다"
    mask = mask.resize((size, size), Image.LANCZOS)
    if bg:
        img = Image.new("RGBA", (size, size), bg + (255,))
        img.paste(WHITE + (255,), mask=mask)
    else:
        img = Image.new("RGBA", (size, size), WHITE + (0,))
        img.putalpha(mask)
    img.save(os.path.join(IMAGES, name), optimize=True)
    print("  %-20s %dx%d" % (name, size, size))


def main():
    # Play 등록용 512px 아이콘은 icon.png 를 줄여서 쓴다.
    render("icon.png", 1024, 0.76, bg=BRAND)
    render("adaptive-icon.png", 1024, 0.56, safe_zone=SAFE_ZONE)
    # 배경색은 app.json 의 플러그인 설정이 칠한다. imageWidth 200dp 에서 차 폭이 160dp 라
    # Android 12 이상이 자르는 지름 192dp 원 안에 들어간다.
    render("splash.png", 1024, 0.80)
    render("favicon.png", 196, 0.88, bg=BRAND)


if __name__ == "__main__":
    main()
