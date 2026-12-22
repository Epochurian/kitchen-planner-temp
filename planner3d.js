import * as THREE from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { resolveKineticItem } from "./kinetic.js?v=17";

function makeFloorTexture(pal = {}, fallbackHex = "#36383b", fallbackGrout = "#242629") {
  const style = pal.floorStyle || "tile";
  const baseHex = pal.floorColor || fallbackHex;
  const groutHex = pal.groutColor || fallbackGrout;
  const S = 512;
  const c = document.createElement("canvas");
  c.width = S;
  c.height = S;
  const ctx = c.getContext("2d");

  // Deterministic pseudo-random so textures look crisp & repeatable
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  if (style === "geo_patchwork") {
    // Uploaded Ref #1: 16×16 = 256 unique 20cm tiles (3 per 60cm unit!) on a 2048×2048 canvas —
    // light, airy predominantly white/off-white ground with bright varied mid-century geometric pops!
    const GS = 2048;
    c.width = GS;
    c.height = GS;
    const n = 16;
    const cell = GS / n; // 128px per 20cm tile
    const whites = ["#faf8f4", "#f5f2eb", "#f8f4ee", "#f3f5f3", "#faf2ee", "#f0efe9"];
    const brights = [
      "#f7d017", // vivid canary yellow
      "#f2a900", // rich marigold
      "#f25c66", // bright coral-pink
      "#e63950", // punchy raspberry red
      "#ff8566", // bright salmon-peach
      "#00946d", // vivid emerald green
      "#18b09a", // bright turquoise-teal
      "#2d7dd2", // cobalt sky blue
      "#f58220", // bright tangerine
      "#f4b6a4", // soft blush
      "#a8d5c2", // mint pastel
      "#e8c97a", // warm butter
      "#263747", // deep ink accent
      "#b7aea3", // warm stone grey
    ];

    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) {
        const x = col * cell;
        const y = r * cell;
        const pickW = () => whites[Math.floor(rand() * whites.length)];
        const pickB = () => brights[Math.floor(rand() * brights.length)];

        // Crisp light white/off-white base (~55% of each tile remains light!)
        ctx.fillStyle = pickW();
        ctx.fillRect(x, y, cell, cell);

        // Rotate randomly in 90° steps for organic patchwork variety
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, y, cell, cell);
        ctx.clip();
        ctx.translate(x + cell / 2, y + cell / 2);
        ctx.rotate((Math.floor(rand() * 4) * Math.PI) / 2);
        ctx.translate(-cell / 2, -cell / 2);

        const motif = Math.floor(rand() * 7);
        if (motif === 0) {
          // Sweeping quarter-circle arc + small bright corner wedge (leaves >50% white)
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.moveTo(0, 0); ctx.arc(0, 0, cell * 0.78, 0, Math.PI * 0.5); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pickW();
          ctx.beginPath();
          ctx.moveTo(0, 0); ctx.arc(0, 0, cell * 0.44, 0, Math.PI * 0.5); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.moveTo(cell, cell); ctx.lineTo(cell * 0.52, cell); ctx.lineTo(cell, cell * 0.52); ctx.closePath(); ctx.fill();
        } else if (motif === 1) {
          // Diagonal split with one half pure white & one half two crisp bright triangles
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.moveTo(0, cell); ctx.lineTo(cell, cell); ctx.lineTo(cell, 0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.moveTo(cell * 0.45, cell); ctx.lineTo(cell, cell * 0.45); ctx.lineTo(cell, cell); ctx.closePath(); ctx.fill();
          if (rand() > 0.35) {
            ctx.fillStyle = pickW();
            ctx.beginPath();
            ctx.arc(cell, cell, cell * 0.42, Math.PI, Math.PI * 1.5); ctx.lineTo(cell, cell); ctx.closePath(); ctx.fill();
          }
        } else if (motif === 2) {
          // Playful overlapping concave curves (signature tile from photo!)
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.moveTo(0, 0); ctx.lineTo(cell * 0.65, 0);
          ctx.quadraticCurveTo(cell * 0.25, cell * 0.35, 0, cell * 0.72);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.moveTo(cell, cell); ctx.lineTo(cell * 0.28, cell);
          ctx.quadraticCurveTo(cell * 0.70, cell * 0.65, cell, cell * 0.25);
          ctx.closePath(); ctx.fill();
        } else if (motif === 3) {
          // Light-dominant tile with a single bold geometric triangle + accent sliver
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.moveTo(0, cell); ctx.lineTo(cell * 0.72, cell); ctx.lineTo(0, cell * 0.32); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.moveTo(cell * 0.72, cell); ctx.lineTo(cell, cell); ctx.lineTo(cell, cell * 0.65); ctx.closePath(); ctx.fill();
        } else if (motif === 4) {
          // Half-circle sunrise in soft/bright tone + white cutout
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.arc(cell * 0.5, cell, cell * 0.52, Math.PI, 0); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.moveTo(0, 0); ctx.lineTo(cell * 0.42, 0); ctx.lineTo(0, cell * 0.42); ctx.closePath(); ctx.fill();
        } else if (motif === 5) {
          // Bold diagonal ribbon band across a white tile
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.moveTo(0, cell * 0.58); ctx.lineTo(cell * 0.58, 0);
          ctx.lineTo(cell, 0); ctx.lineTo(0, cell); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.arc(cell, cell, cell * 0.46, Math.PI, Math.PI * 1.5); ctx.lineTo(cell, cell); ctx.closePath(); ctx.fill();
        } else {
          // Very airy mostly-white tile with two crisp small corner accents (keeps overall floor light!)
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.moveTo(0, 0); ctx.lineTo(cell * 0.48, 0); ctx.lineTo(0, cell * 0.48); ctx.closePath(); ctx.fill();
          ctx.fillStyle = pickB();
          ctx.beginPath();
          ctx.moveTo(cell, cell); ctx.lineTo(cell * 0.55, cell); ctx.lineTo(cell, cell * 0.55); ctx.closePath(); ctx.fill();
        }

        ctx.restore();
        // Ultra-fine pale grout hairline between 20cm tiles
        ctx.strokeStyle = "rgba(210,206,198,0.65)";
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, cell - 2, cell - 2);
      }
    }
  } else if (style === "dark_walnut_planks") {
    // Uploaded Ref #2: Rich smoked dark walnut wide-plank hardwood
    const tones = ["#3a281e", "#2c1e16", "#473225", "#32231a", "#261912", "#4e382a"];
    const rows = 8;
    const ph = S / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * ph;
      const splitX = ((r * 173 + 90) % (S - 120)) + 60;
      const segs = [[0, splitX], [splitX, S - splitX]];
      segs.forEach(([sx, sw], si) => {
        ctx.fillStyle = tones[(r * 2 + si) % tones.length];
        ctx.fillRect(sx, y, sw, ph);
        // Fine horizontal wood grain streaks
        for (let g = 0; g < 36; g++) {
          const gy = y + rand() * ph;
          ctx.fillStyle = rand() > 0.45 ? "rgba(15,8,4,0.16)" : "rgba(165,120,85,0.09)";
          ctx.fillRect(sx, gy, sw, 1 + rand() * 2);
        }
        ctx.strokeStyle = "rgba(14,9,6,0.65)";
        ctx.lineWidth = 2;
        ctx.strokeRect(sx + 0.5, y + 0.5, sw - 1, ph - 1);
      });
    }
  } else if (style === "venetian_terrazzo") {
    // Uploaded Ref #3: Warm cream Venetian terrazzo with bold jewel/earth marble chips
    ctx.fillStyle = "#efeae0";
    ctx.fillRect(0, 0, S, S);
    const chipCols = ["#c45b32", "#d89a2b", "#2a2d30", "#3a6b58", "#d66b5c", "#7c6b5d", "#b5a894", "#465f75", "#e2b857"];
    for (let i = 0; i < 420; i++) {
      const cx = rand() * S;
      const cy = rand() * S;
      const rad = 3 + rand() * (i < 95 ? 13 : 6);
      const sides = 4 + Math.floor(rand() * 4);
      ctx.fillStyle = chipCols[Math.floor(rand() * chipCols.length)];
      ctx.beginPath();
      for (let k = 0; k < sides; k++) {
        const ang = (k / sides) * Math.PI * 2 + rand() * 0.4;
        const rr = rad * (0.65 + rand() * 0.45);
        const px = cx + Math.cos(ang) * rr;
        const py = cy + Math.sin(ang) * rr;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(190,182,168,0.4)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, S - 2, S - 2);
  } else if (style === "herringbone") {
    // Pale honey-oak herringbone parquet
    ctx.fillStyle = "#c8ad86";
    ctx.fillRect(0, 0, S, S);
    const tones = ["#cfb48e", "#c3a57d", "#d8bf9b", "#ba9a70"];
    const step = 64;
    for (let y = -step; y < S + step; y += step) {
      for (let x = -step; x < S + step; x += step) {
        const odd = ((Math.round(x / step) + Math.round(y / step)) & 1) === 0;
        ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
        if (odd) {
          ctx.fillRect(x, y, step, step * 0.5);
          ctx.strokeStyle = "rgba(95,70,42,0.35)";
          ctx.strokeRect(x, y, step, step * 0.5);
          ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
          ctx.fillRect(x, y + step * 0.5, step, step * 0.5);
          ctx.strokeRect(x, y + step * 0.5, step, step * 0.5);
        } else {
          ctx.fillRect(x, y, step * 0.5, step);
          ctx.strokeStyle = "rgba(95,70,42,0.35)";
          ctx.strokeRect(x, y, step * 0.5, step);
          ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
          ctx.fillRect(x + step * 0.5, y, step * 0.5, step);
          ctx.strokeRect(x + step * 0.5, y, step * 0.5, step);
        }
      }
    }
  } else if (style === "chevron_oak") {
    // Warm brushed-oak French chevron parquet
    ctx.fillStyle = "#bfa078";
    ctx.fillRect(0, 0, S, S);
    const tones = ["#c5a67e", "#b8966b", "#cfb38d", "#ad8a5f"];
    const colW = 128;
    const rowH = 42;
    for (let cIdx = 0; cIdx < S / colW; cIdx++) {
      const dir = cIdx % 2 === 0 ? 1 : -1;
      const x0 = cIdx * colW;
      for (let y = -colW; y < S + colW; y += rowH) {
        ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
        ctx.beginPath();
        if (dir === 1) {
          ctx.moveTo(x0, y); ctx.lineTo(x0 + colW, y + 48); ctx.lineTo(x0 + colW, y + 48 + rowH); ctx.lineTo(x0, y + rowH);
        } else {
          ctx.moveTo(x0, y + 48); ctx.lineTo(x0 + colW, y); ctx.lineTo(x0 + colW, y + rowH); ctx.lineTo(x0, y + 48 + rowH);
        }
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "rgba(85,62,38,0.35)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  } else if (style === "hex_terracotta") {
    // Perfectly periodic seamless terracotta hexagons — zero wrap seams!
    // Exact periodic dimensions: cols (even) * 1.5 * r wide, rows * sqrt(3) * r tall
    const r = 40;
    const cols = 10; // even -> wraps horizontally with 0 seam!
    const rows = 8;
    const dx = r * 1.5; // 60
    const dy = r * Math.sqrt(3); // 69.282
    const W = Math.round(cols * dx); // 600
    const H = Math.round(rows * dy); // 554
    const dyExact = H / rows;
    c.width = W;
    c.height = H;

    ctx.fillStyle = "#e2dbd0"; // warm lime grout
    ctx.fillRect(0, 0, W, H);

    const tones = ["#bf7454", "#b56949", "#c97f5e", "#a95f42", "#c37857", "#bc6f4f"];
    // Pre-assign wrapped color table so edge-wrapped hexagons have IDENTICAL colors on opposite edges!
    const toneGrid = Array.from({ length: rows }, () =>
      Array.from({ length: cols }, () => tones[Math.floor(rand() * tones.length)])
    );

    const drawHex = (cx, cy, fillCol) => {
      ctx.fillStyle = fillCol;
      ctx.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        const px = cx + (r - 2.6) * Math.cos(a);
        const py = cy + (r - 2.6) * Math.sin(a);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    };

    for (let col = -1; col <= cols; col++) {
      for (let row = -1; row <= rows; row++) {
        const wc = ((col % cols) + cols) % cols;
        const wr = ((row % rows) + rows) % rows;
        const cx = col * dx;
        const cy = row * dyExact + (wc % 2 ? dyExact / 2 : 0);
        drawHex(cx, cy, toneGrid[wr][wc]);
      }
    }
  } else if (style === "marble_porcelain") {
    // Large-format 90×90cm honed Calacatta marble-effect porcelain slabs (2×2 slabs on 1024×1024)
    const MS = 1024;
    c.width = MS;
    c.height = MS;
    ctx.fillStyle = "#f4f2ee";
    ctx.fillRect(0, 0, MS, MS);
    // Subtle warm/cool mineral wash per slab
    const slabTones = ["rgba(240,236,228,0.45)", "rgba(247,246,243,0.45)", "rgba(237,235,231,0.45)", "rgba(244,241,236,0.45)"];
    for (let r = 0; r < 2; r++) {
      for (let col = 0; col < 2; col++) {
        ctx.fillStyle = slabTones[r * 2 + col];
        ctx.fillRect(col * 512, r * 512, 512, 512);
      }
    }
    // Organic diagonal soft-grey & warm-taupe Calacatta veining
    const drawVein = (x0, y0, angle, len, width, color) => {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.beginPath();
      let cx = x0, cy = y0;
      ctx.moveTo(cx, cy);
      const segs = 18;
      for (let s = 0; s < segs; s++) {
        const a = angle + (rand() - 0.5) * 0.65;
        cx += Math.cos(a) * (len / segs);
        cy += Math.sin(a) * (len / segs);
        ctx.lineTo(cx, cy);
      }
      ctx.stroke();
      ctx.restore();
    };
    for (let i = 0; i < 22; i++) {
      const x0 = rand() * MS;
      const y0 = rand() * MS;
      const ang = 0.55 + (rand() - 0.5) * 0.4;
      drawVein(x0, y0, ang, 320 + rand() * 480, 6 + rand() * 14, "rgba(175,172,166,0.16)");
      drawVein(x0 + 4, y0 + 2, ang, 280 + rand() * 420, 1.5 + rand() * 2.5, "rgba(130,126,120,0.28)");
      if (i % 3 === 0) {
        drawVein(x0 - 3, y0 + 5, ang, 240 + rand() * 340, 1.2 + rand() * 1.8, "rgba(195,168,125,0.22)");
      }
    }
    // Crisp ultra-fine rectified slab joints
    ctx.strokeStyle = "rgba(196,192,184,0.65)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 510, 510);
    ctx.strokeRect(513, 1, 510, 510);
    ctx.strokeRect(1, 513, 510, 510);
    ctx.strokeRect(513, 513, 510, 510);
  } else if (style === "cube_parquet") {
    // Seamless periodic 3D tumbling-block cube parquet-effect vinyl (zero wrap seams!)
    const r = 42;
    const cols = 8; // even -> exact horizontal wrap!
    const rows = 6;
    const dx = r * 1.5; // 63
    const dy = r * Math.sqrt(3); // 72.746
    const W = Math.round(cols * dx); // 504
    const H = Math.round(rows * dy); // 436
    const dyExact = H / rows;
    c.width = W;
    c.height = H;
    ctx.fillStyle = "#8a6845";
    ctx.fillRect(0, 0, W, H);

    const drawRhombus = (pts, baseCol, grainCol) => {
      ctx.save();
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      ctx.fillStyle = baseCol;
      ctx.fill();
      ctx.clip();
      // Subtle wood grain lines across each cube face
      const minX = Math.min(...pts.map((p) => p[0]));
      const maxX = Math.max(...pts.map((p) => p[0]));
      const minY = Math.min(...pts.map((p) => p[1]));
      const maxY = Math.max(...pts.map((p) => p[1]));
      ctx.strokeStyle = grainCol;
      ctx.lineWidth = 1;
      for (let g = 0; g < 9; g++) {
        const gy = minY + (g / 8) * (maxY - minY);
        ctx.beginPath(); ctx.moveTo(minX, gy); ctx.lineTo(maxX, gy + (rand() - 0.5) * 4); ctx.stroke();
      }
      ctx.restore();
      ctx.strokeStyle = "rgba(55,36,20,0.42)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      pts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      ctx.stroke();
    };

    for (let col = -1; col <= cols; col++) {
      for (let row = -1; row <= rows; row++) {
        const wc = ((col % cols) + cols) % cols;
        const cx = col * dx;
        const cy = row * dyExact + (wc % 2 ? dyExact / 2 : 0);
        // 6 vertices of hexagon around (cx, cy)
        const v = [];
        for (let k = 0; k < 6; k++) {
          const a = (k * Math.PI) / 3;
          v.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
        }
        // 3 rhombic faces forming a 3D tumbling cube: Top (light honey oak), Left (mid oak), Right (deep walnut-oak)
        drawRhombus([[cx, cy], v[3], v[4], v[5]], "#d6b88c", "rgba(140,100,55,0.14)");
        drawRhombus([[cx, cy], v[1], v[2], v[3]], "#b58d5e", "rgba(85,55,28,0.16)");
        drawRhombus([[cx, cy], v[5], v[0], v[1]], "#7e5c3b", "rgba(35,20,10,0.20)");
      }
    }
  } else if (style === "clay_porcelain") {
    // Uploaded Ref: Large-format 90×90cm velvety matte warm clay-terracotta porcelain slabs
    const CS = 1024;
    c.width = CS;
    c.height = CS;
    const baseSlabs = ["#c69376", "#c18e71", "#cb997c", "#be8b6e"];
    for (let r = 0; r < 2; r++) {
      for (let col = 0; col < 2; col++) {
        const sx = col * 512;
        const sy = r * 512;
        ctx.fillStyle = baseSlabs[r * 2 + col];
        ctx.fillRect(sx, sy, 512, 512);
        // Soft velvety mineral cloud mottling (matching the exact plaster-clay warmth in the photo!)
        for (let i = 0; i < 42; i++) {
          const gx = sx + rand() * 512;
          const gy = sy + rand() * 512;
          const gr = 40 + rand() * 115;
          const grad = ctx.createRadialGradient(gx, gy, 4, gx, gy, gr);
          const warmLight = rand() > 0.45;
          grad.addColorStop(0, warmLight ? "rgba(235,202,178,0.14)" : "rgba(135,84,58,0.12)");
          grad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = grad;
          ctx.fillRect(sx, sy, 512, 512);
        }
      }
    }
    // Fine velvety matte ceramic micro-texture
    for (let i = 0; i < 4500; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(255,235,220,0.045)" : "rgba(95,55,36,0.04)";
      ctx.fillRect(rand() * CS, rand() * CS, 2, 2);
    }
    // Ultra-fine tonal hairline joints between large 90×90cm rectified slabs
    ctx.strokeStyle = "rgba(155,108,84,0.48)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 510, 510);
    ctx.strokeRect(513, 1, 510, 510);
    ctx.strokeRect(1, 513, 510, 510);
    ctx.strokeRect(513, 513, 510, 510);
  } else if (style === "concrete_slab") {
    // Poured architectural concrete with organic troweling clouds, fine aggregate & expansion joints
    const KS = 1024;
    c.width = KS;
    c.height = KS;
    ctx.fillStyle = "#a2a09a";
    ctx.fillRect(0, 0, KS, KS);
    for (let i = 0; i < 95; i++) {
      const gx = rand() * KS;
      const gy = rand() * KS;
      const gr = 45 + rand() * 140;
      const grad = ctx.createRadialGradient(gx, gy, 5, gx, gy, gr);
      const light = rand() > 0.5;
      grad.addColorStop(0, light ? "rgba(220,218,212,0.14)" : "rgba(92,90,85,0.14)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, KS, KS);
    }
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(245,245,242,0.06)" : "rgba(65,64,60,0.07)";
      ctx.fillRect(rand() * KS, rand() * KS, 2, 2);
    }
    // Crisp architectural saw-cut expansion joints (1.2m × 1.2m grid)
    ctx.strokeStyle = "rgba(75,74,70,0.38)";
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, 510, 510);
    ctx.strokeRect(513, 1, 510, 510);
    ctx.strokeRect(1, 513, 510, 510);
    ctx.strokeRect(513, 513, 510, 510);
  } else if (style === "checkerboard") {
    // Parisian marble cream & charcoal checkerboard
    const n = 4;
    const cell = S / n;
    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) {
        const dark = (r + col) % 2 === 0;
        ctx.fillStyle = dark ? "#2e343c" : "#eee8dc";
        ctx.fillRect(col * cell, r * cell, cell, cell);
        // Subtle marble veining
        ctx.strokeStyle = dark ? "rgba(255,255,255,0.06)" : "rgba(120,110,95,0.08)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(col * cell + rand() * cell, r * cell);
        ctx.lineTo(col * cell + rand() * cell, (r + 1) * cell);
        ctx.stroke();
      }
    }
  } else if (style === "microcement") {
    // Seamless poured troweled warm microcement
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 65; i++) {
      const gx = rand() * S;
      const gy = rand() * S;
      const gr = 35 + rand() * 85;
      const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
      const light = rand() > 0.5;
      grad.addColorStop(0, light ? "rgba(255,252,245,0.09)" : "rgba(70,65,58,0.08)");
      grad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, S, S);
    }
  } else if (style === "flagstone") {
    // Large-format pale honed limestone flagstones (staggered ashlar)
    const tones = ["#dcd5c7", "#d3cbbd", "#e1dacd", "#cfc7b8"];
    const blocks = [
      [0, 0, 280, 256], [280, 0, 232, 256],
      [0, 256, 190, 256], [190, 256, 322, 256],
    ];
    blocks.forEach(([x, y, w, h], i) => {
      ctx.fillStyle = tones[i % tones.length];
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = "#b8b0a0";
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);
    });
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(100,90,75,0.05)";
      ctx.fillRect(rand() * S, rand() * S, 2, 2);
    }
  } else if (style === "encaustic_green") {
    // Deep forest-green & cream geometric encaustic tiles
    const n = 4;
    const cell = S / n;
    for (let r = 0; r < n; r++) {
      for (let col = 0; col < n; col++) {
        const x = col * cell;
        const y = r * cell;
        ctx.fillStyle = "#ece7db";
        ctx.fillRect(x, y, cell, cell);
        ctx.fillStyle = "#355446";
        ctx.beginPath();
        ctx.moveTo(x + cell / 2, y + 8);
        ctx.lineTo(x + cell - 8, y + cell / 2);
        ctx.lineTo(x + cell / 2, y + cell - 8);
        ctx.lineTo(x + 8, y + cell / 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "#c89c52";
        ctx.beginPath();
        ctx.arc(x + cell / 2, y + cell / 2, cell * 0.12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(120,125,115,0.35)";
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, cell - 2, cell - 2);
      }
    }
  } else {
    // Classic stone/slate tile (Baseline)
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 2400; i++) {
      const a = rand() * 0.05;
      ctx.fillStyle = rand() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      ctx.fillRect(rand() * S, rand() * S, 3, 3);
    }
    ctx.strokeStyle = groutHex;
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, S - 6, S - 6);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStainedGlassTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext("2d");
  // Pale frosted background
  ctx.fillStyle = "#dbeafe";
  ctx.fillRect(0, 0, 128, 256);
  // Colored border strips (amber/blue/green)
  ctx.fillStyle = "#dc2626"; ctx.fillRect(8, 8, 112, 16); ctx.fillRect(8, 232, 112, 16);
  ctx.fillStyle = "#2563eb"; ctx.fillRect(8, 24, 16, 208); ctx.fillRect(104, 24, 16, 208);
  // Central green & ruby diamond motifs matching the photo
  ctx.fillStyle = "#16a34a";
  ctx.beginPath(); ctx.moveTo(64, 48); ctx.lineTo(92, 92); ctx.lineTo(64, 136); ctx.lineTo(36, 92); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#b91c1c";
  ctx.beginPath(); ctx.arc(64, 92, 16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#0ea5e9";
  ctx.beginPath(); ctx.moveTo(64, 140); ctx.lineTo(92, 184); ctx.lineTo(64, 224); ctx.lineTo(36, 184); ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#eab308";
  ctx.beginPath(); ctx.arc(64, 184, 14, 0, Math.PI * 2); ctx.fill();
  // Dark lead lines
  ctx.strokeStyle = "#1f2937";
  ctx.lineWidth = 3;
  ctx.strokeRect(8, 8, 112, 240);
  ctx.strokeRect(24, 24, 80, 208);
  for (let y = 56; y < 230; y += 36) {
    ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(120, y); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSandstoneTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  // Warm beige sandstone paving slabs with subtle natural stone variation
  const tones = ["#ddd0bc", "#d5c6af", "#e2d7c5", "#d9cbb5"];
  const slabs = [
    [0, 0, 128, 128], [128, 0, 128, 128],
    [0, 128, 160, 128], [160, 128, 96, 128],
  ];
  slabs.forEach(([x, y, w, h], idx) => {
    ctx.fillStyle = tones[idx % tones.length];
    ctx.fillRect(x, y, w, h);
  });
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    ctx.fillStyle = Math.random() > 0.5 ? "rgba(255,255,255,0.06)" : "rgba(120,95,65,0.05)";
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.strokeStyle = "#b8ab96";
  ctx.lineWidth = 3;
  slabs.forEach(([x, y, w, h]) => ctx.strokeRect(x + 1, y + 1, w - 2, h - 2));
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Planner3D {
  constructor(containerEl, callbacks) {
    this.container = containerEl;
    this.cb = callbacks;
    this.data = null;
    this.selectedId = null;
    this.options = {
      cutawayWalls: true,
      showWallCabs: true,
      showExtras: true,
      cornerOpen: false,
      showGrid: false,
      sunOn: true,
      lightMode: "chef", // "chef" | "everyday" | "cosy" | "off"
      spotsOn: true,
      spotsIntensity: 1.0,
      spotsWarm: false,
      pendantsOn: true,
      pendantsIntensity: 0.65,
      pendantDrop: "low", // "low" (dining) | "high" (recoiled up for prep)
      panelOn: true,
      panelMode: "bright", // "bright" (4000K) | "warm" (2200K) | "off"
      coveOn: false,
    };

    this.wallGroups = [];
    this.itemMeshes = new Map();
    this.roomCenter = new THREE.Vector3(2.7, 1.0, 2.0);
    this.selectionBox = null;
    this.ceilingSpots = [];
    this.extensionT = 0;
    this.ledPanelMeshes = [];
    this.ledPanelLights = [];
    this.pendantRefs = [];
    this.taskStripMeshes = [];
    this.taskStripLights = [];
    this.coveMeshes = [];
    this.coveLights = [];

    this._initScene();
    this._initEvents();
    this._animate();
  }

  _initScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#161d26");

    const w = this.container.clientWidth || 640;
    const h = this.container.clientHeight || 480;

    this.camera = new THREE.PerspectiveCamera(46, w / h, 0.05, 80);
    this.camera.position.set(5.8, 6.4, -1.4);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.container.appendChild(this.renderer.domElement);

    // Procedural architectural room reflection maps (PMREMGenerator) so brushed stainless steel
    // reflects soft daylight & room surfaces evenly even in shadowed perimeter zones!
    this._initEnvironmentMaps();

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    // Allow orbiting below parallel so user can inspect overhangs, extractors & underside details from below
    this.controls.maxPolarAngle = Math.PI - 0.08;
    this.controls.minDistance = 0.5;
    this.controls.maxDistance = 22;
    this.controls.target.copy(this.roomCenter);
    this.controls.update();

    // Lighting: controllable Sunlight + 3-mode Room Lighting (Bright / Dim / Off)
    this.hemiLight = new THREE.HemisphereLight("#edf5ff", "#d6ccc0", 0.95);
    this.scene.add(this.hemiLight);

    // Primary East-southeast daylight sun pouring through the 3.05m garden slider
    this.sunLight = new THREE.DirectionalLight("#fff5e4", 1.40);
    this.sunLight.position.set(10.5, 6.2, 2.4);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 25;
    this.sunLight.shadow.camera.left = -7;
    this.sunLight.shadow.camera.right = 7;
    this.sunLight.shadow.camera.top = 7;
    this.sunLight.shadow.camera.bottom = -7;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);

    // Indirect daylight bounce off the sandstone patio & floor upward onto the painted ceiling & undersides
    this.daylightBounce = new THREE.DirectionalLight("#fff7eb", 0.85);
    this.daylightBounce.position.set(6.5, -4.0, 2.0);
    this.daylightBounce.target.position.set(2.4, 2.78, 2.0);
    this.scene.add(this.daylightBounce, this.daylightBounce.target);

    // Soft sky-scatter fill entering through the 3.05m East glass slider (illuminates ceiling naturally near garden)
    this.gardenFill = new THREE.PointLight("#f3f8ff", 1.15, 11.0, 1.35);
    this.gardenFill.position.set(4.85, 1.45, 2.0);
    this.scene.add(this.gardenFill);

    // Ceiling recessed downlight grid (12 visible ceiling spots + 4 interior light pools)
    this.ceilingGroup = new THREE.Group();
    this.scene.add(this.ceilingGroup);
    this.roomLights = [];
    const lightPositions = [
      [1.3, 2.62, 1.6], [1.3, 2.62, 3.1],
      [3.3, 2.62, 1.4], [3.3, 2.62, 3.0],
      [4.7, 2.62, 2.0],
    ];
    for (const [lx, ly, lz] of lightPositions) {
      const pl = new THREE.PointLight("#fff4e0", 0.65, 8.5, 1.4);
      pl.position.set(lx, ly, lz);
      this.scene.add(pl);
      this.roomLights.push(pl);
    }
    this._buildCeilingDownlights();

    // Groups
    this.roomGroup = new THREE.Group();
    this.itemsGroup = new THREE.Group();
    this.envGroup = new THREE.Group();
    this.scene.add(this.envGroup, this.roomGroup, this.itemsGroup);

    this.gridHelper = new THREE.GridHelper(12, 24, "#475569", "#293548");
    this.gridHelper.position.set(2.7, 0.004, 2.0);
    this.gridHelper.visible = this.options.showGrid;
    this.scene.add(this.gridHelper);

    this._buildGardenBackdrop();

    // Resize observer
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(this.container);
  }

  _initEnvironmentMaps() {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const bake = ({ room, ceiling, window: winCol, fill, floor }) => {
      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(room);
      const disposables = [];
      const addPanel = (w, h, d, x, y, z, col) => {
        const geo = new THREE.BoxGeometry(w, h, d);
        const mat = new THREE.MeshBasicMaterial({ color: col });
        const m = new THREE.Mesh(geo, mat);
        m.position.set(x, y, z);
        envScene.add(m);
        disposables.push(geo, mat);
      };
      // Enclosure walls (soft architectural gradient around the room)
      const boxGeo = new THREE.BoxGeometry(12, 7, 12);
      const boxMat = new THREE.MeshBasicMaterial({ color: room, side: THREE.BackSide });
      envScene.add(new THREE.Mesh(boxGeo, boxMat));
      disposables.push(boxGeo, boxMat);
      // Warm floor bounce (-Y)
      addPanel(11.6, 0.1, 11.6, 0, -3.4, 0, floor);
      // Bright ceiling bounce & twin overhead softboxes (+Y)
      addPanel(11.6, 0.1, 11.6, 0, 3.4, 0, ceiling);
      addPanel(4.2, 0.12, 2.2, -1.8, 3.25, 0, winCol);
      addPanel(4.2, 0.12, 2.2, 2.2, 3.25, 0, winCol);
      // Large East garden daylight slider softbox (+X)
      addPanel(0.12, 4.4, 7.6, 5.8, 0.3, 0, winCol);
      // Subtle South & West wall bounce fill so perimeter worktops stay evenly luminous
      addPanel(8.5, 3.2, 0.12, 0, 0.8, 5.8, fill);
      addPanel(0.12, 3.2, 8.5, -5.8, 0.8, 0, fill);
      addPanel(8.5, 3.2, 0.12, 0, 0.8, -5.8, fill);

      const rt = pmrem.fromScene(envScene, 0.04);
      for (const d of disposables) d.dispose();
      return rt.texture;
    };

    this.envMaps = {
      day: bake({
        room: "#737b84",
        ceiling: "#c6ced6",
        window: "#f2f7fc",
        fill: "#8b949e",
        floor: "#6b5f53",
      }),
      dim: bake({
        room: "#383028",
        ceiling: "#695642",
        window: "#ffcf94",
        fill: "#524438",
        floor: "#362d25",
      }),
      night: bake({
        room: "#161a20",
        ceiling: "#222831",
        window: "#2d3644",
        fill: "#1c212a",
        floor: "#14171c",
      }),
    };
    pmrem.dispose();
    // Do NOT set scene.environment globally — applying IBL to walls/floors/cabinets washes out room colours!
    // Instead, attach activeEnvMap strictly to reflective metallic & mirror materials.
    this.activeEnvMap = this.envMaps.day;
    this.reflectiveMaterials = [];
  }

  _trackReflective(mat) {
    if (this.activeEnvMap) mat.envMap = this.activeEnvMap;
    this.reflectiveMaterials.push(mat);
    return mat;
  }

  _buildCeilingDownlights() {
    // 12 recessed architectural ceiling downlights (visible when orbiting below parallel!)
    const rimMat = new THREE.MeshStandardMaterial({ color: "#cbd5e1", metalness: 0.7, roughness: 0.3 });
    const xs = [1.15, 2.15, 3.25, 4.55];
    const zs = [0.95, 2.05, 3.15];
    for (const x of xs) {
      for (const z of zs) {
        if (x < 1.2 && z < 1.2) continue;
        const bulbMat = new THREE.MeshStandardMaterial({
          color: "#fffbeb", emissive: "#fff3c4", emissiveIntensity: 1.5, roughness: 0.2,
        });
        const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.015, 16), rimMat);
        rim.position.set(x, 2.72, z);
        const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.018, 16), bulbMat);
        bulb.position.set(x, 2.715, z);
        this.ceilingGroup.add(rim, bulb);
        this.ceilingSpots.push(bulbMat);
      }
    }
  }

  _applyLighting() {
    const sun = this.options.sunOn;
    const spotsOn = !!this.options.spotsOn;
    const spotsInt = spotsOn ? (this.options.spotsIntensity ?? 1.0) : 0.0;
    const spotsWarm = !!this.options.spotsWarm;
    const pendantsOn = !!this.options.pendantsOn;
    const pendInt = pendantsOn ? (this.options.pendantsIntensity ?? 0.85) : 0.0;
    const panelOn = !!this.options.panelOn && this.options.panelMode !== "off";
    const panelWarm = this.options.panelMode === "warm";
    const coveOn = !!this.options.coveOn;

    const anyWarmMood = !spotsOn && (pendantsOn || coveOn || (panelOn && panelWarm));
    const anyArtificial = spotsOn || pendantsOn || panelOn || coveOn;

    this.scene.background = new THREE.Color(sun ? "#1b2430" : (anyWarmMood ? "#0e0c0b" : "#0a0d13"));
    if (this.envMaps) {
      this.activeEnvMap = (sun || (spotsOn && spotsInt >= 0.7))
        ? this.envMaps.day
        : (anyArtificial ? this.envMaps.dim : this.envMaps.night);
      for (const m of this.reflectiveMaterials) {
        m.envMap = this.activeEnvMap;
        m.needsUpdate = true;
      }
    }

    // Daylight sun & bounce
    this.sunLight.intensity = sun ? 1.40 : 0.0;
    this.gardenFill.intensity = sun ? 1.15 : 0.0;
    this.daylightBounce.intensity = sun ? 0.85 : (spotsOn ? 0.35 * spotsInt : (anyWarmMood ? 0.14 : 0.0));
    this.hemiLight.groundColor.set(sun ? "#d6ccc0" : (anyWarmMood ? "#6a4c32" : (anyArtificial ? "#6c645a" : "#1a1e24")));
    this.hemiLight.intensity = sun ? 0.95 : (spotsOn ? 0.34 * spotsInt : (anyWarmMood ? 0.22 : 0.10));

    // Circuit 1: Ceiling 4000K/3000K Recessed Downlights + Under-Cabinet / Canopy Task Strips
    const spotCol = spotsWarm ? "#ffebd2" : "#f4f8ff";
    const ptIntensity = spotsOn ? 1.15 * spotsInt : 0.0;
    for (const pl of this.roomLights) {
      pl.intensity = ptIntensity;
      pl.color.set(spotCol);
    }
    const spotEmissive = spotsOn ? 2.2 * spotsInt : 0.0;
    for (const m of this.ceilingSpots) {
      m.emissive.set(spotCol);
      m.emissiveIntensity = spotEmissive;
    }
    for (const tm of this.taskStripMeshes) {
      tm.emissive.set(spotCol);
      tm.emissiveIntensity = spotsOn ? 2.0 * spotsInt : 0.0;
    }
    for (const tl of this.taskStripLights) {
      tl.color.set(spotCol);
      tl.intensity = spotsOn ? 0.95 * spotsInt : 0.0;
    }

    // Circuit 2: Trio of Smoked-Glass Rise-and-Fall Recoil Pendants (2000K-2700K Dim-to-Warm)
    const pendCol = (!spotsOn || spotsWarm) ? "#ffbb66" : "#ffdba8";
    const pendRingCol = (!spotsOn || spotsWarm) ? "#ffaa44" : "#ffd28a";
    this._updatePendantHeights();
    for (const p of this.pendantRefs) {
      const isEastRecoiled = p.autoHighWhenClosed && this.extensionT < 0.35 && this.options.pendantDrop === "low";
      const localOn = pendantsOn && !isEastRecoiled;
      p.haloMat.emissive.set(pendRingCol);
      p.haloMat.emissiveIntensity = localOn ? (2.6 * pendInt) : 0.0;
      p.bulbMat.emissive.set(pendCol);
      p.bulbMat.emissiveIntensity = localOn ? (2.2 * pendInt) : 0.0;
      p.light.color.set(pendCol);
      p.light.intensity = localOn ? (1.65 * pendInt) : 0.0;
    }

    // Circuit 3: Vertical North Wall LED Panel (4000K Softbox vs 2200K Warm Amber)
    const panelCol = panelWarm ? "#ffb566" : "#f7fbff";
    const panelEmissive = !panelOn ? 0.0 : (panelWarm ? 0.65 : 1.75);
    const panelLightInt = !panelOn ? 0.0 : (panelWarm ? 0.55 : 1.10);
    for (const pm of this.ledPanelMeshes) {
      pm.emissive.set(panelCol);
      pm.emissiveIntensity = panelEmissive;
    }
    for (const pl of this.ledPanelLights) {
      pl.intensity = panelLightInt;
      pl.color.set(panelCol);
    }

    // Circuit 4: Low-Level Warm 2200K Grazing (Island Plinth + RSJ Ceiling Cove + Stained Glass Reveals + Patio Uplights)
    const coveCol = "#ffad55";
    for (const cm of this.coveMeshes) {
      cm.emissive.set(coveCol);
      cm.emissiveIntensity = coveOn ? 2.2 : 0.0;
    }
    for (const cl of this.coveLights) {
      cl.color.set(coveCol);
      cl.intensity = coveOn ? (cl.userData.baseIntensity || 0.85) : 0.0;
    }
  }

  _updatePendantHeights() {
    const ceilH = this.data?.meta?.ceilingHeight || 2.73;
    for (const p of this.pendantRefs) {
      const high = this.options.pendantDrop === "high" || (p.autoHighWhenClosed && this.extensionT < 0.35);
      const targetGlobeBot = high ? 2.22 : 1.66;
      const globeCenterY = targetGlobeBot + p.globeR;
      const collarTopY = globeCenterY + p.globeR + 0.095;
      p.fixtureGroup.position.y = globeCenterY - p.baseZ;

      const roseBotY = ceilH - 0.032;
      const cordLen = Math.max(0.10, roseBotY - collarTopY);
      p.cordMesh.position.y = collarTopY - p.baseZ;
      p.cordMesh.scale.y = cordLen;
    }
  }

  applyLightingScene(sceneName) {
    this.options.lightMode = sceneName;
    if (sceneName === "chef") {
      this.options.spotsOn = true;
      this.options.spotsIntensity = 1.0;
      this.options.spotsWarm = false;
      this.options.pendantsOn = false;
      this.options.pendantsIntensity = 0.0;
      this.options.pendantDrop = "high";
      this.options.panelOn = true;
      this.options.panelMode = "bright";
      this.options.coveOn = false;
    } else if (sceneName === "everyday") {
      this.options.spotsOn = true;
      this.options.spotsIntensity = 0.45;
      this.options.spotsWarm = true;
      this.options.pendantsOn = true;
      this.options.pendantsIntensity = 0.80;
      this.options.pendantDrop = "low";
      this.options.panelOn = true;
      this.options.panelMode = "warm";
      this.options.coveOn = true;
    } else if (sceneName === "cosy") {
      this.options.spotsOn = false;
      this.options.spotsIntensity = 0.0;
      this.options.spotsWarm = true;
      this.options.pendantsOn = true;
      this.options.pendantsIntensity = 0.95;
      this.options.pendantDrop = "low";
      this.options.panelOn = true;
      this.options.panelMode = "warm";
      this.options.coveOn = true;
    } else {
      this.options.spotsOn = false;
      this.options.spotsIntensity = 0.0;
      this.options.pendantsOn = false;
      this.options.pendantsIntensity = 0.0;
      this.options.panelOn = false;
      this.options.panelMode = "off";
      this.options.coveOn = false;
    }
    this._applyLighting();
  }

  _buildGardenBackdrop() {
    // Lawn ground plane below lowered sandstone decking (-0.34m) + South & North garden boundary walls + full custom sandstone decking
    const deckY = -0.34; // Two 170mm steps down from kitchen FFL (0.00m)

    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.MeshStandardMaterial({ color: "#3d5438", roughness: 0.95 })
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(7.5, deckY - 0.04, 0.8);
    lawn.receiveShadow = true;
    this.envGroup.add(lawn);

    // Full beige sandstone decking polygon matching architectural site plan (extending North to y=-4.10m & South to y=5.24m)
    const deckPts = [
      [5.44, 5.24],
      [5.44, -0.45],
      [6.30, -0.45],
      [6.30, -3.20],
      [5.44, -3.20],
      [5.44, -4.10],
      [9.25, -4.10],
      [9.25, -0.75],
      [8.65, -0.55],
      [8.55, 0.45],
      [8.30, 1.85],
      [8.05, 3.35],
      [8.15, 5.24],
    ];
    const deckShape = new THREE.Shape();
    deckPts.forEach(([x, y], i) => {
      if (i === 0) deckShape.moveTo(x, -y);
      else deckShape.lineTo(x, -y);
    });
    deckShape.closePath();

    const sandTex = makeSandstoneTexture();
    sandTex.repeat.set(0.45, 0.45);
    const sandMat = new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.86 });
    const deckGeo = new THREE.ExtrudeGeometry(deckShape, { depth: 0.12, bevelEnabled: false });
    const deckMesh = new THREE.Mesh(deckGeo, sandMat);
    deckMesh.rotation.x = -Math.PI / 2;
    deckMesh.position.y = deckY - 0.12;
    deckMesh.receiveShadow = true;
    this.envGroup.add(deckMesh);

    // Subtle exterior render volume for adjacent North bay projection (x=5.44..6.30, y=-3.20..-0.45)
    const bayMat = new THREE.MeshStandardMaterial({ color: "#e8e4da", roughness: 0.9, transparent: true, opacity: 0.55 });
    const bayMesh = new THREE.Mesh(new THREE.BoxGeometry(0.86, 2.75, 2.75), bayMat);
    bayMesh.position.set(5.87, 1.10, -1.825);
    this.envGroup.add(bayMesh);

    // Low curved sandstone garden retaining wall along East edge of decking
    const retMat = new THREE.MeshStandardMaterial({ color: "#b5a895", roughness: 0.9 });
    const eastSegs = [
      [9.25, -4.10, 9.25, -0.75],
      [8.55, 0.45, 8.30, 1.85],
      [8.30, 1.85, 8.05, 3.35],
      [8.05, 3.35, 8.15, 5.24],
    ];
    for (const [x1, y1, x2, y2] of eastSegs) {
      const len = Math.hypot(x2 - x1, y2 - y1);
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const wMesh = new THREE.Mesh(new THREE.BoxGeometry(len, 0.42, 0.20), retMat);
      wMesh.position.set((x1 + x2) / 2, deckY + 0.21, (y1 + y2) / 2);
      wMesh.rotation.y = -ang;
      wMesh.castShadow = true;
      wMesh.receiveShadow = true;
      this.envGroup.add(wMesh);
    }

    // South Garden Boundary Wall (y = 5.30m) & North Boundary Wall (y = -4.18m)
    const wallMat = new THREE.MeshStandardMaterial({ color: "#6e655c", roughness: 0.9 });
    const southWall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.85, 0.22), wallMat);
    southWall.position.set(7.4, deckY + 0.92, 5.34);
    southWall.castShadow = true;
    southWall.receiveShadow = true;
    this.envGroup.add(southWall);

    const northWall = new THREE.Mesh(new THREE.BoxGeometry(4.1, 1.65, 0.18), wallMat);
    northWall.position.set(7.35, deckY + 0.82, -4.18);
    northWall.receiveShadow = true;
    this.envGroup.add(northWall);
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _initEvents() {
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const floorHit = new THREE.Vector3();
    let downPos = null;

    this.pinsGroup = new THREE.Group();
    this.scene.add(this.pinsGroup);

    const raycastCoord = (clientX, clientY) => {
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, this.camera);
      const targets = [
        ...this.itemsGroup.children.filter((c) => c.visible),
        ...(this.roomGroup ? this.roomGroup.children.filter((c) => c.visible) : []),
      ];
      const hits = raycaster.intersectObjects(targets, true);
      if (hits.length > 0) {
        const p = hits[0].point;
        return { x: p.x, y: p.z, z: Math.max(0, p.y) };
      }
      if (raycaster.ray.intersectPlane(floorPlane, floorHit)) {
        return { x: floorHit.x, y: floorHit.z, z: 0 };
      }
      return null;
    };

    this.renderer.domElement.addEventListener("pointermove", (e) => {
      if (downPos) return; // skip while orbiting
      const pt = raycastCoord(e.clientX, e.clientY);
      if (pt) this.cb.onHoverCoord3D?.(pt);
    });

    this.renderer.domElement.addEventListener("pointerdown", (e) => {
      downPos = { x: e.clientX, y: e.clientY, shift: e.shiftKey };
    });

    this.renderer.domElement.addEventListener("pointerup", (e) => {
      if (!downPos) return;
      const dist = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      const wasShift = downPos.shift || e.shiftKey;
      downPos = null;
      if (dist > 6) return; // was an orbit drag

      if (wasShift) {
        const pt = raycastCoord(e.clientX, e.clientY);
        if (pt) this.cb.onPinCoord?.(pt);
        return;
      }

      const rect = this.renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, this.camera);
      const hits = raycaster.intersectObjects(this.itemsGroup.children.filter((c) => c.visible), true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && !obj.userData.itemId) obj = obj.parent;
        if (obj?.userData.itemId) {
          this.setSelected(obj.userData.itemId);
          this.cb.onSelect?.(obj.userData.itemId);
          return;
        }
      }
      this.setSelected(null);
      this.cb.onSelect?.(null);
    });
  }

  setPins(pins) {
    if (!this.pinsGroup) return;
    while (this.pinsGroup.children.length) {
      this.pinsGroup.remove(this.pinsGroup.children[0]);
    }
    const sphereGeo = new THREE.SphereGeometry(0.055, 16, 12);
    const stemGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 8);
    const pinMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.45, roughness: 0.3 });
    for (const pin of pins) {
      const zH = Math.max(0.15, pin.z !== null && pin.z !== undefined ? pin.z : 0.92);
      const stem = new THREE.Mesh(stemGeo, pinMat);
      stem.scale.set(1, zH, 1);
      stem.position.set(pin.x, zH / 2, pin.y);
      this.pinsGroup.add(stem);
      const head = new THREE.Mesh(sphereGeo, pinMat);
      head.position.set(pin.x, zH, pin.y);
      this.pinsGroup.add(head);
    }
  }

  setData(data) {
    this.data = data;
    this._rebuildRoom();
    this._rebuildItems();
    this._updateSelectionHighlight();
  }

  setOption(key, val) {
    this.options[key] = val;
    if (key === "showGrid") this.gridHelper.visible = val;
    if (key === "showWallCabs") {
      for (const [, grp] of this.itemMeshes) {
        if (grp.userData.category === "wall_cabinet") {
          grp.visible = val;
        }
      }
    }
    if (key === "showExtras") {
      for (const [, grp] of this.itemMeshes) {
        if (grp.userData.isExtra) grp.visible = val;
      }
    }
    if (key === "cornerOpen") {
      for (const [, grp] of this.itemMeshes) {
        if (grp.userData.bifoldLeaf1 && grp.userData.bifoldLeaf2) {
          // 2-part bi-fold corner door: Leaf 1 swings out 95°, Leaf 2 folds back 155° against Leaf 1
          grp.userData.bifoldLeaf1.rotation.y = val ? -Math.PI * 0.52 : 0;
          grp.userData.bifoldLeaf2.rotation.y = val ? Math.PI * 0.86 : 0;
        }
        if (grp.userData.cornerCarousel) {
          grp.userData.cornerCarousel.rotation.y = val ? Math.PI * 0.35 : 0;
        }
        if (grp.userData.cornerDoorPivot) {
          grp.userData.cornerDoorPivot.rotation.y = val ? -Math.PI * 0.58 : 0;
        }
        if (grp.userData.cornerTrays) {
          grp.userData.cornerTrays.position.z = val ? -0.32 : 0;
        }
      }
    }
    if (["sunOn", "lightMode", "spotsOn", "spotsIntensity", "spotsWarm", "pendantsOn", "pendantsIntensity", "pendantDrop", "panelOn", "panelMode", "coveOn"].includes(key)) {
      this._applyLighting();
    }
    if (key === "cutawayWalls" && !val) {
      for (const wg of this.wallGroups) wg.upperGroup.visible = true;
    }
  }

  setSelected(id) {
    this.selectedId = id;
    this._updateSelectionHighlight();
  }

  setExtension(t) {
    this.extensionT = Math.max(0, Math.min(1, Number(t) || 0));
    for (const [, grp] of this.itemMeshes) {
      const item = grp.userData.itemRef;
      if (!item || !item.kinetic) continue;
      const k = resolveKineticItem(item, this.extensionT);
      grp.position.set(k.cx, k.z, k.cy);
      grp.rotation.y = -THREE.MathUtils.degToRad(k.rot);
      grp.scale.x = k.scaleX;
      const extraOk = !grp.userData.isExtra || this.options.showExtras;
      grp.visible = k.visible && extraOk;
      if (grp.userData.recessedLeg) {
        grp.userData.recessedLeg.visible = this.extensionT > 0.03;
      }
    }
    this._applyLighting();
  }

  updateItemTransform(item) {
    const grp = this.itemMeshes.get(item.id);
    if (!grp) return;
    grp.position.set(item.cx, item.z || 0, item.cy);
    grp.rotation.y = -THREE.MathUtils.degToRad(item.rot || 0);
    this._updateSelectionHighlight();
  }

  setCameraPreset(preset) {
    const H = 1.62;
    if (preset === "orbit") {
      this.camera.position.set(5.8, 6.4, -1.4);
      this.controls.target.set(2.85, 0.85, 2.25);
    } else if (preset === "entry") {
      this.options.cutawayWalls = false;
      this.camera.position.set(1.35, H, 0.55);
      this.controls.target.set(4.1, 1.15, 2.35);
    } else if (preset === "patio") {
      this.options.cutawayWalls = false;
      this.camera.position.set(5.05, H, 1.95);
      this.controls.target.set(1.25, 1.1, 2.55);
    } else if (preset === "cook") {
      this.options.cutawayWalls = false;
      this.camera.position.set(1.15, H, 2.65);
      this.controls.target.set(4.3, 1.15, 1.95);
    } else if (preset === "top") {
      this.camera.position.set(2.7, 8.8, 2.25);
      this.controls.target.set(2.7, 0.0, 2.05);
    }
    this.controls.update();
    if (!this.options.cutawayWalls) {
      for (const wg of this.wallGroups) wg.upperGroup.visible = true;
    }
  }

  _clearGroup(grp) {
    while (grp.children.length > 0) {
      const child = grp.children[0];
      grp.remove(child);
      child.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose();
        }
      });
    }
  }

  _activeRoom() {
    const v = this.data?.variants?.[this.data?.activeVariant];
    return v?.room || this.data?.room;
  }

  _rebuildRoom() {
    this._clearGroup(this.roomGroup);
    this.wallGroups = [];

    const variant = this.data?.variants?.[this.data?.activeVariant];
    const pal = variant?.palette || {};
    const room = this._activeRoom();
    const poly = room.polygon;
    const H = this.data.meta?.ceilingHeight || 2.70;
    const wallT = (room.wallThickness || 0.24) * 0.72;
    const wallColor = pal.wallColor || this.data.meta?.wallColor || "#e7e8cf";

    // Compute room center
    const xs = poly.map((p) => p[0]);
    const ys = poly.map((p) => p[1]);
    this.roomCenter.set(
      (Math.min(...xs) + Math.max(...xs)) / 2,
      H * 0.42,
      (Math.min(...ys) + Math.max(...ys)) / 2
    );

    // Floor shape in (x, -y) plane so rotateX(-PI/2) maps shape (x, y_shape) -> world (x, 0, -y_shape) = (x, 0, y)!
    const shape = new THREE.Shape();
    poly.forEach(([x, y], i) => {
      if (i === 0) shape.moveTo(x, -y);
      else shape.lineTo(x, -y);
    });
    shape.closePath();

    const floorGeo = new THREE.ShapeGeometry(shape);
    const fCol = pal.floorColor || this.data.meta?.floorColor || "#36383b";
    const groutCol = pal.groutColor || "#242629";
    const tileTex = makeFloorTexture(pal, fCol, groutCol);
    const tileSize = pal.floorTileSize || this.data.meta?.floorTileSize || 0.45;
    const aspect = (tileTex.image && tileTex.image.height) ? (tileTex.image.width / tileTex.image.height) : 1;
    tileTex.repeat.set(1 / tileSize, aspect / tileSize);
    const floorMat = new THREE.MeshStandardMaterial({
      map: tileTex,
      roughness: pal.floorRoughness !== undefined ? pal.floorRoughness : 0.68,
      metalness: pal.floorMetalness || 0.04,
      side: THREE.DoubleSide,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = 0.0;
    floorMesh.receiveShadow = true;
    this.roomGroup.add(floorMesh);

    // Render architectural splashbacks (brushed stainless, toughened glass, or matching stone)
    if (pal?.splashback && variant?.items) {
      const sb = pal.splashback;
      let mat;
      if (sb.style === "stainless") {
        mat = this._trackReflective(new THREE.MeshStandardMaterial({ color: sb.color || "#cfd6de", metalness: 0.78, roughness: 0.30, envMapIntensity: 0.92 }));
      } else if (sb.style === "glass") {
        mat = new THREE.MeshStandardMaterial({ color: sb.color || "#dbe4ec", metalness: 0.16, roughness: 0.06 });
      } else {
        mat = new THREE.MeshStandardMaterial({ color: sb.color || "#ece6dc", metalness: 0.04, roughness: 0.36 });
      }

      const addPanel = (w, h, d, cx, cy, cz) => {
        if (w <= 0.05 || h <= 0.05) return;
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(cx, cy, cz);
        m.receiveShadow = true;
        this.roomGroup.add(m);
      };

      const southTalls = variant.items.filter((it) => it.category === "tall_cabinet" && it.cy > 3.2);
      const hasTallAt = (x0, x1) =>
        southTalls.some((t) => {
          const tx0 = t.cx - t.w / 2 + 0.04;
          const tx1 = t.cx + t.w / 2 - 0.04;
          return Math.max(x0, tx0) < Math.min(x1, tx1);
        });

      // 1. West wall splashback (behind sink/cook run, starting right after West tall unit up to y = 4.00)
      const westTalls = variant.items.filter((it) => it.category === "tall_cabinet" && it.cx < 0.8 && it.cy < 3.0);
      const westStartY = westTalls.length ? Math.max(...westTalls.map((t) => t.cy + t.w / 2)) : 1.09;
      const westLen = Math.max(0, 3.99 - westStartY);
      if (westLen > 0.2) {
        addPanel(0.014, 0.95, westLen, 0.012, 0.90 + 0.475, westStartY + westLen / 2);
      }

      // 2. South wall — full wrap across SW pier, both alcoves, centre pier, AND all four 10cm alcove return walls!
      if (sb.fullAlcoveWrap) {
        // SW corner pier (x=0.00..0.23, y=3.992): 76cm full splashback
        addPanel(0.23, 0.76, 0.014, 0.115, 0.90 + 0.38, 3.992);
        // 10cm Alcove Return #1 (x=0.23, y=4.00..4.10): 38cm up to West window sill (1.28m)
        addPanel(0.014, 0.38, 0.105, 0.234, 0.90 + 0.19, 4.048);
        // Under West stained-glass window (x=0.23..0.785, y=4.090): 38cm right up to sill
        addPanel(0.555, 0.38, 0.014, 0.508, 0.90 + 0.19, 4.090);
        // Solid West alcove wall East of West window (x=0.785..1.48, y=4.090): full 76cm splashback!
        addPanel(0.695, 0.76, 0.014, 1.132, 0.90 + 0.38, 4.090);
        // 10cm Alcove Return #2 (x=1.48, y=4.00..4.10): full 76cm splashback!
        addPanel(0.014, 0.76, 0.105, 1.474, 0.90 + 0.38, 4.048);
        // Protruding pier between windows (x=1.48..1.90, y=3.992): full 76cm splashback!
        addPanel(0.42, 0.76, 0.014, 1.690, 0.90 + 0.38, 3.992);
        // 10cm Alcove Return #3 (x=1.90, y=4.00..4.10): 38cm up to East window sill (1.28m)
        addPanel(0.014, 0.38, 0.105, 1.906, 0.90 + 0.19, 4.048);
        // Under East stained-glass window (x=1.90..2.53, y=4.090): 38cm right up to sill
        addPanel(0.63, 0.38, 0.014, 2.215, 0.90 + 0.19, 4.090);
      } else {
        // South wall under stained-glass windows (x = 0.00..2.53): 38cm upstand stopping dead-flush at sill 1.28m
        addPanel(0.23, 0.38, 0.014, 0.115, 1.09, 3.992);
        addPanel(1.25, 0.38, 0.014, 0.855, 1.09, 4.090);
        addPanel(0.42, 0.38, 0.014, 1.690, 1.09, 3.992);
        addPanel(0.63, 0.38, 0.014, 2.215, 1.09, 4.090);
      }

      // 3. South deep alcove east of East stained-glass window (x = 2.53..4.225, y = 4.090): full 76cm splashback where no tall unit
      const segs = [];
      let cur = 2.53;
      const sortedTalls = southTalls
        .map((t) => [Math.max(2.53, t.cx - t.w / 2), Math.min(4.225, t.cx + t.w / 2)])
        .filter(([a, b]) => b > a)
        .sort((a, b) => a[0] - b[0]);
      for (const [a, b] of sortedTalls) {
        if (a > cur + 0.05) segs.push([cur, a]);
        cur = Math.max(cur, b);
      }
      if (4.225 > cur + 0.05) segs.push([cur, 4.225]);
      for (const [a, b] of segs) {
        addPanel(b - a, 0.76, 0.014, (a + b) / 2, 0.90 + 0.38, 4.090);
      }

      // 10cm Alcove Return #4 (x=4.225, y=4.00..4.10): full 76cm splashback!
      if (sb.fullAlcoveWrap && !hasTallAt(4.20, 4.30)) {
        addPanel(0.014, 0.76, 0.105, 4.219, 0.90 + 0.38, 4.048);
      }

      // 4. SE return wall (x = 4.225..5.125, y = 3.992): full 76cm splashback if no tall pantry/oven tower there
      if (!hasTallAt(4.25, 5.10)) {
        addPanel(0.90, 0.76, 0.014, 4.675, 0.90 + 0.38, 3.992);
      }
    }

    // Subtle sub-floor slab thickness (extends down to lowered deck level -0.34m so kitchen plinth sits solid!)
    const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.36, bevelEnabled: false });
    const slabMesh = new THREE.Mesh(slabGeo, new THREE.MeshStandardMaterial({ color: "#3b3f46", roughness: 0.9 }));
    slabMesh.rotation.x = Math.PI / 2;
    slabMesh.position.y = -0.002;
    this.roomGroup.add(slabMesh);

    // Variant-aware exterior sandstone steps down from kitchen doors (0.00m -> -0.17m -> -0.34m deck!)
    const isBaseline = this.data?.activeVariant === "existing";
    const stepMat = new THREE.MeshStandardMaterial({ map: makeSandstoneTexture(), roughness: 0.82 });
    const riserMat = new THREE.MeshStandardMaterial({ color: "#b6a996", roughness: 0.9 });
    if (isBaseline) {
      // Existing single-door stepped landing at y = 2.48 .. 3.58 (0.00m -> -0.17m -> -0.34m deck)
      const s1 = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.17, 1.06), stepMat);
      s1.position.set(5.68, -0.255, 3.03);
      s1.castShadow = true;
      s1.receiveShadow = true;
      const s2 = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.04, 1.28), riserMat);
      s2.position.set(5.86, -0.32, 3.03);
      s2.receiveShadow = true;
      this.roomGroup.add(s1, s2);
    } else if (this.data?.activeVariant !== "blank_shell_extension") {
      // Prospective designs: Full-width double sandstone step down across entire 3.05m minimal glass slider (y = 0.42 .. 3.55)!
      const tread1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.225, 3.16), stepMat);
      tread1.position.set(5.65, -0.34 + 0.1125, 1.985);
      tread1.castShadow = true;
      tread1.receiveShadow = true;
      const tread2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 3.16), stepMat);
      tread2.position.set(6.07, -0.34 + 0.055, 1.985);
      tread2.castShadow = true;
      tread2.receiveShadow = true;
      this.roomGroup.add(tread1, tread2);
    }

    // Interior painted ceiling slab: same -PI/2 rotation as floor so it aligns 100% over (0..5.44, 0..4.06),
    // with BackSide facing downward into the room (invisible from above, clearly visible from parallel/below!)
    const ceilCol = pal.ceilingColor || "#f5f4f0";
    const ceilMat = new THREE.MeshStandardMaterial({
      color: ceilCol,
      roughness: 0.88,
      metalness: 0.0,
      side: THREE.BackSide,
    });
    const ceilMesh = new THREE.Mesh(floorGeo, ceilMat);
    ceilMesh.rotation.x = -Math.PI / 2;
    ceilMesh.position.y = H;
    this.roomGroup.add(ceilMesh);

    // Wall materials (supports per-direction accent wall colors!)
    const wallMat = new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.88 });
    const wallMatN = pal.wallNorth ? new THREE.MeshStandardMaterial({ color: pal.wallNorth, roughness: 0.86 }) : wallMat;
    const wallMatS = pal.wallSouth ? new THREE.MeshStandardMaterial({ color: pal.wallSouth, roughness: 0.86 }) : wallMat;
    const wallMatW = pal.wallWest ? new THREE.MeshStandardMaterial({ color: pal.wallWest, roughness: 0.86 }) : wallMat;
    const stubMat = new THREE.MeshStandardMaterial({ color: "#64748b", roughness: 0.85 });
    const skirtMat = new THREE.MeshStandardMaterial({ color: pal.skirtingColor || "#3d4044", roughness: 0.72 });
    const frameMat = new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.35 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: "#a8d8f0",
      transparent: true,
      opacity: 0.28,
      roughness: 0.08,
      metalness: 0.05,
      side: THREE.DoubleSide,
    });
    const stainedGlassMat = new THREE.MeshStandardMaterial({
      map: makeStainedGlassTexture(),
      emissive: "#60a5fa",
      emissiveMap: makeStainedGlassTexture(),
      emissiveIntensity: 0.35,
      roughness: 0.2,
      side: THREE.DoubleSide,
    });

    const openings = room.openings || [];

    // Build each wall edge
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      const dx = x2 - x1;
      const dy = y2 - y1;
      const L = Math.hypot(dx, dy);
      if (L < 0.005) continue;

      const ux = dx / L;
      const uy = dy / L;
      // Outward normal for clockwise polygon in (x, y)
      const nx = uy;
      const ny = -ux;
      const angleY = -Math.atan2(dy, dx);

      // Find openings collinear with this edge
      const edgeOpenings = [];
      for (const op of openings) {
        // Distance of op endpoints to line
        const d1 = Math.abs((op.x1 - x1) * nx + (op.y1 - y1) * ny);
        const d2 = Math.abs((op.x2 - x1) * nx + (op.y2 - y1) * ny);
        if (d1 < 0.04 && d2 < 0.04) {
          let t1 = (op.x1 - x1) * ux + (op.y1 - y1) * uy;
          let t2 = (op.x2 - x1) * ux + (op.y2 - y1) * uy;
          if (t1 > t2) [t1, t2] = [t2, t1];
          t1 = Math.max(0, t1);
          t2 = Math.min(L, t2);
          if (t2 - t1 > 0.05) {
            edgeOpenings.push({ t1, t2, op });
          }
        }
      }
      edgeOpenings.sort((a, b) => a.t1 - b.t1);

      const wallRoot = new THREE.Group();
      const upperGroup = new THREE.Group();
      const stubGroup = new THREE.Group();
      wallRoot.add(stubGroup, upperGroup);

      const addWallBlock = (tStart, tEnd, yBot, yTop, targetGroup, mat = null, thick = wallT) => {
        const segLen = tEnd - tStart;
        const segH = yTop - yBot;
        if (segLen < 0.004 || segH < 0.004) return;
        const midT = (tStart + tEnd) / 2;
        const resolvedMat = mat || (ny < -0.5 ? wallMatN : (ny > 0.5 ? wallMatS : (nx < -0.5 ? wallMatW : wallMat)));
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(segLen + 0.006, segH, thick), resolvedMat);
        // Position shifted outward by thick/2 so inner face sits cleanly on polygon edge
        const cx = x1 + ux * midT + nx * (thick / 2);
        const cz = y1 + uy * midT + ny * (thick / 2);
        mesh.position.set(cx, (yBot + yTop) / 2, cz);
        mesh.rotation.y = angleY;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        targetGroup.add(mesh);
      };

      // Low 10cm architectural stub (always visible even in cutaway!)
      let cursor = 0;
      for (const { t1, t2, op } of edgeOpenings) {
        if (t1 > cursor + 0.005) {
          addWallBlock(cursor, t1, 0, 0.1, stubGroup, stubMat);
          addWallBlock(cursor, t1, 0.1, H, upperGroup, null);
          // Skirting board on interior face
          addWallBlock(cursor, t1, 0, 0.11, upperGroup, skirtMat, 0.018);
        }

        const sill = op.sillHeight || 0;
        const opTop = Math.min(H, sill + (op.height || 2.05));
        if (sill > 0.02) {
          addWallBlock(t1, t2, 0, Math.min(0.1, sill), stubGroup, stubMat);
          addWallBlock(t1, t2, Math.min(0.1, sill), sill, upperGroup, null);
          addWallBlock(t1, t2, 0, 0.11, upperGroup, skirtMat, 0.018);
        }
        if (opTop < H - 0.01) {
          addWallBlock(t1, t2, opTop, H, upperGroup, null);
        }

        // Frame & glazing inside opening
        const midT = (t1 + t2) / 2;
        const opW = t2 - t1;
        const opH = opTop - sill;
        const frameGroup = new THREE.Group();
        frameGroup.position.set(
          x1 + ux * midT + nx * (wallT * 0.45),
          sill + opH / 2,
          y1 + uy * midT + ny * (wallT * 0.45)
        );
        frameGroup.rotation.y = angleY;

        const isMinimal = op.type === "minimal_slider" || op.thinFrame;
        const ft = isMinimal ? 0.022 : 0.055; // ultra-discrete 22mm frame for minimal glass / thin-frame doors
        const fd = isMinimal ? 0.045 : wallT * 0.65;
        const activeFrameMat = (op.type === "bifold_door" || op.type === "sliding_glass" || isMinimal)
          ? new THREE.MeshStandardMaterial({ color: "#262c33", roughness: 0.35, metalness: 0.4 })
          : frameMat;
        // Top, bottom, left, right frame bars
        const topBar = new THREE.Mesh(new THREE.BoxGeometry(opW, ft, fd), activeFrameMat);
        topBar.position.y = opH / 2 - ft / 2;
        const botBar = new THREE.Mesh(new THREE.BoxGeometry(opW, ft * 0.5, fd), activeFrameMat);
        botBar.position.y = -opH / 2 + ft * 0.25;
        frameGroup.add(topBar, botBar);

        if (op.type === "minimal_slider") {
          // Architectural 2-panel minimal-frame maximum-glass slider (22mm ultra-slim center interlock!)
          const leftBar = new THREE.Mesh(new THREE.BoxGeometry(ft, opH, fd), activeFrameMat);
          leftBar.position.x = -opW / 2 + ft / 2;
          const rightBar = new THREE.Mesh(new THREE.BoxGeometry(ft, opH, fd), activeFrameMat);
          rightBar.position.x = opW / 2 - ft / 2;
          const centerInterlock = new THREE.Mesh(new THREE.BoxGeometry(0.022, opH, fd * 0.85), activeFrameMat);
          const glass = new THREE.Mesh(new THREE.PlaneGeometry(opW - ft * 1.4, opH - ft * 1.2), glassMat);
          frameGroup.add(leftBar, rightBar, centerInterlock, glass);
        } else if (op.type === "sliding_glass") {
          // Architectural openable-corner sliding glass: sleek track + stacked open glass leaves
          const openFrac = op.openFraction ?? 0.52;
          const closedW = opW * (1 - openFrac);
          const panelX = opW / 2 - closedW / 2;
          // Outer post only at closed end (so the openable corner stays completely post-free!)
          const closedPost = new THREE.Mesh(new THREE.BoxGeometry(ft, opH, fd), activeFrameMat);
          closedPost.position.x = opW / 2 - ft / 2;
          const leadStile = new THREE.Mesh(new THREE.BoxGeometry(0.045, opH, fd * 0.55), activeFrameMat);
          leadStile.position.x = panelX - closedW / 2 + 0.022;
          const glass = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(0.1, closedW - 0.06), opH - ft * 1.4), glassMat);
          glass.position.x = panelX;
          frameGroup.add(closedPost, leadStile, glass);
        } else {
          const leftBar = new THREE.Mesh(new THREE.BoxGeometry(ft, opH, fd), activeFrameMat);
          leftBar.position.x = -opW / 2 + ft / 2;
          const rightBar = new THREE.Mesh(new THREE.BoxGeometry(ft, opH, fd), activeFrameMat);
          rightBar.position.x = opW / 2 - ft / 2;
          frameGroup.add(leftBar, rightBar);
        }

        if (op.type === "minimal_slider" || op.type === "sliding_glass") {
          // already built above
        } else if (op.type === "pocket_door") {
          const glass = new THREE.Mesh(new THREE.PlaneGeometry((opW - ft * 1.5) * 0.48, opH - ft * 1.5), glassMat);
          glass.position.x = -opW * 0.24;
          frameGroup.add(glass);
        } else if (op.type === "bifold_door") {
          // 4 slim bi-fold mullions + large openable glass panes
          const panels = op.panels || 4;
          for (let p = 1; p < panels; p++) {
            const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.042, opH - ft, fd * 0.7), activeFrameMat);
            mullion.position.x = -opW / 2 + (p / panels) * opW;
            frameGroup.add(mullion);
          }
          const glass = new THREE.Mesh(new THREE.PlaneGeometry(opW - ft * 1.5, opH - ft * 1.5), glassMat);
          frameGroup.add(glass);
        } else if (op.type === "window" || op.glazed) {
          const mat = op.stainedGlass ? stainedGlassMat : glassMat;
          const glass = new THREE.Mesh(new THREE.PlaneGeometry(opW - ft * 1.8, opH - ft * 1.8), mat);
          frameGroup.add(glass);
        }
        // Subtle door handle for doors
        if (op.type === "door" || op.type === "patio_door") {
          const handle = new THREE.Mesh(
            new THREE.BoxGeometry(0.11, 0.025, fd + 0.07),
            new THREE.MeshStandardMaterial({ color: "#cbd5e1", metalness: 0.7, roughness: 0.25 })
          );
          handle.position.set(opW / 2 - 0.12, -opH / 2 + 1.0, 0);
          frameGroup.add(handle);
        }

        upperGroup.add(frameGroup);
        cursor = t2;
      }

      if (cursor < L - 0.005) {
        addWallBlock(cursor, L, 0, 0.1, stubGroup, stubMat);
        addWallBlock(cursor, L, 0.1, H, upperGroup, null);
        addWallBlock(cursor, L, 0, 0.11, upperGroup, skirtMat, 0.018);
      }

      this.roomGroup.add(wallRoot);
      this.wallGroups.push({
        upperGroup,
        normal: new THREE.Vector3(nx, 0, ny),
        mid: new THREE.Vector3((x1 + x2) / 2, H / 2, (y1 + y2) / 2),
        length: L,
      });
    }
  }

  _rebuildItems() {
    this._clearGroup(this.itemsGroup);
    if (this.reflectiveMaterials) this.reflectiveMaterials = [];
    this.itemMeshes.clear();
    this.ledPanelMeshes = [];
    this.ledPanelLights = [];
    this.pendantRefs = [];
    this.taskStripMeshes = [];
    this.taskStripLights = [];
    this.coveMeshes = [];
    this.coveLights = [];

    const variant = this.data?.variants?.[this.data.activeVariant];
    if (!variant) return;

    for (const item of variant.items) {
      const grp = this._buildItemMesh(item);
      grp.position.set(item.cx, item.z || 0, item.cy);
      grp.rotation.y = -THREE.MathUtils.degToRad(item.rot || 0);
      const isExtra =
        !!item.isExtra ||
        item.category === "seating" ||
        ["chair", "counter_chair", "lounge_counter_chair", "stool"].includes(item.subType);
      grp.userData.itemId = item.id;
      grp.userData.itemRef = item;
      grp.userData.category = item.category;
      grp.userData.isExtra = isExtra;
      if (item.category === "wall_cabinet") {
        grp.visible = this.options.showWallCabs;
      }
      if (isExtra) {
        grp.visible = this.options.showExtras;
      }
      if (item.kinetic) {
        const k = resolveKineticItem(item, this.extensionT);
        grp.position.set(k.cx, k.z, k.cy);
        grp.rotation.y = -THREE.MathUtils.degToRad(k.rot);
        grp.scale.x = k.scaleX;
        grp.visible = k.visible && (!isExtra || this.options.showExtras);
        if (grp.userData.recessedLeg) {
          grp.userData.recessedLeg.visible = this.extensionT > 0.03;
        }
      }
      this.itemsGroup.add(grp);
      this.itemMeshes.set(item.id, grp);
    }
    this._buildArchitecturalLighting(variant);
    this._applyLighting();
  }

  _buildArchitecturalLighting(variant) {
    const items = variant.items || [];
    const addCoveStrip = (bw, bh, bd, x, y, z) => {
      const mat = new THREE.MeshStandardMaterial({
        color: "#fff3e0",
        emissive: "#ffad55",
        emissiveIntensity: 0.0,
        roughness: 0.3,
      });
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      m.position.set(x, y, z);
      this.itemsGroup.add(m);
      this.coveMeshes.push(mat);
      return m;
    };
    const addCoveLight = (x, y, z, dist, baseInt) => {
      const pl = new THREE.PointLight("#ffad55", 0.0, dist, 1.5);
      pl.position.set(x, y, z);
      pl.userData.baseIntensity = baseInt;
      this.itemsGroup.add(pl);
      this.coveLights.push(pl);
      return pl;
    };

    // 1. Island plinth perimeter halo strip (floats island softly on floor in Cosy mode)
    const islandBase = items.find(it => it.category === "island" && it.subType === "cabinet");
    if (islandBase) {
      const ovF = islandBase.overhang || 0;
      const cabD = islandBase.d - ovF;
      const cabZ = islandBase.cy + ovF / 2;
      addCoveStrip(islandBase.w - 0.06, 0.016, 0.014, islandBase.cx, 0.115, cabZ - cabD / 2 + 0.03);
      addCoveStrip(islandBase.w - 0.06, 0.016, 0.014, islandBase.cx, 0.115, cabZ + cabD / 2 - 0.03);
      addCoveLight(islandBase.cx - islandBase.w * 0.25, 0.08, islandBase.cy, 3.2, 0.65);
      addCoveLight(islandBase.cx + islandBase.w * 0.25, 0.08, islandBase.cy, 3.2, 0.65);
    }

    // 2. RSJ Ceiling Beam cove strip (washes soft warm bounce across ceiling)
    const rsjNs = items.find(it => it.id === "rsj_beam_ns");
    if (rsjNs) {
      addCoveStrip(0.018, 0.018, rsjNs.d - 0.16, rsjNs.cx + rsjNs.w / 2 + 0.008, rsjNs.z + 0.04, rsjNs.cy);
      addCoveLight(rsjNs.cx + 0.35, 2.58, 1.3, 4.8, 0.85);
      addCoveLight(rsjNs.cx + 0.35, 2.58, 2.9, 4.8, 0.85);
    }

    // 3. Stained Glass Window Reveal Warm Uplights
    const room = variant.room || this.data?.room;
    if (room?.openings) {
      for (const op of room.openings) {
        if (op.stainedGlass) {
          const mx = (op.x1 + op.x2) / 2;
          const my = (op.y1 + op.y2) / 2 - 0.05;
          const len = Math.hypot(op.x2 - op.x1, op.y2 - op.y1);
          addCoveStrip(Math.max(0.35, len - 0.08), 0.014, 0.018, mx, (op.sillHeight || 1.28) + 0.015, my);
          addCoveLight(mx, (op.sillHeight || 1.28) + 0.28, my - 0.08, 2.2, 0.45);
        }
      }
    }

    // 4. Warm Sandstone Garden Patio Uplights (outside the 3.12m East slider)
    addCoveLight(5.95, 0.45, 1.15, 5.0, 0.95);
    addCoveLight(5.95, 0.45, 2.95, 5.0, 0.95);

    // 5. Circuit 1: Under-Canopy & West Dresser 4000K Task Strip Lights
    const addTaskStrip = (bw, bd, x, y, z) => {
      const mat = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        emissive: "#f4f8ff",
        emissiveIntensity: 0.0,
        roughness: 0.2,
      });
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.012, bd), mat);
      m.position.set(x, y, z);
      this.itemsGroup.add(m);
      this.taskStripMeshes.push(mat);
      const tl = new THREE.PointLight("#f4f8ff", 0.0, 3.6, 1.6);
      tl.position.set(x, y - 0.14, z);
      this.itemsGroup.add(tl);
      this.taskStripLights.push(tl);
    };
    const hob = items.find(it => it.subType === "induction_full" && it.hasCanopy);
    if (hob) {
      addTaskStrip((hob.canopyWidth || 1.2) - 0.16, 0.024, hob.cx + (hob.canopyOffsetX || 0), 1.64, hob.cy - 0.04);
    }
    const westDresser = items.find(it => /west_dresser|west_wall|w_high_cabs/.test(it.id || ""));
    if (westDresser) {
      const stripY = (westDresser.z && westDresser.z > 1.2) ? (westDresser.z - 0.01) : 1.52;
      addTaskStrip(0.024, Math.min(1.4, westDresser.w - 0.16), westDresser.cx + 0.14, stripY, westDresser.cy);
    }
  }

  _buildItemMesh(item) {
    const g = new THREE.Group();
    const { w, d, h } = item;
    const baseColor = item.color || "#a87749";
    const wtColor = item.worktopColor || "#1d1f21";

    const bodyMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.58, metalness: 0.05 });
    const darkTrimMat = new THREE.MeshStandardMaterial({ color: "#22262b", roughness: 0.7 });
    const isSteelColor = (hex) => ["#c6cdd4", "#c2c9d0", "#cfd6de", "#bfc7cf", "#b8c0c8", "#c9d0d6"].includes((hex || "").toLowerCase());
    const STEEL_PROPS = { color: "#cfd6de", roughness: 0.30, metalness: 0.78, envMapIntensity: 0.92 };
    const metalMat = this._trackReflective(new THREE.MeshStandardMaterial(STEEL_PROPS));
    const isSteelWt = item.worktopMaterial === "stainless" || isSteelColor(wtColor);
    const worktopMat = isSteelWt
      ? this._trackReflective(new THREE.MeshStandardMaterial(STEEL_PROPS))
      : new THREE.MeshStandardMaterial({ color: wtColor, roughness: 0.25, metalness: 0.08 });

    const addBox = (bw, bh, bd, x, y, z, mat) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
      return m;
    };

    // Helper: cabinet fronts along -Z face (local front)
    // Supports handleless push-open mixed drawers & doors on base cabinets, and LOW handles on wall cabinets!
    const addCabinetFronts = (yBot, yTop, countOverride = null, opts = {}) => {
      const isWallCab = item.category === "wall_cabinet";
      const pushOpen = item.pushOpen || (item.category === "base_cabinet" && item.pushOpen !== false && this.data?.activeVariant !== "existing");
      const frontStyle = opts.frontStyle || item.frontStyle || (item.category === "base_cabinet" ? "doors" : "doors");
      const count = countOverride || Math.max(1, Math.round(w / 0.55));
      const panelW = (w - 0.02) / count;
      const panelH = yTop - yBot;
      const doorMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(baseColor).multiplyScalar(0.95),
        roughness: 0.5,
      });

      if (frontStyle === "grid_2x3") {
        // 2 columns × 3 rows of crisp 900×900mm handleless push-open square doors (zero handles!)
        const cols = item.doorCols || 2;
        const rows = item.doorRows || 3;
        const seam = 0.008;
        const cellW = (w - seam * (cols + 1)) / cols;
        const cellH = (panelH - seam * (rows + 1)) / rows;
        const seamMat = new THREE.MeshStandardMaterial({ color: "#1c2026", roughness: 0.85 });
        // Subtle recessed dark backing plane so crisp 8mm shadow lines read sharply between every 900×900 square
        addBox(w - 0.004, panelH - 0.004, 0.008, 0, (yBot + yTop) / 2, -d / 2 - 0.002, seamMat);
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const px = -w / 2 + seam + cellW * (c + 0.5) + c * seam;
            const py = yBot + seam + cellH * (r + 0.5) + r * seam;
            addBox(cellW, cellH, 0.022, px, py, -d / 2 - 0.011, doorMat);
          }
        }
        return;
      }

      if (frontStyle === "drawers") {
        // 3-tier handleless push-open drawer bank (shallow cutlery top + 2 deep pan drawers)
        const tiers = [0.22, 0.39, 0.39];
        let curY = yBot;
        for (const frac of tiers) {
          const dh = panelH * frac;
          addBox(w - 0.018, dh - 0.014, 0.02, 0, curY + dh / 2, -d / 2 - 0.008, doorMat);
          curY += dh;
        }
        return;
      }

      for (let i = 0; i < count; i++) {
        const px = -w / 2 + 0.01 + panelW * (i + 0.5);
        addBox(panelW - 0.014, panelH - 0.014, 0.02, px, (yBot + yTop) / 2, -d / 2 - 0.008, doorMat);
        if (!pushOpen) {
          // Wall cabinets get LOW bottom-edge pull handles (never absurdly high at ceiling!); base/tall get ergonomic height
          const hy = isWallCab ? yBot + 0.065 : (yTop > 1.5 ? yBot + 0.95 : yTop - 0.09);
          addBox(0.10, 0.013, 0.022, px, hy, -d / 2 - 0.022, metalMat);
        }
      }
    };

    if (item.subType === "light_switch_4gang") {
      // Sleek brushed-brass 4-gang rocker/toggle light switch on NW alcove wall
      const brassMat = new THREE.MeshStandardMaterial({ color: "#c9a86a", roughness: 0.25, metalness: 0.82 });
      const togMat = new THREE.MeshStandardMaterial({ color: "#2b2520", roughness: 0.4, metalness: 0.5 });
      addBox(0.15, 0.088, 0.012, 0, 0, 0, brassMat);
      for (let i = 0; i < 4; i++) {
        const sx = -0.048 + i * 0.032;
        addBox(0.012, 0.028, 0.018, sx, 0, -0.006, togMat);
      }
      return g;
    }

    if (item.subType === "led_panel") {
      // Large architectural diffused LED wall panel light on North wall (responds live to Bright / Dim / Off!)
      const frameM = new THREE.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.3, metalness: 0.7 });
      const panelMat = new THREE.MeshStandardMaterial({
        color: "#ffffff", emissive: "#fffdf5", emissiveIntensity: 1.5, roughness: 0.2,
      });
      addBox(w + 0.04, h + 0.04, 0.025, 0, 0, 0.012, frameM);
      addBox(w, h, 0.014, 0, 0, -0.004, panelMat);
      this.ledPanelMeshes.push(panelMat);
      const wash = new THREE.PointLight("#fffdf5", 0.9, 6.5, 1.5);
      wash.position.set(0, 0, -0.35);
      g.add(wash);
      this.ledPanelLights.push(wash);
      return g;
    }

    if (item.subType === "step_ladder") {
      // Stylish bougie folded oak & brushed-brass architectural step-ladder mounted on North wall rail
      const oakM = new THREE.MeshStandardMaterial({ color: "#9c7349", roughness: 0.45 });
      const brassM = new THREE.MeshStandardMaterial({ color: "#d4af63", roughness: 0.25, metalness: 0.85 });
      // Brass hanging peg rail
      addBox(w + 0.14, 0.03, 0.04, 0, h - 0.06, 0.02, brassM);
      // Slim folded oak stiles + 4 brass/oak treads
      addBox(0.036, h, 0.06, -w / 2 + 0.03, h / 2, 0, oakM);
      addBox(0.036, h, 0.06, w / 2 - 0.03, h / 2, 0, oakM);
      for (let i = 0; i < 4; i++) {
        const sy = 0.24 + i * ((h - 0.42) / 3);
        addBox(w - 0.06, 0.028, 0.075, 0, sy, -0.01, i % 2 === 0 ? oakM : brassM);
      }
      return g;
    }

    if (item.subType === "glass_shelving") {
      // 20cm deep glass-fronted illuminated glassware cabinet in SW corner (fills 220mm pier cleanly!)
      const frameM = new THREE.MeshStandardMaterial({ color: "#2b2e33", roughness: 0.35, metalness: 0.5 });
      const backM = new THREE.MeshStandardMaterial({ color: baseColor || "#e8e3d9", roughness: 0.65 });
      const glassM = new THREE.MeshPhysicalMaterial({ color: "#d8eef8", transparent: true, opacity: 0.26, roughness: 0.08, side: THREE.DoubleSide });
      const crystalM = new THREE.MeshPhysicalMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, roughness: 0.06, metalness: 0.1 });
      // Carcass & shelves
      addBox(w, h, 0.018, 0, h / 2, d / 2 - 0.01, backM);
      addBox(0.02, h, d, -w / 2 + 0.01, h / 2, 0, frameM);
      addBox(0.02, h, d, w / 2 - 0.01, h / 2, 0, frameM);
      addBox(w, 0.022, d, 0, 0.011, 0, frameM);
      addBox(w, 0.022, d, 0, h - 0.011, 0, frameM);
      for (let s = 1; s <= 3; s++) {
        const sy = (s / 4) * h;
        addBox(w - 0.04, 0.014, d - 0.03, 0, sy, 0.005, frameM);
        // Silhouetted wine glasses on each shelf
        for (let gx = -w * 0.32; gx <= w * 0.32; gx += 0.16) {
          const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.022, 0.12, 10), crystalM);
          cup.position.set(gx, sy + 0.075, 0);
          g.add(cup);
        }
      }
      // Slim-frame glass front door
      const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.04, h - 0.04), glassM);
      doorGlass.position.set(0, h / 2, -d / 2 + 0.006);
      g.add(doorGlass);
      return g;
    }

    if (item.subType === "integrated_bin") {
      // Handleless push-open integrated pull-out bin — rendered PARTLY OPEN (220mm ajar) with visible bin & liner bag!
      const plinth = 0.12;
      const wtThick = 0.038;
      const bodyH = h - plinth - wtThick;
      addBox(w - 0.02, plinth, d - 0.06, 0, plinth / 2, 0.025, darkTrimMat);
      addBox(w, bodyH, d, 0, plinth + bodyH / 2, 0, bodyMat);
      addBox(w + 0.02, wtThick, d + 0.025, 0, h - wtThick / 2, -0.008, worktopMat);
      // Pulled-out drawer front + side rails (slid 230mm forward along -Z)
      const pullZ = -d / 2 - 0.23;
      const doorMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(baseColor).multiplyScalar(0.95), roughness: 0.5 });
      addBox(w - 0.016, bodyH - 0.014, 0.022, 0, plinth + bodyH / 2, pullZ, doorMat);
      addBox(0.015, 0.22, 0.24, -w / 2 + 0.03, plinth + 0.22, pullZ + 0.12, metalMat);
      addBox(0.015, 0.22, 0.24, w / 2 - 0.03, plinth + 0.22, pullZ + 0.12, metalMat);
      // Inner charcoal bin caddy + visible folded white bin-liner bag!
      const binMat = new THREE.MeshStandardMaterial({ color: "#2d333b", roughness: 0.7 });
      const bagMat = new THREE.MeshStandardMaterial({ color: "#f1f5f9", roughness: 0.45 });
      addBox(w - 0.10, 0.48, 0.22, 0, plinth + 0.26, pullZ + 0.13, binMat);
      addBox(w - 0.08, 0.075, 0.24, 0, plinth + 0.49, pullZ + 0.13, bagMat);
      return g;
    }

    if (item.subType === "combi_oven_base") {
      // Compact 45cm built-in Combi-Microwave Oven under worktop + matching handleless lower storage drawer
      const plinth = 0.12;
      const wtThick = 0.038;
      addBox(w - 0.02, plinth, d - 0.06, 0, plinth / 2, 0.025, darkTrimMat);
      addBox(w, h - plinth - wtThick, d, 0, plinth + (h - plinth - wtThick) / 2, 0, bodyMat);
      addBox(w + 0.02, wtThick, d + 0.025, 0, h - wtThick / 2, -0.008, worktopMat);
      const glassDoorMat = new THREE.MeshStandardMaterial({ color: "#14171c", roughness: 0.12, metalness: 0.45 });
      const drawerMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(baseColor).multiplyScalar(0.95), roughness: 0.5 });
      // Upper 44cm combi-microwave (y = 0.39 .. 0.83)
      addBox(w - 0.03, 0.44, 0.024, 0, 0.61, -d / 2 - 0.008, metalMat);
      addBox(w - 0.09, 0.34, 0.02, 0, 0.60, -d / 2 - 0.018, glassDoorMat);
      addBox(w - 0.14, 0.018, 0.03, 0, 0.77, -d / 2 - 0.032, metalMat);
      // Matching handleless storage drawer below (y = 0.13 .. 0.37)
      addBox(w - 0.016, 0.24, 0.022, 0, 0.25, -d / 2 - 0.008, drawerMat);
      return g;
    }

    if (item.subType === "kettle") {
      const kMat = new THREE.MeshStandardMaterial({ color: "#d5dce3", roughness: 0.22, metalness: 0.85 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.21, 18), kMat);
      body.position.y = 0.105;
      const handle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.01, 8, 16, Math.PI), darkTrimMat);
      handle.position.set(0.085, 0.11, 0);
      handle.rotation.z = -Math.PI / 2;
      g.add(body, handle);
      return g;
    }

    if (item.subType === "toaster") {
      const tMat = new THREE.MeshStandardMaterial({ color: "#cfd6de", roughness: 0.22, metalness: 0.85 });
      addBox(0.28, 0.19, 0.20, 0, 0.095, 0, tMat);
      addBox(0.20, 0.012, 0.025, 0, 0.192, -0.04, darkTrimMat);
      addBox(0.20, 0.012, 0.025, 0, 0.192, 0.04, darkTrimMat);
      return g;
    }

    if (item.subType === "cutting_board") {
      const woodM = new THREE.MeshStandardMaterial({ color: "#c49158", roughness: 0.55 });
      addBox(w, 0.036, d, 0, 0.018, 0, woodM);
      // Chef's knife resting on board
      addBox(0.22, 0.006, 0.035, 0.02, 0.04, 0.02, metalMat);
      addBox(0.11, 0.016, 0.022, -0.14, 0.044, 0.02, darkTrimMat);
      return g;
    }

    if (item.subType === "place_setting") {
      // Ceramic dinner plate + folded linen napkin + knife/fork/spoon + wine glass
      const plateM = new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.22 });
      const napM = new THREE.MeshStandardMaterial({ color: baseColor || "#d6d3cd", roughness: 0.85 });
      const wineGlassM = new THREE.MeshPhysicalMaterial({ color: "#e0f2fe", transparent: true, opacity: 0.45, roughness: 0.06 });
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.10, 0.016, 20), plateM);
      plate.position.set(0, 0.008, 0.02);
      g.add(plate);
      addBox(0.075, 0.012, 0.19, -0.19, 0.006, 0.02, napM);
      // Cutlery
      addBox(0.012, 0.005, 0.18, -0.145, 0.004, 0.02, metalMat);
      addBox(0.012, 0.005, 0.19, 0.15, 0.004, 0.02, metalMat);
      addBox(0.014, 0.005, 0.17, 0.185, 0.004, 0.03, metalMat);
      // Stemmed wine glass
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.028, 0.09, 10), wineGlassM);
      stem.position.set(0.13, 0.045, -0.12);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.02, 0.085, 14), wineGlassM);
      bowl.position.set(0.13, 0.13, -0.12);
      g.add(stem, bowl);
      return g;
    }

    if (item.subType === "socket_double" || item.subType === "socket_usbc") {
      // Discrete low-profile brushed-steel UK 13A switched double socket (+ optional USB-C ports)
      const isUsb = item.subType === "socket_usbc";
      const plateMat = new THREE.MeshStandardMaterial({ color: "#cfd6de", roughness: 0.22, metalness: 0.8 });
      const pinMat = new THREE.MeshStandardMaterial({ color: "#1e242b", roughness: 0.6 });
      const swMat = new THREE.MeshStandardMaterial({ color: "#e2e8f0", roughness: 0.3, metalness: 0.5 });
      addBox(0.146, 0.086, 0.012, 0, 0, 0, plateMat);
      // Left & right UK 3-pin outlets + tiny rocker switches
      for (const sx of [-0.038, 0.038]) {
        // 3-pin triangle
        addBox(0.008, 0.012, 0.014, sx, 0.012, -0.002, pinMat);
        addBox(0.012, 0.007, 0.014, sx - 0.012, -0.008, -0.002, pinMat);
        addBox(0.012, 0.007, 0.014, sx + 0.012, -0.008, -0.002, pinMat);
        // Rocker switch beside each outlet
        addBox(0.01, 0.02, 0.016, sx + (sx < 0 ? 0.024 : -0.024), 0.004, -0.003, swMat);
      }
      if (isUsb) {
        // Subtle dual USB-C ports in center
        addBox(0.01, 0.005, 0.014, 0, -0.02, -0.002, new THREE.MeshStandardMaterial({ color: "#3b82f6" }));
        addBox(0.01, 0.005, 0.014, 0, -0.03, -0.002, new THREE.MeshStandardMaterial({ color: "#3b82f6" }));
      }
      return g;
    }

    if (item.subType === "induction_full") {
      // Gaggenau-style frameless full-surface induction + real brushed-steel pro canopy (750mm above hob = z 1.65m, 550mm deep, slim chimney flue)
      const glassMat = new THREE.MeshStandardMaterial({ color: "#12151a", roughness: 0.12, metalness: 0.35 });
      const gridMat = new THREE.MeshStandardMaterial({ color: "#64748b", roughness: 0.4, metalness: 0.6 });
      addBox(w, 0.018, d, 0, 0.009, 0, glassMat);
      for (const gx of [-w * 0.28, 0, w * 0.28]) {
        for (const gz of [-d * 0.22, d * 0.22]) {
          addBox(0.06, 0.004, 0.008, gx, 0.02, gz, gridMat);
          addBox(0.008, 0.004, 0.06, gx, 0.02, gz, gridMat);
        }
      }
      if (item.hasCanopy) {
        const ceilH = this.data?.meta?.ceilingHeight || 2.70;
        const baseZ = item.z || 0.90;
        const steelHood = this._trackReflective(new THREE.MeshStandardMaterial(STEEL_PROPS));
        const baffleMat = new THREE.MeshStandardMaterial({ color: "#8c96a0", roughness: 0.35, metalness: 0.85 });
        const hoodBot = 1.65 - baseZ; // 750mm above worktop (real spec!)
        const hoodH = 0.24;
        const cw = item.canopyWidth || (w + 0.10);
        const cxOff = item.canopyOffsetX || 0;
        const cd = 0.56;
        // Lower capture canopy + visible underside baffle filter plate
        addBox(cw, hoodH, cd, cxOff, hoodBot + hoodH / 2, 0.02, steelHood);
        addBox(cw - 0.10, 0.02, cd - 0.10, cxOff, hoodBot + 0.008, 0.02, baffleMat);
        // Slim vertical stainless chimney flue up to ceiling
        const flueH = Math.max(0.3, ceilH - (1.65 + hoodH));
        addBox(0.36, flueH, 0.28, cxOff, hoodBot + hoodH + flueH / 2, 0.14, steelHood);
      }
      return g;
    }

    if (item.subType === "wok_burner") {
      // Dedicated high-BTU cast-iron wok burner + real deep 650mm commercial-domestic stainless baffle canopy (750mm above wok = z 1.65m!)
      const baseMat = new THREE.MeshStandardMaterial({ color: "#1c2026", roughness: 0.35, metalness: 0.45 });
      const ironMat = new THREE.MeshStandardMaterial({ color: "#272b30", roughness: 0.65, metalness: 0.55 });
      const brassMat = new THREE.MeshStandardMaterial({ color: "#d49b35", roughness: 0.3, metalness: 0.8 });
      addBox(w, 0.024, d, 0, 0.012, 0, baseMat);
      const rOuter = Math.min(w, d) * 0.36;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rOuter, 0.016, 10, 24), ironMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(0, 0.055, 0);
      g.add(ring);
      const crown = new THREE.Mesh(new THREE.CylinderGeometry(rOuter * 0.42, rOuter * 0.48, 0.035, 18), brassMat);
      crown.position.set(0, 0.038, 0);
      g.add(crown);
      if (item.hasCanopy) {
        const ceilH = this.data?.meta?.ceilingHeight || 2.70;
        const baseZ = item.z || 0.90;
        const steelHood = this._trackReflective(new THREE.MeshStandardMaterial(STEEL_PROPS));
        const baffleMat = new THREE.MeshStandardMaterial({ color: "#8c96a0", roughness: 0.35, metalness: 0.85 });
        const hoodBot = 1.65 - baseZ; // 750mm optimal gas/wok capture height!
        const hoodH = 0.28;
        const cw = item.canopyWidth || 0.70; // +125mm overhang each side of 450mm wok!
        const cd = 0.65; // deep 650mm wok plume capture!
        addBox(cw, hoodH, cd, 0, hoodBot + hoodH / 2, 0.01, steelHood);
        addBox(cw - 0.10, 0.025, cd - 0.10, 0, hoodBot + 0.01, 0.01, baffleMat);
        const flueH = Math.max(0.3, ceilH - (1.65 + hoodH));
        addBox(0.32, flueH, 0.28, 0, hoodBot + hoodH + flueH / 2, 0.17, steelHood);
      }
      return g;
    }

    if (item.subType === "kinetic_leaf") {
      // Off-the-shelf Atim / Pöttker aluminium kinetic worktop extension leaf (slab + visible brushed-aluminium rails & optional support leg)
      const slabT = Math.min(0.045, Math.max(0.028, h));
      const slabCol = item.worktopColor || baseColor;
      const slabIsSteel = item.worktopMaterial === "stainless" || /steel|brushed|stainless/i.test(item.label || "") || isSteelColor(slabCol);
      const slabMat = slabIsSteel
        ? this._trackReflective(new THREE.MeshStandardMaterial(STEEL_PROPS))
        : new THREE.MeshStandardMaterial({ color: slabCol, roughness: 0.36, metalness: 0.08 });
      const railMat = new THREE.MeshStandardMaterial({ color: "#b8c2cc", roughness: 0.25, metalness: 0.85 });
      addBox(w, slabT, d, 0, slabT / 2, 0, slabMat);
      // Twin recessed brushed-aluminium Atim slide rails underneath
      addBox(w - 0.08, 0.026, 0.036, 0, -0.014, -d * 0.34, railMat);
      addBox(w - 0.08, 0.026, 0.036, 0, -0.014, d * 0.34, railMat);
      // Optional slim telescopic support leg(s) at the far East end (for Atim Lunch / Sestante long spans)
      if (item.hasSupportLeg) {
        const legH = Math.max(0.60, (item.z || 0.75) - 0.01);
        const legMat = new THREE.MeshStandardMaterial({ color: "#3b424d", roughness: 0.35, metalness: 0.75 });
        addBox(0.04, legH, 0.04, w / 2 - 0.06, -legH / 2, -d * 0.38, legMat);
        addBox(0.04, legH, 0.04, w / 2 - 0.06, -legH / 2, d * 0.38, legMat);
        addBox(0.03, 0.03, d * 0.76, w / 2 - 0.06, -legH + 0.08, 0, legMat);
      }
      return g;
    }

    if (item.subType === "plinth_drawer") {
      // Blum SPACE STEP push-open toe-kick plinth drawer (120mm tall, subtle dark-anthracite front + brushed-steel kick reveal)
      const faceMat = new THREE.MeshStandardMaterial({ color: item.color || "#262b32", roughness: 0.48, metalness: 0.25 });
      const stripMat = new THREE.MeshStandardMaterial({ color: "#b6c0ca", roughness: 0.3, metalness: 0.8 });
      addBox(w - 0.01, h, 0.022, 0, h / 2, -d / 2 - 0.008, faceMat);
      addBox(w - 0.04, 0.014, 0.026, 0, h - 0.012, -d / 2 - 0.012, stripMat);
      return g;
    }

    if (item.subType === "plinth_heater") {
      // Smith's Space Saver / Myson Kickspace brushed-stainless slatted hydronic plinth heater grille
      const frameMat = new THREE.MeshStandardMaterial({ color: "#bfc7cf", roughness: 0.28, metalness: 0.82 });
      const ventMat = new THREE.MeshStandardMaterial({ color: "#1d2228", roughness: 0.75 });
      addBox(w, h, 0.02, 0, h / 2, 0, frameMat);
      for (let vi = 0; vi < 4; vi++) {
        const vy = 0.02 + vi * ((h - 0.04) / 3);
        addBox(w - 0.05, 0.011, 0.024, 0, vy, -0.002, ventMat);
      }
      return g;
    }

    if (item.subType === "wall_mirror") {
      // Architectural silver mirror (reflects garden & room via scoped PMREM envMap)
      const frameMat = new THREE.MeshStandardMaterial({ color: item.color || "#2c313a", roughness: 0.35, metalness: 0.65 });
      const silverMat = this._trackReflective(new THREE.MeshStandardMaterial({ color: "#c4d7e8", roughness: 0.05, metalness: 0.94, envMapIntensity: 1.25 }));
      const border = item.frameless ? 0.008 : 0.032;
      addBox(w, h, d, 0, h / 2, 0, frameMat);
      addBox(w - border, h - border, 0.008, 0, h / 2, -d / 2 - 0.004, silverMat);
      return g;
    }

    if (item.subType === "ceiling_beam") {
      // Structural RSJ downstand ceiling beam painted to match active variant ceiling/wall color
      const variant = this.data?.variants?.[this.data?.activeVariant];
      const beamCol = variant?.palette?.ceilingColor || variant?.palette?.wallColor || item.color || this.data?.meta?.wallColor || "#e7e8cf";
      const beamMat = new THREE.MeshStandardMaterial({ color: beamCol, roughness: 0.88 });
      addBox(w, h, d, 0, h / 2, 0, beamMat);
      return g;
    }

    if (item.subType === "corner_cabinet") {
      // Standard 900×900mm L-shaped corner base cabinet with 2-part hinged bi-fold door & 2-tier 360° carousel!
      const plinth = 0.12;
      const topT = 0.04;
      const bodyH = h - plinth - topT;
      const innerMat = new THREE.MeshStandardMaterial({ color: "#e5e3dc", roughness: 0.72 });
      const doorMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(baseColor).multiplyScalar(0.96), roughness: 0.48 });

      // L-shape cutout on the inner NE corner (x > 0.60 - w/2, z < d/2 - 0.60 -> i.e. inner 300×300mm notch)
      const notch = Math.min(0.32, Math.max(0.24, Math.min(w, d) - 0.58));
      const legX = w - notch; // West leg depth along X (~0.60m)
      const legZ = d - notch; // South leg depth along Z (~0.60m)

      // L-shaped worktop (two flush overlapping slabs)
      addBox(w + 0.01, topT, legZ + 0.01, 0, h - topT / 2, d / 2 - legZ / 2, worktopMat);
      addBox(legX + 0.01, topT, notch + 0.01, -w / 2 + legX / 2, h - topT / 2, -d / 2 + notch / 2, worktopMat);

      // L-shaped plinth
      addBox(w - 0.02, plinth, legZ - 0.04, 0, plinth / 2, d / 2 - legZ / 2 + 0.02, darkTrimMat);
      addBox(legX - 0.04, plinth, notch, -w / 2 + legX / 2 - 0.02, plinth / 2, -d / 2 + notch / 2, darkTrimMat);

      // Hollow interior carcass (South back wall, West back wall, East end panel, North end panel, L-bottom floor)
      addBox(w, bodyH, 0.024, 0, plinth + bodyH / 2, d / 2 - 0.012, innerMat); // South back
      addBox(0.024, bodyH, d, -w / 2 + 0.012, plinth + bodyH / 2, 0, innerMat); // West back
      addBox(0.024, bodyH, legZ, w / 2 - 0.012, plinth + bodyH / 2, d / 2 - legZ / 2, bodyMat); // East side
      addBox(legX, bodyH, 0.024, -w / 2 + legX / 2, plinth + bodyH / 2, -d / 2 + 0.012, bodyMat); // North side
      addBox(w, 0.024, legZ, 0, plinth + 0.012, d / 2 - legZ / 2, innerMat); // Bottom S
      addBox(legX, 0.024, notch, -w / 2 + legX / 2, plinth + 0.012, -d / 2 + notch / 2, innerMat); // Bottom NW

      // 2-Tier 360° Carousel / Lazy Susan inside the L-corner
      const carousel = new THREE.Group();
      carousel.position.set(-w / 2 + legX * 0.62, plinth, d / 2 - legZ * 0.62);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, bodyH - 0.04, 12), metalMat);
      pole.position.y = bodyH / 2;
      carousel.add(pole);
      const trayMat = new THREE.MeshStandardMaterial({ color: "#f3f4f6", roughness: 0.4 });
      const radius = Math.min(legX, legZ) * 0.56;
      for (const ty of [0.16, 0.46]) {
        const disc = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.018, 28, 1, false, 0, Math.PI * 1.5), trayMat);
        disc.position.y = ty;
        const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.008, 6, 24, Math.PI * 1.5), metalMat);
        rim.rotation.x = Math.PI / 2;
        rim.position.y = ty + 0.028;
        carousel.add(disc, rim);
      }
      carousel.rotation.y = this.options.cornerOpen ? Math.PI * 0.35 : 0;
      g.add(carousel);
      g.userData.cornerCarousel = carousel;

      // 2-PART BI-FOLD DOOR meeting at the inner 90° corner (x = -w/2 + legX, z = d/2 - legZ)
      // Leaf 1 hinged at East outer corner (x = +w/2, z = d/2 - legZ), runs West by `notch`
      const leaf1 = new THREE.Group();
      leaf1.position.set(w / 2, plinth + bodyH / 2, d / 2 - legZ);
      const l1Mesh = new THREE.Mesh(new THREE.BoxGeometry(notch - 0.008, bodyH - 0.012, 0.022), doorMat);
      l1Mesh.position.set(-notch / 2, 0, -0.011);
      leaf1.add(l1Mesh);

      // Leaf 2 hinged to the free West edge of Leaf 1 (x = -notch, z = 0), runs North (-Z) by `notch`
      const leaf2 = new THREE.Group();
      leaf2.position.set(-notch, 0, 0);
      const l2Mesh = new THREE.Mesh(new THREE.BoxGeometry(0.022, bodyH - 0.012, notch - 0.008), doorMat);
      l2Mesh.position.set(0.011, 0, -notch / 2);
      leaf2.add(l2Mesh);
      leaf1.add(leaf2);

      leaf1.rotation.y = this.options.cornerOpen ? -Math.PI * 0.52 : 0;
      leaf2.rotation.y = this.options.cornerOpen ? Math.PI * 0.86 : 0;
      g.add(leaf1);
      g.userData.bifoldLeaf1 = leaf1;
      g.userData.bifoldLeaf2 = leaf2;

      return g;
    }

    if (item.subType === "steel_column") {
      // Round architectural dark-anthracite structural steel column inset from openable glass corner
      const colMat = new THREE.MeshStandardMaterial({ color: baseColor || "#272b30", roughness: 0.38, metalness: 0.55 });
      const radius = Math.max(w, d) / 2;
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, h, 24), colMat);
      cyl.position.set(0, h / 2, 0);
      cyl.castShadow = true;
      cyl.receiveShadow = true;
      g.add(cyl);
      return g;
    }

    if (item.subType === "zinc_fascia") {
      // Standing-seam dark zinc roof fascia band around the 1.5m full-height glass extension
      const zincMat = new THREE.MeshStandardMaterial({ color: "#3d3a37", roughness: 0.42, metalness: 0.58 });
      const seamMat = new THREE.MeshStandardMaterial({ color: "#252321", roughness: 0.45, metalness: 0.65 });
      const bandT = 0.08;
      // Three outer fascia faces (East +X, North -Z, South +Z)
      addBox(bandT, h, d + bandT, w / 2, h / 2, 0, zincMat);
      addBox(w + bandT, h, bandT, 0, h / 2, -d / 2, zincMat);
      addBox(w + bandT, h, bandT, 0, h / 2, d / 2, zincMat);
      // Standing-seam vertical ribs along East fascia
      const seams = Math.max(4, Math.floor(d / 0.55));
      for (let i = 0; i <= seams; i++) {
        const sz = -d / 2 + (i / seams) * d;
        addBox(0.025, h, 0.022, w / 2 + bandT / 2 + 0.008, h / 2, sz, seamMat);
      }
      return g;
    }

    if (item.subType === "grill_shelter") {
      // Compact detached cantilevered outdoor grill shelter (2 rear posts only, NOT attached to house)
      const frameMat = new THREE.MeshStandardMaterial({ color: "#272b30", roughness: 0.4, metalness: 0.55 });
      const soffitMat = new THREE.MeshStandardMaterial({ color: "#7a583b", roughness: 0.7 });
      addBox(w, 0.08, d, 0, h - 0.04, 0, frameMat);
      addBox(w - 0.08, 0.02, d - 0.08, 0, h - 0.09, 0, soffitMat);
      // 2 rear posts along +Z (back against garden wall) + slim cantilever brackets
      for (const px of [-w / 2 + 0.08, w / 2 - 0.08]) {
        addBox(0.065, h - 0.08, 0.065, px, (h - 0.08) / 2, d / 2 - 0.07, frameMat);
        addBox(0.05, 0.05, d - 0.12, px, h - 0.11, 0, frameMat);
      }
      return g;
    }

    if (item.subType === "sliding_top") {
      // Thick solid smoked-walnut sliding/transforming table slab + waterfall end leg
      const woodMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.42, metalness: 0.05 });
      const railMat = new THREE.MeshStandardMaterial({ color: "#2b2f36", roughness: 0.3, metalness: 0.7 });
      const slabT = 0.065;
      addBox(w, slabT, d, 0, h - slabT / 2, 0, woodMat);
      // Waterfall support panel on East (+X) end so extended leaf is structurally supported
      addBox(0.065, h - slabT, d - 0.08, w / 2 - 0.035, (h - slabT) / 2, 0, woodMat);
      // Concealed bronze linear track rails
      addBox(w * 0.6, 0.018, 0.03, -w * 0.18, h - slabT - 0.01, -d * 0.35, railMat);
      addBox(w * 0.6, 0.018, 0.03, -w * 0.18, h - slabT - 0.01, d * 0.35, railMat);
      return g;
    }

    if (item.subType === "trolley") {
      // Locking stainless steel Gastronorm chef's prep trolley
      const steel = new THREE.MeshStandardMaterial({ color: "#cfd6de", roughness: 0.25, metalness: 0.82 });
      const wheelMat = new THREE.MeshStandardMaterial({ color: "#1f242a", roughness: 0.6 });
      for (const sy of [0.16, 0.52, h - 0.02]) {
        addBox(w, 0.03, d, 0, sy, 0, steel);
      }
      const ux = w / 2 - 0.03;
      const uz = d / 2 - 0.03;
      for (const [x, z] of [[-ux, -uz], [ux, -uz], [-ux, uz], [ux, uz]]) {
        addBox(0.028, h - 0.08, 0.028, x, (h + 0.06) / 2, z, steel);
        const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.028, 14), wheelMat);
        wh.rotation.z = Math.PI / 2;
        wh.position.set(x, 0.045, z);
        g.add(wh);
      }
      return g;
    }

    if (item.subType === "deck_canopy") {
      // Permanent all-weather architectural outdoor deck roof canopy (posts + insulated roof + glass wind screen)
      const postMat = new THREE.MeshStandardMaterial({ color: "#262c33", roughness: 0.4, metalness: 0.45 });
      const roofMat = new THREE.MeshStandardMaterial({ color: "#2f363e", roughness: 0.65, metalness: 0.2 });
      const soffitMat = new THREE.MeshStandardMaterial({ color: "#a57c52", roughness: 0.72 });
      const windGlass = new THREE.MeshPhysicalMaterial({
        color: "#b7dff5", transparent: true, opacity: 0.22, roughness: 0.1, side: THREE.DoubleSide,
      });
      const roofThick = 0.14;
      // Overhead roof slab & warm timber soffit
      addBox(w, roofThick, d, 0, h - roofThick / 2, 0, roofMat);
      addBox(w - 0.12, 0.02, d - 0.12, 0, h - roofThick - 0.01, 0, soffitMat);
      // 4 slim steel posts
      const px = w / 2 - 0.06;
      const pz = d / 2 - 0.06;
      for (const [x, z] of [[-px, -pz], [px, -pz], [-px, pz], [px, pz]]) {
        addBox(0.08, h - roofThick, 0.08, x, (h - roofThick) / 2, z, postMat);
      }
      // Side weather wind-screen glass on South (+Z) and North (-Z) edges
      const sidePanelS = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.16, h - roofThick - 0.1), windGlass);
      sidePanelS.position.set(0, (h - roofThick) / 2, pz);
      g.add(sidePanelS);
      return g;
    }

    if (item.subType === "under_oven_base") {
      // Base cabinet with a full-height 900mm extra-wide oven integrated seamlessly beneath the worktop
      const plinth = 0.12;
      const wtThick = 0.038;
      addBox(w - 0.02, plinth, d - 0.06, 0, plinth / 2, 0.025, darkTrimMat);
      addBox(w, h - plinth - wtThick, d, 0, plinth + (h - plinth - wtThick) / 2, 0, bodyMat);
      addBox(w + 0.02, wtThick, d + 0.025, 0, h - wtThick / 2, -0.008, worktopMat);
      const glassDoorMat = new THREE.MeshStandardMaterial({ color: "#14171c", roughness: 0.12, metalness: 0.42 });
      const oy = 0.50;
      addBox(w - 0.03, 0.60, 0.026, 0, oy, -d / 2 - 0.008, metalMat);
      addBox(w - 0.09, 0.45, 0.022, 0, oy - 0.03, -d / 2 - 0.018, glassDoorMat);
      addBox(w - 0.14, 0.022, 0.036, 0, oy + 0.18, -d / 2 - 0.038, metalMat);
      return g;
    }

    if (item.subType === "oven_combi_tower") {
      // 600mm floor-to-ceiling tower with eye-level 60cm single oven (0.62..1.22) + 45cm combi-MW stacked above (1.25..1.70) + upper/lower cupboards
      const plinth = 0.12;
      addBox(w, plinth, d - 0.05, 0, plinth / 2, 0.025, darkTrimMat);
      addBox(w, h - plinth, d, 0, plinth + (h - plinth) / 2, 0, bodyMat);
      const glassDoorMat = new THREE.MeshStandardMaterial({ color: "#14171c", roughness: 0.12, metalness: 0.42 });
      addCabinetFronts(plinth, 0.60, 1);
      addCabinetFronts(1.73, h, 2);
      // Lower 60cm single oven (center y = 0.92)
      addBox(w - 0.03, 0.58, 0.026, 0, 0.92, -d / 2 - 0.008, metalMat);
      addBox(w - 0.09, 0.44, 0.022, 0, 0.89, -d / 2 - 0.018, glassDoorMat);
      addBox(w - 0.14, 0.022, 0.036, 0, 1.10, -d / 2 - 0.038, metalMat);
      // Upper 45cm combi-microwave stacked directly above (center y = 1.48)
      addBox(w - 0.03, 0.44, 0.026, 0, 1.48, -d / 2 - 0.008, metalMat);
      addBox(w - 0.09, 0.32, 0.022, 0, 1.46, -d / 2 - 0.018, glassDoorMat);
      addBox(w - 0.14, 0.018, 0.032, 0, 1.61, -d / 2 - 0.034, metalMat);
      return g;
    }

    if (item.subType === "combi_tower") {
      // 600mm floor-to-ceiling tower with eye-level 45cm combi-microwave + full-depth upper & lower cupboards
      const plinth = 0.12;
      addBox(w, plinth, d - 0.05, 0, plinth / 2, 0.025, darkTrimMat);
      addBox(w, h - plinth, d, 0, plinth + (h - plinth) / 2, 0, bodyMat);
      const glassDoorMat = new THREE.MeshStandardMaterial({ color: "#14171c", roughness: 0.12, metalness: 0.42 });
      addCabinetFronts(plinth, 1.05, 1);
      addCabinetFronts(1.56, h, 2);
      const oy = 1.31;
      addBox(w - 0.03, 0.46, 0.026, 0, oy, -d / 2 - 0.008, metalMat);
      addBox(w - 0.09, 0.34, 0.022, 0, oy - 0.02, -d / 2 - 0.018, glassDoorMat);
      addBox(w - 0.14, 0.018, 0.032, 0, oy + 0.14, -d / 2 - 0.034, metalMat);
      return g;
    }

    if (item.subType === "island_oven_bank") {
      // Island with seating overhang on North (-Z) and grouped 2×90cm ovens + 60cm combi-MW on South (+Z, chef-facing)
      const plinth = 0.12;
      const topT = 0.04;
      const overhang = Number(item.overhang) || 0.36;
      const cabD = Math.max(0.55, d - overhang);
      const cabZ = overhang / 2; // shifted toward South (+Z) so overhang is on North (-Z)
      const cabH = h - plinth - topT;
      addBox(w, plinth, cabD - 0.04, 0, plinth / 2, cabZ, darkTrimMat);
      addBox(w, cabH, cabD, 0, plinth + cabH / 2, cabZ, bodyMat);
      addBox(w + 0.02, topT, d + 0.02, 0, h - topT / 2, 0, worktopMat);

      // South-facing (+Z) grouped oven bank: Oven #1 (0.85) + Oven #2 (0.85) + Combi-MW (0.60)
      const faceZ = cabZ + cabD / 2;
      const glassDoorMat = new THREE.MeshStandardMaterial({ color: "#14171c", roughness: 0.12, metalness: 0.42 });
      const units = [
        { x: -w / 2 + 0.46, uw: 0.84, uh: 0.58, cy: plinth + cabH * 0.50 },
        { x: -w / 2 + 1.34, uw: 0.84, uh: 0.58, cy: plinth + cabH * 0.50 },
        { x: -w / 2 + 2.10, uw: 0.58, uh: 0.45, cy: plinth + cabH * 0.58 },
      ];
      for (const u of units) {
        addBox(u.uw, u.uh, 0.024, u.x, u.cy, faceZ + 0.008, metalMat);
        addBox(u.uw - 0.07, u.uh - 0.12, 0.020, u.x, u.cy - 0.02, faceZ + 0.018, glassDoorMat);
        addBox(u.uw - 0.12, 0.020, 0.032, u.x, u.cy + u.uh / 2 - 0.08, faceZ + 0.034, metalMat);
      }
      return g;
    }

    if (item.subType === "wide_oven_tower" || item.subType === "wide_oven_single") {
      // Extra-wide 900mm full-height ovens (stacked pair or single chest-height unit) to ceiling
      const plinth = 0.12;
      addBox(w, plinth, d - 0.05, 0, plinth / 2, 0.025, darkTrimMat);
      addBox(w, h - plinth, d, 0, plinth + (h - plinth) / 2, 0, bodyMat);
      const glassDoorMat = new THREE.MeshStandardMaterial({ color: "#14171c", roughness: 0.12, metalness: 0.42 });

      if (item.subType === "wide_oven_tower") {
        // Two 900mm wide full-height (600mm tall) ovens stacked at 0.62..1.22 & 1.25..1.85
        addCabinetFronts(plinth, 0.60, 1);
        addCabinetFronts(1.88, h, 2);
        for (const oy of [0.92, 1.55]) {
          addBox(w - 0.03, 0.58, 0.026, 0, oy, -d / 2 - 0.008, metalMat);
          addBox(w - 0.09, 0.44, 0.022, 0, oy - 0.03, -d / 2 - 0.018, glassDoorMat);
          addBox(w - 0.14, 0.022, 0.036, 0, oy + 0.18, -d / 2 - 0.038, metalMat);
        }
      } else {
        // Single 900mm wide full-height oven at ergonomic chest height 0.85..1.45
        addCabinetFronts(plinth, 0.83, 1);
        addCabinetFronts(1.48, h, 2);
        const oy = 1.15;
        addBox(w - 0.03, 0.58, 0.026, 0, oy, -d / 2 - 0.008, metalMat);
        addBox(w - 0.09, 0.44, 0.022, 0, oy - 0.03, -d / 2 - 0.018, glassDoorMat);
        addBox(w - 0.14, 0.022, 0.036, 0, oy + 0.18, -d / 2 - 0.038, metalMat);
      }
      // Subtle top steam/smoke extraction visor lip
      addBox(w, 0.04, 0.14, 0, h - 0.06, -d / 2 - 0.07, metalMat);
      return g;
    }

    if (item.subType === "microwave_tower") {
      // Built-in microwave + storage tower (or upper counter-mounted microwave garage)
      const isUpper = (item.z || 0) > 0.5;
      const plinth = isUpper ? 0 : 0.12;
      if (plinth > 0) addBox(w, plinth, d - 0.05, 0, plinth / 2, 0.025, darkTrimMat);
      addBox(w, h - plinth, d, 0, plinth + (h - plinth) / 2, 0, bodyMat);
      const mwCenterY = isUpper ? 0.24 : 1.48;
      const mwH = 0.42;
      if (!isUpper) addCabinetFronts(plinth, mwCenterY - mwH / 2 - 0.02, 1);
      if (h - (mwCenterY + mwH / 2) > 0.2) addCabinetFronts(mwCenterY + mwH / 2 + 0.02, h, 1);
      const glassDoorMat = new THREE.MeshStandardMaterial({ color: "#14171c", roughness: 0.12, metalness: 0.45 });
      addBox(w - 0.04, mwH, 0.024, 0, mwCenterY, -d / 2 - 0.008, metalMat);
      addBox(w - 0.12, mwH - 0.08, 0.02, -0.02, mwCenterY, -d / 2 - 0.018, glassDoorMat);
      return g;
    }

    if (item.subType === "flush_fridge_french" || item.subType === "flush_fridge_twin" || item.subType === "flush_fridge_single") {
      // LG Fit & Max / Flush Zero-Clearance Brushed Stainless Fridge inside a floor-to-ceiling matte monolith
      // with crisp matte-black shadow reveal & push-open ceiling bridge cupboards!
      const isTwin = item.subType === "flush_fridge_twin";
      const isSingle = item.subType === "flush_fridge_single";
      const fridgeH = (isTwin || isSingle) ? 2.03 : 1.86;
      const shadowGap = 0.014;
      const cabMat = new THREE.MeshStandardMaterial({
        color: item.surroundColor || "#dcd6cc",
        roughness: 0.62,
      });
      const blackRevealMat = new THREE.MeshStandardMaterial({ color: "#121519", roughness: 0.75 });
      const steelDoorMat = new THREE.MeshStandardMaterial({
        color: item.fridgeColor || "#b4bcc4",
        roughness: 0.26,
        metalness: 0.74,
      });
      const steelSeamMat = new THREE.MeshStandardMaterial({ color: "#1e2228", roughness: 0.6 });

      // Full-height matte carcass surround (left/right cheeks + full-depth ceiling bridge above fridge)
      addBox(w, h, d - 0.025, 0, h / 2, 0.012, cabMat);
      // Matte-black recessed shadow perimeter frame around the stainless fridge opening
      addBox(w - 0.008, fridgeH + shadowGap, 0.026, 0, (fridgeH + shadowGap) / 2, -d / 2 + 0.014, blackRevealMat);

      const innerW = w - shadowGap * 2 - 0.008;
      const doorZ = -d / 2 + 0.006;

      if (isSingle) {
        // Exact single 60-70cm tall flat handleless brushed-stainless LG Fit & Max door (top fridge / bottom freezer)
        const splitY = 0.78;
        const topH = fridgeH - splitY - 0.012;
        addBox(innerW, topH, 0.022, 0, splitY + 0.012 + topH / 2, doorZ, steelDoorMat);
        const botH = splitY - 0.024;
        addBox(innerW, botH, 0.022, 0, 0.018 + botH / 2, doorZ, steelDoorMat);
        addBox(innerW - 0.01, 0.012, 0.014, 0, splitY + 0.003, doorZ + 0.004, steelSeamMat);
      } else if (isTwin) {
        // Two side-by-side 60cm flat handleless brushed-stainless LG Fit & Max doors (top fridge / bottom freezer)
        const singleW = (innerW - 0.012) / 2;
        const splitY = 0.78;
        for (const side of [-1, 1]) {
          const sx = side * (singleW / 2 + 0.006);
          const topH = fridgeH - splitY - 0.012;
          addBox(singleW, topH, 0.022, sx, splitY + 0.012 + topH / 2, doorZ, steelDoorMat);
          const botH = splitY - 0.024;
          addBox(singleW, botH, 0.022, sx, 0.018 + botH / 2, doorZ, steelDoorMat);
          addBox(singleW - 0.01, 0.012, 0.014, sx, splitY + 0.003, doorZ + 0.004, steelSeamMat);
        }
      } else {
        // Wide 86cm Zero-Clearance French-Door top + 2 uninterrupted full-width bottom freezer drawers
        const splitY = 0.74;
        const fHalfW = (innerW - 0.008) / 2;
        const topH = fridgeH - splitY - 0.012;
        addBox(fHalfW, topH, 0.022, -fHalfW / 2 - 0.004, splitY + 0.012 + topH / 2, doorZ, steelDoorMat);
        addBox(fHalfW, topH, 0.022, fHalfW / 2 + 0.004, splitY + 0.012 + topH / 2, doorZ, steelDoorMat);
        const dH = (splitY - 0.032) / 2;
        addBox(innerW, dH, 0.022, 0, 0.018 + dH / 2, doorZ, steelDoorMat);
        addBox(innerW, dH, 0.022, 0, 0.018 + dH + 0.010 + dH / 2, doorZ, steelDoorMat);
      }

      // Flush handleless push-open ceiling bridge cupboards above fridge (fridgeH -> h)
      // Rendered with a crisp dark recessed shadow reveal on all 4 edges so the separate door line reads unmistakably!
      const bridgeBot = fridgeH + shadowGap;
      const bridgeH = h - bridgeBot;
      if (bridgeH > 0.14) {
        const seam = 0.008;
        addBox(w - 0.004, bridgeH - 0.002, 0.012, 0, bridgeBot + bridgeH / 2, doorZ + 0.008, blackRevealMat);
        const doorCount = isSingle ? 1 : 2;
        const bw = (w - seam * (doorCount + 1)) / doorCount;
        const bridgeDoorMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(item.surroundColor || "#dcd6cc").multiplyScalar(0.96),
          roughness: 0.52,
        });
        for (let i = 0; i < doorCount; i++) {
          const px = -w / 2 + seam + bw * (i + 0.5) + i * seam;
          addBox(bw, bridgeH - seam * 2, 0.022, px, bridgeBot + bridgeH / 2, doorZ - 0.002, bridgeDoorMat);
        }
      }
      return g;
    }

    if (item.subType === "recoil_pendant") {
      // Smoked amber-gold blown-glass globe pendant + brushed brass rose + black helical rise-and-fall recoil cord
      const ceilH = this.data?.meta?.ceilingHeight || 2.73;
      const baseZ = item.z || 1.66;
      const globeR = Math.min(0.14, (w || 0.26) / 2);

      const brassMat = this._trackReflective(new THREE.MeshStandardMaterial({
        color: "#cca85e",
        roughness: 0.26,
        metalness: 0.86,
        envMapIntensity: 1.0,
      }));
      const collarDarkMat = new THREE.MeshStandardMaterial({ color: "#343940", roughness: 0.55, metalness: 0.3 });
      const cordMat = new THREE.MeshStandardMaterial({ color: "#15181d", roughness: 0.65, metalness: 0.15 });
      const glassMat = this._trackReflective(new THREE.MeshPhysicalMaterial({
        color: "#b99252",
        roughness: 0.08,
        metalness: 0.10,
        transparent: true,
        opacity: 0.44,
        envMapIntensity: 1.15,
        depthWrite: false,
      }));
      const haloMat = new THREE.MeshStandardMaterial({
        color: "#fff5df",
        emissive: "#ffbb66",
        emissiveIntensity: 2.2,
        roughness: 0.15,
      });
      const bulbMat = new THREE.MeshStandardMaterial({
        color: "#fff6e5",
        emissive: "#ffbb66",
        emissiveIntensity: 1.8,
        roughness: 0.2,
      });

      const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.058, 0.032, 20), brassMat);
      rose.position.set(0, ceilH - baseZ - 0.016, 0);
      g.add(rose);

      const turns = 15;
      const pts = [];
      const segs = turns * 10;
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const ang = u * turns * Math.PI * 2;
        const rad = (u < 0.05 || u > 0.95) ? 0.002 : 0.011;
        pts.push(new THREE.Vector3(Math.cos(ang) * rad, u, Math.sin(ang) * rad));
      }
      const cordCurve = new THREE.CatmullRomCurve3(pts);
      const cordGeo = new THREE.TubeGeometry(cordCurve, segs, 0.0032, 6, false);
      const cordMesh = new THREE.Mesh(cordGeo, cordMat);
      g.add(cordMesh);

      const fixtureGroup = new THREE.Group();
      const capBrass = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.018, 16), brassMat);
      capBrass.position.y = globeR + 0.082;
      const collarSlate = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.056, 16), collarDarkMat);
      collarSlate.position.y = globeR + 0.046;
      const neckBrass = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.022, 16), brassMat);
      neckBrass.position.y = globeR + 0.008;
      const globe = new THREE.Mesh(
        new THREE.SphereGeometry(globeR, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.86),
        glassMat
      );
      const bottomRimR = globeR * Math.sin(Math.PI * 0.86);
      const bottomRimY = globeR * Math.cos(Math.PI * 0.86);
      const haloRing = new THREE.Mesh(new THREE.TorusGeometry(bottomRimR, 0.0065, 10, 28), haloMat);
      haloRing.rotation.x = Math.PI / 2;
      haloRing.position.y = bottomRimY;
      const innerRing = new THREE.Mesh(new THREE.TorusGeometry(globeR * 0.34, 0.0055, 8, 20), bulbMat);
      innerRing.rotation.x = Math.PI / 2;
      innerRing.position.y = 0.018;
      const pLight = new THREE.PointLight("#ffbb66", 1.2, 4.4, 1.5);
      pLight.position.set(0, -0.04, 0);

      fixtureGroup.add(capBrass, collarSlate, neckBrass, globe, haloRing, innerRing, pLight);
      g.add(fixtureGroup);

      this.pendantRefs.push({
        id: item.id,
        baseZ,
        globeR,
        autoHighWhenClosed: !!item.autoHighWhenClosed,
        fixtureGroup,
        cordMesh,
        haloMat,
        bulbMat,
        light: pLight,
      });
      return g;
    }

    if (item.subType === "waterfall_bridge") {
      // Thick sliding upper worktop + EITHER pure vertical recessed blade (vanishes when closed!),
      // recessed T-leg, OR solid East waterfall leg!
      const isPillar = item.legStyle === "recessed_pillar";
      const isTLeg = item.legStyle === "recessed_t_leg";
      const slabT = (isPillar || isTLeg) ? 0.052 : 0.06;
      const topZ = h; // local top height (0.958m)
      const isSteel = item.worktopMaterial === "stainless" || /steel|brushed|stainless/i.test(item.label || "") || isSteelColor(baseColor);
      const bridgeMat = isSteel
        ? this._trackReflective(new THREE.MeshStandardMaterial(STEEL_PROPS))
        : new THREE.MeshStandardMaterial({ color: baseColor || "#c6cdd4", roughness: 0.45, metalness: 0.08 });
      addBox(w, slabT, d, 0, topZ - slabT / 2, 0, bridgeMat);
      addBox(w * 0.86, 0.010, d * 0.86, -w * 0.03, topZ - slabT - 0.005, 0, darkTrimMat);

      if (isPillar) {
        // Pure vertical architectural blade — NO top or bottom splay, recessed inside the base island so it vanishes when closed!
        const legX = w / 2 - 0.20;
        const legZ = 0.08;
        const legMat = this._trackReflective(new THREE.MeshStandardMaterial({
          color: item.legColor || "#2c313a",
          roughness: 0.34,
          metalness: 0.72,
          envMapIntensity: 0.85,
        }));
        const legBot = 0.006;
        const legTop = topZ - slabT;
        const colH = Math.max(0.2, legTop - legBot);
        const legMesh = addBox(0.095, colH, 0.28, legX, legBot + colH / 2, legZ, legMat);
        legMesh.visible = this.extensionT > 0.03;
        g.userData.recessedLeg = legMesh;
      } else if (isTLeg) {
        const legX = w / 2 - 0.16;
        const legMat = new THREE.MeshStandardMaterial({
          color: item.legColor || "#2c313a",
          roughness: 0.34,
          metalness: 0.72,
          envMapIntensity: 0.9,
        });
        const legBot = 0.008;
        const legTop = topZ - slabT;
        const footH = 0.028;
        const topBarH = 0.024;
        const colH = Math.max(0.2, legTop - legBot - footH - topBarH);
        const tSpan = d * 0.64;
        addBox(0.16, topBarH, tSpan, legX, legTop - topBarH / 2, 0, legMat);
        addBox(0.095, colH, 0.26, legX, legBot + footH + colH / 2, 0, legMat);
        addBox(0.14, footH, tSpan, legX, legBot + footH / 2, 0, legMat);
        addBox(0.07, 0.008, 0.07, legX, 0.004, -tSpan * 0.38, darkTrimMat);
        addBox(0.07, 0.008, 0.07, legX, 0.004, tSpan * 0.38, darkTrimMat);
      } else {
        const legH = topZ - slabT - 0.004;
        addBox(slabT, legH, d, w / 2 - slabT / 2, 0.004 + legH / 2, 0, bridgeMat);
      }
      return g;
    }

    if (item.subType === "wide_fridge") {
      // Massive floor-to-ceiling twin 700L+ fridge-freezer columns
      const plinth = 0.10;
      addBox(w, plinth, d - 0.05, 0, plinth / 2, 0.025, darkTrimMat);
      const isSteel = baseColor.toLowerCase().startsWith("#9") || baseColor.toLowerCase().startsWith("#a") || baseColor.toLowerCase().startsWith("#b");
      const fMat = new THREE.MeshStandardMaterial({
        color: baseColor,
        roughness: isSteel ? 0.28 : 0.48,
        metalness: isSteel ? 0.55 : 0.08,
      });
      const mainH = h - plinth;
      addBox(w, mainH, d - 0.04, 0, plinth + mainH / 2, 0.02, fMat);
      // Twin full-height doors with subtle vertical shadow gap + architectural pull handles
      const dw = w / 2 - 0.008;
      const topTransomY = Math.min(h - 0.35, 2.15);
      addBox(dw, topTransomY - plinth - 0.01, 0.03, -w / 4, plinth + (topTransomY - plinth) / 2, -d / 2 + 0.015, fMat);
      addBox(dw, topTransomY - plinth - 0.01, 0.03, w / 4, plinth + (topTransomY - plinth) / 2, -d / 2 + 0.015, fMat);
      if (h - topTransomY > 0.15) {
        addBox(dw, h - topTransomY - 0.01, 0.03, -w / 4, topTransomY + (h - topTransomY) / 2, -d / 2 + 0.015, fMat);
        addBox(dw, h - topTransomY - 0.01, 0.03, w / 4, topTransomY + (h - topTransomY) / 2, -d / 2 + 0.015, fMat);
      }
      // Long brushed metal handles
      addBox(0.022, 0.85, 0.035, -0.055, 1.25, -d / 2 - 0.015, metalMat);
      addBox(0.022, 0.85, 0.035, 0.055, 1.25, -d / 2 - 0.015, metalMat);
      return g;
    }

    if (item.subType === "robata") {
      // Built-in Live-Fire Robata / Braai Hearth + overhead residential-clad extraction canopy!
      const ceilH = this.data?.meta?.ceilingHeight || 2.70;
      const plinth = 0.13;
      addBox(w - 0.02, plinth, d - 0.06, 0, plinth / 2, 0.025, darkTrimMat);
      // Base hearth cabinet (closed wood/charcoal storage doors)
      const baseH = h - plinth - 0.04;
      addBox(w, baseH, d, 0, plinth + baseH / 2, 0, bodyMat);
      addCabinetFronts(plinth, plinth + baseH);
      // Stainless heat-proof surround & recessed refractory firebox
      const steelMat = new THREE.MeshStandardMaterial({ color: "#b8c1cb", roughness: 0.3, metalness: 0.72 });
      addBox(w + 0.02, 0.04, d + 0.02, 0, h - 0.02, -0.006, steelMat);
      const emberMat = new THREE.MeshStandardMaterial({ color: "#3b170b", emissive: "#ea580c", emissiveIntensity: 0.85, roughness: 0.9 });
      addBox(w - 0.18, 0.025, d - 0.18, 0, h + 0.005, 0, emberMat);
      // Raised steel grill grate bars + refractory back heat-shield
      const grateMat = new THREE.MeshStandardMaterial({ color: "#2b2f36", roughness: 0.45, metalness: 0.75 });
      addBox(w - 0.12, 0.08, 0.03, 0, h + 0.04, -d / 2 + 0.09, grateMat);
      addBox(w - 0.12, 0.08, 0.03, 0, h + 0.04, d / 2 - 0.09, grateMat);
      const bars = Math.max(6, Math.floor((w - 0.18) / 0.08));
      for (let i = 0; i <= bars; i++) {
        const bx = -(w - 0.2) / 2 + (i / bars) * (w - 0.2);
        addBox(0.014, 0.016, d - 0.18, bx, h + 0.075, 0, metalMat);
      }
      if (item.outdoor) {
        // Compact outdoor fire hood + vertical flue pipe (not tied to indoor 2.7m ceiling)
        const hoodMat = new THREE.MeshStandardMaterial({ color: "#272b30", roughness: 0.4, metalness: 0.5 });
        addBox(w, 0.55, 0.03, 0, h + 0.28, d / 2 - 0.02, steelMat);
        addBox(w + 0.04, 0.26, d * 0.82, 0, 1.88, 0.04, hoodMat);
        const flue = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.65, 16), hoodMat);
        flue.position.set(0, 2.32, 0.08);
        g.add(flue);
        return g;
      }
      // Sleek architectural flush soffit extraction above indoor robata (never bulky!)
      const soffitBot = 2.08;
      addBox(w, soffitBot - h, 0.018, 0, h + (soffitBot - h) / 2, d / 2 - 0.015, steelMat);
      const canopyMat = new THREE.MeshStandardMaterial({ color: item.canopyColor || "#2c3035", roughness: 0.45, metalness: 0.35 });
      const canopyH = Math.max(0.35, ceilH - soffitBot);
      addBox(w + 0.04, canopyH, d * 0.88, 0, soffitBot + canopyH / 2, 0.03, canopyMat);
      addBox(w + 0.05, 0.035, d * 0.9, 0, soffitBot + 0.018, 0.03, steelMat);
      return g;
    }

    if (item.subType === "fridge") {
      // Main stainless body
      const fridgeMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.3, metalness: 0.55 });
      addBox(w, h, d - 0.04, 0, h / 2, 0.02, fridgeMat);
      // Upper fridge door & lower freezer door on -Z front
      const splitY = h * 0.42;
      addBox(w - 0.01, h - splitY - 0.02, 0.04, 0, splitY + (h - splitY) / 2, -d / 2 + 0.02, fridgeMat);
      addBox(w - 0.01, splitY - 0.02, 0.04, 0, splitY / 2, -d / 2 + 0.02, fridgeMat);
      // Recessed handles
      addBox(0.022, 0.28, 0.03, w / 2 - 0.06, splitY + 0.25, -d / 2 - 0.015, metalMat);
      addBox(0.022, 0.22, 0.03, w / 2 - 0.06, splitY - 0.16, -d / 2 - 0.015, metalMat);
      return g;
    }

    if (item.subType === "oven_tower") {
      const plinth = 0.13;
      addBox(w, plinth, d - 0.05, 0, plinth / 2, 0.025, darkTrimMat);
      addBox(w, h - plinth, d, 0, plinth + (h - plinth) / 2, 0, bodyMat);
      // Lower cabinet door (0.13..0.68), double oven cavity (0.68..1.58), upper cabinet door (1.58..h)
      addCabinetFronts(plinth, 0.68, 1);
      addCabinetFronts(1.58, h, 1);
      // Stainless oven fascia + two dark glass doors
      addBox(w - 0.02, 0.88, 0.025, 0, 1.13, -d / 2 - 0.008, metalMat);
      const glassDoorMat = new THREE.MeshStandardMaterial({ color: "#15181c", roughness: 0.12, metalness: 0.4 });
      addBox(w - 0.07, 0.31, 0.02, 0, 1.33, -d / 2 - 0.018, glassDoorMat);
      addBox(w - 0.07, 0.36, 0.02, 0, 0.93, -d / 2 - 0.018, glassDoorMat);
      addBox(w - 0.14, 0.018, 0.03, 0, 1.46, -d / 2 - 0.035, metalMat);
      addBox(w - 0.14, 0.018, 0.03, 0, 1.09, -d / 2 - 0.035, metalMat);
      return g;
    }

    if (item.subType === "hob") {
      const hobMat = new THREE.MeshStandardMaterial({ color: "#141619", roughness: 0.2, metalness: 0.25 });
      addBox(w, 0.022, d, 0, 0.011, 0, hobMat);
      const burnerMat = new THREE.MeshStandardMaterial({ color: "#32373e", roughness: 0.5, metalness: 0.6 });
      const bx = w * 0.25;
      const bz = d * 0.22;
      const spots = [[-bx, -bz, 0.075], [bx, -bz, 0.09], [-bx, bz, 0.08], [bx, bz, 0.07], [0, 0, 0.095]];
      for (const [x, z, r] of spots) {
        const ring = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, 0.026, 20), burnerMat);
        ring.position.set(x, 0.03, z);
        g.add(ring);
      }
      // Refined luxury extraction options: linear suspended island hood OR flush ceiling soffit
      if (item.hasCanopy) {
        const ceilH = this.data?.meta?.ceilingHeight || 2.70;
        const baseZ = item.z || 0.90;
        const bronzeMat = new THREE.MeshStandardMaterial({ color: item.canopyColor || "#2c3035", roughness: 0.35, metalness: 0.55 });
        if (item.hoodStyle === "linear_island") {
          const hoodBot = 2.08 - baseZ;
          const hoodH = 0.14;
          const rodH = Math.max(0.2, ceilH - 2.08 - hoodH);
          const cw = item.canopyWidth || (w + 0.24);
          const cd = 0.52;
          addBox(cw, hoodH, cd, 0, hoodBot + hoodH / 2, 0, bronzeMat);
          addBox(cw - 0.06, 0.02, cd - 0.06, 0, hoodBot + 0.008, 0, metalMat);
          for (const rx of [-cw * 0.32, cw * 0.32]) {
            addBox(0.035, rodH, 0.035, rx, hoodBot + hoodH + rodH / 2, 0, bronzeMat);
          }
        } else {
          // Sleek high architectural flush soffit hood (starts at 2.12m — never crowds adjacent counters!)
          const canopyBot = 2.12 - baseZ;
          const canopyH = Math.max(0.35, ceilH - 2.12);
          const canopyW = item.canopyWidth || (w + 0.08);
          const canopyD = d + 0.06;
          addBox(canopyW, canopyH, canopyD, 0, canopyBot + canopyH / 2, 0.03, bronzeMat);
          addBox(canopyW + 0.02, 0.03, canopyD + 0.02, 0, canopyBot + 0.015, 0.03, metalMat);
        }
      }
      return g;
    }

    if (item.subType === "washer" || (item.subType === "dishwasher" && !item.integrated)) {
      const whiteMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.32, metalness: 0.08 });
      addBox(w, h, d, 0, h / 2, 0, whiteMat);
      // Control panel top strip
      addBox(w - 0.02, 0.13, 0.02, 0, h - 0.08, -d / 2 - 0.008, new THREE.MeshStandardMaterial({ color: "#e2e8f0", roughness: 0.3 }));
      if (item.subType === "washer") {
        const drumRim = new THREE.Mesh(
          new THREE.CylinderGeometry(0.19, 0.19, 0.03, 28),
          new THREE.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.3, metalness: 0.3 })
        );
        drumRim.rotation.x = Math.PI / 2;
        drumRim.position.set(0, h * 0.46, -d / 2 - 0.012);
        g.add(drumRim);
        const drumGlass = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.14, 0.034, 24),
          new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.15, metalness: 0.3 })
        );
        drumGlass.rotation.x = Math.PI / 2;
        drumGlass.position.set(0, h * 0.46, -d / 2 - 0.014);
        g.add(drumGlass);
      }
      return g;
    }

    if (item.subType === "wardrobe") {
      addBox(w, h - 0.08, d, 0, (h - 0.08) / 2, 0, bodyMat);
      // Crown cornice
      addBox(w + 0.08, 0.09, d + 0.07, 0, h - 0.045, -0.015, bodyMat);
      // 3-door front with central mirror
      const dw = w / 3;
      const mirrorMat = new THREE.MeshStandardMaterial({ color: "#bcd4e6", roughness: 0.05, metalness: 0.92 });
      addBox(dw - 0.05, h * 0.65, 0.02, 0, h * 0.44, -d / 2 - 0.01, mirrorMat);
      const panelMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(baseColor).multiplyScalar(0.85), roughness: 0.6 });
      addBox(dw - 0.05, h * 0.65, 0.02, -dw, h * 0.44, -d / 2 - 0.01, panelMat);
      addBox(dw - 0.05, h * 0.65, 0.02, dw, h * 0.44, -d / 2 - 0.01, panelMat);
      // Brass hinges/handles
      const brass = new THREE.MeshStandardMaterial({ color: "#b68e4c", roughness: 0.35, metalness: 0.7 });
      addBox(0.03, 0.08, 0.03, -dw / 2 - 0.06, h * 0.45, -d / 2 - 0.022, brass);
      addBox(0.03, 0.08, 0.03, dw / 2 + 0.06, h * 0.45, -d / 2 - 0.022, brass);
      return g;
    }

    if (item.subType === "console") {
      // Sideboard / bookcase with top slab + drawers + open shelves
      addBox(w + 0.03, 0.035, d + 0.03, 0, h - 0.018, 0, bodyMat);
      addBox(w, 0.16, d - 0.02, 0, h - 0.115, 0, bodyMat);
      // Side uprights & shelves
      addBox(0.035, h - 0.04, d - 0.03, -w / 2 + 0.02, (h - 0.04) / 2, 0, bodyMat);
      addBox(0.035, h - 0.04, d - 0.03, w / 2 - 0.02, (h - 0.04) / 2, 0, bodyMat);
      addBox(w - 0.04, 0.028, d - 0.05, 0, 0.12, 0, bodyMat);
      addBox(w - 0.04, 0.028, d - 0.05, 0, 0.38, 0, bodyMat);
      for (let i = -1; i <= 1; i++) {
        addBox(0.025, 0.025, 0.03, i * (w * 0.3), h - 0.115, -d / 2 - 0.012, darkTrimMat);
      }
      return g;
    }

    if (item.subType === "radiator") {
      const radMat = new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.35, metalness: 0.15 });
      addBox(w, h, d * 0.55, 0, h / 2, d * 0.15, radMat);
      const fins = Math.max(8, Math.floor(w / 0.065));
      for (let i = 0; i <= fins; i++) {
        const fx = -w / 2 + (i / fins) * w;
        addBox(0.022, h - 0.04, d * 0.4, fx, h / 2, -d * 0.25, radMat);
      }
      return g;
    }

    if (item.subType === "table_oval" || item.subType === "table_rect") {
      const topMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.5 });
      const legMat = new THREE.MeshStandardMaterial({ color: "#7c5838", roughness: 0.65 });
      if (item.subType === "table_oval") {
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.04, 36), topMat);
        top.scale.set(w, 1, d);
        top.position.y = h - 0.02;
        top.castShadow = true;
        top.receiveShadow = true;
        g.add(top);
      } else {
        addBox(w, 0.04, d, 0, h - 0.02, 0, topMat);
      }
      const lx = w * 0.34;
      const lz = d * 0.32;
      for (const [x, z] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.02, h - 0.04, 12), legMat);
        leg.position.set(x, (h - 0.04) / 2, z);
        leg.castShadow = true;
        g.add(leg);
      }
      return g;
    }

    if (item.subType === "lounge_counter_chair") {
      // Plush upholstered counter armchair (or dining armchair if h <= 0.86)
      const isDiningH = h <= 0.86;
      const seatY = isDiningH ? 0.46 : 0.63;
      const uphMat = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.82, metalness: 0.02 });
      const legMat = new THREE.MeshStandardMaterial({ color: "#2b2520", roughness: 0.45, metalness: 0.25 });
      // Deep plush seat cushion
      addBox(w - 0.04, 0.085, d - 0.04, 0, seatY, 0, uphMat);
      // Curved/padded backrest + wrap-around padded armrests
      const backH = h - seatY;
      addBox(w - 0.04, backH, 0.075, 0, seatY + backH / 2, d / 2 - 0.05, uphMat);
      const armH = backH * 0.62;
      addBox(0.065, armH, d * 0.68, -w / 2 + 0.05, seatY + armH / 2 + 0.02, 0.05, uphMat);
      addBox(0.065, armH, d * 0.68, w / 2 - 0.05, seatY + armH / 2 + 0.02, 0.05, uphMat);
      // Tapered walnut/bronze legs + footrest ring for counter height
      const lx = w * 0.37;
      const lz = d * 0.36;
      for (const [x, z] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.013, seatY - 0.03, 10), legMat);
        leg.position.set(x, (seatY - 0.03) / 2, z);
        leg.castShadow = true;
        g.add(leg);
      }
      if (!isDiningH) {
        addBox(lx * 2, 0.014, 0.014, 0, 0.22, -lz, legMat);
      }
      return g;
    }

    if (item.subType === "chair" || item.subType === "stool" || item.subType === "counter_chair") {
      const seatY = item.subType === "stool" ? h - 0.03 : (item.subType === "counter_chair" ? 0.63 : 0.45);
      const legMat = new THREE.MeshStandardMaterial({ color: "#3d332a", roughness: 0.6 });
      if (item.subType === "stool") {
        const seat = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, 0.04, 20), bodyMat);
        seat.position.y = seatY;
        seat.castShadow = true;
        g.add(seat);
      } else {
        addBox(w - 0.04, 0.045, d - 0.04, 0, seatY, 0, bodyMat);
        // Backrest at +d/2 (since front faces -Z)
        addBox(w - 0.06, h - seatY, 0.04, 0, seatY + (h - seatY) / 2, d / 2 - 0.03, bodyMat);
      }
      const lx = w * 0.38;
      const lz = d * 0.38;
      for (const [x, z] of [[-lx, -lz], [lx, -lz], [-lx, lz], [lx, lz]]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.013, seatY, 8), legMat);
        leg.position.set(x, seatY / 2, z);
        leg.castShadow = true;
        g.add(leg);
      }
      return g;
    }

    // Default: Base cabinet / Island / Sink / XXL Sink / Prep Sink / Tall cabinet / Wall cabinet
    const isWall = item.category === "wall_cabinet";
    const isTall = item.category === "tall_cabinet" || h > 1.3;
    const plinth = isWall ? 0 : (item.frontStyle === "grid_2x3" ? 0.03 : 0.13);
    const wtThick = isWall || isTall ? 0 : 0.038;
    const ovF = (!isWall && !isTall && item.overhang) ? Math.min(d * 0.45, item.overhang) : 0;
    const ovR = (!isWall && !isTall && item.overhangRight) ? Math.min(w * 0.35, item.overhangRight) : 0;
    const ovL = (!isWall && !isTall && item.overhangLeft) ? Math.min(w * 0.35, item.overhangLeft) : 0;
    const cabW = w - ovR - ovL;
    const cabX = (ovL - ovR) / 2;
    const cabD = d - ovF;
    const cabZ = ovF / 2; // recess cabinet carcass away from -Z seating overhang

    if (plinth > 0) {
      addBox(cabW - 0.02, plinth, cabD - 0.06, cabX, plinth / 2, cabZ + 0.025, darkTrimMat);
    }
    const bodyH = Math.max(0.1, h - plinth - wtThick);
    addBox(cabW, bodyH, cabD, cabX, plinth + bodyH / 2, cabZ, bodyMat);

    if (wtThick > 0) {
      addBox(w + 0.02, wtThick, d + 0.025, 0, h - wtThick / 2, -0.008, worktopMat);
    }

    // Helper for arbitrary-side fronts on recessed island carcass (handleless push-open!)
    const addSideFronts = (zFace, dirSign) => {
      const count = Math.max(1, Math.round(cabW / 0.58));
      const panelW = (cabW - 0.02) / count;
      const doorMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(baseColor).multiplyScalar(0.95),
        roughness: 0.5,
      });
      if (item.frontStyle === "drawers") {
        let curY = plinth;
        for (const frac of [0.22, 0.39, 0.39]) {
          const dh = bodyH * frac;
          addBox(cabW - 0.018, dh - 0.014, 0.02, cabX, curY + dh / 2, zFace + dirSign * 0.008, doorMat);
          curY += dh;
        }
        return;
      }
      for (let i = 0; i < count; i++) {
        const px = cabX - cabW / 2 + 0.01 + panelW * (i + 0.5);
        addBox(panelW - 0.014, bodyH - 0.014, 0.02, px, plinth + bodyH / 2, zFace + dirSign * 0.008, doorMat);
      }
    };

    if (item.backToBack) {
      addSideFronts(cabZ - cabD / 2, -1);
      addSideFronts(cabZ + cabD / 2, 1);
    } else if (ovF > 0.05) {
      addSideFronts(cabZ + cabD / 2, 1);
    } else {
      addCabinetFronts(plinth, plinth + bodyH);
    }

    // Brushed stainless steel slatted dish-drying rack mounted 280mm below over-sink wall cabinets (fits tall wine & pint glasses standing upright!)
    if (isWall && !item.noDryingSlats && (item.hasDryingSlats || /w_high_cabs/.test(item.id))) {
      const dropH = 0.28; // 280mm clear vertical space for tall wine/pint glasses standing up
      const rackY = -dropH;
      const rackW = w - 0.04;
      const rackD = d - 0.05;
      const slatMat = new THREE.MeshStandardMaterial({ color: "#d5dce2", roughness: 0.25, metalness: 0.84 });
      // Side vertical suspension rods
      addBox(0.012, dropH, 0.014, -rackW / 2, -dropH / 2, -rackD / 2 + 0.02, slatMat);
      addBox(0.012, dropH, 0.014, rackW / 2, -dropH / 2, -rackD / 2 + 0.02, slatMat);
      addBox(0.012, dropH, 0.014, -rackW / 2, -dropH / 2, rackD / 2 - 0.02, slatMat);
      addBox(0.012, dropH, 0.014, rackW / 2, -dropH / 2, rackD / 2 - 0.02, slatMat);
      // Perimeter frame rails
      addBox(rackW, 0.018, 0.014, 0, rackY, -rackD / 2 + 0.02, slatMat);
      addBox(rackW, 0.018, 0.014, 0, rackY, rackD / 2 - 0.02, slatMat);
      // 6 parallel stainless steel drying slats
      const slatCount = 6;
      for (let si = 0; si < slatCount; si++) {
        const sz = -rackD / 2 + 0.045 + (si / (slatCount - 1)) * (rackD - 0.09);
        addBox(rackW - 0.02, 0.008, 0.012, 0, rackY, sz, slatMat);
      }
    }

    // Massive XXL single-bowl chef's sink (750–900mm) or compact prep sink — BOTH with commercial pull-down spray nozzle!
    if (item.subType === "xxl_sink" || item.subType === "prep_sink") {
      const isXXL = item.subType === "xxl_sink";
      const basinW = Math.min(isXXL ? 0.88 : 0.42, w - 0.10);
      const basinD = Math.min(isXXL ? 0.48 : 0.40, d - 0.14);
      const rimMat = metalMat;
      const bowlMat = new THREE.MeshStandardMaterial({ color: "#8c96a2", metalness: 0.72, roughness: 0.32 });
      addBox(basinW + 0.05, 0.016, basinD + 0.05, 0, h + 0.007, 0, rimMat);
      addBox(basinW - 0.02, 0.022, basinD - 0.02, 0, h + 0.004, 0, bowlMat);

      // Commercial high-arc gooseneck pull-down coil spray tap (on BOTH main XXL sink and prep sink!)
      const tapZ = basinD / 2 + 0.045;
      const tapH = isXXL ? 0.46 : 0.38;
      const reach = isXXL ? 0.18 : 0.15;
      // Base collar + vertical riser
      const baseCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.030, 0.04, 14), metalMat);
      baseCollar.position.set(0, h + 0.02, tapZ);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, tapH * 0.68, 12), metalMat);
      stem.position.set(0, h + tapH * 0.34, tapZ);
      // Mixer side lever
      const lever = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.09, 8), metalMat);
      lever.rotation.z = Math.PI / 2;
      lever.position.set(0.05, h + 0.09, tapZ);
      // Coiled spring rings along upper riser
      for (let ri = 0; ri < 6; ri++) {
        const coil = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0035, 6, 14), metalMat);
        coil.rotation.x = Math.PI / 2;
        coil.position.set(0, h + tapH * 0.40 + ri * 0.026, tapZ);
        g.add(coil);
      }
      // Gooseneck curved arch
      const arch = new THREE.Mesh(new THREE.TorusGeometry(reach / 2, 0.011, 10, 18, Math.PI), metalMat);
      arch.rotation.y = Math.PI / 2;
      arch.position.set(0, h + tapH * 0.72, tapZ - reach / 2);
      // Horizontal stabilizer bracket arm
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, reach * 0.92), metalMat);
      brace.position.set(0, h + tapH * 0.62, tapZ - reach * 0.46);
      // Pull-down spray nozzle head (tapered metallic body + dark rubber spray face)
      const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.026, 0.085, 14), metalMat);
      nozzle.position.set(0, h + tapH * 0.62, tapZ - reach);
      const sprayFace = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.014, 14), darkTrimMat);
      sprayFace.position.set(0, h + tapH * 0.62 - 0.046, tapZ - reach);
      g.add(baseCollar, stem, lever, arch, brace, nozzle, sprayFace);
    }

    // Standard sink bowl + tap on top of worktop
    if (item.subType === "sink") {
      const basinW = Math.min(0.46, w * 0.42);
      const basinD = Math.min(0.42, d * 0.72);
      const sinkX = -w / 2 + 0.09 + basinW / 2;
      addBox(basinW + 0.04, 0.015, basinD + 0.04, sinkX, h + 0.006, 0, metalMat);
      addBox(basinW - 0.04, 0.02, basinD - 0.04, sinkX, h + 0.003, 0, new THREE.MeshStandardMaterial({ color: "#8c96a0", metalness: 0.7, roughness: 0.35 }));
      // Drainer tray
      addBox(Math.min(0.42, w * 0.36), 0.01, basinD, w / 2 - 0.28, h + 0.005, 0, metalMat);
      // Swan-neck tap
      const tapStem = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.26, 12), metalMat);
      tapStem.position.set(sinkX, h + 0.13, basinD / 2 + 0.03);
      const tapSpout = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.022, 0.14), metalMat);
      tapSpout.position.set(sinkX, h + 0.25, basinD / 2 - 0.03);
      g.add(tapStem, tapSpout);
    }

    return g;
  }

  _updateSelectionHighlight() {
    if (this.selectionBox) {
      this.scene.remove(this.selectionBox);
      this.selectionBox.geometry.dispose();
      this.selectionBox.material.dispose();
      this.selectionBox = null;
    }
    if (!this.selectedId) return;
    const grp = this.itemMeshes.get(this.selectedId);
    if (!grp) return;
    this.selectionBox = new THREE.BoxHelper(grp, 0x3b82f6);
    this.scene.add(this.selectionBox);
  }

  _updateCutawayWalls() {
    if (!this.options.cutawayWalls) return;
    const camDir = new THREE.Vector3().subVectors(this.camera.position, this.roomCenter);
    camDir.y = 0;
    if (camDir.lengthSq() < 0.01) return;
    camDir.normalize();

    for (const wg of this.wallGroups) {
      // Hide walls on the camera side of the room (facing toward the camera)
      const dot = wg.normal.dot(camDir);
      wg.upperGroup.visible = dot < 0.32;
    }
  }

  _animate() {
    requestAnimationFrame(() => this._animate());
    this.controls.update();
    this._updateCutawayWalls();
    if (this.selectionBox) this.selectionBox.update();
    this.renderer.render(this.scene, this.camera);
  }
}
