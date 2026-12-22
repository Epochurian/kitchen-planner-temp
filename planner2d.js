import { computeVariantMetrics, pctDelta, formatPct } from "./metrics.js?v=26";
import { resolveKineticItem } from "./kinetic.js?v=17";

const SVG_NS = "http://www.w3.org/2000/svg";

function el(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(node);
  return node;
}

export class Planner2D {
  constructor(svgEl, callbacks) {
    this.svg = svgEl;
    this.cb = callbacks;
    this.data = null;
    this.selectedId = null;
    this.options = {
      showOverlay: false,
      showWallCabs: true,
      showDimensions: true,
      showAxes: true,
      showSockets: true,
      showExtras: true,
      snap: true,
      measureMode: false,
      pinMode: false,
    };

    // ViewBox in meters (includes kitchen + full North-to-South sandstone decking & South boundary wall)
    this.vb = { x: -0.78, y: -4.25, w: 10.65, h: 10.05 };
    this.defaultVb = { ...this.vb };

    this.dragState = null;
    this.measurePts = [];
    this.pins = [];
    this.extensionT = 0;

    this._initEvents();
  }

  setExtension(t) {
    this.extensionT = Math.max(0, Math.min(1, Number(t) || 0));
    this.render();
  }

  setData(data) {
    this.data = data;
    this.render();
  }

  setSelected(id) {
    this.selectedId = id;
    this.render();
  }

  setOption(key, val) {
    this.options[key] = val;
    if (key === "measureMode" && !val) {
      this.measurePts = [];
    }
    this.svg.style.cursor = (this.options.pinMode || this.options.measureMode) ? "crosshair" : "";
    this.render();
  }

  addPin(pt) {
    const label = `P${this.pins.length + 1}`;
    const pin = {
      label,
      x: Math.round(pt.x * 100) / 100,
      y: Math.round(pt.y * 100) / 100,
      z: pt.z !== undefined ? Math.round(pt.z * 100) / 100 : null,
    };
    this.pins.push(pin);
    this.render();
    return pin;
  }

  clearPins() {
    this.pins = [];
    this.render();
  }

  resetView() {
    this.vb = { ...this.defaultVb };
    this._applyViewBox();
  }

  _applyViewBox() {
    this.svg.setAttribute("viewBox", `${this.vb.x} ${this.vb.y} ${this.vb.w} ${this.vb.h}`);
  }

  _screenToWorld(clientX, clientY) {
    const pt = this.svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const ctm = this.svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    const p = pt.matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }

  _snap(val) {
    if (!this.options.snap) return Math.round(val * 1000) / 1000;
    return Math.round(val / 0.05) * 0.05;
  }

  _initEvents() {
    this.svg.addEventListener("wheel", (e) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.12 : 0.89;
      const mouse = this._screenToWorld(e.clientX, e.clientY);
      const nw = Math.min(18, Math.max(1.5, this.vb.w * factor));
      const nh = nw * (this.vb.h / this.vb.w);
      const rx = (mouse.x - this.vb.x) / this.vb.w;
      const ry = (mouse.y - this.vb.y) / this.vb.h;
      this.vb.x = mouse.x - rx * nw;
      this.vb.y = mouse.y - ry * nh;
      this.vb.w = nw;
      this.vb.h = nh;
      this._applyViewBox();
    }, { passive: false });

    this.svg.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      const world = this._screenToWorld(e.clientX, e.clientY);

      if (this.options.pinMode || e.shiftKey) {
        const pt = { x: Math.round(world.x * 100) / 100, y: Math.round(world.y * 100) / 100 };
        this.cb.onPinCoord?.(pt);
        return;
      }

      if (this.options.measureMode) {
        const pt = { x: this._snap(world.x), y: this._snap(world.y) };
        if (this.measurePts.length >= 2) this.measurePts = [];
        this.measurePts.push(pt);
        this.render();
        return;
      }

      const itemGroup = e.target.closest("[data-item-id]");
      if (itemGroup) {
        const id = itemGroup.getAttribute("data-item-id");
        const variant = this._activeVariant();
        const item = variant?.items.find((it) => it.id === id);
        if (!item) return;

        this.selectedId = id;
        this.cb.onSelect?.(id);
        this.render();

        if (!item.locked) {
          this.svg.setPointerCapture(e.pointerId);
          this.dragState = {
            type: "item",
            id,
            startWorld: world,
            origCx: item.cx,
            origCy: item.cy,
            moved: false,
          };
        }
        return;
      }

