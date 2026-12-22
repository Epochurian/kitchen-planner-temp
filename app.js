import { Planner2D } from "./planner2d.js?v=32";
import { Planner3D } from "./planner3d.js?v=33";

const ADD_TEMPLATES = {
  base_unit: {
    label: "Base Unit",
    category: "base_cabinet",
    subType: "cabinet",
    w: 1.20, d: 0.60, h: 0.90, z: 0.0, rot: 0,
    color: "#6b7c73", worktopColor: "#e8e5df",
  },
  island: {
    label: "Kitchen Island",
    category: "island",
    subType: "cabinet",
    w: 2.00, d: 0.95, h: 0.90, z: 0.0, rot: 0,
    color: "#3f535b", worktopColor: "#ece9e2",
  },
  tall_unit: {
    label: "Tall Pantry",
    category: "tall_cabinet",
    subType: "cabinet",
    w: 0.60, d: 0.60, h: 2.15, z: 0.0, rot: 0,
    color: "#6b7c73",
  },
  wall_unit: {
    label: "Wall Cabinet",
    category: "wall_cabinet",
    subType: "cabinet",
    w: 1.00, d: 0.32, h: 0.72, z: 1.43, rot: 0,
    color: "#6b7c73",
  },
  sink_unit: {
    label: "Sink Unit",
    category: "base_cabinet",
    subType: "sink",
    w: 1.00, d: 0.60, h: 0.90, z: 0.0, rot: 0,
    color: "#6b7c73", worktopColor: "#e8e5df",
  },
  hob: {
    label: "Induction / Gas Hob",
    category: "appliance",
    subType: "hob",
    w: 0.60, d: 0.52, h: 0.05, z: 0.90, rot: 0,
    color: "#1a1c1e",
  },
  fridge: {
    label: "Fridge-Freezer",
    category: "appliance",
    subType: "fridge",
    w: 0.60, d: 0.62, h: 1.86, z: 0.0, rot: 0,
    color: "#9aa3ad",
  },
  dining_table: {
    label: "Dining Table",
    category: "dining",
    subType: "table_rect",
    w: 1.60, d: 0.90, h: 0.75, z: 0.0, rot: 0,
    color: "#c8a982",
  },
  stool: {
    label: "Bar Stool",
    category: "seating",
    subType: "stool",
    w: 0.36, d: 0.36, h: 0.65, z: 0.0, rot: 0,
    color: "#a87749",
  },
};

class KitchenApp {
  constructor() {
    this.data = null;
    this.lastMtime = null;
    this.selectedId = null;
    this.isSaving = false;
    this.saveTimer = null;
    this.staticMode = false;

    this.p2d = new Planner2D(document.getElementById("svg-2d"), {
      onSelect: (id) => this.selectItem(id),
      onLiveChange: (item) => {
        this.p3d.updateItemTransform(item);
        this.syncInspectorValues();
      },
      onCommit: () => this.saveLayout(),
      onHoverCoord: (pt) => {
        const hud = document.getElementById("coord-hud-2d");
        if (!hud) return;
        const xmm = Math.round(pt.x * 1000);
        const ymm = Math.round(pt.y * 1000);
        hud.textContent = `X: ${xmm}mm (${pt.x.toFixed(2)}m)  ·  Y: ${ymm}mm (${pt.y.toFixed(2)}m)`;
      },
      onPinCoord: (pt) => this._handlePinCoord(pt),
    });

    this.p3d = new Planner3D(document.getElementById("canvas-3d"), {
      onSelect: (id) => this.selectItem(id),
      onHoverCoord3D: (pt) => {
        const hud = document.getElementById("coord-hud-3d");
        if (!hud) return;
        const xmm = Math.round(pt.x * 1000);
        const ymm = Math.round(pt.y * 1000);
        const zmm = Math.round(pt.z * 1000);
        hud.textContent = `X: ${xmm}mm (${pt.x.toFixed(2)}m) · Y: ${ymm}mm (${pt.y.toFixed(2)}m) · Z: ${zmm}mm`;
      },
      onPinCoord: (pt) => this._handlePinCoord(pt),
    });

    this._bindUI();
    this._initSplitter();
    this._loadInitial();
    setInterval(() => this._pollVersion(), 700);
  }

