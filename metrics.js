/**
 * Shared architectural & culinary metrics engine for GF.05 Kitchen Planner.
 * Used by BOTH:
 *  - metrics.html (full side-by-side line-item comparison sheet)
 *  - planner2d.js (live Facts Box embedded in the 2D architectural plan)
 *
 * Exclusions (per user brief):
 *  - Under-sink cabinets (sink, xxl_sink, prep_sink) excluded from cabinet volume
 *  - Open glass shelving (glass_shelving) excluded from cabinet volume
 *  - Appliances, integrated bins, and freestanding dining furniture excluded from cabinet volume
 *  - Baseline: compartment above double oven is counted as a 25L built-in microwave (not cabinet)
 */

import { resolveKineticItem } from "./kinetic.js?v=17";

const SINK_CUTOUTS_M2 = {
  sink: 0.52 * 0.42,       // ~0.218 m² standard single bowl
  xxl_sink: 0.85 * 0.45,   // ~0.383 m² 900mm XXL single bowl
  prep_sink: 0.36 * 0.36,  // ~0.130 m² compact prep bowl
};

const FULL_DEPTH_THRESHOLD_M = 0.48; // >= 480mm carcass depth = full-depth; < 480mm = reduced-depth

function getFootprintBounds(item) {
  const rot = ((item.rot || 0) % 360 + 360) % 360;
  const swapped = rot === 90 || rot === 270;
  const sx = swapped ? item.d : item.w;
  const sy = swapped ? item.w : item.d;
  return {
    x0: item.cx - sx / 2,
    x1: item.cx + sx / 2,
    y0: item.cy - sy / 2,
    y1: item.cy + sy / 2,
  };
}

function overlapArea(a, b) {
  const ox = Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
  const oy = Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
  return ox * oy;
}

