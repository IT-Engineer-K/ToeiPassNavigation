#!/usr/bin/env python3
"""Generate scripts/nationwide-i18n-seed.json from N02-25 + N03-2025 + Wikidata/ODPT/Janome."""

import concurrent.futures
import io
import json
import math
import os
import re
import urllib.request
import zipfile
from janome.tokenizer import Tokenizer
from shapely.geometry import Point, shape
from shapely.strtree import STRtree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__))
CACHE_DIR = os.path.join(ROOT, ".cache")

GROUP_MERGE = {"003379": "003390", "004301": "004297", "003785": "003766"}

# Known tricky/irregular station readings not always tagged in Wikidata P1814
KANA_OVERRIDES = {
    "二月田": "にがつでん",
    "古島": "ふるじま",
    "放出": "はなてん",
    "十三": "じゅうそう",
    "喜連瓜破": "きれうりわり",
    "百舌鳥": "もず",
    "御陵": "みささぎ",
    "長万部": "おしゃまんべ",
    "倶知安": "くっちゃん",
    "弟子屈": "てしかが",
    "太秦": "うずまさ",
    "帷子ノ辻": "かたびらのつじ",
    "安芸長束": "あきながつか",
    "蓮町（馬場記念公園前）": "はすまちばばきねんこうえんまえ",
    "鷲塚針原": "わしづかはりばら",
    "新田塚": "にったづか",
    "粟島（大阪屋ショップ前）": "あわしまおおさかやしょっぷまえ",
    "犬島新町": "いぬじましんまち",
    "城川原": "じょうがわら",
    "東岩瀬": "ひがしいわせ",
    "岩瀬浜": "いわせはま",
    "インテック本社前": "いんてっくほんしゃまえ",
    "弘明寺": "ぐみょうじ",
    "西別院": "にしべついん",
    "中角": "なかつの",
    "小鳥谷": "こずや",
    "及位": "のぞき",
    "左沢": "あてらざわ",
    "増毛": "ましけ",
    "妹背牛": "もせうし",
    "愛別": "あいべつ",
    "占冠": "しむかっぷ",
    "音威子府": "おといねっぷ",
    "特牛": "こっとい",
    "飯給": "いたぶ",
    "上総鶴舞": "かずさつるまい",
    "大歩危": "おおぼけ",
    "小歩危": "こぼけ",
    "半家": "はげ",
    "祖谷口": "いやぐち",
    "笑内": "おかしない",
    "荒川一中前": "あらかわいっちゅうまえ",
    "湖遊館新駅": "こゆうかんしんえき",
    "咥内": "こうない",
    "味鋺": "あじま",
    "歓遊舎ひこさん": "かんゆうしゃひこさん",
}

GROUP_KANA_OVERRIDES = {
    "009449": "こうだ",  # 神田（長崎・松浦鉄道）
}

KANJI_RE = re.compile(r"[\u4e00-\u9fff\u3400-\u4dbf\u3005々ヶ]")


def norm_name(s):
    s = re.sub(r"（.*?）", "", str(s or ""))
    return s.replace("\uFA10", "塚").replace("ケ", "ヶ").strip()


def kata_to_hira(s):
    out = []
    for ch in s:
        code = ord(ch)
        if 0x30A1 <= code <= 0x30F6:
            out.append(chr(code - 0x60))
        else:
            out.append(ch)
    return "".join(out)


def haversine_km(lng1, lat1, lng2, lat2):
    r = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    )
    return r * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def clean_wd_label(val, lang, ja_base):
    if not val:
        return ""
    s = val.strip()
    if lang == "en":
        s = re.sub(r"\s*\([^)]*\)\s*$", "", s).strip()
        s = re.sub(r"\s+Station$", "", s, flags=re.IGNORECASE).strip()
        s = re.sub(r"\s+Tram\s+Stop$", "", s, flags=re.IGNORECASE).strip()
        # Reject if non-Latin/non-ASCII-punctuation Japanese leaked into en
        if re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", s):
            return ""
        return s
    if lang in ("zh-Hans", "zh-Hant"):
        s = re.sub(r"\s*[（(][^）)]*[）)]\s*$", "", s).strip()
        if s.endswith("站站") or s.endswith("車站"):
            s = re.sub(r"站$", "", s).strip()
        elif not ja_base.endswith("駅"):
            s = re.sub(r"(车站|車站|站)$", "", s).strip()
        if re.search(r"[\u3040-\u309f]", s):  # hiragana shouldn't dominate zh
            return ""
        return s
    if lang == "ko":
        s = re.sub(r"\s*[（(][^）)]*[）)]\s*$", "", s).strip()
        if not ja_base.endswith("駅"):
            s = re.sub(r"(역|정류장)$", "", s).strip()
        if re.search(r"[\u3040-\u30ff\u4e00-\u9fff]", s):
            return ""
        return s
    if lang == "kana":
        s = re.sub(r"（.*?）", "", s).strip()
        if not ja_base.endswith("駅"):
            s = re.sub(r"(えき|エキ)$", "", s).strip()
        s = kata_to_hira(s)
        if KANJI_RE.search(s):
            return ""
        return s
    return s