      // Click empty background -> pan (and deselect if no move)
      this.svg.setPointerCapture(e.pointerId);
      this.dragState = {
        type: "pan",
        startClient: { x: e.clientX, y: e.clientY },
        origVb: { ...this.vb },
        moved: false,
      };
    });

    this.svg.addEventListener("pointermove", (e) => {
      const hoverWorld = this._screenToWorld(e.clientX, e.clientY);
      this.cb.onHoverCoord?.(hoverWorld);
      if (!this.dragState) return;

      if (this.dragState.type === "item") {
        const world = this._screenToWorld(e.clientX, e.clientY);
        const dx = world.x - this.dragState.startWorld.x;
        const dy = world.y - this.dragState.startWorld.y;
        if (Math.hypot(dx, dy) > 0.015) this.dragState.moved = true;
        if (!this.dragState.moved) return;

        const variant = this._activeVariant();
        const item = variant?.items.find((it) => it.id === this.dragState.id);
        if (!item) return;
        item.cx = Number(this._snap(this.dragState.origCx + dx).toFixed(3));
        item.cy = Number(this._snap(this.dragState.origCy + dy).toFixed(3));
        this.render();
        this.cb.onLiveChange?.(item);
      } else if (this.dragState.type === "pan") {
        const rect = this.svg.getBoundingClientRect();
        const dxPx = e.clientX - this.dragState.startClient.x;
        const dyPx = e.clientY - this.dragState.startClient.y;
        if (Math.hypot(dxPx, dyPx) > 4) this.dragState.moved = true;
        if (!this.dragState.moved) return;
        const scaleX = this.dragState.origVb.w / rect.width;
        const scaleY = this.dragState.origVb.h / rect.height;
        this.vb.x = this.dragState.origVb.x - dxPx * scaleX;
        this.vb.y = this.dragState.origVb.y - dyPx * scaleY;
        this._applyViewBox();
      }
    });

    const endDrag = () => {
      if (!this.dragState) return;
      const ds = this.dragState;
      this.dragState = null;
      if (ds.type === "item" && ds.moved) {
        this.cb.onCommit?.();
      } else if (ds.type === "pan" && !ds.moved) {
        this.selectedId = null;
        this.cb.onSelect?.(null);
        this.render();
      }
    };

    this.svg.addEventListener("pointerup", endDrag);
    this.svg.addEventListener("pointercancel", endDrag);
  }

  _activeVariant() {
    if (!this.data) return null;
    return this.data.variants[this.data.activeVariant];
  }

  _activeRoom() {
    const v = this._activeVariant();
    return v?.room || this.data?.room;
  }

  render() {
    if (!this.data) return;
    this.svg.innerHTML = "";
    this._applyViewBox();

    // Defs: hatch pattern + grid pattern
    const defs = el("defs", {}, this.svg);

    const gridSmall = el("pattern", { id: "grid-small", width: 0.5, height: 0.5, patternUnits: "userSpaceOnUse" }, defs);
    el("path", { d: "M 0.5 0 L 0 0 0 0.5", fill: "none", stroke: "#e2e5e0", "stroke-width": 0.008 }, gridSmall);

    const gridLarge = el("pattern", { id: "grid-large", width: 1.0, height: 1.0, patternUnits: "userSpaceOnUse" }, defs);
    el("rect", { width: 1.0, height: 1.0, fill: "url(#grid-small)" }, gridLarge);
    el("path", { d: "M 1 0 L 0 0 0 1", fill: "none", stroke: "#cfd5cc", "stroke-width": 0.014 }, gridLarge);

    const wallHatch = el("pattern", {
      id: "wall-hatch",
      width: 0.14,
      height: 0.14,
      patternUnits: "userSpaceOnUse",
      patternTransform: "rotate(45)",
    }, defs);
    el("rect", { width: 0.14, height: 0.14, fill: "#4b5563" }, wallHatch);
    el("line", { x1: 0, y1: 0, x2: 0, y2: 0.14, stroke: "#6b7280", "stroke-width": 0.035 }, wallHatch);

    // Background grid
    el("rect", { x: -10, y: -10, width: 30, height: 30, fill: "url(#grid-large)" }, this.svg);

    // Optional reference floorplan overlay aligned to 1:100 calibration
    const ref = this.data.meta?.refOverlay;
    if (this.options.showOverlay && ref) {
      const wM = ref.imgWidth / ref.pxPerMeter;
      const hM = ref.imgHeight / ref.pxPerMeter;
      const xM = -ref.originPx[0] / ref.pxPerMeter;
      const yM = -ref.originPx[1] / ref.pxPerMeter;
      el("image", {
        href: ref.image,
        x: xM,
        y: yM,
        width: wM,
        height: hM,
        opacity: 0.42,
        "pointer-events": "none",
      }, this.svg);
    }

    // Full lowered beige sandstone decking polygon (-0.34m below kitchen FFL) matching architectural site plan
    const deckPtsStr = [
      [5.44, 5.24], [5.44, -0.45], [6.30, -0.45], [6.30, -3.20],
      [5.44, -3.20], [5.44, -4.10], [9.25, -4.10], [9.25, -0.75],
      [8.65, -0.55], [8.55, 0.45], [8.30, 1.85], [8.05, 3.35], [8.15, 5.24],
    ].map((p) => p.join(",")).join(" ");

    el("polygon", {
      points: deckPtsStr,
      fill: "rgba(218, 205, 185, 0.48)",
      stroke: "rgba(160, 145, 120, 0.75)",
      "stroke-width": 0.03,
    }, this.svg);

    // Adjacent North bay footprint outline (reference context)
    el("rect", {
      x: 5.44, y: -3.20, width: 0.86, height: 2.75,
      fill: "rgba(148, 163, 184, 0.14)",
      stroke: "#94a3b8",
      "stroke-width": 0.02,
      "stroke-dasharray": "0.08 0.05",
    }, this.svg);

    // Variant-aware exterior sandstone steps down (-0.34m deck)
    const isBaseline = this.data?.activeVariant === "existing";
    if (isBaseline) {
      // Existing single-door stepped landing at y=2.48..3.58
      el("rect", {
        x: 5.44, y: 2.42, width: 0.82, height: 1.22,
        fill: "rgba(205, 190, 168, 0.72)", stroke: "#78716c", "stroke-width": 0.02,
      }, this.svg);
      el("rect", {
        x: 5.44, y: 2.52, width: 0.44, height: 1.02,
        fill: "rgba(225, 214, 195, 0.85)", stroke: "#57534e", "stroke-width": 0.02,
      }, this.svg);
      const stLbl = el("text", {
        x: 5.86, y: 3.07, fill: "#57534e", "font-size": 0.09, "font-weight": 700,
        "text-anchor": "middle", transform: "rotate(90 5.86 3.07)", "pointer-events": "none",
      }, this.svg);
      stLbl.textContent = "STEP DN";
    } else if (this.data?.activeVariant !== "blank_shell_extension") {
      // Prospective designs: Full-width double step down across entire 3.05m minimal glass slider
      el("rect", {
        x: 5.44, y: 0.42, width: 0.42, height: 3.14,
        fill: "rgba(226, 215, 198, 0.88)", stroke: "#64748b", "stroke-width": 0.02,
      }, this.svg);
      el("rect", {
        x: 5.86, y: 0.42, width: 0.42, height: 3.14,
        fill: "rgba(212, 199, 178, 0.82)", stroke: "#64748b", "stroke-width": 0.02,
      }, this.svg);
      const stLbl = el("text", {
        x: 6.07, y: 1.98, fill: "#475569", "font-size": 0.105, "font-weight": 700,
        "text-anchor": "middle", transform: "rotate(90 6.07 1.98)", "pointer-events": "none",
      }, this.svg);
      stLbl.textContent = "DOUBLE STEP DN (-340mm)";
    }

    // South garden boundary wall line at y = 5.30m & North boundary at y = -4.15m
    el("line", { x1: 5.44, y1: 5.30, x2: 8.85, y2: 5.30, stroke: "#4b5563", "stroke-width": 0.14 }, this.svg);
    el("line", { x1: 5.44, y1: -4.15, x2: 9.35, y2: -4.15, stroke: "#64748b", "stroke-width": 0.08 }, this.svg);
    const wallLbl = el("text", {
      x: 7.1, y: 5.54, fill: "#64748b", "font-size": 0.105, "font-weight": 600,
      "text-anchor": "middle", "pointer-events": "none",
    }, this.svg);
    wallLbl.textContent = "SOUTH GARDEN BOUNDARY WALL";
    const gardenTxt = el("text", {
      x: 7.35, y: 1.95, fill: "#8c7b65", "font-size": 0.125, "font-weight": 600,
      "letter-spacing": 0.04, "text-anchor": "middle", "pointer-events": "none",
    }, this.svg);
    gardenTxt.textContent = "LOWERED SANDSTONE DECK (-340mm)";

    // Room floor & walls
    const room = this._activeRoom();
    const poly = room.polygon;
    const ptsStr = poly.map(([x, y]) => `${x},${y}`).join(" ");

    // Outer wall mass (thick stroke around interior polygon)
    const wallT = room.wallThickness || 0.24;
    el("polygon", {
      points: ptsStr,
      fill: this.options.showOverlay ? "rgba(255,255,255,0.45)" : "#ffffff",
      stroke: "url(#wall-hatch)",
      "stroke-width": wallT,
      "stroke-linejoin": "miter",
    }, this.svg);

    // Clean interior floor fill (covers inner half of stroke so stroke extends outward only!)
    el("polygon", {
      points: ptsStr,
      fill: this.options.showOverlay ? "rgba(255,255,255,0.35)" : "#fafaf8",
      stroke: "#1f2937",
      "stroke-width": 0.032,
      "stroke-linejoin": "miter",
    }, this.svg);

    // Openings (doors & windows)
    this._renderOpenings(room.openings || [], wallT);

    // Items (sorted: canopy/roof behind/top, floor/dining/base first, countertops/hob, then wall_cabinets on top)
    const variant = this._activeVariant();
    const items = (variant?.items || []).slice().sort((a, b) => {
      const order = (it) => {
        if (it.subType === "socket_double" || it.subType === "socket_usbc" || it.subType === "light_switch_4gang") return 7;
        if (it.subType === "ceiling_beam" || it.subType === "led_panel") return 6;
        if (it.subType === "deck_canopy" || it.subType === "grill_shelter") return 5;
        if (it.isExtra) return 4.5;
        if (it.category === "wall_cabinet") return 4;
        if (it.subType === "hob" || it.subType === "induction_full" || it.subType === "wok_burner" || it.subType === "sliding_top") return 3;
        if (it.category === "tall_cabinet" || it.subType === "wardrobe" || it.subType === "step_ladder") return 2;
        return 1;
      };
      return order(a) - order(b);
    });

    const isExtraItem = (it) =>
      !!it.isExtra ||
      it.category === "seating" ||
      ["chair", "counter_chair", "lounge_counter_chair", "stool"].includes(it.subType);

    const itemsLayer = el("g", { id: "layer-items" }, this.svg);
    for (const item of items) {
      if (item.category === "wall_cabinet" && !this.options.showWallCabs) continue;
      if ((item.subType === "socket_double" || item.subType === "socket_usbc") && !this.options.showSockets) continue;
      if (isExtraItem(item) && !this.options.showExtras) continue;
      if (item.kinetic) {
        const k = resolveKineticItem(item, this.extensionT);
        if (!k.visible) continue;
        this._renderItem({ ...item, cx: k.cx, cy: k.cy, w: k.w, d: k.d, rot: k.rot }, itemsLayer);
      } else {
        this._renderItem(item, itemsLayer);
      }
    }

    // Architectural dimensions
    if (this.options.showDimensions) {
      this._renderDimensions(poly, variant?.items || []);
    }

    // Design-specific architectural facts box (live-computed vs Baseline)
    this._renderFactsBox(variant);

    // Measure tape overlay
    if (this.measurePts.length > 0) {
      this._renderMeasure();
    }

    // Coordinate axis rulers (X West->East, Y North->South)
    if (this.options.showAxes) {
      this._renderAxes(poly);
    }

    // Dropped coordinate pins
    if (this.pins.length > 0) {
      this._renderPins();
    }
  }

  _renderOpenings(openings, wallT) {
    const g = el("g", { id: "layer-openings", "pointer-events": "none" }, this.svg);

    for (const op of openings) {
      const dx = op.x2 - op.x1;
      const dy = op.y2 - op.y1;
      const len = Math.hypot(dx, dy);
      if (len < 0.01) continue;
      const ux = dx / len;
      const uy = dy / len;
      // Outward normal (assuming polygon edge direction is clockwise)
      const nx = uy;
      const ny = -ux;

      // Clear wall opening gap
      const midOffset = wallT * 0.25;
      const ox1 = op.x1 + nx * midOffset;
      const oy1 = op.y1 + ny * midOffset;
      const ox2 = op.x2 + nx * midOffset;
      const oy2 = op.y2 + ny * midOffset;

      el("line", {
        x1: ox1,
        y1: oy1,
        x2: ox2,
        y2: oy2,
        stroke: "#fafaf8",
        "stroke-width": wallT * 0.62,
      }, g);

      if (op.type === "minimal_slider") {
        // Architectural 2-panel minimal-frame maximum-glass slider
        const mx = (op.x1 + op.x2) / 2;
        const my = (op.y1 + op.y2) / 2;
        el("line", { x1: op.x1, y1: op.y1, x2: op.x2, y2: op.y2, stroke: "#0284c7", "stroke-width": 0.018 }, g);
        el("line", { x1: op.x1 + nx * 0.045, y1: op.y1 + ny * 0.045, x2: mx + nx * 0.045, y2: my + ny * 0.045, stroke: "#1e293b", "stroke-width": 0.028 }, g);
        el("line", { x1: mx + nx * 0.015, y1: my + ny * 0.015, x2: op.x2 + nx * 0.015, y2: op.y2 + ny * 0.015, stroke: "#0369a1", "stroke-width": 0.028 }, g);
        // Ultra-slim 22mm center interlock tick
        el("circle", { cx: mx + nx * 0.03, cy: my + ny * 0.03, r: 0.022, fill: "#1e293b" }, g);
      } else if (op.type === "sliding_glass") {
        // Full-height architectural multi-track sliding glass wall (openable corner)
        el("line", { x1: op.x1, y1: op.y1, x2: op.x2, y2: op.y2, stroke: "#0284c7", "stroke-width": 0.022, "stroke-dasharray": "0.08 0.05" }, g);
        el("line", {
          x1: op.x1 + nx * 0.08, y1: op.y1 + ny * 0.08,
          x2: op.x2 + nx * 0.08, y2: op.y2 + ny * 0.08,
          stroke: "#0284c7", "stroke-width": 0.022,
        }, g);
        // Overlapping stacked glass leaf bars
        const openFrac = op.openFraction ?? 0.55;
        const sx1 = op.x1 + dx * openFrac;
        const sy1 = op.y1 + dy * openFrac;
        el("line", { x1: sx1, y1: sy1, x2: op.x2, y2: op.y2, stroke: "#1e293b", "stroke-width": 0.045 }, g);
        el("line", {
          x1: sx1 + nx * 0.055, y1: sy1 + ny * 0.055,
          x2: op.x2 + nx * 0.055, y2: op.y2 + ny * 0.055,
          stroke: "#0369a1", "stroke-width": 0.032,
        }, g);
      } else if (op.type === "pocket_door") {
        // Architectural pocket sliding door (zero swing arc)
        el("line", { x1: op.x1, y1: op.y1, x2: op.x2, y2: op.y2, stroke: "#64748b", "stroke-width": 0.02, "stroke-dasharray": "0.06 0.05" }, g);
        el("line", {
          x1: op.x1 + nx * 0.03,
          y1: op.y1 + ny * 0.03,
          x2: op.x1 + dx * 0.45 + nx * 0.03,
          y2: op.y1 + dy * 0.45 + ny * 0.03,
          stroke: "#1f2937",
          "stroke-width": 0.05,
        }, g);
        // Pocket arrow indicator
        const mx = (op.x1 + op.x2) / 2 + nx * 0.03;
        const my = (op.y1 + op.y2) / 2 + ny * 0.03;
        el("circle", { cx: mx, cy: my, r: 0.035, fill: "#3b82f6" }, g);
      } else if (op.type === "bifold_door") {
        // Architectural bi-fold door: open track + zig-zag folding glazed panels
        const panels = op.panels || 4;
        el("line", { x1: op.x1, y1: op.y1, x2: op.x2, y2: op.y2, stroke: "#0284c7", "stroke-width": 0.022, "stroke-dasharray": "0.08 0.05" }, g);
        el("line", { x1: op.x1 + nx * 0.1, y1: op.y1 + ny * 0.1, x2: op.x2 + nx * 0.1, y2: op.y2 + ny * 0.1, stroke: "#0284c7", "stroke-width": 0.02 }, g);
        // Zig-zag folded leaves projecting slightly outward
        let dPath = `M ${op.x1} ${op.y1}`;
        for (let p = 1; p <= panels; p++) {
          const t = p / panels;
          const px = op.x1 + dx * t + (p % 2 === 1 ? nx * 0.28 : 0);
          const py = op.y1 + dy * t + (p % 2 === 1 ? ny * 0.28 : 0);
          dPath += ` L ${px} ${py}`;
        }
        el("path", { d: dPath, fill: "none", stroke: "#0369a1", "stroke-width": 0.042, "stroke-linejoin": "round" }, g);
      } else if (op.type === "window") {
        // Double glazing lines + sill outline
        el("line", { x1: op.x1, y1: op.y1, x2: op.x2, y2: op.y2, stroke: "#0284c7", "stroke-width": 0.04 }, g);
        el("line", {
          x1: op.x1 + nx * 0.09,
          y1: op.y1 + ny * 0.09,
          x2: op.x2 + nx * 0.09,
          y2: op.y2 + ny * 0.09,
          stroke: "#0284c7",
          "stroke-width": 0.03,
        }, g);
        el("line", {
          x1: op.x1 + nx * 0.045,
          y1: op.y1 + ny * 0.045,
          x2: op.x2 + nx * 0.045,
          y2: op.y2 + ny * 0.045,
          stroke: "#bae6fd",
          "stroke-width": 0.055,
        }, g);
      } else {
        // Door / Patio door with swing arc
        // Determine hinge point & swing direction
        const hingeStart = op.hinge !== "end";
        const hx = hingeStart ? op.x1 : op.x2;
        const hy = hingeStart ? op.y1 : op.y2;
        const ex = hingeStart ? op.x2 : op.x1;
        const ey = hingeStart ? op.y2 : op.y1;

        // Direction along closed leaf from hinge -> latch
        const lx = ex - hx;
        const ly = ey - hy;

        // Open leaf direction: perpendicular to edge, inward (-n) or outward (+n)
        const dirSign = op.swing === "outward" ? 1 : -1;
        // For entry_door at x=0.996, y=0->0.793, polygon goes up from (0.996,0.793)->(0.996,0),
        // while opening is stored y1=0 -> y2=0.793, so compute true inward direction toward room center (2.7, 2.0):
        const mx = (op.x1 + op.x2) / 2;
        const my = (op.y1 + op.y2) / 2;
        const toCenterX = 2.7 - mx;
        const toCenterY = 2.0 - my;
        // Perpendicular candidates: (-ly, lx) and (ly, -lx) normalized
        let px = -ly / len;
        let py = lx / len;
        const dotCenter = px * toCenterX + py * toCenterY;
        // Make (px, py) point INWARD first
        if (dotCenter < 0) {
          px = -px;
          py = -py;
        }
        // Flip if outward
        if (dirSign > 0) {
          px = -px;
          py = -py;
        }

        const openX = hx + px * len;
        const openY = hy + py * len;

        // Draw open door leaf
        el("line", {
          x1: hx,
          y1: hy,
          x2: openX,
          y2: openY,
          stroke: op.type === "patio_door" ? "#0369a1" : "#374151",
          "stroke-width": 0.045,
        }, g);

        // Compute SVG arc sweep flag using 2D cross product of (closed) x (open)
        const cross = lx * (openY - hy) - ly * (openX - hx);
        const sweep = cross > 0 ? 1 : 0;
        el("path", {
          d: `M ${ex} ${ey} A ${len} ${len} 0 0 ${sweep} ${openX} ${openY}`,
          fill: "none",
          stroke: op.type === "patio_door" ? "#38bdf8" : "#6b7280",
          "stroke-width": 0.022,
          "stroke-dasharray": "0.08 0.06",
        }, g);
      }
    }
  }

  _renderItem(item, parent) {
    const isSel = item.id === this.selectedId;
    const isWallCab = item.category === "wall_cabinet";
    const g = el("g", {
      "data-item-id": item.id,
      transform: `translate(${item.cx}, ${item.cy}) rotate(${item.rot || 0})`,
      cursor: item.locked ? "default" : "grab",
    }, parent);

    const hw = item.w / 2;
    const hd = item.d / 2;
    const fill = item.color || "#9ca3af";
    const stroke = isSel ? "#2563eb" : "#1f2937";
    const sw = isSel ? 0.042 : 0.02;

    if (item.subType === "light_switch_4gang") {
      el("rect", { x: -0.07, y: -0.025, width: 0.14, height: 0.05, rx: 0.01, fill: "#b45309", stroke: "#ffffff", "stroke-width": 0.012 }, g);
      const t = el("text", { x: 0, y: 0.005, fill: "#ffffff", "font-size": 0.038, "font-weight": 700, "text-anchor": "middle", "dominant-baseline": "middle" }, g);
      t.textContent = "4G";
      return;
    }

    if (item.subType === "led_panel") {
      el("rect", { x: -hw, y: -0.025, width: item.w, height: 0.05, rx: 0.01, fill: "#fef08a", stroke: "#ca8a04", "stroke-width": 0.012 }, g);
      return;
    }

    if (item.subType === "step_ladder") {
      el("rect", { x: -hw, y: -hd, width: item.w, height: item.d, rx: 0.02, fill: "#b48a60", stroke: "#78350f", "stroke-width": 0.016 }, g);
      el("line", { x1: -hw + 0.03, y1: 0, x2: hw - 0.03, y2: 0, stroke: "#fef3c7", "stroke-width": 0.015 }, g);
      return;
    }

    if (item.subType === "kettle") {
      el("circle", { cx: 0, cy: 0, r: 0.095, fill: "#e2e8f0", stroke: "#334155", "stroke-width": 0.016 }, g);
      el("line", { x1: 0.07, y1: 0, x2: 0.13, y2: 0, stroke: "#334155", "stroke-width": 0.022 }, g);
      return;
    }

    if (item.subType === "toaster") {
      el("rect", { x: -0.14, y: -0.10, width: 0.28, height: 0.20, rx: 0.03, fill: "#cbd5e1", stroke: "#334155", "stroke-width": 0.015 }, g);
      el("line", { x1: -0.09, y1: -0.035, x2: 0.09, y2: -0.035, stroke: "#1e293b", "stroke-width": 0.016 }, g);
      el("line", { x1: -0.09, y1: 0.035, x2: 0.09, y2: 0.035, stroke: "#1e293b", "stroke-width": 0.016 }, g);
      return;
    }

    if (item.subType === "cutting_board") {
      el("rect", { x: -hw, y: -hd, width: item.w, height: item.d, rx: 0.02, fill: "#c99862", stroke: "#7c5128", "stroke-width": 0.015 }, g);
      el("line", { x1: -hw + 0.06, y1: 0.02, x2: hw - 0.06, y2: -0.02, stroke: "#475569", "stroke-width": 0.014 }, g);
      return;
    }

    if (item.subType === "place_setting") {
      // Dinner plate + napkin + knife/fork/spoon + wine glass
      el("circle", { cx: 0, cy: 0.02, r: 0.125, fill: "#ffffff", stroke: "#64748b", "stroke-width": 0.012 }, g);
      el("circle", { cx: 0, cy: 0.02, r: 0.085, fill: "none", stroke: "#cbd5e1", "stroke-width": 0.008 }, g);
      // Napkin left, cutlery sides, glass top-right
      el("rect", { x: -0.22, y: -0.08, width: 0.06, height: 0.18, rx: 0.01, fill: item.color || "#d6d3cd", stroke: "#94a3b8", "stroke-width": 0.008 }, g);
      el("line", { x1: -0.15, y1: -0.08, x2: -0.15, y2: 0.10, stroke: "#475569", "stroke-width": 0.012 }, g);
      el("line", { x1: 0.155, y1: -0.08, x2: 0.155, y2: 0.10, stroke: "#475569", "stroke-width": 0.012 }, g);
      el("line", { x1: 0.19, y1: -0.06, x2: 0.19, y2: 0.10, stroke: "#475569", "stroke-width": 0.012 }, g);
      el("circle", { cx: 0.14, cy: -0.13, r: 0.036, fill: "rgba(186,230,253,0.7)", stroke: "#475569", "stroke-width": 0.01 }, g);
      return;
    }

    if (item.subType === "socket_double" || item.subType === "socket_usbc") {
      // Discrete low-profile UK switched double socket (teal) or USB-C + UK socket (indigo)
      const isUsb = item.subType === "socket_usbc";
      el("rect", {
        x: -0.068, y: -0.034, width: 0.136, height: 0.068, rx: 0.014,
        fill: isUsb ? "#4338ca" : "#0f766e",
        stroke: isSel ? "#2563eb" : "#ffffff",
        "stroke-width": 0.012,
      }, g);
      el("circle", { cx: -0.032, cy: 0, r: 0.012, fill: "#ffffff" }, g);
      el("circle", { cx: 0.032, cy: 0, r: 0.012, fill: "#ffffff" }, g);
      if (isUsb) {
        el("rect", { x: -0.01, y: -0.012, width: 0.02, height: 0.024, rx: 0.005, fill: "#93c5fd" }, g);
      }
      return;
    }

    if (item.subType === "ceiling_beam") {
      // Architectural overhead structural RSJ downstand beam (dashed lines)
      el("rect", {
        x: -hw,
        y: -hd,
        width: item.w,
        height: item.d,
        fill: "rgba(180, 83, 9, 0.06)",
        stroke: isSel ? "#2563eb" : "#b45309",
        "stroke-width": 0.02,
        "stroke-dasharray": "0.10 0.06",
        "pointer-events": "stroke",
      }, g);
      const t = el("text", {
        x: 0,
        y: 0,
        fill: "#92400e",
        "font-size": 0.075,
        "font-family": "ui-monospace, monospace",
        "font-weight": 600,
        "text-anchor": "middle",
        "dominant-baseline": "middle",
        "pointer-events": "none",
      }, g);
      t.textContent = item.label || "RSJ Beam";
      return;
    }

    if (item.subType === "zinc_fascia") {
      // Subtle dashed roof overhang edge line in 2D
      el("rect", {
        x: -hw, y: -hd, width: item.w, height: item.d,
        fill: "none", stroke: "#475569", "stroke-width": 0.018, "stroke-dasharray": "0.10 0.06",
        "pointer-events": "none",
      }, g);
      return;
    }

    if (item.subType === "steel_column") {
      // Round structural steel column inside openable glass corner
      el("circle", {
        cx: 0,
        cy: 0,
        r: Math.max(item.w, item.d) / 2,
        fill: "#272b30",
        stroke: isSel ? "#2563eb" : "#0f172a",
        "stroke-width": 0.022,
      }, g);
      return;
    }

    if (item.subType === "recoil_pendant") {
      // Overhead rise-and-fall smoked-glass pendant marker (dashed brass circle + crosshairs so exact symmetry is visible on 2D plan!)
      const r = Math.max(0.11, (item.w || 0.26) / 2);
      el("circle", {
        cx: 0,
        cy: 0,
        r,
        fill: "rgba(217, 155, 62, 0.16)",
        stroke: isSel ? "#2563eb" : "#b47b2a",
        "stroke-width": isSel ? 0.028 : 0.018,
        "stroke-dasharray": "0.04 0.03",
      }, g);
      el("circle", {
        cx: 0,
        cy: 0,
        r: 0.026,
        fill: "#d99b3e",
      }, g);
      const t = el("text", {
        x: 0,
        y: -r - 0.03,
        fill: "#925e18",
        "font-size": 0.075,
        "font-weight": 700,
        "text-anchor": "middle",
        "pointer-events": "none",
      }, g);
      t.textContent = `P${item.pendantIndex || ""}`;
      return;
    }

    if (item.subType === "deck_canopy" || item.subType === "grill_shelter") {
      // Compact detached freestanding grill canopy outline
      el("rect", {
        x: -hw,
        y: -hd,
        width: item.w,
        height: item.d,
        rx: 0.03,
        fill: "rgba(51, 65, 85, 0.06)",
        stroke: isSel ? "#2563eb" : "#475569",
        "stroke-width": 0.02,
        "stroke-dasharray": "0.10 0.06",
        "pointer-events": "stroke",
      }, g);
      // 2 rear posts only (cantilevered freestanding hood)
      for (const [px, py] of [[-hw + 0.06, hd - 0.06], [hw - 0.06, hd - 0.06]]) {
        el("rect", { x: px - 0.04, y: py - 0.04, width: 0.08, height: 0.08, fill: "#334155" }, g);
      }
      return;
    }

    if (item.subType === "corner_cabinet" && item.w >= 0.85 && item.d >= 0.85) {
      // Standard 900×900mm L-shaped 2-part bi-fold corner base cabinet
      const notch = Math.min(0.32, Math.max(0.24, Math.min(item.w, item.d) - 0.58));
      const pts = [
        [-hw, -hd],
        [hw - notch, -hd],
        [hw - notch, -hd + notch],
        [hw, -hd + notch],
        [hw, hd],
        [-hw, hd],
      ]
        .map((p) => p.join(","))
        .join(" ");
      el("polygon", {
        points: pts,
        fill: item.worktopColor || "#d4d8dd",
        stroke: isSel ? "#2563eb" : "#334155",
        "stroke-width": isSel ? 0.032 : 0.018,
      }, g);
      // Dashed 2-part bi-fold door indicator at inner 90° notch
      el("polyline", {
        points: `${hw - notch},${-hd} ${hw - notch},${-hd + notch} ${hw},${-hd + notch}`,
        fill: "none",
        stroke: "#2563eb",
        "stroke-width": 0.022,
        "stroke-dasharray": "0.05 0.03",
      }, g);
      // Carousel circle inside L-corner
      el("circle", {
        cx: -hw + (item.w - notch) * 0.52,
        cy: hd - (item.d - notch) * 0.52,
        r: 0.24,
        fill: "none",
        stroke: "rgba(51,65,85,0.35)",
        "stroke-width": 0.014,
        "stroke-dasharray": "0.04 0.03",
      }, g);
      const lbl = el("text", {
        x: -hw + 0.30,
        y: hd - 0.22,
        fill: "#1e293b",
        "font-size": 0.095,
        "font-family": "-apple-system, BlinkMacSystemFont, Inter, sans-serif",
        "font-weight": 600,
        "text-anchor": "middle",
        "pointer-events": "none",
      }, g);
      lbl.textContent = "90×90 L-Corner";
      return;
    }

    if (item.subType === "lounge_counter_chair") {
      // Plush curved upholstered counter armchair
      el("rect", {
        x: -hw,
        y: -hd,
        width: item.w,
        height: item.d,
        rx: 0.13,
        fill,
        "fill-opacity": 0.9,
        stroke,
        "stroke-width": sw,
      }, g);
      // Curved wrap-around backrest + armrests
      el("path", {
        d: `M ${-hw + 0.04} ${-hd + 0.12} L ${-hw + 0.04} ${hd - 0.05} L ${hw - 0.04} ${hd - 0.05} L ${hw - 0.04} ${-hd + 0.12}`,
        fill: "none",
        stroke: "#1f2937",
        "stroke-opacity": 0.45,
        "stroke-width": 0.055,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      }, g);
      return;
    }

    if (item.subType === "table_oval") {
      el("ellipse", {
        cx: 0,
        cy: 0,
        rx: hw,
        ry: hd,
        fill: "#f3ece1",
        stroke,
        "stroke-width": sw,
      }, g);
    } else if (item.subType === "chair" || item.subType === "stool" || item.subType === "counter_chair") {
      el("rect", {
        x: -hw,
        y: -hd,
        width: item.w,
        height: item.d,
        rx: item.subType === "stool" ? hw : 0.06,
        fill,
        "fill-opacity": 0.82,
        stroke,
        "stroke-width": sw,
      }, g);
      if (item.subType === "chair" || item.subType === "counter_chair") {
        // Backrest at +hd (since front faces -y)
        el("rect", {
          x: -hw + 0.03,
          y: hd - 0.08,
          width: item.w - 0.06,
          height: 0.07,
          rx: 0.03,
          fill: "#1f2937",
          "fill-opacity": 0.35,
        }, g);
      }
    } else {
      // Main rectangular footprint
      el("rect", {
        x: -hw,
        y: -hd,
        width: item.w,
        height: item.d,
        rx: item.subType === "fridge" || item.subType === "washer" ? 0.03 : 0.01,
        fill: isWallCab ? "rgba(168, 119, 73, 0.22)" : (item.worktopColor ? this._tintWorktop(item.worktopColor) : fill),
        "fill-opacity": isWallCab ? 1 : (item.subType === "hob" ? 0.92 : 0.85),
        stroke: isSel ? "#2563eb" : (isWallCab ? "#92400e" : "#1f2937"),
        "stroke-width": sw,
        "stroke-dasharray": isWallCab ? "0.08 0.05" : null,
      }, g);

      // Recessed leg dashed footprint indicator on sliding island extensions
      if (item.subType === "waterfall_bridge" && item.legStyle === "recessed_pillar") {
        if (this.extensionT > 0.03) {
          const legX = hw - 0.20;
          el("rect", {
            x: legX - 0.048,
            y: 0.08 - 0.14,
            width: 0.096,
            height: 0.28,
            rx: 0.01,
            fill: "rgba(30, 41, 59, 0.35)",
            stroke: "#1e293b",
            "stroke-width": 0.014,
            "stroke-dasharray": "0.03 0.02",
          }, g);
        }
      } else if (item.subType === "waterfall_bridge" && item.legStyle === "recessed_t_leg") {
        const legX = hw - 0.16;
        const tSpan = item.d * 0.64;
        el("rect", {
          x: legX - 0.07,
          y: -tSpan / 2,
          width: 0.14,
          height: tSpan,
          rx: 0.015,
          fill: "rgba(30, 41, 59, 0.14)",
          stroke: "#334155",
          "stroke-width": 0.014,
          "stroke-dasharray": "0.04 0.03",
        }, g);
        el("rect", {
          x: legX - 0.048,
          y: -0.13,
          width: 0.096,
          height: 0.26,
          rx: 0.01,
          fill: "rgba(30, 41, 59, 0.35)",
          stroke: "#1e293b",
          "stroke-width": 0.012,
        }, g);
      }

      // Overhang dashed knee-line(s) on counter-height dining islands (front & optional right/left ends)
      const ovF = item.overhang || 0;
      const ovR = item.overhangRight || 0;
      const ovL = item.overhangLeft || 0;
      if (ovF > 0.05 || ovR > 0.05 || ovL > 0.05) {
        el("rect", {
          x: -hw + ovL,
          y: -hd + ovF,
          width: item.w - ovL - ovR,
          height: item.d - ovF,
          fill: "none",
          stroke: "#475569",
          "stroke-width": 0.016,
          "stroke-dasharray": "0.06 0.05",
        }, g);
      }
      if (item.backToBack) {
        el("line", {
          x1: -hw,
          y1: 0.08,
          x2: hw,
          y2: 0.08,
          stroke: "#475569",
          "stroke-width": 0.014,
          "stroke-dasharray": "0.04 0.04",
        }, g);
      }

      // Front face indicator line along y = -hd (local front = North)
      if (!isWallCab && item.subType !== "hob" && item.subType !== "radiator") {
        el("line", {
          x1: -hw + 0.03,
          y1: -hd + 0.035,
          x2: hw - 0.03,
          y2: -hd + 0.035,
          stroke: "#111827",
          "stroke-opacity": 0.35,
          "stroke-width": 0.022,
        }, g);
      }

      // SubType architectural symbols
      if (item.subType === "xxl_sink" || item.subType === "prep_sink") {
        // Massive single-bowl chef's sink (or compact prep sink)
        const padX = item.subType === "xxl_sink" ? 0.06 : 0.05;
        const padY = 0.07;
        const bw = Math.min(item.subType === "xxl_sink" ? 0.90 : 0.44, item.w - padX * 2);
        const bd = Math.min(0.48, item.d - padY * 2);
        el("rect", { x: -bw / 2, y: -bd / 2, width: bw, height: bd, rx: 0.03, fill: "#e2e8f0", stroke: "#334155", "stroke-width": 0.022 }, g);
        el("rect", { x: -bw / 2 + 0.04, y: -bd / 2 + 0.04, width: bw - 0.08, height: bd - 0.08, rx: 0.02, fill: "#cbd5e1", stroke: "#64748b", "stroke-width": 0.012 }, g);
        el("circle", { cx: 0, cy: 0, r: 0.032, fill: "#475569" }, g);
        el("circle", { cx: 0, cy: bd / 2 - 0.02, r: 0.028, fill: "#0284c7" }, g);
      } else if (item.subType === "robata") {
        // Live-fire Robata / Braai grill grate + glowing ember bed
        const gw = item.w - 0.14;
        const gd = item.d - 0.14;
        el("rect", { x: -gw / 2, y: -gd / 2, width: gw, height: gd, rx: 0.02, fill: "#291a14", stroke: "#ea580c", "stroke-width": 0.024 }, g);
        const bars = Math.max(5, Math.floor(gw / 0.09));
        for (let i = 1; i < bars; i++) {
          const bx = -gw / 2 + (i / bars) * gw;
          el("line", { x1: bx, y1: -gd / 2 + 0.02, x2: bx, y2: gd / 2 - 0.02, stroke: "#fdba74", "stroke-width": 0.012, "stroke-opacity": 0.75 }, g);
        }
      } else if (item.subType === "wide_fridge") {
        // Twin full-height 700L+ fridge-freezer columns
        el("line", { x1: 0, y1: -hd, x2: 0, y2: hd, stroke: "#1f2937", "stroke-width": 0.022 }, g);
        el("line", { x1: -hw + 0.05, y1: -hd + 0.03, x2: -0.05, y2: -hd + 0.03, stroke: "#334155", "stroke-width": 0.025 }, g);
        el("line", { x1: 0.05, y1: -hd + 0.03, x2: hw - 0.05, y2: -hd + 0.03, stroke: "#334155", "stroke-width": 0.025 }, g);
      } else if (item.subType === "sink") {
        // Basin + drainer
        const bw = Math.min(0.46, item.w * 0.42);
        const bd = Math.min(0.42, item.d * 0.72);
        el("rect", { x: -hw + 0.09, y: -bd / 2, width: bw, height: bd, rx: 0.04, fill: "#e5e7eb", stroke: "#475569", "stroke-width": 0.018 }, g);
        el("circle", { cx: -hw + 0.09 + bw / 2, cy: 0, r: 0.028, fill: "#64748b" }, g);
        el("circle", { cx: -hw + 0.09 + bw / 2, cy: bd / 2 - 0.04, r: 0.024, fill: "#0284c7" }, g);
        // Drainer grooves on right side
        for (let i = 0; i < 4; i++) {
          const gy = -bd / 2 + 0.06 + i * ((bd - 0.12) / 3);
          el("line", {
            x1: -hw + 0.14 + bw,
            y1: gy,
            x2: hw - 0.08,
            y2: gy,
            stroke: "#94a3b8",
            "stroke-width": 0.014,
          }, g);
        }
      } else if (item.subType === "induction_full") {
        // Full-surface frameless induction hob with subtle free-zone grid crosshairs
        el("rect", { x: -hw + 0.025, y: -hd + 0.025, width: item.w - 0.05, height: item.d - 0.05, rx: 0.015, fill: "#181c22", stroke: "#64748b", "stroke-width": 0.014 }, g);
        for (const cx of [-item.w * 0.28, 0, item.w * 0.28]) {
          for (const cy of [-item.d * 0.22, item.d * 0.22]) {
            el("line", { x1: cx - 0.04, y1: cy, x2: cx + 0.04, y2: cy, stroke: "#94a3b8", "stroke-width": 0.012 }, g);
            el("line", { x1: cx, y1: cy - 0.04, x2: cx, y2: cy + 0.04, stroke: "#94a3b8", "stroke-width": 0.012 }, g);
          }
        }
      } else if (item.subType === "wok_burner") {
        // Dedicated high-BTU cast-iron wok burner ring & brass crown
        el("rect", { x: -hw + 0.02, y: -hd + 0.02, width: item.w - 0.04, height: item.d - 0.04, rx: 0.015, fill: "#1e2228", stroke: "#f59e0b", "stroke-width": 0.018 }, g);
        const rOuter = Math.min(hw, hd) * 0.72;
        el("circle", { cx: 0, cy: 0, r: rOuter, fill: "none", stroke: "#e2e8f0", "stroke-width": 0.022 }, g);
        el("circle", { cx: 0, cy: 0, r: rOuter * 0.42, fill: "#f59e0b" }, g);
        for (let a = 0; a < 4; a++) {
          const ang = (a * Math.PI) / 2 + Math.PI / 4;
          el("line", {
            x1: Math.cos(ang) * rOuter * 0.45, y1: Math.sin(ang) * rOuter * 0.45,
            x2: Math.cos(ang) * rOuter * 1.05, y2: Math.sin(ang) * rOuter * 1.05,
            stroke: "#cbd5e1", "stroke-width": 0.018,
          }, g);
        }
      } else if (item.subType === "hob") {
        const bx = item.w * 0.24;
        const by = item.d * 0.23;
        const burners = [
          [-bx, -by, 0.075],
          [bx, -by, 0.095],
          [-bx, by, 0.085],
          [bx, by, 0.068],
        ];
        for (const [cx, cy, r] of burners) {
          el("circle", { cx, cy, r, fill: "none", stroke: "#e2e8f0", "stroke-width": 0.018 }, g);
          el("circle", { cx, cy, r: r * 0.35, fill: "#94a3b8" }, g);
        }
      } else if (item.subType === "oven_tower" || item.subType === "wide_oven_tower" || item.subType === "wide_oven_single") {
        el("line", { x1: -hw, y1: -hd, x2: hw, y2: hd, stroke: "#1f2937", "stroke-opacity": 0.35, "stroke-width": 0.015 }, g);
        el("line", { x1: hw, y1: -hd, x2: -hw, y2: hd, stroke: "#1f2937", "stroke-opacity": 0.35, "stroke-width": 0.015 }, g);
      } else if (item.subType === "microwave_tower") {
        el("rect", { x: -hw + 0.08, y: -hd + 0.08, width: item.w - 0.16, height: item.d - 0.16, rx: 0.02, fill: "none", stroke: "#1f2937", "stroke-opacity": 0.4, "stroke-width": 0.015 }, g);
      } else if (item.subType === "integrated_bin") {
        // Partly pulled-out bin drawer showing bin rim & liner bag!
        el("rect", { x: -hw + 0.04, y: -hd - 0.20, width: item.w - 0.08, height: 0.22, rx: 0.015, fill: "#e2e8f0", stroke: "#475569", "stroke-width": 0.016, "stroke-dasharray": "0.04 0.03" }, g);
        el("ellipse", { cx: 0, cy: -hd - 0.09, rx: Math.min(0.14, item.w * 0.34), ry: 0.08, fill: "#f8fafc", stroke: "#334155", "stroke-width": 0.016 }, g);
      } else if (item.subType === "glass_shelving") {
        el("rect", { x: -hw, y: -hd, width: item.w, height: item.d, fill: "rgba(186, 230, 253, 0.45)", stroke: "#0284c7", "stroke-width": 0.018 }, g);
      } else if (item.subType === "washer" || item.subType === "dishwasher") {
        el("circle", { cx: 0, cy: 0, r: Math.min(hw, hd) * 0.55, fill: "none", stroke: "#64748b", "stroke-width": 0.02 }, g);
      } else if (item.subType === "wardrobe") {
        el("line", { x1: -hw / 3, y1: -hd, x2: -hw / 3, y2: hd, stroke: "#3b2314", "stroke-width": 0.015 }, g);
        el("line", { x1: hw / 3, y1: -hd, x2: hw / 3, y2: hd, stroke: "#3b2314", "stroke-width": 0.015 }, g);
        el("line", { x1: -hw / 3 + 0.05, y1: -hd + 0.02, x2: hw / 3 - 0.05, y2: -hd + 0.02, stroke: "#bae6fd", "stroke-width": 0.03 }, g);
      } else if (item.subType === "radiator") {
        const fins = Math.max(4, Math.floor(item.w / 0.09));
        for (let i = 1; i < fins; i++) {
          const x = -hw + (i / fins) * item.w;
          el("line", { x1: x, y1: -hd, x2: x, y2: hd, stroke: "#64748b", "stroke-width": 0.012 }, g);
        }
      }
    }

    // Selection glow halo
    if (isSel) {
      el("rect", {
        x: -hw - 0.04,
        y: -hd - 0.04,
        width: item.w + 0.08,
        height: item.d + 0.08,
        rx: 0.04,
        fill: "rgba(59, 130, 246, 0.12)",
        stroke: "#3b82f6",
        "stroke-width": 0.025,
        "stroke-dasharray": "0.08 0.05",
        "pointer-events": "none",
      }, g);
    }

    // Readable upright label (counter-rotate so text stays legible)
    // Skip labels on small/self-evident symbols or unselected wall cabinets (prevents base/wall overlap)
    const showLabel =
      item.subType !== "chair" &&
      item.subType !== "counter_chair" &&
      item.subType !== "lounge_counter_chair" &&
      item.subType !== "stool" &&
      item.subType !== "radiator" &&
      item.subType !== "hob" &&
      item.subType !== "induction_full" &&
      item.subType !== "wok_burner" &&
      item.subType !== "socket_double" &&
      item.subType !== "socket_usbc" &&
      item.subType !== "light_switch_4gang" &&
      item.subType !== "led_panel" &&
      item.subType !== "step_ladder" &&
      !item.isExtra &&
      (!isWallCab || isSel) &&
      item.w >= 0.45;

    if (showLabel) {
      const lblGroup = el("g", {
        transform: `rotate(${-(item.rot || 0)})`,
        "pointer-events": "none",
      }, g);

      // Compute effective horizontal box width on screen after rotation
      const rad = ((item.rot || 0) * Math.PI) / 180;
      const effW = Math.abs(item.w * Math.cos(rad)) + Math.abs(item.d * Math.sin(rad));
      const effH = Math.abs(item.w * Math.sin(rad)) + Math.abs(item.d * Math.cos(rad));

      // Wrap label cleanly onto up to 2 lines if long
      const words = (item.label || "").split(/\s+/);
      let lines = [item.label || ""];
      if ((item.label || "").length > 13 && words.length > 1) {
        const mid = Math.ceil(words.length / 2);
        lines = [words.slice(0, mid).join(" "), words.slice(mid).join(" ")];
      }
      const maxChars = Math.max(...lines.map((l) => l.length), 6);
      // Estimate font size so longest line stays inside 88% of box width
      const fitByWidth = (effW * 0.88) / (maxChars * 0.58);
      const fitByHeight = (effH * 0.65) / (lines.length + 0.8);
      const fontSize = Math.min(0.095, Math.max(0.052, Math.min(fitByWidth, fitByHeight)));

      const textColor = (item.subType === "wardrobe" || item.subType === "robata") ? "#f8fafc" : "#111827";
      const yOffset = item.id === "peninsula_base" ? 0.36 : (item.subType === "robata" ? 0.0 : 0.0);
      const lineStep = fontSize * 1.18;
      const startY = yOffset - ((lines.length - 1) * lineStep) / 2;

      lines.forEach((line, idx) => {
        const txt = el("text", {
          x: 0,
          y: startY + idx * lineStep,
          fill: textColor,
          "font-size": fontSize,
          "font-weight": 600,
          "text-anchor": "middle",
          "dominant-baseline": "middle",
          stroke: textColor === "#111827" ? "rgba(255,255,255,0.9)" : "rgba(0,0,0,0.78)",
          "stroke-width": Math.min(0.024, fontSize * 0.32),
          "paint-order": "stroke",
        }, lblGroup);
        txt.textContent = line;
      });

      if (this.options.showDimensions && (isSel || (effW >= 0.85 && effH >= 0.55))) {
        const dimTxt = el("text", {
          x: 0,
          y: startY + lines.length * lineStep + fontSize * 0.08,
          fill: isSel ? "#1d4ed8" : "#475569",
          "font-size": Math.max(0.048, fontSize * 0.76),
          "font-family": "ui-monospace, monospace",
          "text-anchor": "middle",
          "dominant-baseline": "middle",
          stroke: "rgba(255,255,255,0.88)",
          "stroke-width": 0.02,
          "paint-order": "stroke",
        }, lblGroup);
        dimTxt.textContent = `${Math.round(item.w * 1000)}×${Math.round(item.d * 1000)}`;
      }
    }
  }

  _tintWorktop(hex) {
    // Slightly soften dark worktop in 2D so symbols stay legible
    if (hex === "#1d1f21" || hex === "#111111" || hex === "#000000") return "#d6d3cd";
    return hex;
  }

  _renderDimensions(poly, items) {
    const g = el("g", { id: "layer-dims", "pointer-events": "none" }, this.svg);
    const xs = poly.map((p) => p[0]);
    const ys = poly.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const drawDim = (x1, y1, x2, y2, label, color = "#475569") => {
      el("line", { x1, y1, x2, y2, stroke: color, "stroke-width": 0.014 }, g);
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy);
      if (len < 0.01) return;
      const nx = (-dy / len) * 0.06;
      const ny = (dx / len) * 0.06;
      el("line", { x1: x1 - nx, y1: y1 - ny, x2: x1 + nx, y2: y1 + ny, stroke: color, "stroke-width": 0.016 }, g);
      el("line", { x1: x2 - nx, y1: y2 - ny, x2: x2 + nx, y2: y2 + ny, stroke: color, "stroke-width": 0.016 }, g);
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      const angle = Math.abs(dy) > Math.abs(dx) ? -90 : 0;
      const t = el("text", {
        x: mx,
        y: my,
        fill: color,
        "font-size": 0.11,
        "font-family": "ui-monospace, monospace",
        "font-weight": 600,
        "text-anchor": "middle",
        "dominant-baseline": "middle",
        transform: angle ? `rotate(${angle} ${mx} ${my})` : null,
        stroke: "#f4f5f2",
        "stroke-width": 0.055,
        "paint-order": "stroke",
      }, g);
      t.textContent = label;
    };

    // Overall external room spans
    drawDim(minX, minY - 0.42, maxX, minY - 0.42, `${(maxX - minX).toFixed(2)} m`);
    drawDim(minX - 0.42, minY, minX - 0.42, maxY, `${(maxY - minY).toFixed(2)} m`);
    // Key interior sub-spans
    drawDim(0.996, -0.22, 5.148, -0.22, `4.15 m (north wall)`, "#64748b");
    if (maxX > 6.2) {
      drawDim(5.443, -0.22, maxX, -0.22, `${(maxX - 5.443).toFixed(2)} m (ext)`, "#0284c7");
      drawDim(maxX + 0.28, 0.037, maxX + 0.28, 3.93, `3.89 m (full glass)`, "#0284c7");
    } else {
      drawDim(5.68, 0.44, 5.68, 3.56, `3.12 m (patio)`, "#0284c7");
    }

    // Selected item live distance guides to room bounds
    if (this.selectedId) {
      const it = items.find((i) => i.id === this.selectedId);
      if (it) {
        const rad = ((it.rot || 0) * Math.PI) / 180;
        const bw = Math.abs(it.w * Math.cos(rad)) + Math.abs(it.d * Math.sin(rad));
        const bd = Math.abs(it.w * Math.sin(rad)) + Math.abs(it.d * Math.cos(rad));
        const left = it.cx - bw / 2;
        const right = it.cx + bw / 2;
        const top = it.cy - bd / 2;
        const bottom = it.cy + bd / 2;
        if (left > 0.08) drawDim(0, it.cy, left, it.cy, `${Math.round(left * 1000)}mm`, "#2563eb");
        if (top > 0.08) drawDim(it.cx, 0.037, it.cx, top, `${Math.round((top - 0.037) * 1000)}mm`, "#2563eb");
        if (maxX - right > 0.08) drawDim(right, it.cy, maxX, it.cy, `${Math.round((maxX - right) * 1000)}mm`, "#2563eb");
        if (maxY - bottom > 0.08) drawDim(it.cx, bottom, it.cx, maxY, `${Math.round((maxY - bottom) * 1000)}mm`, "#2563eb");
      }
    }
  }

  _renderMeasure() {
    const g = el("g", { id: "layer-measure", "pointer-events": "none" }, this.svg);
    for (const pt of this.measurePts) {
      el("circle", { cx: pt.x, cy: pt.y, r: 0.055, fill: "#ef4444", stroke: "#fff", "stroke-width": 0.02 }, g);
    }
    if (this.measurePts.length === 2) {
      const [a, b] = this.measurePts;
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      el("line", { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: "#ef4444", "stroke-width": 0.028, "stroke-dasharray": "0.07 0.04" }, g);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2 - 0.14;
      const txt = el("text", {
        x: mx,
        y: my,
        fill: "#b91c1c",
        "font-size": 0.14,
        "font-family": "ui-monospace, monospace",
        "font-weight": 700,
        "text-anchor": "middle",
        stroke: "#ffffff",
        "stroke-width": 0.06,
        "paint-order": "stroke",
      }, g);
      txt.textContent = `${Math.round(dist * 1000)} mm (${dist.toFixed(2)} m)`;
    }
  }

  _renderAxes(poly) {
    const xs = poly.map((p) => p[0]);
    const ys = poly.map((p) => p[1]);
    const maxX = Math.max(...xs);
    const maxY = Math.max(...ys);
    const g = el("g", { id: "layer-axes", "pointer-events": "none" }, this.svg);

    // X ruler along South outer edge (y = maxY + 0.34) so it never collides with North dimension lines
    const yAxis = maxY + 0.34;
    el("line", { x1: 0, y1: yAxis, x2: Math.ceil(maxX), y2: yAxis, stroke: "#2563eb", "stroke-width": 0.016, opacity: 0.7 }, g);
    for (let x = 0; x <= Math.ceil(maxX) + 0.01; x += 0.5) {
      const isWhole = Math.abs(x - Math.round(x)) < 0.01;
      const tickH = isWhole ? 0.11 : 0.06;
      el("line", { x1: x, y1: yAxis - tickH / 2, x2: x, y2: yAxis + tickH / 2, stroke: "#2563eb", "stroke-width": isWhole ? 0.018 : 0.011, opacity: 0.8 }, g);
      if (isWhole || x === 0.5 || x === 1.5 || x === 2.5 || x === 3.5 || x === 4.5) {
        const t = el("text", {
          x, y: yAxis + 0.21,
          fill: isWhole ? "#1d4ed8" : "#64748b",
          "font-size": isWhole ? 0.105 : 0.08,
          "font-family": "ui-monospace, monospace",
          "font-weight": isWhole ? 700 : 500,
          "text-anchor": "middle",
        }, g);
        t.textContent = isWhole ? `${x.toFixed(0)}m` : `${x.toFixed(1)}`;
      }
    }
    const xLbl = el("text", {
      x: maxX / 2, y: yAxis + 0.39,
      fill: "#1d4ed8", "font-size": 0.095, "font-family": "ui-monospace, monospace", "font-weight": 700, "text-anchor": "middle",
    }, g);
    xLbl.textContent = "X AXIS (West → East, metres)";

    // Y ruler along West outer edge (x = -0.58)
    const xAxis = -0.62;
    el("line", { x1: xAxis, y1: 0, x2: xAxis, y2: Math.ceil(maxY), stroke: "#2563eb", "stroke-width": 0.016, opacity: 0.7 }, g);
    for (let y = 0; y <= Math.ceil(maxY) + 0.01; y += 0.5) {
      const isWhole = Math.abs(y - Math.round(y)) < 0.01;
      const tickW = isWhole ? 0.11 : 0.06;
      el("line", { x1: xAxis - tickW / 2, y1: y, x2: xAxis + tickW / 2, y2: y, stroke: "#2563eb", "stroke-width": isWhole ? 0.018 : 0.011, opacity: 0.8 }, g);
      if (isWhole) {
        const t = el("text", {
          x: xAxis - 0.10, y: y + 0.035,
          fill: "#1d4ed8", "font-size": 0.105, "font-family": "ui-monospace, monospace", "font-weight": 700, "text-anchor": "end",
        }, g);
        t.textContent = `${y.toFixed(0)}m`;
      }
    }
    const yLbl = el("text", {
      x: xAxis - 0.28, y: maxY / 2,
      fill: "#1d4ed8", "font-size": 0.095, "font-family": "ui-monospace, monospace", "font-weight": 700, "text-anchor": "middle",
      transform: `rotate(-90 ${xAxis - 0.28} ${maxY / 2})`,
    }, g);
    yLbl.textContent = "Y AXIS (North → South)";

    // Origin badge (0,0)
    el("circle", { cx: 0, cy: 0, r: 0.045, fill: "#2563eb", opacity: 0.85 }, g);
  }

  _renderPins() {
    const g = el("g", { id: "layer-pins", "pointer-events": "none" }, this.svg);
    for (const pin of this.pins) {
      // Crosshair lines
      el("line", { x1: pin.x - 0.14, y1: pin.y, x2: pin.x + 0.14, y2: pin.y, stroke: "#d97706", "stroke-width": 0.02 }, g);
      el("line", { x1: pin.x, y1: pin.y - 0.14, x2: pin.x, y2: pin.y + 0.14, stroke: "#d97706", "stroke-width": 0.02 }, g);
      el("circle", { cx: pin.x, cy: pin.y, r: 0.065, fill: "#f59e0b", stroke: "#ffffff", "stroke-width": 0.022 }, g);

      const coordTxt = pin.z !== null
        ? `${pin.label}: ${pin.x.toFixed(2)}, ${pin.y.toFixed(2)}, z${pin.z.toFixed(2)}`
        : `${pin.label}: (${pin.x.toFixed(2)}m, ${pin.y.toFixed(2)}m)`;
      const pillW = coordTxt.length * 0.068 + 0.14;
      const px = pin.x + 0.11;
      const py = pin.y - 0.22;

      el("rect", {
        x: px, y: py, width: pillW, height: 0.21, rx: 0.05,
        fill: "#0f172a", stroke: "#f59e0b", "stroke-width": 0.018, opacity: 0.94,
      }, g);
      const t = el("text", {
        x: px + 0.07, y: py + 0.145,
        fill: "#fef3c7", "font-size": 0.105, "font-family": "ui-monospace, monospace", "font-weight": 700,
      }, g);
      t.textContent = coordTxt;
    }
  }

  _renderFactsBox(variant) {
    if (!variant || !this.data) return;
    const vid = this.data.activeVariant;
    if (vid && vid.startsWith("blank_")) return;

    const m = computeVariantMetrics(variant);
    const baseVariant = this.data.variants?.existing;
    const base = baseVariant ? computeVariantMetrics(baseVariant) : null;
    const isBaseline = vid === "existing";

    const rows = [
      {
        label: m.hasExtension ? "Worktop (Closed)" : "Worktop Area",
        val: `${m.worktop.total.toFixed(2)} m²`,
        delta: base ? pctDelta(m.worktop.total, base.worktop.total) : null,
      },
      ...(m.hasExtension ? [{
        label: "Worktop (Extended)",
        val: `${m.worktopExtended.total.toFixed(2)} m²`,
        delta: base ? pctDelta(m.worktopExtended.total, base.worktop.total) : null,
      }] : []),
      {
        label: "Hob Area",
        val: `${m.hob.total.toFixed(2)} m²`,
        delta: base ? pctDelta(m.hob.total, base.hob.total) : null,
      },
      {
        label: "Oven / MW Vol.",
        val: `${Math.round(m.oven.total)} L`,
        delta: base ? pctDelta(m.oven.total, base.oven.total) : null,
      },
      {
        label: "Full-Depth Cabs",
        val: `${Math.round(m.fullCab.total).toLocaleString()} L`,
        delta: base ? pctDelta(m.fullCab.total, base.fullCab.total) : null,
      },
      {
        label: "Reduced-Depth Cabs",
        val: `${Math.round(m.reducedCab.total).toLocaleString()} L`,
        delta: base ? pctDelta(m.reducedCab.total, base.reducedCab.total) : null,
      },
      {
        label: "Total Cabinet Vol.",
        val: `${Math.round(m.totalCab.total).toLocaleString()} L`,
        delta: base ? pctDelta(m.totalCab.total, base.totalCab.total) : null,
      },
    ];

    // Architectural title/facts block tucked cleanly in the open SE garden margin
    const bx = 5.86;
    const bh = 0.60 + rows.length * 0.23;
    const by = 5.22 - bh;
    const bw = 2.92;

    const g = el("g", { id: "layer-facts-box", "pointer-events": "none" }, this.svg);

    // Card background
    el("rect", {
      x: bx,
      y: by,
      width: bw,
      height: bh,
      rx: 0.08,
      fill: "rgba(255, 255, 255, 0.96)",
      stroke: "#cbd5e1",
      "stroke-width": 0.022,
    }, g);

    // Header band
    el("rect", {
      x: bx,
      y: by,
      width: bw,
      height: 0.30,
      rx: 0.08,
      fill: "#0f172a",
    }, g);
    el("rect", {
      x: bx,
      y: by + 0.22,
      width: bw,
      height: 0.08,
      fill: "#0f172a",
    }, g);

    const hdr = el("text", {
      x: bx + 0.12,
      y: by + 0.19,
      fill: "#f8fafc",
      "font-size": 0.115,
      "font-family": "-apple-system, BlinkMacSystemFont, Inter, sans-serif",
      "font-weight": 700,
      "letter-spacing": "0.04",
    }, g);
    hdr.textContent = isBaseline ? "DESIGN FACTS · BASELINE" : "DESIGN FACTS · VS BASELINE";

    rows.forEach((r, idx) => {
      const ry = by + 0.50 + idx * 0.23;
      if (idx > 0) {
        el("line", {
          x1: bx + 0.10,
          y1: ry - 0.145,
          x2: bx + bw - 0.10,
          y2: ry - 0.145,
          stroke: "#e2e8f0",
          "stroke-width": 0.012,
        }, g);
      }

      const lbl = el("text", {
        x: bx + 0.12,
        y: ry,
        fill: "#334155",
        "font-size": 0.105,
        "font-family": "-apple-system, BlinkMacSystemFont, Inter, sans-serif",
        "font-weight": 600,
      }, g);
      lbl.textContent = r.label;

      const val = el("text", {
        x: bx + bw - 0.80,
        y: ry,
        fill: "#0f172a",
        "font-size": 0.108,
        "font-family": "ui-monospace, SFMono-Regular, Menlo, monospace",
        "font-weight": 700,
        "text-anchor": "end",
      }, g);
      val.textContent = r.val;

      const pctText = formatPct(r.delta, isBaseline);
      const pctColor =
        isBaseline || r.delta === 0 || r.delta === null
          ? "#64748b"
          : r.delta > 0
          ? "#059669"
          : "#dc2626";
      const pctBg =
        isBaseline || r.delta === 0 || r.delta === null
          ? "#f1f5f9"
          : r.delta > 0
          ? "#d1fae5"
          : "#fee2e2";

      el("rect", {
        x: bx + bw - 0.72,
        y: ry - 0.115,
        width: 0.62,
        height: 0.155,
        rx: 0.04,
        fill: pctBg,
      }, g);

      const pctEl = el("text", {
        x: bx + bw - 0.41,
        y: ry - 0.005,
        fill: pctColor,
        "font-size": 0.092,
        "font-family": "ui-monospace, SFMono-Regular, Menlo, monospace",
        "font-weight": 700,
        "text-anchor": "middle",
      }, g);
      pctEl.textContent = pctText;
    });

    const foot = el("text", {
      x: bx + 0.12,
      y: by + bh - 0.075,
      fill: "#64748b",
      "font-size": 0.072,
      "font-family": "-apple-system, BlinkMacSystemFont, Inter, sans-serif",
    }, g);
    foot.textContent = "Excl. under-sink, open glass shelving & bins";
  }

  exportSVGString() {
    const clone = this.svg.cloneNode(true);
    clone.setAttribute("xmlns", SVG_NS);
    clone.setAttribute("width", "1400");
    clone.setAttribute("height", "1120");
    return new XMLSerializer().serializeToString(clone);
  }
}