export function computeVariantMetrics(variant) {
  const items = variant?.items || [];

  const worktopLines = [];
  const extensionLines = [];
  const hobLines = [];
  const ovenLines = [];
  const fullCabLines = [];
  const reducedCabLines = [];

  // Collect static island base boxes (needed to compute non-overlapping area for pivoting wings at t=1)
  const islandBaseBoxes = items
    .filter((it) => it.category === "island" && !it.kinetic && !it.isExtra)
    .map((it) => getFootprintBounds(it));

  // Pre-collect hobs AND countertop-seated dressers (z ≈ 0.90) so we deduct their footprint from base worktop area
  const hobItems = items.filter((it) =>
    ["hob", "induction_full", "wok_burner"].includes(it.subType)
  );
  const hobBounds = hobItems.map((it) => ({ item: it, box: getFootprintBounds(it) }));
  const counterDressers = items.filter((it) =>
    it.category === "wall_cabinet" && (it.z || 0) >= 0.85 && (it.z || 0) <= 0.96 && (Number(it.h) || 0) > 0.3
  );
  const dresserBounds = counterDressers.map((it) => ({ item: it, box: getFootprintBounds(it) }));

  for (const it of items) {
    if (it.isExtra) continue;
    const cat = it.category || "";
    const sub = it.subType || "";
    const w = Number(it.w) || 0;
    const d = Number(it.d) || 0;
    const h = Number(it.h) || 0;
    const label = it.label || it.id;

    // 1. HOB SURFACE AREA (m²)
    if (["hob", "induction_full", "wok_burner"].includes(sub)) {
      const area = w * d;
      hobLines.push({
        id: it.id,
        label,
        detail: `${Math.round(w * 1000)} × ${Math.round(d * 1000)} mm`,
        value: area,
      });
      continue;
    }

    // 2. WORKTOP SURFACE AREA (m²) — Closed state (t = 0) + Kinetic Extension gain at 100% (t = 1)
    if (it.kinetic && (sub === "kinetic_leaf" || sub === "waterfall_bridge")) {
      const k = it.kinetic;
      let extraArea = 0;
      let detail = "";
      if (k.type === "slide_east") {
        const dx = Math.min(w, Number(k.maxDx) || 1.15);
        extraArea = dx * d;
        detail = `+${Math.round(dx * 1000)} × ${Math.round(d * 1000)} mm slide extension`;
      } else if (k.type === "opla_popup") {
        extraArea = w * d;
        detail = `+${Math.round(w * 1000)} × ${Math.round(d * 1000)} mm flush pop-up`;
      } else if (k.type === "telescopic_table") {
        const mw = Number(k.maxW) || w;
        extraArea = mw * d;
        detail = `+${Math.round(mw * 1000)} × ${Math.round(d * 1000)} mm telescopic pull-out`;
      } else if (k.type === "butterfly_expand") {
        if (k.role === "center_leaf") {
          extraArea = w * d;
          detail = `+${Math.round(w * 1000)} × ${Math.round(d * 1000)} mm butterfly center leaf`;
        }
      } else if (k.type === "pivot_ne") {
        const resolved = resolveKineticItem(it, 1);
        const wingBox = getFootprintBounds(resolved);
        let ov = 0;
        for (const ib of islandBaseBoxes) ov += overlapArea(wingBox, ib);
        extraArea = Math.max(0, w * d - ov);
        detail = `+${extraArea.toFixed(2)} m² pivoted overhang (net)`;
      }
      if (extraArea > 0.01) {
        extensionLines.push({
          id: `${it.id}_ext`,
          label: `${label} (at 100% open)`,
          detail,
          value: extraArea,
        });
      }
      continue;
    }

    const isWorktopBase =
      cat === "base_cabinet" ||
      cat === "island" ||
      (sub === "trolley" && w * d >= 0.35) || // Deployed prep trolley (Night Service); docked 28cm trolley sits under bar niche
      (cat === "wall_cabinet" && sub === "cabinet" && h <= 0.12 && (it.z || 0) >= 0.8 && (it.z || 0) <= 1.0);

    if (isWorktopBase) {
      let gross = w * d;
      const deductions = [];

      // L-shaped 900×900mm corner cabinet has a 300×300mm inner cutaway notch
      if (sub === "corner_cabinet" && w >= 0.85 && d >= 0.85) {
        const notch = Math.min(0.32, Math.max(0.24, Math.min(w, d) - 0.58));
        gross -= notch * notch;
        deductions.push(`L-corner`);
      }

      // Subtract sink bowl cutout if this unit holds a sink
      if (SINK_CUTOUTS_M2[sub]) {
        const cut = Math.min(gross, SINK_CUTOUTS_M2[sub]);
        gross -= cut;
        deductions.push(`−${cut.toFixed(2)} m² bowl`);
      }

      // Subtract any overlapping hob/wok burner sitting on top of this counter
      const myBox = getFootprintBounds(it);
      for (const hb of hobBounds) {
        const ov = overlapArea(myBox, hb.box);
        if (ov > 0.01) {
          gross -= ov;
          deductions.push(`−${ov.toFixed(2)} m² ${hb.item.subType === "wok_burner" ? "wok" : "hob"}`);
        }
      }
      // Subtract any countertop-seated dresser sitting on the back of this counter
      for (const db of dresserBounds) {
        const ov = overlapArea(myBox, db.box);
        if (ov > 0.01) {
          gross -= ov;
          deductions.push(`−${ov.toFixed(2)} m² dresser`);
        }
      }

      const net = Math.max(0, gross);
      if (net > 0.005) {
        worktopLines.push({
          id: it.id,
          label,
          detail:
            `${Math.round(w * 1000)} × ${Math.round(d * 1000)} mm` +
            (deductions.length ? ` (${deductions.join(", ")})` : ""),
          value: net,
        });
      }
    }

    // 3. OVEN / MICROWAVE VOLUME (L, internal cavity)
    if (sub === "oven_tower") {
      // Baseline: 60cm double oven (65L main + 35L top) + 25L built-in microwave above
      ovenLines.push({
        id: `${it.id}_double`,
        label: "Double Oven (60cm main + top)",
        detail: "65 L main + 35 L top cavity",
        value: 100,
      });
      ovenLines.push({
        id: `${it.id}_mw`,
        label: "Built-in Microwave (above oven)",
        detail: "Upper compartment of oven tower",
        value: 25,
      });
    } else if (sub === "wide_oven_tower") {
      ovenLines.push({
        id: `${it.id}_dual`,
        label: `${label} (2 × 90cm)`,
        detail: "2 × 100 L extra-wide cavities",
        value: 200,
      });
    } else if (sub === "under_oven_base") {
      const isStd60 = w <= 0.65;
      ovenLines.push({
        id: it.id,
        label,
        detail: isStd60
          ? `${Math.round(w * 1000)} mm standard oven cavity`
          : `${Math.round(w * 1000)} mm extra-wide cavity`,
        value: isStd60 ? 70 : 100,
      });
    } else if (sub === "oven_combi_tower") {
      ovenLines.push({
        id: `${it.id}_ov`,
        label: "Eye-Level 60cm Single Oven (West Tower)",
        detail: "600 mm standard oven cavity",
        value: 70,
      });
      ovenLines.push({
        id: `${it.id}_cmw`,
        label: "Built-in Combi-Microwave (above oven)",
        detail: "450 mm combi-MW cavity",
        value: 45,
      });
    } else if (sub === "combi_oven_base" || sub === "combi_tower") {
      ovenLines.push({
        id: it.id,
        label: sub === "combi_tower" ? "Combi-Microwave Oven (in tall tower)" : "Combi-Microwave Oven (45cm)",
        detail: "Built-in 45cm combi cavity",
        value: 45,
      });
    } else if (sub === "island_oven_bank") {
      ovenLines.push({
        id: `${it.id}_ov1`,
        label: "900mm Wide Oven #1 (in island)",
        detail: "900 mm extra-wide cavity",
        value: 100,
      });
      ovenLines.push({
        id: `${it.id}_ov2`,
        label: "900mm Wide Oven #2 (in island)",
        detail: "850 mm extra-wide cavity",
        value: 100,
      });
      ovenLines.push({
        id: `${it.id}_cmw`,
        label: "Combi-Microwave Oven (in island)",
        detail: "Built-in 45cm combi cavity",
        value: 45,
      });
    } else if (cat === "island" && /combi-?mw/i.test(label)) {
      // Design 2 integrates the Combi-MW inside the East Travertine Peninsula
      ovenLines.push({
        id: `${it.id}_combi`,
        label: "Combi-Microwave Oven (in peninsula)",
        detail: "Built-in 45cm combi cavity",
        value: 45,
      });
    }

    // 4 & 5. CABINET STORAGE VOLUME (L) — Full-depth vs Reduced-depth
    // Strictly EXCLUDE: under-sink units, open glass shelving, appliances, bins, console/tables, sliding leaves
    // NOTE: Baseline oak wardrobe IS included as full-depth storage (per user brief); pine console is excluded.
    if (sub === "flush_fridge_french" || sub === "flush_fridge_twin" || sub === "flush_fridge_single") {
      // Count ONLY the real full-depth overhead ceiling bridge cupboard above the flush fridge
      const fridgeH = (sub === "flush_fridge_twin" || sub === "flush_fridge_single") ? 2.03 : 1.86;
      const bridgeH = Math.max(0, h - fridgeH - 0.02);
      if (bridgeH > 0.1) {
        const volL = w * d * bridgeH * 1000;
        fullCabLines.push({
          id: `${it.id}_bridge`,
          label: `${label} — Top Cupboard`,
          detail: `${Math.round(w * 1000)} × ${Math.round(d * 1000)} × ${Math.round(bridgeH * 1000)} mm`,
          value: volL,
        });
      }
      continue;
    }

    if (
      ["sink", "xxl_sink", "prep_sink", "glass_shelving", "dishwasher", "integrated_bin",
       "under_oven_base", "fridge", "wide_fridge", "washer",
       "trolley", "sliding_top", "waterfall_bridge", "kinetic_leaf", "console", "table_oval", "table_rect",
       "radiator", "step_ladder", "ceiling_beam", "steel_column", "zinc_fascia",
       "socket_double", "socket_usbc", "light_switch_4gang", "led_panel", "wall_mirror", "plinth_heater"].includes(sub)
    ) {
      continue;
    }

    if (sub === "plinth_drawer") {
      // Blum SPACE STEP toe-kick plinth drawer (110mm usable internal tray height, full-depth flat storage)
      const usableH = 0.11;
      const volL = w * d * usableH * 1000;
      fullCabLines.push({
        id: it.id,
        label,
        detail: `${Math.round(w * 1000)} × ${Math.round(d * 1000)} × 110 mm (Blum SPACE STEP)`,
        value: volL,
      });
      continue;
    }

    if (sub === "combi_oven_base") {
      // Compact 45cm combi-microwave leaves a 28cm deep full-depth storage drawer underneath
      const drawerH = 0.28;
      const volL = w * d * drawerH * 1000;
      fullCabLines.push({
        id: `${it.id}_drawer`,
        label: "Lower Drawer (under Combi-MW)",
        detail: `${Math.round(w * 1000)} × ${Math.round(d * 1000)} × 280 mm`,
        value: volL,
      });
      continue;
    }

    if (sub === "wardrobe") {
      // Baseline Oak Mirrored Wardrobe: full-depth storage (height minus 0.12m plinth/base)
      const usableH = Math.max(0, h - 0.12);
      const volL = w * d * usableH * 1000;
      fullCabLines.push({
        id: it.id,
        label,
        detail: `${Math.round(w * 1000)} × ${Math.round(d * 1000)} × ${Math.round(usableH * 1000)} mm`,
        value: volL,
      });
      continue;
    }

    // Special partial-cabinet towers (oven towers have storage above/below ovens)
    if (sub === "oven_tower") {
      // Baseline: upper compartment is microwave, so ONLY the lower 0.60m cupboard is storage
      const usableH = 0.60;
      const volL = w * d * usableH * 1000;
      fullCabLines.push({
        id: `${it.id}_lower`,
        label: "Oven Tower Lower Cupboard",
        detail: `${Math.round(w * 1000)} × ${Math.round(d * 1000)} × 600 mm (below oven)`,
        value: volL,
      });
      continue;
    }

    if (sub === "wide_oven_tower") {
      // 2.66m tower minus 0.12m plinth minus 1.20m dual ovens = 1.34m usable cupboard height
      const usableH = Math.max(0, h - 0.12 - 1.20);
      const volL = w * d * usableH * 1000;
      fullCabLines.push({
        id: `${it.id}_storage`,
        label: `${label} (Upper + Lower Cupboards)`,
        detail: `${Math.round(w * 1000)} × ${Math.round(d * 1000)} × ${Math.round(usableH * 1000)} mm`,
        value: volL,
      });
      continue;
    }

    if (sub === "oven_combi_tower") {
      // 2.69m tower minus 0.12m plinth minus 0.60m single oven minus 0.45m combi-MW = 1.52m usable cupboard height
      const usableH = Math.max(0, h - 0.12 - 1.05);
      const volL = w * d * usableH * 1000;
      fullCabLines.push({
        id: `${it.id}_storage`,
        label: `${label} (Upper + Lower Cupboards)`,
        detail: `${Math.round(w * 1000)} × ${Math.round(d * 1000)} × ${Math.round(usableH * 1000)} mm`,
        value: volL,
      });
      continue;
    }

    if (sub === "combi_tower") {
      // 2.66m tower minus 0.12m plinth minus 0.45m combi-MW = 2.09m usable cupboard height
      const usableH = Math.max(0, h - 0.12 - 0.45);
      const volL = w * d * usableH * 1000;
      fullCabLines.push({
        id: `${it.id}_storage`,
        label: `${label} (Upper + Lower Cupboards)`,
        detail: `${Math.round(w * 1000)} × ${Math.round(d * 1000)} × ${Math.round(usableH * 1000)} mm`,
        value: volL,
      });
      continue;
    }

    if (sub === "island_oven_bank") {
      // Island housing 2 wide ovens + 1 combi-MW (2.35m total); only remaining width/depth is cabinet storage
      const overhang = Number(it.overhang) || 0;
      const cabDepth = Math.max(0, d - overhang);
      const usableH = Math.max(0, h - 0.15);
      const grossL = w * cabDepth * usableH * 1000;
      const ovensHousingL = (0.90 + 0.85 + 0.60) * 0.60 * usableH * 1000;
      const netL = Math.max(0, grossL - ovensHousingL);
      if (netL > 20) {
        fullCabLines.push({
          id: `${it.id}_rem`,
          label: `${label} (Remaining Island Storage)`,
          detail: `${Math.round(w * 1000)} × ${Math.round(cabDepth * 1000)} mm − 2.35 m oven bank`,
          value: netL,
        });
      }
      continue;
    }

    // Standard base, island, tall, corner, and wall cabinets
    if ((sub === "cabinet" || sub === "corner_cabinet") && ["base_cabinet", "island", "tall_cabinet", "wall_cabinet"].includes(cat)) {
      if (cat === "wall_cabinet" && h <= 0.15) continue; // Thin bar shelf surface only, no cabinet box

      const overhang = Number(it.overhang) || 0;
      const cabDepth = Math.max(0, d - overhang);
      let usableH = h;
      if (cat === "base_cabinet" || cat === "island") {
        usableH = Math.max(0, h - 0.15); // 120mm plinth + 30mm worktop
      } else if (cat === "tall_cabinet") {
        usableH = Math.max(0, h - 0.12); // 120mm plinth
      }

      let volL = w * cabDepth * usableH * 1000;
      let extraNote = overhang ? ` (excl. ${Math.round(overhang * 1000)}mm overhang)` : "";

      if (sub === "corner_cabinet" && w >= 0.85 && d >= 0.85) {
        const notch = Math.min(0.32, Math.max(0.24, Math.min(w, d) - 0.58));
        volL = (w * d - notch * notch) * usableH * 1000;
        extraNote = " (900×900 L-corner)";
      }

      // If this island houses a built-in Combi-MW (Design 2 peninsula), deduct its 600×600×450mm housing
      if (cat === "island" && /combi-?mw/i.test(label)) {
        const mwHousingL = 0.60 * 0.60 * 0.45 * 1000; // 162 L
        volL = Math.max(0, volL - mwHousingL);
        extraNote += ", −162 L combi-MW housing";
      }

      const entry = {
        id: it.id,
        label,
        detail: `${Math.round(w * 1000)} × ${Math.round(cabDepth * 1000)} × ${Math.round(usableH * 1000)} mm${extraNote}`,
        value: volL,
      };

      if (cabDepth >= FULL_DEPTH_THRESHOLD_M) {
        fullCabLines.push(entry);
      } else {
        reducedCabLines.push(entry);
      }
    }
  }

  const sum = (arr) => arr.reduce((acc, x) => acc + x.value, 0);

  const worktopTotal = sum(worktopLines);
  const extTotal = sum(extensionLines);
  const hasExtension = extensionLines.length > 0;
  const fullCabTotal = sum(fullCabLines);
  const reducedCabTotal = sum(reducedCabLines);

  return {
    hasExtension,
    worktop: { total: worktopTotal, lines: worktopLines, unit: "m²" },
    worktopExtended: {
      total: worktopTotal + extTotal,
      extra: extTotal,
      lines: [...worktopLines, ...extensionLines],
      unit: "m²",
    },
    hob: { total: sum(hobLines), lines: hobLines, unit: "m²" },
    oven: { total: sum(ovenLines), lines: ovenLines, unit: "L" },
    fullCab: { total: fullCabTotal, lines: fullCabLines, unit: "L" },
    reducedCab: { total: reducedCabTotal, lines: reducedCabLines, unit: "L" },
    totalCab: {
      total: fullCabTotal + reducedCabTotal,
      lines: [
        { id: "sum_full", label: "Full-Depth Cabinets Subtotal", detail: `${fullCabLines.length} units`, value: fullCabTotal },
        { id: "sum_reduced", label: "Reduced-Depth Cabinets Subtotal", detail: `${reducedCabLines.length} units`, value: reducedCabTotal },
      ],
      unit: "L",
    },
  };
}