def janome_reading(tokenizer, text):
    clean = re.sub(r"[（(].*?[）)]", "", text).strip()
    parts = []
    for tok in tokenizer.tokenize(clean):
        rd = tok.reading
        if rd and rd != "*":
            parts.append(kata_to_hira(rd))
        else:
            parts.append(kata_to_hira(tok.surface))
    res = "".join(parts).strip()
    # Replace remaining common railway kanji if Janome missed them
    fallback_kanji = {
        "ヶ": "が", "ノ": "の", "ッ": "っ", "町": "まち", "村": "むら", "駅": "えき",
        "前": "まえ", "新": "しん", "大": "おお", "小": "こ", "上": "かみ", "下": "しも",
        "中": "なか", "東": "ひがし", "西": "にし", "南": "みなみ", "北": "きた",
        "本": "ほん", "口": "ぐち", "山": "やま", "川": "かわ", "田": "た", "島": "しま",
        "橋": "はし", "谷": "や", "原": "はら", "野": "の", "岡": "おか", "森": "もり",
        "池": "いけ", "沢": "さわ", "津": "つ", "浜": "はま", "浦": "うら", "港": "みなと",
        "寺": "てら", "社": "しゃ", "宮": "みや", "城": "しろ", "館": "たて", "台": "だい",
        "塚": "づか", "崎": "ざき", "坂": "さか", "松": "まつ", "杉": "すぎ", "桜": "さくら",
        "梅": "うめ", "竹": "たけ", "柳": "やなぎ", "ヶ丘": "がおか", "ヶ原": "がはら",
        "ヶ谷": "がや", "ヶ浦": "がうら", "ヶ浜": "がはま", "ヶ関": "がせき", "ヶ島": "がしま",
        "ヶ崎": "がさき", "ヶ沢": "がさわ", "ヶ峰": "がみね", "ヶ岳": "がだけ", "々": "",
        "線": "せん", "号": "ごう", "第": "だい", "一": "いち", "二": "に", "三": "さん",
        "四": "よん", "五": "ご", "六": "ろく", "七": "なな", "八": "はち", "九": "きゅう",
        "十": "じゅう", "百": "ひゃく", "千": "せん", "万": "まん",
    }
    for k, v in fallback_kanji.items():
        res = res.replace(k, v)
    return res


def load_n03_prefecture_index(n03_dir):
    """Load MLIT N03-2025 (CC BY 4.0) prefecture polygons and build an STRtree index."""
    os.makedirs(n03_dir, exist_ok=True)

    def ensure_pref_geojson(code):
        c = f"{code:02d}"
        target = os.path.join(n03_dir, f"N03-20250101_{c}.geojson")
        if os.path.exists(target) and os.path.getsize(target) > 0:
            return target
        url = f"https://nlftp.mlit.go.jp/ksj/gml/data/N03/N03-2025/N03-20250101_{c}_GML.zip"
        with urllib.request.urlopen(url, timeout=60) as resp:
            data = resp.read()
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            with open(target, "wb") as out_f:
                out_f.write(zf.read(f"N03-20250101_{c}.geojson"))
        return target

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        geojson_paths = list(ex.map(ensure_pref_geojson, range(1, 48)))

    geoms = []
    prefs = []
    for path in geojson_paths:
        with open(path, encoding="utf-8") as f:
            gj = json.load(f)
        for feat in gj.get("features", []):
            pref = feat.get("properties", {}).get("N03_001")
            geom = feat.get("geometry")
            if pref and geom:
                geoms.append(shape(geom))
                prefs.append(pref)
    return STRtree(geoms), prefs


