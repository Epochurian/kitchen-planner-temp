/**
 * Shared kinematics for off-the-shelf extending island mechanisms (Atim Snack, Oplà, Sestante, Lunch).
 * Used identically by Planner2D and Planner3D so 2D and 3D animate in perfect lockstep at 0..100%.
 */

export function resolveKineticItem(item, t) {
  const k = item.kinetic;
  if (!k) {
    return { cx: item.cx, cy: item.cy, z: item.z || 0, w: item.w, d: item.d, h: item.h, rot: item.rot || 0, visible: true, scaleX: 1 };
  }

  const clamped = Math.max(0, Math.min(1, Number(t) || 0));

  if (k.type === "slide_east") {
    const dx = clamped * (k.maxDx || 1.15);
    return {
      cx: item.cx + dx,
      cy: item.cy,
      z: item.z || 0,
      w: item.w,
      d: item.d,
      h: item.h,
      rot: item.rot || 0,
      visible: true,
      scaleX: 1,
    };
  }

  if (k.type === "opla_popup") {
    // Stage 1 (0..0.65): pull out from East drawer; Stage 2 (0.65..1.0): pantograph lift dead-flush to counter height!
    const u = Math.min(1, clamped / 0.65);
    const v = clamped <= 0.65 ? 0 : (clamped - 0.65) / 0.35;
    return {
      cx: item.cx + u * (k.maxDx || 0.65),
      cy: item.cy,
      z: (item.z || 0) + v * (k.liftDz || 0.12),
      w: item.w,
      d: item.d,
      h: item.h,
      rot: item.rot || 0,
      visible: clamped > 0.015,
      scaleX: 1,
    };
  }

  if (k.type === "pivot_ne") {
    // Atim Sestante: pivots smoothly 0° (closed over island) -> -90° (L-shape bar) -> -180° (full straight run)
    const deg = clamped * (k.maxDeg !== undefined ? k.maxDeg : -180);
    const rad = (deg * Math.PI) / 180;
    const px = k.pivotX;
    const py = k.pivotY;
    const dx = item.cx - px;
    const dy = item.cy - py;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    return {
      cx: px + dx * cos - dy * sin,
      cy: py + dx * sin + dy * cos,
      z: item.z || 0,
      w: item.w,
      d: item.d,
      h: item.h,
      rot: (item.rot || 0) + deg,
      visible: true,
      scaleX: 1,
    };
  }

  if (k.type === "telescopic_table") {
    // Atim Lunch / T-Able: pulls continuously East from East face of island at 75cm dining height
    const maxW = k.maxW || 1.35;
    const curW = Math.max(0.06, clamped * maxW);
    const anchorX = k.anchorX !== undefined ? k.anchorX : item.cx - item.w / 2;
    return {
      cx: anchorX + curW / 2,
      cy: item.cy,
      z: item.z || 0,
      w: curW,
      d: item.d,
      h: item.h,
      rot: item.rot || 0,
      visible: clamped > 0.02,
      scaleX: curW / Math.max(0.01, item.w),
    };
  }

  if (k.type === "butterfly_expand") {
    // Pöttker synchronised butterfly-leaf mechanism: pulls BOTH ends symmetrically (+/- maxHalfDx) and lifts center leaf
    const half = clamped * (k.maxHalfDx || 0.45);
    if (k.role === "west_half") {
      return { cx: item.cx - half, cy: item.cy, z: item.z || 0, w: item.w, d: item.d, h: item.h, rot: item.rot || 0, visible: true, scaleX: 1 };
    }
    if (k.role === "east_half") {
      return { cx: item.cx + half, cy: item.cy, z: item.z || 0, w: item.w, d: item.d, h: item.h, rot: item.rot || 0, visible: true, scaleX: 1 };
    }
    // Center butterfly leaf rises from z-0.06 up to flush at t=0.45..1.0
    const show = clamped >= 0.42;
    const lift = clamped <= 0.42 ? 0 : Math.min(1, (clamped - 0.42) / 0.58);
    return {
      cx: item.cx,
      cy: item.cy,
      z: (item.z || 0.90) - 0.055 * (1 - lift),
      w: item.w,
      d: item.d,
      h: item.h,
      rot: item.rot || 0,
      visible: show,
      scaleX: Math.max(0.15, lift),
    };
  }

  if (k.type === "reveal_at") {
    const show = clamped >= (k.minT !== undefined ? k.minT : 0.45);
    const extraDx = k.followSlideDx ? clamped * k.followSlideDx : 0;
    return {
      cx: item.cx + extraDx,
      cy: item.cy,
      z: item.z || 0,
      w: item.w,
      d: item.d,
      h: item.h,
      rot: item.rot || 0,
      visible: show,
      scaleX: 1,
    };
  }

  return { cx: item.cx, cy: item.cy, z: item.z || 0, w: item.w, d: item.d, h: item.h, rot: item.rot || 0, visible: true, scaleX: 1 };
}