  _handlePinCoord(pt) {
    const pin = this.p2d.addPin(pt);
    this.p3d.setPins(this.p2d.pins);
    const clearBtn = document.getElementById("btn-2d-clear-pins");
    if (clearBtn) clearBtn.style.display = "inline-flex";
    const xmm = Math.round(pin.x * 1000);
    const ymm = Math.round(pin.y * 1000);
    const txt = pin.z !== null
      ? `${pin.label}: x=${pin.x.toFixed(2)}m, y=${pin.y.toFixed(2)}m, z=${pin.z.toFixed(2)}m (${xmm}, ${ymm}, ${Math.round(pin.z * 1000)}mm)`
      : `${pin.label}: x=${pin.x.toFixed(2)}m, y=${pin.y.toFixed(2)}m (${xmm}mm, ${ymm}mm)`;
    navigator.clipboard?.writeText(txt).catch(() => {});
    this._toast(`Pinned & copied: ${txt}`);
  }

  _activeVariant() {
    return this.data?.variants?.[this.data.activeVariant] || null;
  }

  _getItem(id) {
    return this._activeVariant()?.items.find((i) => i.id === id) || null;
  }

  async _loadInitial() {
    await this._fetchLayout(false);
  }

  async _fetchLayout(isExternalUpdate = false) {
    try {
      if (!this.staticMode) {
        const res = await fetch("/api/layout", { cache: "no-store" });
        if (res.ok) {
          const json = await res.json();
          this.lastMtime = json.mtime;
          this.data = json.data;
          this._refreshAll();
          if (isExternalUpdate) {
            this._flashSync();
            this._toast("Synced changes from layout.json");
          }
          return;
        }
        // Fallback cleanly to static hosting mode (e.g. GitHub Pages)
        this.staticMode = true;
      }

      const res = await fetch("./layout.json", { cache: "no-store" });
      if (!res.ok) return;
      this.data = await res.json();
      const syncText = document.getElementById("sync-text");
      if (syncText) syncText.textContent = "Interactive Preview";
      // Hide 1:100 Ref button in static mode if ref image is excluded for privacy
      const overlayBtn = document.getElementById("btn-2d-overlay");
      if (overlayBtn) overlayBtn.style.display = "none";
      this._refreshAll();
    } catch (err) {
      if (!this.staticMode) {
        this.staticMode = true;
        return this._fetchLayout(false);
      }
      console.error("Failed to fetch layout:", err);
    }
  }

  async _pollVersion() {
    if (this.staticMode || this.isSaving || this.p2d.dragState) return;
    try {
      const res = await fetch("/api/version", { cache: "no-store" });
      if (!res.ok) return;
      const { mtime } = await res.json();
      if (this.lastMtime !== null && mtime !== this.lastMtime) {
        await this._fetchLayout(true);
      }
    } catch {
      // ignore transient disconnects
    }
  }

  saveLayout(immediate = false) {
    if (this.staticMode) {
      try {
        localStorage.setItem("kitchen_planner_temp", JSON.stringify(this.data));
      } catch {
        // ignore quota errors
      }
      return;
    }
    clearTimeout(this.saveTimer);
    const pill = document.getElementById("sync-pill");
    const syncText = document.getElementById("sync-text");
    pill.classList.add("saving");
    syncText.textContent = "Saving…";

    const doSave = async () => {
      this.isSaving = true;
      try {
        const res = await fetch("/api/layout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: this.data }),
        });
        if (res.ok) {
          const json = await res.json();
          this.lastMtime = json.mtime;
        }
      } catch (err) {
        console.error("Save failed:", err);
      } finally {
        this.isSaving = false;
        pill.classList.remove("saving");
        syncText.textContent = "Synced · layout.json";
      }
    };

