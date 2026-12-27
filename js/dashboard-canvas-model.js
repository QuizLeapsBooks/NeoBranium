export const DASHBOARD_LAYOUT_SCHEMA_VERSION = 1;
export const DASHBOARD_LAYOUT_VERSION = 1;
export const CANVAS_WIDTH_UNITS = 1000;
export const MAX_CANVAS_Y = 18000;
export const MAX_HISTORY_STEPS = 50;

export const DASHBOARD_BREAKPOINTS = ["desktop", "tablet", "mobile"];

export function getDashboardBreakpoint(width) {
  if (width < 768) return "mobile";
  if (width < 1200) return "tablet";
  return "desktop";
}

export function cloneLayout(value) {
  return structuredClone(value);
}

function defaultWidgetState(widget, breakpoint, z) {
  return {
    ...widget.defaults[breakpoint],
    visible: widget.defaultVisible,
    z
  };
}

export function createDefaultLayout(registry) {
  return {
    schemaVersion: DASHBOARD_LAYOUT_SCHEMA_VERSION,
    layoutVersion: DASHBOARD_LAYOUT_VERSION,
    revision: 0,
    layouts: Object.fromEntries(DASHBOARD_BREAKPOINTS.map((breakpoint) => [
      breakpoint,
      {
        widgets: Object.fromEntries(
          registry.map((widget, index) => [
            widget.id,
            defaultWidgetState(widget, breakpoint, index)
          ])
        )
      }
    ]))
  };
}

export function isBreakpointDefault(breakpointLayout, registry, breakpoint) {
  if (!breakpointLayout?.widgets) return true;
  return registry.every((widget, index) => {
    const current = breakpointLayout.widgets[widget.id];
    const expected = defaultWidgetState(widget, breakpoint, index);
    if (!current) return false;
    return current.x === expected.x &&
      current.y === expected.y &&
      current.w === expected.w &&
      current.h === expected.h &&
      current.visible === expected.visible &&
      current.z === expected.z;
  });
}

export function isDefaultLayout(layout, registry) {
  if (!layout?.layouts) return true;
  return DASHBOARD_BREAKPOINTS.every((breakpoint) => (
    isBreakpointDefault(layout.layouts[breakpoint], registry, breakpoint)
  ));
}

export function validateWidgetDocument(value, registry, widgetId) {
  const fail = (message) => {
    throw new TypeError(`Invalid ${widgetId} dashboard widget layout: ${message}`);
  };
  if (!registry.some((widget) => widget.id === widgetId)) fail("unregistered widget ID");
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("expected an object");

  const allowedKeys = ["schemaVersion", "layoutVersion", "revision", "widgetId", "layouts", "updatedAt"];
  if (Object.keys(value).length !== allowedKeys.length ||
      Object.keys(value).some((key) => !allowedKeys.includes(key))) {
    fail("unexpected or missing document fields");
  }
  if (value.schemaVersion !== DASHBOARD_LAYOUT_SCHEMA_VERSION ||
      value.layoutVersion !== DASHBOARD_LAYOUT_VERSION ||
      value.widgetId !== widgetId) {
    fail("unsupported schema or widget ID");
  }
  if (!Number.isSafeInteger(value.revision) || value.revision < 1) fail("invalid revision");

  if (!value.layouts || typeof value.layouts !== "object" || Array.isArray(value.layouts) ||
      Object.keys(value.layouts).length !== DASHBOARD_BREAKPOINTS.length ||
      Object.keys(value.layouts).some((key) => !DASHBOARD_BREAKPOINTS.includes(key))) {
    fail("invalid responsive layouts");
  }

  const layouts = {};
  for (const breakpoint of DASHBOARD_BREAKPOINTS) {
    const widget = value.layouts[breakpoint];
    if (!widget || typeof widget !== "object" || Array.isArray(widget) ||
        Object.keys(widget).length !== 6 ||
        !["x", "y", "w", "h", "visible", "z"].every((key) => key in widget)) {
      fail(`invalid ${breakpoint} position`);
    }
    if (!Number.isInteger(widget.x) || widget.x < 0 ||
        !Number.isInteger(widget.w) || widget.w < 1 ||
        widget.x + widget.w > CANVAS_WIDTH_UNITS ||
        !Number.isInteger(widget.y) || widget.y < 0 ||
        !Number.isInteger(widget.h) || widget.h < 60 ||
        widget.y + widget.h > MAX_CANVAS_Y ||
        !Number.isInteger(widget.z) || widget.z < 0 || widget.z > 10000 ||
        typeof widget.visible !== "boolean") {
      fail(`out-of-range ${breakpoint} position`);
    }
    layouts[breakpoint] = structuredClone(widget);
  }

  return { revision: value.revision, layouts };
}

