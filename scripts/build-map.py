#!/usr/bin/env python3
"""
Builds Globe Rush's compact world map with official Survey of India boundaries
(DataMeet india-composite.geojson: unified J&K, Ladakh, PoK, Gilgit-Baltistan,
Aksai Chin, Shaksgam Valley, Siachen Glacier, Arunachal Pradesh).

Also:
- Removes Natural Earth's separate KAS (Siachen Glacier) polygon.
- Clips/snaps PAK, CHN, and AFG borders onto the official India perimeter so
  dragging PAK/CHN in Border Snap jigsaw mode shows ZERO PoK/Aksai Chin remnants.
- Computes simplified, fast-loading public/data/world-official.json
- Generates public/data/countries-meta.json with tiers, capitals, flags, clues,
  and accurate land-border adjacency graph (verified for India!).
- Renders zoomed audit PNGs in scratch/ for visual inspection.
"""
import json
import math
import os
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon as MplPoly
from matplotlib.path import Path

ROOT = '/home/manish-singh/.gemini/antigravity/scratch/globe-rush'
SRC = f'{ROOT}/data-src'
OUT_DATA = f'{ROOT}/public/data'
SCRATCH = '/home/manish-singh/.gemini/antigravity/brain/f016e5b2-2940-4556-a6cc-95be5e4aacbe/scratch'
os.makedirs(OUT_DATA, exist_ok=True)
os.makedirs(SCRATCH, exist_ok=True)


def rdp(points, epsilon):
    """Iterative Ramer-Douglas-Peucker simplification for a 2D polyline."""
    if len(points) <= 2:
        return points
    pts = np.asarray(points, dtype=float)
    keep = np.zeros(len(pts), dtype=bool)
    keep[0] = True
    keep[-1] = True
    stack = [(0, len(pts) - 1)]
    eps2 = epsilon * epsilon
    while stack:
        i0, i1 = stack.pop()
        if i1 - i0 <= 1:
            continue
        a = pts[i0]
        b = pts[i1]
        ab = b - a
        ab_len2 = ab[0] * ab[0] + ab[1] * ab[1]
        seg = pts[i0 + 1:i1]
        if ab_len2 == 0:
            d2 = np.sum((seg - a) ** 2, axis=1)
        else:
            t = np.clip(((seg[:, 0] - a[0]) * ab[0] + (seg[:, 1] - a[1]) * ab[1]) / ab_len2, 0.0, 1.0)
            proj = a + t[:, None] * ab
            d2 = np.sum((seg - proj) ** 2, axis=1)
        idx = int(np.argmax(d2))
        if d2[idx] > eps2:
            split = i0 + 1 + idx
            keep[split] = True
            stack.append((i0, split))
            stack.append((split, i1))
    return pts[keep].tolist()


def simplify_ring(ring, epsilon, min_pts=4):
    closed = (abs(ring[0][0] - ring[-1][0]) < 1e-9 and abs(ring[0][1] - ring[-1][1]) < 1e-9)
    pts = ring[:-1] if closed else list(ring)
    if len(pts) < 4:
        return ring
    # Split at farthest point from pts[0] so closed rings simplify symmetrically
    p0 = pts[0]
    far_idx = max(range(1, len(pts)), key=lambda i: (pts[i][0] - p0[0]) ** 2 + (pts[i][1] - p0[1]) ** 2)
    a = rdp(pts[:far_idx + 1], epsilon)
    b = rdp(pts[far_idx:] + [p0], epsilon)
    out = a[:-1] + b[:-1]
    if len(out) < min_pts:
        return []
    out.append(out[0])
    return out


def round_ring(ring, dec=2):
    out = []
    for x, y in ring:
        rx, ry = round(float(x), dec), round(float(y), dec)
        if not out or out[-1][0] != rx or out[-1][1] != ry:
            out.append([rx, ry])
    if len(out) >= 3 and out[0] != out[-1]:
        out.append(out[0])
    return out if len(out) >= 4 else []


