#!/usr/bin/env python3
"""Deterministic Apple-style brand asset generator & verifier for CompHub.

Generates:
  - comp-web/web/public/apple-touch-icon.png (180x180 RGBA)
  - comp-web/web/public/icon-512.png (512x512 RGBA)
  - 15 Android mipmap-*/ic_launcher*.png files (mdpi..xxxhdpi, RGBA)
  - 11 Android drawable*/splash.png files (portrait & landscape, RGB)

Run `--verify` to assert exact dimensions, color modes, safe-zone padding,
#F2F2F7 splash canvas, and absence of legacy #23664D / #F6F7F4 shell colors.
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

REPO_ROOT = Path(__file__).resolve().parent.parent
WEB_DIR = REPO_ROOT / "comp-web" / "web"
PUBLIC_DIR = WEB_DIR / "public"
ANDROID_RES = WEB_DIR / "android" / "app" / "src" / "main" / "res"

SPLASH_BG_HEX = "#F2F2F7"
SPLASH_BG_RGB = (242, 242, 247)
APPLE_BLUE_TOP = (10, 132, 255)      # #0A84FF
APPLE_BLUE_BOTTOM = (0, 98, 214)     # #0062D6
APPLE_RED = (255, 59, 48)            # #FF3B30
APPLE_BLUE_MID = (0, 122, 255)       # #007AFF
LABEL_PRIMARY = (29, 29, 31)         # #1D1D1F
LABEL_SECONDARY = (142, 142, 147)    # #8E8E93

WEB_ICON_SPECS: list[tuple[Path, int]] = [
    (PUBLIC_DIR / "apple-touch-icon.png", 180),
    (PUBLIC_DIR / "icon-512.png", 512),
]

ANDROID_LAUNCHER_DENSITIES: dict[str, tuple[int, int]] = {
    "mipmap-mdpi": (48, 108),
    "mipmap-hdpi": (72, 162),
    "mipmap-xhdpi": (96, 216),
    "mipmap-xxhdpi": (144, 324),
    "mipmap-xxxhdpi": (192, 432),
}

ANDROID_SPLASH_SPECS: list[tuple[str, int, int]] = [
    ("drawable/splash.png", 480, 320),
    ("drawable-land-mdpi/splash.png", 480, 320),
    ("drawable-land-hdpi/splash.png", 800, 480),
    ("drawable-land-xhdpi/splash.png", 1280, 720),
    ("drawable-land-xxhdpi/splash.png", 1600, 960),
    ("drawable-land-xxxhdpi/splash.png", 1920, 1280),
    ("drawable-port-mdpi/splash.png", 320, 480),
    ("drawable-port-hdpi/splash.png", 480, 800),
    ("drawable-port-xhdpi/splash.png", 720, 1280),
    ("drawable-port-xxhdpi/splash.png", 960, 1600),
    ("drawable-port-xxxhdpi/splash.png", 1280, 1920),
]

SHELL_CONFIG_FILES: list[Path] = [
    PUBLIC_DIR / "favicon.svg",
    PUBLIC_DIR / "manifest.webmanifest",
    WEB_DIR / "index.html",
    WEB_DIR / "capacitor.config.ts",
    WEB_DIR / "src" / "services" / "nativeBridge.ts",
    ANDROID_RES / "values" / "colors.xml",
    ANDROID_RES / "values" / "ic_launcher_background.xml",
]


def build_squircle_mask(size: int, margin: float = 0.0, exponent: float = 5.2) -> Image.Image:
    """Create a smooth Apple-style continuous superellipse mask."""
    mask = Image.new("L", (size, size), 0)
    cx = (size - 1) / 2.0
    cy = (size - 1) / 2.0
    radius = (size / 2.0) - margin
    if radius <= 0:
        return mask

    # Sample perimeter densely as polygon for fast, clean anti-aliased fill at 4x resolution
    points: list[tuple[float, float]] = []
    steps = 360
    for i in range(steps):
        theta = (2.0 * math.pi * i) / steps
        ct = math.cos(theta)
        st = math.sin(theta)
        x = cx + radius * math.copysign(abs(ct) ** (2.0 / exponent), ct)
        y = cy + radius * math.copysign(abs(st) ** (2.0 / exponent), st)
        points.append((x, y))

    draw = ImageDraw.Draw(mask)
    draw.polygon(points, fill=255)
    return mask


def build_vertical_blue_gradient(size: int) -> Image.Image:
    """Pure Apple System Blue single-hue vertical optical sheen."""
    img = Image.new("RGBA", (size, size))
    pixels = img.load()
    for y in range(size):
        t = y / max(1, size - 1)
        # Subtle optical highlight at top edge
        sheen = max(0.0, 1.0 - (t / 0.22)) * 12.0
        r = min(255, int(round(APPLE_BLUE_TOP[0] + (APPLE_BLUE_BOTTOM[0] - APPLE_BLUE_TOP[0]) * t + sheen)))
        g = min(255, int(round(APPLE_BLUE_TOP[1] + (APPLE_BLUE_BOTTOM[1] - APPLE_BLUE_TOP[1]) * t + sheen)))
        b = min(255, int(round(APPLE_BLUE_TOP[2] + (APPLE_BLUE_BOTTOM[2] - APPLE_BLUE_TOP[2]) * t + sheen * 0.5)))
        for x in range(size):
            pixels[x, y] = (r, g, b, 255)
    return img


def draw_calendar_emblem(canvas: Image.Image, center_x: float, center_y: float, card_size: float) -> None:
    """Draw the crisp white Apple-style calendar emblem onto an RGBA canvas."""
    s = card_size
    left = center_x - s * 0.5
    top = center_y - s * 0.44
    right = center_x + s * 0.5
    bottom = center_y + s * 0.52
    radius = s * 0.20

    # Soft natural shadow beneath white calendar card
    shadow_layer = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    sdraw = ImageDraw.Draw(shadow_layer)
    shadow_offset_y = s * 0.045
    sdraw.rounded_rectangle(
        [left, top + shadow_offset_y, right, bottom + shadow_offset_y],
        radius=radius,
        fill=(0, 38, 102, 68),
    )
    shadow_layer = shadow_layer.filter(ImageFilter.GaussianBlur(radius=max(1.0, s * 0.055)))
    canvas.alpha_composite(shadow_layer)

    # Binding clips protruding slightly above top bar
    emblem = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(emblem)

    clip_w = s * 0.115
    clip_h = s * 0.19
    clip_r = clip_w * 0.5
    clip_top = top - s * 0.095
    for frac in (0.28, 0.72):
        cx = left + s * frac
        draw.rounded_rectangle(
            [cx - clip_w * 0.5, clip_top, cx + clip_w * 0.5, clip_top + clip_h],
            radius=clip_r,
            fill=(230, 242, 255, 255),
        )

    # Main pure white card body
    draw.rounded_rectangle([left, top, right, bottom], radius=radius, fill=(255, 255, 255, 255))

    # Top header tint inside card (alpha-composited so white body below stays crisp opaque white)
    header_h = (bottom - top) * 0.30
    header_mask = Image.new("L", canvas.size, 0)
    hmdraw = ImageDraw.Draw(header_mask)
    hmdraw.rounded_rectangle([left, top, right, bottom], radius=radius, fill=255)
    header_overlay = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    hdraw = ImageDraw.Draw(header_overlay)
    hdraw.rectangle([left, top, right, top + header_h], fill=(232, 243, 255, 255))
    hdraw.rectangle(
        [left, top + header_h - max(1.0, s * 0.016), right, top + header_h],
        fill=(208, 227, 252, 255),
    )
    header_clipped = Image.new("RGBA", canvas.size, (0, 0, 0, 0))
    header_clipped.paste(header_overlay, (0, 0), header_mask)
    emblem.alpha_composite(header_clipped)

    # Re-draw crisp binding clip tips overlapping top header
    draw = ImageDraw.Draw(emblem)
    for frac in (0.28, 0.72):
        cx = left + s * frac
        draw.rounded_rectangle(
            [cx - clip_w * 0.38, clip_top + s * 0.015, cx + clip_w * 0.38, top + header_h * 0.52],
            radius=clip_w * 0.38,
            fill=(255, 255, 255, 255),
        )

    # 3x2 minimalist schedule tiles inside calendar body
    body_top = top + header_h
    body_h = bottom - body_top
    pad_x = s * 0.145
    pad_y = body_h * 0.18
    cols, rows = 3, 2
    gap_x = s * 0.085
    gap_y = body_h * 0.14
    cell_w = (s - 2 * pad_x - (cols - 1) * gap_x) / cols
    cell_h = (body_h - 2 * pad_y - (rows - 1) * gap_y) / rows
    cell_size = min(cell_w, cell_h)
    cell_r = cell_size * 0.34

    grid_w = cols * cell_size + (cols - 1) * gap_x
    grid_h = rows * cell_size + (rows - 1) * gap_y
    start_x = center_x - grid_w * 0.5
    start_y = body_top + (body_h - grid_h) * 0.5

    for row in range(rows):
        for col in range(cols):
            x0 = start_x + col * (cell_size + gap_x)
            y0 = start_y + row * (cell_size + gap_y)
            x1 = x0 + cell_size
            y1 = y0 + cell_size

            if row == 0 and col == 2:
                # Highlighted active competition date (Apple System Blue)
                fill = (*APPLE_BLUE_MID, 255)
            elif row == 1 and col == 2:
                # Urgent deadline dot (Apple System Red)
                fill = (*APPLE_RED, 255)
            else:
                # Calm cool-gray schedule slot
                fill = (206, 223, 245, 255)

            if row == 1 and col == 2:
                draw.ellipse([x0, y0, x1, y1], fill=fill)
            else:
                draw.rounded_rectangle([x0, y0, x1, y1], radius=cell_r, fill=fill)

    canvas.alpha_composite(emblem)


def render_squircle_icon(output_size: int, round_mask: bool = False) -> Image.Image:
    """Render supersampled Apple-style CompHub icon."""
    master = max(512, output_size * 4)
    grad = build_vertical_blue_gradient(master)
    if round_mask:
        mask = Image.new("L", (master, master), 0)
        ImageDraw.Draw(mask).ellipse([0, 0, master - 1, master - 1], fill=255)
    else:
        mask = build_squircle_mask(master, margin=0.0)

    icon = Image.new("RGBA", (master, master), (0, 0, 0, 0))
    icon.paste(grad, (0, 0), mask)

    draw_calendar_emblem(icon, master * 0.5, master * 0.51, master * 0.58)
    return icon.resize((output_size, output_size), Image.Resampling.LANCZOS)


def render_adaptive_foreground(output_size: int) -> Image.Image:
    """Render Android Adaptive Icon foreground (transparent canvas, emblem strictly inside 66% safe zone)."""
    master = max(540, output_size * 4)
    fg = Image.new("RGBA", (master, master), (0, 0, 0, 0))
    # Safe zone is 66/108 = 61.1% diameter; emblem card_size = 44% leaves generous clean breathing room
    draw_calendar_emblem(fg, master * 0.5, master * 0.505, master * 0.44)
    return fg.resize((output_size, output_size), Image.Resampling.LANCZOS)


def load_font(candidates: list[Path], size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for path in candidates:
        if path.is_file():
            try:
                return ImageFont.truetype(str(path), size=size)
            except OSError:
                continue
    return ImageFont.load_default()


def render_splash(width: int, height: int) -> Image.Image:
    """Render minimalist Apple-style cold-start splash screen on #F2F2F7."""
    scale = 2
    w, h = width * scale, height * scale
    canvas = Image.new("RGBA", (w, h), (*SPLASH_BG_RGB, 255))

    min_dim = min(w, h)
    is_landscape = w > h
    icon_size = int(round(min_dim * (0.28 if is_landscape else 0.225)))
    icon = render_squircle_icon(icon_size, round_mask=False)

    icon_x = (w - icon_size) // 2
    icon_y = int(round(h * (0.41 if is_landscape else 0.43) - icon_size * 0.5))

    # Subtle ambient drop shadow under centered app icon
    shadow_pad = max(12, int(icon_size * 0.16))
    shadow_box = Image.new("RGBA", (icon_size + shadow_pad * 2, icon_size + shadow_pad * 2), (0, 0, 0, 0))
    sq = build_squircle_mask(icon_size)
    shadow_tint = Image.new("RGBA", (icon_size, icon_size), (0, 62, 145, 42))
    shadow_box.paste(shadow_tint, (shadow_pad, shadow_pad + max(4, int(icon_size * 0.04))), sq)
    shadow_box = shadow_box.filter(ImageFilter.GaussianBlur(radius=max(6.0, icon_size * 0.075)))

    canvas.alpha_composite(shadow_box, (icon_x - shadow_pad, icon_y - shadow_pad))
    canvas.alpha_composite(icon, (icon_x, icon_y))

    # Restrained bottom Apple-style wordmark
    draw = ImageDraw.Draw(canvas)
    title_size = max(24, int(round(min_dim * (0.068 if is_landscape else 0.056))))
    sub_size = max(14, int(round(title_size * 0.50)))

    win_fonts = Path("C:/Windows/Fonts")
    latin_font = load_font(
        [
            win_fonts / "segoeuib.ttf",
            win_fonts / "arialbd.ttf",
            REPO_ROOT / "promo-video" / "assets" / "fonts" / "NotoSansSC-VF.ttf",
        ],
        title_size,
    )
    cjk_font = load_font(
        [
            win_fonts / "msyh.ttc",
            REPO_ROOT / "promo-video" / "assets" / "fonts" / "NotoSansSC-VF.ttf",
            win_fonts / "segoeui.ttf",
        ],
        sub_size,
    )

    title_text = "CompHub"
    sub_text = "高校竞赛日历"

    title_bbox = draw.textbbox((0, 0), title_text, font=latin_font)
    title_w = title_bbox[2] - title_bbox[0]
    title_h = title_bbox[3] - title_bbox[1]

    sub_bbox = draw.textbbox((0, 0), sub_text, font=cjk_font)
    sub_w = sub_bbox[2] - sub_bbox[0]

    anchor_y = int(round(h * (0.76 if is_landscape else 0.83)))
    draw.text(
        ((w - title_w) / 2.0, anchor_y - title_h),
        title_text,
        fill=(*LABEL_PRIMARY, 255),
        font=latin_font,
    )
    draw.text(
        ((w - sub_w) / 2.0, anchor_y + max(10, int(sub_size * 0.72))),
        sub_text,
        fill=(*LABEL_SECONDARY, 255),
        font=cjk_font,
    )

    return canvas.convert("RGB").resize((width, height), Image.Resampling.LANCZOS)


