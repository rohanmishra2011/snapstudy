from __future__ import annotations

from dataclasses import dataclass

import cv2
import numpy as np
from PIL import Image, ImageOps

MAX_SIDE = 2000


@dataclass
class PreprocessInfo:
    angle: float
    cropped: bool
    size: tuple


def _ink_mask(gray: np.ndarray) -> np.ndarray:
    blur = cv2.GaussianBlur(gray, (5, 5), 0)
    return cv2.adaptiveThreshold(blur, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY_INV, 31, 15)


def estimate_skew(gray: np.ndarray, max_angle: float = 15.0, step: float = 0.5) -> float:
    small = cv2.resize(gray, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
    mask = _ink_mask(small)
    h, w = mask.shape
    centre = (w / 2, h / 2)
    if mask.mean() < 255 * 0.003:
        return 0.0
    best_angle, best_score = 0.0, -1.0
    for angle in np.arange(-max_angle, max_angle + step / 2, step):
        m = cv2.getRotationMatrix2D(centre, angle, 1.0)
        rotated = cv2.warpAffine(mask, m, (w, h), flags=cv2.INTER_NEAREST, borderValue=0)
        score = float(np.var(rotated.sum(axis=1)))
        if score > best_score:
            best_angle, best_score = float(angle), score
    m0 = cv2.warpAffine(mask, cv2.getRotationMatrix2D(centre, 0.0, 1.0), (w, h), flags=cv2.INTER_NEAREST, borderValue=0)
    if best_score < 1.05 * float(np.var(m0.sum(axis=1))):
        return 0.0
    return best_angle


def _rotate(img: np.ndarray, angle: float) -> np.ndarray:
    h, w = img.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    cos, sin = abs(m[0, 0]), abs(m[0, 1])
    nw, nh = int(h * sin + w * cos), int(h * cos + w * sin)
    m[0, 2] += nw / 2 - w / 2
    m[1, 2] += nh / 2 - h / 2
    return cv2.warpAffine(img, m, (nw, nh), flags=cv2.INTER_CUBIC, borderValue=(255, 255, 255))


def preprocess(image: Image.Image) -> tuple[Image.Image, PreprocessInfo]:
    image = ImageOps.exif_transpose(image).convert("RGB")
    image.thumbnail((MAX_SIDE, MAX_SIDE))
    rgb = np.array(image)
    gray = cv2.cvtColor(rgb, cv2.COLOR_RGB2GRAY)

    angle = estimate_skew(gray)
    if abs(angle) >= 1.0:
        rgb = _rotate(rgb, angle)
    else:
        angle = 0.0

    out = Image.fromarray(rgb)
    return out, PreprocessInfo(angle=angle, cropped=False, size=out.size)