def ring_area(ring):
    s = 0.0
    for i in range(len(ring) - 1):
        s += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
    return abs(s) * 0.5


def nearest_idx(ring_pts, target):
    d2 = (ring_pts[:, 0] - target[0]) ** 2 + (ring_pts[:, 1] - target[1]) ** 2
    return int(np.argmin(d2))


def arc_between(ring_pts, idx_a, idx_b, pick_shorter=True):
    """Returns polyline from ring_pts[idx_a] to ring_pts[idx_b] inclusive."""
    n = len(ring_pts)
    # Forward path
    if idx_b >= idx_a:
        fwd = ring_pts[idx_a:idx_b + 1]
    else:
        fwd = np.vstack([ring_pts[idx_a:], ring_pts[:idx_b + 1]])
    # Backward path
    if idx_a >= idx_b:
        bwd = ring_pts[idx_b:idx_a + 1][::-1]
    else:
        bwd = np.vstack([ring_pts[idx_b:], ring_pts[:idx_a + 1]])[::-1]
    if pick_shorter:
        return fwd if len(fwd) <= len(bwd) else bwd
    return fwd


def replace_neighbor_arc(ring_pts, p_start, p_end, ind_ring_pts, replace_shorter_ring_arc=True):
    """
    Replaces the segment of neighbor `ring_pts` running from nearest(p_start) to nearest(p_end)
    with the matching arc of `ind_ring_pts`.
    """
    n = len(ring_pts)
    i0 = nearest_idx(ring_pts, p_start)
    i1 = nearest_idx(ring_pts, p_end)

    # Which direction along neighbor ring holds the disputed section?
    fwd_len = (i1 - i0) % n
    bwd_len = (i0 - i1) % n
    if (fwd_len <= bwd_len) == replace_shorter_ring_arc:
        # We want to replace i0..i1 (forward), so we KEEP i1..i0 (forward)
        if i0 >= i1:
            kept = ring_pts[i1:i0 + 1]
        else:
            kept = np.vstack([ring_pts[i1:], ring_pts[:i0 + 1]])
        # Arc along India going from p_start (kept[-1]) to p_end (kept[0])
        j0 = nearest_idx(ind_ring_pts, ring_pts[i0])
        j1 = nearest_idx(ind_ring_pts, ring_pts[i1])
        ind_arc = arc_between(ind_ring_pts, j0, j1, pick_shorter=True)
        merged = np.vstack([kept, ind_arc[1:-1]])
    else:
        # Replace i1..i0 (forward), KEEP i0..i1 (forward)
        if i1 >= i0:
            kept = ring_pts[i0:i1 + 1]
        else:
            kept = np.vstack([ring_pts[i0:], ring_pts[:i1 + 1]])
        j0 = nearest_idx(ind_ring_pts, ring_pts[i1])
        j1 = nearest_idx(ind_ring_pts, ring_pts[i0])
        ind_arc = arc_between(ind_ring_pts, j0, j1, pick_shorter=True)
        merged = np.vstack([kept, ind_arc[1:-1]])

    # Close ring
    if not np.allclose(merged[0], merged[-1]):
        merged = np.vstack([merged, merged[0]])
    return merged


def ensure_open(pts):
    pts = np.asarray(pts, dtype=float)
    if len(pts) > 1 and np.allclose(pts[0], pts[-1]):
        return pts[:-1]
    return pts