    if (immediate) doSave();
    else this.saveTimer = setTimeout(doSave, 180);
  }

  _flashSync() {
    const pill = document.getElementById("sync-pill");
    pill.classList.add("flash");
    setTimeout(() => pill.classList.remove("flash"), 800);
  }

  _toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  _computeArea(poly) {
    let a = 0;
    for (let i = 0; i < poly.length; i++) {
      const [x1, y1] = poly[i];
      const [x2, y2] = poly[(i + 1) % poly.length];
      a += x1 * y2 - x2 * y1;
    }
    return Math.abs(a) / 2;
  }

  _refreshAll() {
    if (!this.data) return;

    // Header meta (dynamic span from active room polygon)
    const activeRoom = this._activeVariant()?.room || this.data.room;
    const xs = activeRoom.polygon.map((p) => p[0]);
    const ys = activeRoom.polygon.map((p) => p[1]);
    const spanW = Math.max(...xs) - Math.min(...xs);
    const spanD = Math.max(...ys) - Math.min(...ys);
    const area = this._computeArea(activeRoom.polygon);
    document.getElementById("brand-title").textContent = this.data.meta?.title || "Kitchen Planner";
    document.getElementById("brand-meta").textContent = `${spanW.toFixed(2)}m × ${spanD.toFixed(2)}m · ${area.toFixed(1)} m² · H ${(this.data.meta?.ceilingHeight || 2.70).toFixed(2)}m`;

    // Variant dropdown
    const sel = document.getElementById("variant-select");
    sel.innerHTML = "";
    for (const [key, v] of Object.entries(this.data.variants)) {
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = v.name || key;
      if (key === this.data.activeVariant) opt.selected = true;
      sel.appendChild(opt);
    }

    // Variant description & Day/Night transformer toggle visibility
    const active = this._activeVariant();
    document.getElementById("variant-note").textContent = active?.description || "";
    const dnBtn = document.getElementById("btn-day-night");
    if (dnBtn) {
      if (this.data.activeVariant === "curveball_1_day_salon") {
        dnBtn.style.display = "inline-flex";
        dnBtn.textContent = "🌙 Transform → Night Service";
      } else if (this.data.activeVariant === "curveball_1_night_service") {
        dnBtn.style.display = "inline-flex";
        dnBtn.textContent = "☀ Transform → Day Menu Salon";
      } else {
        dnBtn.style.display = "none";
      }
    }

    // Kinetic extending-island control bar (visible on variants with kinetic items)
    const hasKinetic = !!(active?.items || []).some((it) => it.kinetic);
    const kinBar = document.getElementById("kinetic-bar");
    if (kinBar) {
      kinBar.style.display = hasKinetic ? "inline-flex" : "none";
    }
    if (!hasKinetic) {
      this._stopKineticAnim?.();
      this.extensionT = 0;
    }

    // Ensure selection still exists
    if (this.selectedId && !this._getItem(this.selectedId)) {
      this.selectedId = null;
    }

    this.p2d.setSelected(this.selectedId);
    this.p2d.setData(this.data);
    this.p3d.setSelected(this.selectedId);
    this.p3d.setData(this.data);
    if (hasKinetic) {
      this.setExtension(this.extensionT || 0);
    }
    this.syncInspectorValues();
  }

  selectItem(id) {
    this.selectedId = id;
    this.p2d.setSelected(id);
    this.p3d.setSelected(id);
    this.syncInspectorValues();
  }

  syncInspectorValues() {
    const panel = document.getElementById("inspector");
    const item = this.selectedId ? this._getItem(this.selectedId) : null;
    if (!item) {
      panel.classList.remove("open");
      return;
    }
    panel.classList.add("open");
    document.getElementById("insp-title").textContent = item.label || item.id;
    document.getElementById("insp-label").value = item.label || "";
    document.getElementById("insp-cx").value = Math.round(item.cx * 1000);
    document.getElementById("insp-cy").value = Math.round(item.cy * 1000);
    document.getElementById("insp-z").value = Math.round((item.z || 0) * 1000);
    document.getElementById("insp-w").value = Math.round(item.w * 1000);
    document.getElementById("insp-d").value = Math.round(item.d * 1000);
    document.getElementById("insp-h").value = Math.round(item.h * 1000);
    document.getElementById("insp-rot").value = Math.round(item.rot || 0);
    document.getElementById("insp-color").value = item.color || "#a87749";
    document.getElementById("insp-wt-color").value = item.worktopColor || "#1d1f21";
    document.getElementById("insp-notes").value = item.notes || "";
  }

  _bindUI() {
    // Variant switching
    document.getElementById("variant-select").addEventListener("change", (e) => {
      this.data.activeVariant = e.target.value;
      this.selectedId = null;
      this._stopKineticAnim?.();
      this.extensionT = 0;
      this._refreshAll();
      this.saveLayout(true);
    });

    // 1-click Day <-> Night Transformer button for Curveball 1
    document.getElementById("btn-day-night")?.addEventListener("click", () => {
      if (this.data.activeVariant === "curveball_1_day_salon" && this.data.variants["curveball_1_night_service"]) {
        this.data.activeVariant = "curveball_1_night_service";
      } else if (this.data.activeVariant === "curveball_1_night_service" && this.data.variants["curveball_1_day_salon"]) {
        this.data.activeVariant = "curveball_1_day_salon";
      }
      this.selectedId = null;
      this._refreshAll();
      this.saveLayout(true);
    });

    // Kinetic extending-island slider, presets & smooth Play/Pause animation
    this.extensionT = 0;
    this._kinAnimId = null;
    this._stopKineticAnim = () => {
      if (this._kinAnimId) {
        cancelAnimationFrame(this._kinAnimId);
        this._kinAnimId = null;
      }
      const playBtn = document.getElementById("btn-kin-play");
      if (playBtn) playBtn.textContent = this.extensionT >= 0.99 ? "◀ Close" : "▶ Open";
    };
    this.setExtension = (t) => {
      this.extensionT = Math.max(0, Math.min(1, t));
      const pct = Math.round(this.extensionT * 100);
      const sl = document.getElementById("kin-slider");
      const lb = document.getElementById("kin-pct");
      if (sl) sl.value = String(pct);
      if (lb) lb.textContent = `${pct}%`;
      this.p2d.setExtension(this.extensionT);
      this.p3d.setExtension(this.extensionT);
      if (!this._kinAnimId) {
        const playBtn = document.getElementById("btn-kin-play");
        if (playBtn) playBtn.textContent = this.extensionT >= 0.99 ? "◀ Close" : "▶ Open";
      }
    };
    const animateTo = (targetT) => {
      this._stopKineticAnim();
      const startT = this.extensionT;
      const diff = targetT - startT;
      if (Math.abs(diff) < 0.005) {
        this.setExtension(targetT);
        return;
      }
      const dur = Math.max(450, Math.abs(diff) * 1400);
      const t0 = performance.now();
      const playBtn = document.getElementById("btn-kin-play");
      if (playBtn) playBtn.textContent = "⏸ Pause";
      const step = (now) => {
        const p = Math.min(1, (now - t0) / dur);
        // Smooth cubic ease-in-out
        const ease = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        this.setExtension(startT + diff * ease);
        if (p < 1) {
          this._kinAnimId = requestAnimationFrame(step);
        } else {
          this._kinAnimId = null;
          this.setExtension(targetT);
        }
      };
      this._kinAnimId = requestAnimationFrame(step);
    };
    document.getElementById("kin-slider")?.addEventListener("input", (e) => {
      this._stopKineticAnim();
      this.setExtension(Number(e.target.value) / 100);
    });
    document.getElementById("btn-kin-play")?.addEventListener("click", () => {
      if (this._kinAnimId) {
        this._stopKineticAnim();
      } else {
        animateTo(this.extensionT >= 0.95 ? 0 : 1);
      }
    });
    document.querySelectorAll("[data-kin]").forEach((b) => {
      b.addEventListener("click", () => animateTo(Number(b.getAttribute("data-kin")) / 100));
    });

    // Clone variant
    document.getElementById("btn-clone-variant").addEventListener("click", () => {
      const name = prompt("New layout variant name:", "New Concept");
      if (!name || !name.trim()) return;
      const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "") || `concept_${Date.now()}`;
      const key = this.data.variants[slug] ? `${slug}_${Date.now().toString().slice(-3)}` : slug;
      const src = this._activeVariant();
      this.data.variants[key] = {
        name: name.trim(),
        description: `Cloned from ${src.name}`,
        items: JSON.parse(JSON.stringify(src.items)),
      };
      this.data.activeVariant = key;
      this._refreshAll();
      this.saveLayout(true);
      this._toast(`Created variant "${name.trim()}"`);
    });

    // Quick add dropdown
    const addBtn = document.getElementById("btn-add-menu");
    const addMenu = document.getElementById("add-menu");
    addBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      addMenu.classList.toggle("open");
    });
    document.addEventListener("click", () => addMenu.classList.remove("open"));

    addMenu.querySelectorAll("[data-template]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-template");
        const tpl = ADD_TEMPLATES[key];
        if (!tpl) return;
        const variant = this._activeVariant();
        const item = {
          id: `${key}_${Date.now().toString(36).slice(-4)}`,
          ...tpl,
          cx: 2.75,
          cy: 1.95,
        };
        variant.items.push(item);
        this.selectedId = item.id;
        this._refreshAll();
        this.saveLayout(true);
        this._toast(`Added ${item.label}`);
      });
    });

    // Export 2D SVG
    document.getElementById("btn-export-svg").addEventListener("click", () => {
      const svgStr = this.p2d.exportSVGString();
      const blob = new Blob([svgStr], { type: "image/svg+xml" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `kitchen-plan-${this.data.activeVariant}.svg`;
      a.click();
      URL.revokeObjectURL(url);
    });

    // 2D toolbar toggles
    const toggleBtn = (id, fn) => {
      const b = document.getElementById(id);
      b.addEventListener("click", () => {
        const active = b.classList.toggle("active");
        fn(active);
      });
    };

    toggleBtn("btn-2d-overlay", (v) => this.p2d.setOption("showOverlay", v));
    toggleBtn("btn-2d-wallcabs", (v) => this.p2d.setOption("showWallCabs", v));
    toggleBtn("btn-2d-sockets", (v) => this.p2d.setOption("showSockets", v));
    toggleBtn("btn-2d-extras", (v) => {
      this.p2d.setOption("showExtras", v);
      this.p3d.setOption("showExtras", v);
    });
    toggleBtn("btn-2d-dims", (v) => this.p2d.setOption("showDimensions", v));
    toggleBtn("btn-2d-axes", (v) => this.p2d.setOption("showAxes", v));
    toggleBtn("btn-2d-snap", (v) => this.p2d.setOption("snap", v));
    toggleBtn("btn-2d-measure", (v) => {
      this.p2d.setOption("measureMode", v);
      if (v) this._toast("Measure mode: click two points on the 2D plan");
    });
    toggleBtn("btn-2d-pin", (v) => {
      this.p2d.setOption("pinMode", v);
      document.getElementById("coord-hud-2d")?.classList.toggle("pin-active", v);
      if (v) this._toast("Pin mode ON: click any spot in 2D (or Shift+Click in 3D) to pin & copy coordinates");
    });
    document.getElementById("btn-2d-clear-pins")?.addEventListener("click", () => {
      this.p2d.clearPins();
      this.p3d.setPins([]);
      const clearBtn = document.getElementById("btn-2d-clear-pins");
      if (clearBtn) clearBtn.style.display = "none";
      this._toast("Cleared coordinate pins");
    });
    document.getElementById("btn-2d-reset").addEventListener("click", () => this.p2d.resetView());

    // 3D toolbar controls
    document.querySelectorAll("[data-cam]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const preset = btn.getAttribute("data-cam");
        this.p3d.setCameraPreset(preset);
        const cutBtn = document.getElementById("btn-3d-cutaway");
        if (preset === "orbit" || preset === "top") {
          cutBtn.classList.add("active");
          this.p3d.setOption("cutawayWalls", true);
        } else {
          cutBtn.classList.remove("active");
          this.p3d.setOption("cutawayWalls", false);
        }
      });
    });

    toggleBtn("btn-3d-cutaway", (v) => this.p3d.setOption("cutawayWalls", v));
    toggleBtn("btn-3d-wallcabs", (v) => this.p3d.setOption("showWallCabs", v));
    toggleBtn("btn-3d-corner", (v) => {
      this.p3d.setOption("cornerOpen", v);
      const b = document.getElementById("btn-3d-corner");
      if (b) b.textContent = v ? "🚪 Corner: Open" : "🚪 Corner Cab";
    });
    toggleBtn("btn-3d-grid", (v) => this.p3d.setOption("showGrid", v));

    // Sun daylight toggle (On / Off)
    const sunBtn = document.getElementById("btn-3d-sun");
    const syncLightingButtons = () => {
      const o = this.p3d.options;
      if (sunBtn) {
        sunBtn.classList.toggle("active", !!o.sunOn);
        sunBtn.textContent = o.sunOn ? "☀ Sun" : "☾ Night";
      }
      document.querySelectorAll("[data-scene]").forEach((b) => {
        b.classList.toggle("active", b.dataset.scene === o.lightMode);
      });
      const bSpots = document.getElementById("btn-c-spots");
      const bPend = document.getElementById("btn-c-pendants");
      const bDrop = document.getElementById("btn-c-drop");
      const bPanel = document.getElementById("btn-c-panel");
      const bCove = document.getElementById("btn-c-cove");
      if (bSpots) bSpots.classList.toggle("active", !!o.spotsOn);
      if (bPend) bPend.classList.toggle("active", !!o.pendantsOn);
      if (bDrop) {
        const isLow = o.pendantDrop === "low";
        bDrop.classList.toggle("active", isLow);
        bDrop.textContent = isLow ? "↕ Low" : "↕ High";
      }
      if (bPanel) {
        const on = !!o.panelOn && o.panelMode !== "off";
        bPanel.classList.toggle("active", on);
        bPanel.textContent = !on ? "N.Panel" : (o.panelMode === "warm" ? "N.Panel: Warm" : "N.Panel: 4000K");
      }
      if (bCove) bCove.classList.toggle("active", !!o.coveOn);
    };

    sunBtn?.addEventListener("click", () => {
      this.p3d.setOption("sunOn", !this.p3d.options.sunOn);
      syncLightingButtons();
    });

    // 4-Scene Architectural Lighting Presets (Chef / Everyday / Cosy / Off)
    document.querySelectorAll("[data-scene]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sc = btn.dataset.scene;
        // Switching to Cosy automatically sets evening/night mood if Sun is on? Keep Sun switchable,
        // except when clicking Cosy we turn Sun off so you immediately experience the cosy dinner vibe (user can click Sun back on anytime!)
        if (sc === "cosy") this.p3d.options.sunOn = false;
        if (sc === "chef") this.p3d.options.sunOn = true;
        this.p3d.applyLightingScene(sc);
        syncLightingButtons();
      });
    });

    // Individual 4-Circuit Toggles + Rise-and-Fall Recoil Cord Height
    document.getElementById("btn-c-spots")?.addEventListener("click", () => {
      const next = !this.p3d.options.spotsOn;
      this.p3d.options.lightMode = "custom";
      this.p3d.options.spotsOn = next;
      if (next && !this.p3d.options.spotsIntensity) this.p3d.options.spotsIntensity = 1.0;
      this.p3d._applyLighting();
      syncLightingButtons();
    });

    document.getElementById("btn-c-pendants")?.addEventListener("click", () => {
      const next = !this.p3d.options.pendantsOn;
      this.p3d.options.lightMode = "custom";
      this.p3d.options.pendantsOn = next;
      if (next && !this.p3d.options.pendantsIntensity) this.p3d.options.pendantsIntensity = 0.9;
      this.p3d._applyLighting();
      syncLightingButtons();
    });

    document.getElementById("btn-c-drop")?.addEventListener("click", () => {
      const next = this.p3d.options.pendantDrop === "low" ? "high" : "low";
      this.p3d.setOption("pendantDrop", next);
      syncLightingButtons();
    });

    document.getElementById("btn-c-panel")?.addEventListener("click", () => {
      const cur = !this.p3d.options.panelOn ? "off" : this.p3d.options.panelMode;
      const nextMode = cur === "bright" ? "warm" : (cur === "warm" ? "off" : "bright");
      this.p3d.options.lightMode = "custom";
      this.p3d.options.panelOn = nextMode !== "off";
      this.p3d.options.panelMode = nextMode;
      this.p3d._applyLighting();
      syncLightingButtons();
    });

    document.getElementById("btn-c-cove")?.addEventListener("click", () => {
      this.p3d.options.lightMode = "custom";
      this.p3d.setOption("coveOn", !this.p3d.options.coveOn);
      syncLightingButtons();
    });

    syncLightingButtons();

    // Inspector inputs
    const updateFromInspector = (rebuild3D = false) => {
      const item = this._getItem(this.selectedId);
      if (!item) return;
      item.label = document.getElementById("insp-label").value;
      item.cx = (Number(document.getElementById("insp-cx").value) || 0) / 1000;
      item.cy = (Number(document.getElementById("insp-cy").value) || 0) / 1000;
      item.z = (Number(document.getElementById("insp-z").value) || 0) / 1000;
      item.w = Math.max(0.05, (Number(document.getElementById("insp-w").value) || 500) / 1000);
      item.d = Math.max(0.05, (Number(document.getElementById("insp-d").value) || 500) / 1000);
      item.h = Math.max(0.02, (Number(document.getElementById("insp-h").value) || 500) / 1000);
      item.rot = Number(document.getElementById("insp-rot").value) || 0;
      item.color = document.getElementById("insp-color").value;
      if (item.worktopColor || item.category === "base_cabinet" || item.category === "island") {
        item.worktopColor = document.getElementById("insp-wt-color").value;
      }
      item.notes = document.getElementById("insp-notes").value;

      document.getElementById("insp-title").textContent = item.label || item.id;
      this.p2d.render();
      if (rebuild3D) this.p3d.setData(this.data);
      else this.p3d.updateItemTransform(item);
      this.saveLayout();
    };

    ["insp-cx", "insp-cy", "insp-z", "insp-rot"].forEach((id) => {
      document.getElementById(id).addEventListener("input", () => updateFromInspector(false));
    });
    ["insp-label", "insp-w", "insp-d", "insp-h", "insp-color", "insp-wt-color", "insp-notes"].forEach((id) => {
      document.getElementById(id).addEventListener("input", () => updateFromInspector(true));
    });

    document.getElementById("insp-close").addEventListener("click", () => this.selectItem(null));

    document.getElementById("insp-copy")?.addEventListener("click", () => {
      const item = this._getItem(this.selectedId);
      if (!item) return;
      const rad = ((item.rot || 0) * Math.PI) / 180;
      const bw = Math.abs(item.w * Math.cos(rad)) + Math.abs(item.d * Math.sin(rad));
      const bd = Math.abs(item.w * Math.sin(rad)) + Math.abs(item.d * Math.cos(rad));
      const x1 = (item.cx - bw / 2).toFixed(2);
      const x2 = (item.cx + bw / 2).toFixed(2);
      const y1 = (item.cy - bd / 2).toFixed(2);
      const y2 = (item.cy + bd / 2).toFixed(2);
      const txt = `${item.label || item.id}: x=${x1}..${x2}m, y=${y1}..${y2}m (center ${item.cx.toFixed(2)}, ${item.cy.toFixed(2)}; ${Math.round(bw * 1000)}×${Math.round(bd * 1000)}mm)`;
      navigator.clipboard?.writeText(txt).catch(() => {});
      this._toast(`Copied: ${txt}`);
    });

    document.getElementById("insp-rotate").addEventListener("click", () => {
      const item = this._getItem(this.selectedId);
      if (!item) return;
      item.rot = ((item.rot || 0) + 90) % 360;
      this.syncInspectorValues();
      this.p2d.render();
      this.p3d.updateItemTransform(item);
      this.saveLayout();
    });

    document.getElementById("insp-dup").addEventListener("click", () => {
      const item = this._getItem(this.selectedId);
      if (!item) return;
      const copy = JSON.parse(JSON.stringify(item));
      copy.id = `${item.id}_${Date.now().toString(36).slice(-3)}`;
      copy.cx = Number((item.cx + 0.3).toFixed(3));
      copy.cy = Number((item.cy + 0.3).toFixed(3));
      this._activeVariant().items.push(copy);
      this.selectedId = copy.id;
      this._refreshAll();
      this.saveLayout(true);
    });

    document.getElementById("insp-delete").addEventListener("click", () => {
      if (!this.selectedId) return;
      const variant = this._activeVariant();
      variant.items = variant.items.filter((i) => i.id !== this.selectedId);
      this.selectedId = null;
      this._refreshAll();
      this.saveLayout(true);
    });

    // Keyboard shortcuts
    window.addEventListener("keydown", (e) => {
      if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
      if (e.key === "r" || e.key === "R") {
        document.getElementById("insp-rotate").click();
      } else if (e.key === "m" || e.key === "M") {
        document.getElementById("btn-2d-measure").click();
      } else if (e.key === "p" || e.key === "P") {
        document.getElementById("btn-2d-pin")?.click();
      } else if (e.key === "Escape") {
        this.selectItem(null);
      } else if ((e.key === "Delete" || e.key === "Backspace") && this.selectedId) {
        e.preventDefault();
        document.getElementById("insp-delete").click();
      }
    });
  }

  _initSplitter() {
    const divider = document.getElementById("divider");
    const leftPane = document.getElementById("pane-2d");
    const ws = document.querySelector(".workspace");
    let dragging = false;

    divider.addEventListener("pointerdown", (e) => {
      dragging = true;
      divider.classList.add("dragging");
      divider.setPointerCapture(e.pointerId);
    });
    divider.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const rect = ws.getBoundingClientRect();
      const pct = Math.min(72, Math.max(26, ((e.clientX - rect.left) / rect.width) * 100));
      leftPane.style.flex = `0 0 ${pct}%`;
      this.p3d.resize();
    });
    divider.addEventListener("pointerup", () => {
      dragging = false;
      divider.classList.remove("dragging");
    });
  }
}

window.kitchenApp = new KitchenApp();