def lookup_prefecture(n03_tree, n03_prefs, lng, lat):
    pt = Point(lng, lat)
    hits = n03_tree.query(pt, predicate="intersects")
    if len(hits) > 0:
        return n03_prefs[int(hits[0])]
    nearest_idx = n03_tree.nearest(pt)
    return n03_prefs[int(nearest_idx)]


def main():
    n02_st_path = os.path.join(CACHE_DIR, "n02", "N02-25_GML", "UTF-8", "N02-25_Station.geojson")
    n03_dir = os.path.join(CACHE_DIR, "n03")
    wd_path = os.path.join(CACHE_DIR, "wikidata-stations.json")
    kanto_seed_path = os.path.join(SCRIPTS_DIR, "kanto-i18n-seed.json")
    odpt_path = os.path.join(CACHE_DIR, "odpt-6ops.json")
    pins_path = os.path.join(SCRIPTS_DIR, "kanto-station-pins.json")

    st_geo = json.load(open(n02_st_path, encoding="utf-8"))
    n03_tree, n03_prefs = load_n03_prefecture_index(n03_dir)
    wd = json.load(open(wd_path, encoding="utf-8"))
    kanto_seed = json.load(open(kanto_seed_path, encoding="utf-8"))
    odpt = json.load(open(odpt_path, encoding="utf-8")) if os.path.exists(odpt_path) else {}
    pins = json.load(open(pins_path, encoding="utf-8")).get("groupPins", {})

    # Index ODPT
    odpt_by_name = {}
    for op in odpt.values():
        for r in op.get("railways", []):
            for s in r.get("odpt:stationOrder", []):
                t = s.get("odpt:stationTitle", {})
                ja = norm_name(t.get("ja", ""))
                if not ja:
                    continue
                cur = odpt_by_name.setdefault(ja, {})
                for k, target in [("ja-Hrkt", "kana"), ("en", "en"), ("zh-Hans", "zhHans"), ("zh-Hant", "zhHant"), ("ko", "ko")]:
                    if t.get(k) and not cur.get(target):
                        cur[target] = t[k]

    # Group N02
    groups = {}
    for f in st_geo["features"]:
        p = f["properties"]
        g = GROUP_MERGE.get(p["N02_005g"], p["N02_005g"])
        pt = f["geometry"]["coordinates"][0]
        if g not in groups:
            groups[g] = {"g": g, "rawName": p["N02_005"], "norm": norm_name(p["N02_005"]), "lat": 0.0, "lng": 0.0, "n": 0}
        groups[g]["lat"] += pt[1]
        groups[g]["lng"] += pt[0]
        groups[g]["n"] += 1
    for v in groups.values():
        v["lat"] /= v["n"]
        v["lng"] /= v["n"]

    # Index Wikidata
    wd_by_name = {}
    for row in wd:
        ja = row.get("ja", "")
        if not ja:
            continue
        base_ja = re.sub(r"駅$", "", ja) if not ja.endswith("駅前") else ja
        base_ja = re.sub(r"\s*[（(][^）)]*[）)]\s*$", "", base_ja)
        nn = norm_name(base_ja)
        if not nn:
            continue
        m = re.match(r"Point\(([-0-9.]+) ([-0-9.]+)\)", row.get("coord", ""))
        lng, lat = (float(m.group(1)), float(m.group(2))) if m else (None, None)
        wd_by_name.setdefault(nn, []).append({**row, "lng": lng, "lat": lat})

    tokenizer = Tokenizer()
    seed_out = {}
    kanji_leftovers = []
    source_stats = {"pinned": 0, "override": 0, "odpt": 0, "kantoSeed": 0, "wikidata": 0, "janome": 0}

    for g, info in groups.items():
        lat, lng = info["lat"], info["lng"]
        raw = info["rawName"]
        nn = info["norm"]

        # 1. Prefecture lookup via MLIT N03-2025 administrative boundaries (CC BY 4.0)
        pref = lookup_prefecture(n03_tree, n03_prefs, lng, lat)

        # 2. Wikidata match by nearest coordinate (< 5km)
        wd_hit = None
        best_wd_d = 999.0
        for c in wd_by_name.get(nn, []):
            if c["lng"] is not None:
                d = haversine_km(lng, lat, c["lng"], c["lat"])
                if d < 5.0 and d < best_wd_d:
                    best_wd_d, wd_hit = d, c
        if not wd_hit and len(wd_by_name.get(nn, [])) == 1:
            wd_hit = wd_by_name[nn][0]

        pin = pins.get(g)
        odpt_hit = odpt_by_name.get(nn, {})
        kseed_hit = kanto_seed.get(nn, {})

        # Resolve kana
        kana = ""
        if g in GROUP_KANA_OVERRIDES:
            kana = GROUP_KANA_OVERRIDES[g]
            source_stats["override"] += 1
        elif pin and pin.get("kana"):
            kana = pin["kana"].split(" ")[0]
            source_stats["pinned"] += 1
        elif raw in KANA_OVERRIDES or nn in KANA_OVERRIDES:
            kana = KANA_OVERRIDES.get(raw) or KANA_OVERRIDES[nn]
            source_stats["override"] += 1
        elif odpt_hit.get("kana"):
            kana = kata_to_hira(odpt_hit["kana"])
            source_stats["odpt"] += 1
        elif kseed_hit.get("kana"):
            kana = kata_to_hira(kseed_hit["kana"])
            source_stats["kantoSeed"] += 1
        elif wd_hit and wd_hit.get("kana"):
            kana = clean_wd_label(wd_hit["kana"], "kana", raw)
            if kana:
                source_stats["wikidata"] += 1

        if not kana:
            kana = janome_reading(tokenizer, raw)
            source_stats["janome"] += 1

        if KANJI_RE.search(kana):
            kanji_leftovers.append((g, raw, kana))

        en = ""
        zh_hans = ""
        zh_hant = ""
        ko = ""
        if wd_hit:
            en = clean_wd_label(wd_hit.get("en", ""), "en", raw)
            zh_hans = clean_wd_label(wd_hit.get("zhHans", "") or wd_hit.get("zh", ""), "zh-Hans", raw)
            zh_hant = clean_wd_label(wd_hit.get("zhHant", ""), "zh-Hant", raw)
            ko = clean_wd_label(wd_hit.get("ko", ""), "ko", raw)

        if not en and kseed_hit.get("en"):
            en = kseed_hit["en"]
        if not zh_hans and kseed_hit.get("zh-Hans"):
            zh_hans = kseed_hit["zh-Hans"]
        if not zh_hant and kseed_hit.get("zh-Hant"):
            zh_hant = kseed_hit["zh-Hant"]
        if not ko and kseed_hit.get("ko"):
            ko = kseed_hit["ko"]

        entry = {"pref": pref, "kana": kana}
        if en:
            entry["en"] = en
        if zh_hans:
            entry["zhHans"] = zh_hans
        if zh_hant:
            entry["zhHant"] = zh_hant
        if ko:
            entry["ko"] = ko
        seed_out[g] = entry

    out_path = os.path.join(SCRIPTS_DIR, "nationwide-i18n-seed.json")
    n02_rs_path = os.path.join(CACHE_DIR, "n02", "N02-25_GML", "UTF-8", "N02-25_RailroadSection.geojson")
    rs_geo = json.load(open(n02_rs_path, encoding="utf-8"))
    op_names = set()
    line_names = set()
    for f in rs_geo["features"]:
        p = f["properties"]
        op, ln = p["N02_004"], p["N02_003"]
        if op == "三国芦原線" and ln == "えちぜん鉄道":
            op, ln = ln, op
        op_names.add(op)
        line_names.add(f"{op}::{ln}")

    op_seed = {op: janome_reading(tokenizer, op) for op in sorted(op_names)}
    line_seed = {lk: janome_reading(tokenizer, lk.split("::", 1)[1]) for lk in sorted(line_names)}

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(
            {"stations": seed_out, "operators": op_seed, "lines": line_seed},
            f,
            ensure_ascii=False,
            separators=(",", ":"),
        )

    print(f"Generated {len(seed_out)} stations, {len(op_seed)} ops, {len(line_seed)} lines -> {out_path}")
    print("Kana sources:", source_stats)
    print(f"Remaining kanji in kana: {len(kanji_leftovers)}", kanji_leftovers[:25])


if __name__ == "__main__":
    main()