export function pctDelta(value, baselineValue) {
  if (!baselineValue || baselineValue === 0) return value === 0 ? 0 : null;
  return Math.round(((value - baselineValue) / baselineValue) * 100);
}

export function formatPct(delta, isBaseline = false) {
  if (isBaseline) return "Baseline";
  if (delta === null || Number.isNaN(delta)) return "—";
  if (delta === 0) return "0%";
  return delta > 0 ? `+${delta}%` : `${delta}%`;
}

export function computeAllDesignsComparison(data) {
  const variants = data?.variants || {};
  const baseline = variants.existing ? computeVariantMetrics(variants.existing) : null;
  const order = Object.keys(variants).filter((vid) => !vid.startsWith("blank_"));

  return {
    baselineId: "existing",
    baseline,
    designs: order.map((vid) => {
      const v = variants[vid];
      const metrics = computeVariantMetrics(v);
      const isBaseline = vid === "existing";
      const deltas = {};
      for (const k of ["worktop", "hob", "oven", "fullCab", "reducedCab", "totalCab"]) {
        deltas[k] = baseline ? pctDelta(metrics[k].total, baseline[k].total) : null;
      }
      deltas.worktopExtended = (baseline && metrics.hasExtension)
        ? pctDelta(metrics.worktopExtended.total, baseline.worktop.total)
        : null;
      return {
        id: vid,
        name: v.name || vid,
        isBaseline,
        metrics,
        deltas,
      };
    }),
  };
}