export function getVisibleCanvasHeight(layout, bottomPadding = 48) {
  const bottom = Object.values(layout.widgets)
    .filter((widget) => widget.visible)
    .reduce((maximum, widget) => Math.max(maximum, widget.y + widget.h), 0);
  return Math.max(320, bottom + bottomPadding);
}

export function moveWidget(layout, id, deltaX, deltaY, canvasWidth) {
  const widget = layout.widgets[id];
  if (!widget) throw new RangeError(`Unknown dashboard widget: ${id}`);
  if (!Number.isFinite(canvasWidth) || canvasWidth <= 0) {
    throw new RangeError("Canvas width must be a positive number");
  }

  const deltaUnits = Math.round((deltaX / canvasWidth) * CANVAS_WIDTH_UNITS);
  widget.x = Math.min(CANVAS_WIDTH_UNITS - widget.w, Math.max(0, widget.x + deltaUnits));
  widget.y = Math.min(MAX_CANVAS_Y - widget.h, Math.max(0, Math.round(widget.y + deltaY)));
}

export function resizeWidget(layout, id, direction, deltaX, deltaY, canvasWidth, constraints) {
  const widget = layout.widgets[id];
  if (!widget) throw new RangeError(`Unknown dashboard widget: ${id}`);
  if (!/^(n|s|e|w|ne|nw|se|sw)$/.test(direction)) {
    throw new RangeError(`Invalid resize direction: ${direction}`);
  }
  if (!Number.isFinite(canvasWidth) || canvasWidth <= 0) {
    throw new RangeError("Canvas width must be a positive number");
  }

  const original = { ...widget };
  const dx = Math.round((deltaX / canvasWidth) * CANVAS_WIDTH_UNITS);
  const dy = Math.round(deltaY);
  const minWidth = Math.max(1, Math.ceil((constraints.minWidth / canvasWidth) * CANVAS_WIDTH_UNITS));
  const maxWidth = Math.min(CANVAS_WIDTH_UNITS, Math.floor((constraints.maxWidth / canvasWidth) * CANVAS_WIDTH_UNITS));
  const minHeight = constraints.minHeight;
  const maxHeight = constraints.maxHeight;
  const west = direction.includes("w");
  const east = direction.includes("e");
  const north = direction.includes("n");
  const south = direction.includes("s");

  if (east) widget.w = original.w + dx;
  if (west) {
    widget.x = original.x + dx;
    widget.w = original.w - dx;
  }
  widget.w = Math.min(maxWidth, Math.max(minWidth, widget.w));
  widget.x = Math.min(CANVAS_WIDTH_UNITS - widget.w, Math.max(0, widget.x));
  if (west) widget.x = original.x + original.w - widget.w;

  if (south) widget.h = original.h + dy;
  if (north) {
    widget.y = original.y + dy;
    widget.h = original.h - dy;
  }
  widget.h = Math.min(maxHeight, Math.max(minHeight, widget.h));
  widget.y = Math.min(MAX_CANVAS_Y - widget.h, Math.max(0, widget.y));
  if (north) widget.y = original.y + original.h - widget.h;
}

export function setWidgetVisibility(layout, id, visible) {
  const widget = layout.widgets[id];
  if (!widget) throw new RangeError(`Unknown dashboard widget: ${id}`);
  widget.visible = Boolean(visible);
}

export function setWidgetLayer(layout, id, layer) {
  if (!["front", "back"].includes(layer)) throw new RangeError(`Invalid layer: ${layer}`);
  if (!layout.widgets[id]) throw new RangeError(`Unknown dashboard widget: ${id}`);

  const ordered = Object.entries(layout.widgets)
    .sort((left, right) => left[1].z - right[1].z || left[0].localeCompare(right[0]));
  const targetIndex = ordered.findIndex(([widgetId]) => widgetId === id);
  const [target] = ordered.splice(targetIndex, 1);
  if (layer === "front") ordered.push(target);
  else ordered.unshift(target);
  ordered.forEach(([, widget], index) => { widget.z = index; });
}

export class LayoutHistory {
  constructor(initial, limit = MAX_HISTORY_STEPS) {
    this.current = cloneLayout(initial);
    this.limit = limit;
    this.past = [];
    this.future = [];
  }

  get canUndo() {
    return this.past.length > 0;
  }

  get canRedo() {
    return this.future.length > 0;
  }

  commit(next) {
    this.past.push(this.current);
    if (this.past.length > this.limit) this.past.shift();
    this.current = cloneLayout(next);
    this.future = [];
  }

  undo() {
    if (!this.canUndo) return null;
    this.future.push(this.current);
    this.current = this.past.pop();
    return cloneLayout(this.current);
  }

  redo() {
    if (!this.canRedo) return null;
    this.past.push(this.current);
    this.current = this.future.pop();
    return cloneLayout(this.current);
  }

  replace(next) {
    this.current = cloneLayout(next);
    this.past = [];
    this.future = [];
  }
}