def generate_all() -> None:
    for path, size in WEB_ICON_SPECS:
        path.parent.mkdir(parents=True, exist_ok=True)
        render_squircle_icon(size, round_mask=False).save(path, format="PNG", optimize=True)

    for folder, (legacy_size, fg_size) in ANDROID_LAUNCHER_DENSITIES.items():
        target_dir = ANDROID_RES / folder
        target_dir.mkdir(parents=True, exist_ok=True)
        render_squircle_icon(legacy_size, round_mask=False).save(
            target_dir / "ic_launcher.png", format="PNG", optimize=True
        )
        render_squircle_icon(legacy_size, round_mask=True).save(
            target_dir / "ic_launcher_round.png", format="PNG", optimize=True
        )
        render_adaptive_foreground(fg_size).save(
            target_dir / "ic_launcher_foreground.png", format="PNG", optimize=True
        )

    for rel_path, width, height in ANDROID_SPLASH_SPECS:
        out_path = ANDROID_RES / rel_path
        out_path.parent.mkdir(parents=True, exist_ok=True)
        render_splash(width, height).save(out_path, format="PNG", optimize=True)

    print(
        f"Generated {len(WEB_ICON_SPECS)} web icons, "
        f"{len(ANDROID_LAUNCHER_DENSITIES) * 3} Android launcher PNGs, and "
        f"{len(ANDROID_SPLASH_SPECS)} Android splash PNGs."
    )