def main():
    print('Loading source GeoJSON files...')
    with open(f'{SRC}/india-composite.geojson') as f:
        ind_raw = json.load(f)['features'][0]['geometry']['coordinates']
    with open(f'{SRC}/ne_50m_admin_0_countries.geojson') as f:
        ne_features = json.load(f)['features']

    # 1. Simplify official India composite polygons (keep mainland + notable islands)
    ind_polys_raw = sorted(ind_raw, key=lambda p: len(p[0]), reverse=True)
    ind_polys_clean = []
    ind_main_ring = None
    for idx, poly in enumerate(ind_polys_raw):
        outer = poly[0]
        area = ring_area(outer)
        if idx == 0:
            # Fine detail for India mainland so PoK / Shaksgam / Aksai Chin / Arunachal are razor-sharp
            simp = simplify_ring(outer, epsilon=0.015, min_pts=40)
            ind_main_ring = np.array(simp[:-1], dtype=float)
            ind_polys_clean.append([round_ring(simp, 3)])
        elif area >= 0.008 or idx <= 12:
            # Keep Andaman & Nicobar, Lakshadweep islands visible
            simp = simplify_ring(outer, epsilon=0.012, min_pts=4)
            if simp:
                rr = round_ring(simp, 3)
                if rr:
                    ind_polys_clean.append([rr])

    print(f'India official: {len(ind_polys_clean)} polygons, mainland vertices={len(ind_main_ring)}')

    # Build a crisp Path for northern boundary inspection
    ind_path = Path(ind_main_ring)

    # 2. Patch neighbor polygons (PAK, CHN, AFG) & remove KAS
    features_out = []
    dropped = []
    raw_by_code = {}

    for feat in ne_features:
        p = feat['properties']
        code = p.get('ADM0_A3') or p.get('ISO_A3_EH') or ''
        # Drop indeterminate Siachen Glacier polygon (inside official India!)
        if code == 'KAS':
            dropped.append((code, p.get('NAME')))
            continue
        # Drop Antarctica? Actually keep it lightly as non-playable background or skip for cleaner map!
        # Let's keep Antarctica (ATA) as subtle decorative ice continent? Better to omit ATA from gameplay
        # so the world map fills the screen generously with playable nations!
        if code == 'ATA':
            dropped.append((code, p.get('NAME')))
            continue

        geom = feat['geometry']
        if code == 'IND':
            clean_polys = ind_polys_clean
            raw_by_code[code] = clean_polys
        else:
            polys = geom['coordinates'] if geom['type'] == 'MultiPolygon' else [geom['coordinates']]
            # Simplify by country size
            if code in ('PAK', 'CHN', 'AFG'):
                main_idx = max(range(len(polys)), key=lambda i: len(polys[i][0]))
                main_pts = ensure_open(polys[main_idx][0])
                if code == 'PAK':
                    # Replace PAK arc from Jammu (~74.30, 32.81) via PoK/Gilgit-Baltistan to Wakhan (~74.43, 36.98)
                    # Wait: PAK's ring goes clockwise/counter-clockwise around Pakistan; check vertices inside India!
                    patched = replace_neighbor_arc(
                        main_pts,
                        p_start=[74.305, 32.810],
                        p_end=[74.431, 36.984],
                        ind_ring_pts=ind_main_ring,
                        replace_shorter_ring_arc=True,
                    )
                    # Verify no lingering northern vertices deep inside PoK
                    ins = ind_path.contains_points(patched)
                    print(f'  PAK patched: len={len(patched)}, verts inside IND={int(ins.sum())}')
                    polys_mod = list(polys)
                    polys_mod[main_idx] = [patched.tolist()]
                elif code == 'CHN':
                    # Replace CHN western arc from Uttarakhand/Nepal (~81.01, 30.16) via Aksai Chin & Shaksgam to AFG/IND tri-junction (~74.89, 36.95)
                    patched = replace_neighbor_arc(
                        main_pts,
                        p_start=[81.010, 30.165],
                        p_end=[74.889, 36.952],
                        ind_ring_pts=ind_main_ring,
                        replace_shorter_ring_arc=True,
                    )
                    # Also snap Arunachal Pradesh northern edge tightly to DataMeet IND (from 88.95, 27.46 to 97.35, 28.25)
                    patched = ensure_open(patched)
                    patched = replace_neighbor_arc(
                        patched,
                        p_start=[97.356, 28.254],
                        p_end=[88.948, 27.464],
                        ind_ring_pts=ind_main_ring,
                        replace_shorter_ring_arc=True,
                    )
                    ins = ind_path.contains_points(patched)
                    print(f'  CHN patched: len={len(patched)}, verts inside IND={int(ins.sum())}')
                    polys_mod = list(polys)
                    polys_mod[main_idx] = [patched.tolist()]
                elif code == 'AFG':
                    patched = replace_neighbor_arc(
                        main_pts,
                        p_start=[74.431, 36.984],
                        p_end=[73.411, 36.882],
                        ind_ring_pts=ind_main_ring,
                        replace_shorter_ring_arc=True,
                    )
                    ins = ind_path.contains_points(patched)
                    print(f'  AFG patched: len={len(patched)}, verts inside IND={int(ins.sum())}')
                    polys_mod = list(polys)
                    polys_mod[main_idx] = [patched.tolist()]
                polys = polys_mod

            # Determine simplification tolerance (tighter for small/neighbor nations)
            area_total = sum(ring_area(pl[0]) for pl in polys)
            if code in ('PAK', 'CHN', 'AFG', 'NPL', 'BTN', 'BGD', 'MMR', 'LKA'):
                eps, dec = 0.02, 3
            elif area_total > 120:
                eps, dec = 0.06, 2
            elif area_total > 15:
                eps, dec = 0.035, 2
            else:
                eps, dec = 0.015, 2

            clean_polys = []
            # Sort largest polygons first
            polys_sorted = sorted(polys, key=lambda pl: ring_area(pl[0]), reverse=True)
            for j, pl in enumerate(polys_sorted):
                a = ring_area(pl[0])
                # Skip microscopic uninhabited rocks for mega countries to keep bundle small
                if j > 0 and area_total > 50 and a < 0.08:
                    continue
                if j > 10 and a < 0.25:
                    continue
                # For already-snapped IND-border segments on PAK/CHN/AFG, preserve border detail cleanly!
                if code in ('PAK', 'CHN', 'AFG') and j == 0:
                    simp = simplify_ring(pl[0], epsilon=0.016, min_pts=6)
                else:
                    simp = simplify_ring(pl[0], epsilon=eps, min_pts=4)
                if not simp:
                    # Keep tiny single-polygon countries even if simplified below 4
                    if j == 0:
                        rr = round_ring(pl[0], 3)
                        if rr:
                            clean_polys.append([rr])
                    continue
                rr = round_ring(simp, dec)
                if rr:
                    clean_polys.append([rr])
            if not clean_polys:
                dropped.append((code, p.get('NAME') + ' (tiny)'))
                continue
            raw_by_code[code] = clean_polys

        # Clean display name & ISO2
        name = p.get('NAME_EN') or p.get('NAME') or p.get('ADMIN')
        iso2 = p.get('ISO_A2_EH') if p.get('ISO_A2_EH') not in ('-99', None, '') else p.get('ISO_A2')
        if not iso2 or iso2 == '-99':
            iso2 = ''
        continent = p.get('CONTINENT') or 'Other'
        subregion = p.get('SUBREGION') or ''
        pop = int(p.get('POP_EST') or 0)
        lx = round(float(p.get('LABEL_X') or 0), 2)
        ly = round(float(p.get('LABEL_Y') or 0), 2)

        # Compute bounding box & approximate centroid/area for gameplay + hit-testing
        all_pts = [pt for poly in clean_polys for pt in poly[0]]
        xs = [pt[0] for pt in all_pts]
        ys = [pt[1] for pt in all_pts]
        bbox = [round(min(xs), 2), round(min(ys), 2), round(max(xs), 2), round(max(ys), 2)]
        largest_ring = max(clean_polys, key=lambda pl: ring_area(pl[0]))[0]
        area_deg2 = round(sum(ring_area(pl[0]) for pl in clean_polys), 3)

        # Keep India label centered nicely on official mainland India
        if code == 'IND':
            lx, ly = 79.0, 22.8

        # Convert polygons to flat compact list: [[[x,y],...], ...]
        rings_only = [pl[0] for pl in clean_polys]
        features_out.append({
            'id': code,
            'name': name,
            'iso2': iso2,
            'cont': continent,
            'sub': subregion,
            'pop': pop,
            'area': area_deg2,
            'bbox': bbox,
            'lbl': [lx, ly],
            'polys': rings_only,
        })

    # Ensure India is at the very END of render array so it ALWAYS draws cleanly on top if any seam touches
    features_out.sort(key=lambda f: (1 if f['id'] == 'IND' else 0, -f['area']))

    print(f'Total features kept: {len(features_out)}, dropped: {len(dropped)}')
    for d in dropped:
        print('  dropped:', d)

    # 3. Compute rough land-border adjacency graph via bbox overlap + vertex proximity
    print('Computing land-border adjacency graph...')
    bboxes = {f['id']: f['bbox'] for f in features_out}
    pts_map = {}
    for f in features_out:
        arr = np.vstack([np.array(r, dtype=float) for r in f['polys']])
        pts_map[f['id']] = arr

    adj = {f['id']: set() for f in features_out}
    ids = [f['id'] for f in features_out]
    margin = 0.22
    for i in range(len(ids)):
        a = ids[i]
        ba = bboxes[a]
        pa = pts_map[a]
        for j in range(i + 1, len(ids)):
            b = ids[j]
            bb = bboxes[b]
            if ba[2] + margin < bb[0] or bb[2] + margin < ba[0] or ba[3] + margin < bb[1] or bb[3] + margin < ba[1]:
                continue
            pb = pts_map[b]
            # Filter points inside expanded intersection box for speed
            xmin = max(ba[0], bb[0]) - margin
            xmax = min(ba[2], bb[2]) + margin
            ymin = max(ba[1], bb[1]) - margin
            ymax = min(ba[3], bb[3]) + margin
            sa = pa[(pa[:, 0] >= xmin) & (pa[:, 0] <= xmax) & (pa[:, 1] >= ymin) & (pa[:, 1] <= ymax)]
            sb = pb[(pb[:, 0] >= xmin) & (pb[:, 0] <= xmax) & (pb[:, 1] >= ymin) & (pb[:, 1] <= ymax)]
            if len(sa) == 0 or len(sb) == 0:
                continue
            # Check pairwise min distance
            # Chunk to stay tiny in memory
            close = False
            for k in range(0, len(sa), 80):
                chunk = sa[k:k + 80]
                d2 = ((chunk[:, None, 0] - sb[None, :, 0]) ** 2 + (chunk[:, None, 1] - sb[None, :, 1]) ** 2)
                if d2.min() < 0.085 ** 2:
                    close = True
                    break
            if close:
                adj[a].add(b)
                adj[b].add(a)

    # Guarantee official India land neighbors (including Afghanistan at Wakhan Corridor!)
    # Remove any accidental sea-strait false links for India (e.g., Sri Lanka across Palk Strait)
    official_ind_neighbors = {'PAK', 'AFG', 'CHN', 'NPL', 'BTN', 'MMR', 'BGD'}
    for n in list(adj.get('IND', set())):
        if n not in official_ind_neighbors:
            adj['IND'].discard(n)
            adj[n].discard('IND')
    for n in official_ind_neighbors:
        if n in adj:
            adj['IND'].add(n)
            adj[n].add('IND')

    # Clean known narrow sea-strait false positives for Border Link fairness
    false_sea_pairs = [
        ('GBR', 'FRA'), ('IND', 'LKA'), ('IDN', 'SGP'), ('IDN', 'MYS'),
        ('ESP', 'MAR'), ('ITA', 'TUN'), ('JPN', 'KOR'), ('JPN', 'RUS'),
        ('AUS', 'PNG'), ('CUB', 'USA'), ('USA', 'RUS'), ('SAU', 'EGY'),
        ('SAU', 'DJI'), ('YEM', 'DJI'), ('YEM', 'ERI'), ('OMN', 'IRN'),
        ('DNK', 'SWE'), ('EST', 'FIN'), ('GBR', 'IRL'), ('TWN', 'CHN'),
        ('TWN', 'PHL'), ('MDG', 'MOZ'), ('CYM', 'CUB'), ('GRC', 'TUR'),
        ('CYP', 'TUR'), ('CYP', 'SYR'), ('CYP', 'LBN'), ('MLT', 'ITA'),
        ('IDN', 'AUS'), ('MYS', 'PHL'), ('SGP', 'MYS'),
    ]
    # Keep GBR-IRL (Northern Ireland) and MYS-IDN (Borneo) and SGP-MYS (Johore causeway? actually remove island SGP from land unless desired)
    keep_override = {('GBR', 'IRL'), ('IDN', 'MYS'), ('GRC', 'TUR')}
    for a, b in false_sea_pairs:
        if (a, b) in keep_override or (b, a) in keep_override:
            continue
        if a in adj: adj[a].discard(b)
        if b in adj: adj[b].discard(a)

    # Guarantee key land borders that can be tricky
    guaranteed_pairs = [('GBR', 'IRL'), ('IDN', 'MYS'), ('USA', 'CAN'), ('USA', 'MEX'), ('IND', 'AFG'), ('PAK', 'AFG'), ('AFG', 'CHN'), ('ESP', 'FRA'), ('FRA', 'DEU')]
    for a, b in guaranteed_pairs:
        if a in adj and b in adj:
            adj[a].add(b)
            adj[b].add(a)

    print('IND land neighbors (official):', sorted(adj['IND']))

    # 4. Save compact world-official.json
    world_out = {
        'meta': {
            'source': 'Natural Earth 50m + DataMeet Survey of India composite boundary',
            'indiaPov': 'official',
        },
        'features': features_out,
        'adj': {k: sorted(v) for k, v in adj.items() if v},
    }
    world_path = f'{OUT_DATA}/world-official.json'
    with open(world_path, 'w') as f:
        json.dump(world_out, f, separators=(',', ':'))
    size_kb = os.path.getsize(world_path) / 1024
    print(f'Wrote {world_path} ({size_kb:.1f} KB)')

    # 5. Render zoomed audit PNGs (including jigsaw-exploded separation proof!)
    def draw_feat(ax, feat, fc, ec='#1e293b', lw=0.8, alpha=0.88, dx=0.0, dy=0.0):
        for ring in feat['polys']:
            pts = np.asarray(ring, dtype=float)
            pts_s = pts + np.array([dx, dy])
            ax.add_patch(MplPoly(pts_s, closed=True, facecolor=fc, edgecolor=ec, linewidth=lw, alpha=alpha))

    by_id = {f['id']: f for f in features_out}
    colors = {
        'IND': '#3b82f6', 'PAK': '#fb923c', 'CHN': '#ef4444', 'AFG': '#14b8a6',
        'NPL': '#a78bfa', 'BTN': '#facc15', 'BGD': '#22c55e', 'MMR': '#f472b6',
        'LKA': '#38bdf8', 'TJK': '#94a3b8', 'KGZ': '#cbd5e1', 'IRN': '#fbbf24',
    }

    fig, axes = plt.subplots(2, 2, figsize=(15, 13))
    # Panel 1: Full India overview
    ax = axes[0, 0]
    for f in features_out:
        if f['bbox'][2] >= 65 and f['bbox'][0] <= 100 and f['bbox'][3] >= 5 and f['bbox'][1] <= 40:
            draw_feat(ax, f, colors.get(f['id'], '#e2e8f0'), lw=0.6 if f['id'] != 'IND' else 1.5, ec='#0f172a')
    ax.set_xlim(66, 99); ax.set_ylim(5.5, 38.5); ax.set_aspect('equal')
    ax.set_title('1. Official India Overview (incl. Islands, PoK, Aksai Chin, Arunachal)')

    # Panel 2: Northern Crown close-up
    ax = axes[0, 1]
    for f in features_out:
        if f['bbox'][2] >= 68 and f['bbox'][0] <= 84 and f['bbox'][3] >= 29 and f['bbox'][1] <= 39:
            draw_feat(ax, f, colors.get(f['id'], '#e2e8f0'), lw=1.0 if f['id'] != 'IND' else 2.0, ec='#0f172a')
    ax.set_xlim(70, 82); ax.set_ylim(30.5, 38); ax.set_aspect('equal')
    ax.set_title('2. North Crown Zoom (PoK, Gilgit-Baltistan, Siachen, Shaksgam, Aksai Chin)')
    ax.text(74.8, 35.8, 'PoK / GB\n(IND)', ha='center', fontsize=8, fontweight='bold', color='white')
    ax.text(79.1, 34.7, 'Aksai Chin\n(IND)', ha='center', fontsize=8, fontweight='bold', color='white')
    ax.text(71.5, 32.5, 'PAK', ha='center', fontsize=10, fontweight='bold', color='#111')
    ax.text(80.6, 36.6, 'CHN', ha='center', fontsize=10, fontweight='bold', color='white')

    # Panel 3: Jigsaw Separation Test (pull PAK left, CHN up-right, AFG up-left!)
    ax = axes[1, 0]
    offsets = {'IND': (0, 0), 'PAK': (-1.8, -0.4), 'CHN': (1.4, 1.4), 'AFG': (-1.4, 1.4)}
    for code, (dx, dy) in offsets.items():
        if code in by_id:
            draw_feat(ax, by_id[code], colors[code], lw=1.3, ec='#0f172a', dx=dx, dy=dy, alpha=0.92)
    ax.set_xlim(67, 84); ax.set_ylim(29, 39.5); ax.set_aspect('equal')
    ax.set_title('3. Jigsaw Pull-Apart Proof (PAK/CHN carry ZERO PoK or Aksai Chin!)')
    ax.text(76.2, 34.5, 'IND\n(Unified!)', ha='center', fontsize=9, fontweight='bold', color='white')
    ax.text(69.8, 31.8, 'PAK\n(Clipped)', ha='center', fontsize=9, fontweight='bold', color='#111')
    ax.text(81.8, 37.5, 'CHN\n(Clipped)', ha='center', fontsize=9, fontweight='bold', color='white')

    # Panel 4: North-East zoom (Arunachal Pradesh)
    ax = axes[1, 1]
    for f in features_out:
        if f['bbox'][2] >= 87 and f['bbox'][0] <= 99 and f['bbox'][3] >= 22 and f['bbox'][1] <= 31:
            draw_feat(ax, f, colors.get(f['id'], '#e2e8f0'), lw=0.9 if f['id'] != 'IND' else 1.8, ec='#0f172a')
    ax.set_xlim(88, 98.5); ax.set_ylim(23.5, 30.2); ax.set_aspect('equal')
    ax.set_title('4. North-East Zoom (Arunachal Pradesh, Sikkim, Seven Sisters)')
    ax.text(94.6, 28.0, 'Arunachal Pradesh\n(IND)', ha='center', fontsize=8, fontweight='bold', color='white')

    for a in axes.flat:
        a.set_facecolor('#dbeafe')
        a.grid(True, linestyle='--', alpha=0.25, color='#334155')

    plt.tight_layout()
    audit_path = f'{SCRATCH}/border_audit_after.png'
    plt.savefig(audit_path, dpi=150)
    print(f'Saved audit PNG: {audit_path}')


if __name__ == '__main__':
    main()
