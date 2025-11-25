


import sys
import json
import cv2
import numpy as np
import difflib
from skimage.metrics import structural_similarity as ssim

# ---------- HISTOGRAM COLOR SIMILARITY ----------
def histogram_similarity(img1, img2):
    img1 = cv2.resize(img1, (256, 256))
    img2 = cv2.resize(img2, (256, 256))

    hsv1 = cv2.cvtColor(img1, cv2.COLOR_BGR2HSV)
    hsv2 = cv2.cvtColor(img2, cv2.COLOR_BGR2HSV)

    hist1 = cv2.calcHist([hsv1], [0, 1], None, [50, 50], [0, 180, 0, 256])
    hist2 = cv2.calcHist([hsv2], [0, 1], None, [50, 50], [0, 180, 0, 256])

    cv2.normalize(hist1, hist1)
    cv2.normalize(hist2, hist2)

    return float(cv2.compareHist(hist1, hist2, cv2.HISTCMP_CORREL))


# ---------- ORB FEATURE MATCHING ----------
def orb_similarity(img1, img2):
    orb = cv2.ORB_create()

    kp1, des1 = orb.detectAndCompute(img1, None)
    kp2, des2 = orb.detectAndCompute(img2, None)

    if des1 is None or des2 is None:
        return 0.0

    bf = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
    matches = bf.match(des1, des2)

    if len(matches) == 0:
        return 0.0

    distances = [m.distance for m in matches]
    avg_dist = sum(distances) / len(distances)

    sim = max(0, 1 - avg_dist / 100)
    return float(sim)


# ---------- SSIM SIMILARITY ----------
def ssim_similarity(img1, img2):
    img1 = cv2.resize(img1, (256, 256))
    img2 = cv2.resize(img2, (256, 256))

    gray1 = cv2.cvtColor(img1, cv2.COLOR_BGR2GRAY)
    gray2 = cv2.cvtColor(img2, cv2.COLOR_BGR2GRAY)

    score, _ = ssim(gray1, gray2, full=True)
    return float(score)


# ---------- TEXT SIMILARITY ----------
def text_similarity(t1, t2):
    return float(difflib.SequenceMatcher(None, t1.lower(), t2.lower()).ratio())


# ---------- MAIN ----------
raw = sys.stdin.read().strip()

if not raw:
    print("[]")
    sys.exit()

try:
    data = json.loads(raw)
except:
    print("[]")
    sys.exit()

lost = data.get("lost", [])
found = data.get("found", [])

results = []

for L in lost:
    for F in found:
        imgL = cv2.imread(L["image"])
        imgF = cv2.imread(F["image"])

        if imgL is None or imgF is None:
            continue

        h_sim = histogram_similarity(imgL, imgF)
        o_sim = orb_similarity(imgL, imgF)
        s_sim = ssim_similarity(imgL, imgF)
        t_sim = text_similarity(L["desc"], F["desc"])

        final_score = (h_sim * 0.30) + (o_sim * 0.35) + (s_sim * 0.25) + (t_sim * 0.10)

        results.append({
            "lost_id": L["id"],
            "found_id": F["id"],
            "score": final_score
        })

# -------- VERY IMPORTANT --------
# Print single-line JSON (required by Node.js)
print(json.dumps(results))