def verify_all() -> int:
    errors: list[str] = []

    for path, size in WEB_ICON_SPECS:
        if not path.is_file():
            errors.append(f"Missing web icon: {path.relative_to(REPO_ROOT)}")
            continue
        with Image.open(path) as im:
            if im.size != (size, size) or im.mode != "RGBA":
                errors.append(f"Bad web icon {path.name}: got {im.size} {im.mode}, want {(size, size)} RGBA")

    for folder, (legacy_size, fg_size) in ANDROID_LAUNCHER_DENSITIES.items():
        for name, expected_size in (
            ("ic_launcher.png", legacy_size),
            ("ic_launcher_round.png", legacy_size),
            ("ic_launcher_foreground.png", fg_size),
        ):
            p = ANDROID_RES / folder / name
            if not p.is_file():
                errors.append(f"Missing Android icon: {p.relative_to(REPO_ROOT)}")
                continue
            with Image.open(p) as im:
                if im.size != (expected_size, expected_size) or im.mode != "RGBA":
                    errors.append(
                        f"Bad Android icon {folder}/{name}: got {im.size} {im.mode}, "
                        f"want {(expected_size, expected_size)} RGBA"
                    )
                if name == "ic_launcher_foreground.png":
                    # Corner pixels must stay transparent (adaptive icon safe-zone margin)
                    alpha = im.getchannel("A")
                    if alpha.getpixel((0, 0)) != 0 or alpha.getpixel((expected_size - 1, expected_size - 1)) != 0:
                        errors.append(f"Adaptive foreground {folder}/{name} has opaque corners")

    for rel_path, width, height in ANDROID_SPLASH_SPECS:
        p = ANDROID_RES / rel_path
        if not p.is_file():
            errors.append(f"Missing splash: {rel_path}")
            continue
        with Image.open(p) as im:
            if im.size != (width, height) or im.mode != "RGB":
                errors.append(f"Bad splash {rel_path}: got {im.size} {im.mode}, want {(width, height)} RGB")
            corner = im.getpixel((2, 2))
            if corner != SPLASH_BG_RGB:
                errors.append(f"Splash {rel_path} corner color is {corner}, want {SPLASH_BG_RGB} ({SPLASH_BG_HEX})")

    legacy_tokens = ("#23664D", "#23664d", "#F6F7F4", "#f6f7f4")
    for cfg in SHELL_CONFIG_FILES:
        if not cfg.is_file():
            errors.append(f"Missing shell config: {cfg.relative_to(REPO_ROOT)}")
            continue
        content = cfg.read_text(encoding="utf-8")
        for token in legacy_tokens:
            if token in content:
                errors.append(f"Legacy color {token} still present in {cfg.relative_to(REPO_ROOT)}")

    if errors:
        print("BRAND ASSET VERIFICATION FAILED:", file=sys.stderr)
        for err in errors:
            print(f"  - {err}", file=sys.stderr)
        return 1

    print("OK: All 28 brand PNG assets and 7 shell chrome configs verified.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate or verify CompHub Apple-style brand assets.")
    parser.add_argument("--verify", action="store_true", help="Verify generated assets and shell configs.")
    args = parser.parse_args()
    if args.verify:
        return verify_all()
    generate_all()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
