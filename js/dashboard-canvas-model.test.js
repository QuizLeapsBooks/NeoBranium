import assert from "node:assert/strict";
import test from "node:test";
import { DASHBOARD_WIDGETS } from "./dashboard-widget-registry.js";
import {
  LayoutHistory,
  createDefaultLayout,
  getDashboardBreakpoint,
  getVisibleCanvasHeight,
  isBreakpointDefault,
  isDefaultLayout,
  moveWidget,
  resizeWidget,
  setWidgetLayer,
  setWidgetVisibility,
  validateWidgetDocument
} from "./dashboard-canvas-model.js";

function desktopState() {
  return createDefaultLayout(DASHBOARD_WIDGETS).layouts.desktop;
}

test("movement clamps to canvas boundaries while keeping free positions", () => {
  const layout = desktopState();
  moveWidget(layout, "study-tip", 120, -1500, 1200);
  assert.equal(layout.widgets["study-tip"].x, 100);
  assert.equal(layout.widgets["study-tip"].y, 0);
  moveWidget(layout, "study-tip", 1000, 240, 1200);
  assert.equal(layout.widgets["study-tip"].x + layout.widgets["study-tip"].w, 1000);
  assert.equal(layout.widgets["study-tip"].y, 240);
});

test("resizing adjusts width and height independently and respects minimums", () => {
  const layout = desktopState();
  const widget = layout.widgets["study-tip"];
  resizeWidget(layout, "study-tip", "se", 120, 90, 1200, DASHBOARD_WIDGETS.find((item) => item.id === "study-tip"));
  assert.equal(widget.w, 590);
  assert.equal(widget.h, 320);

  resizeWidget(layout, "study-tip", "nw", 10000, 10000, 1200, DASHBOARD_WIDGETS.find((item) => item.id === "study-tip"));
  assert.ok(widget.w >= Math.ceil((280 / 1200) * 1000));
  assert.ok(widget.h >= 150);
  assert.ok(widget.x >= 0);
  assert.ok(widget.y >= 0);
});

test("resizing enforces maximum widget dimensions", () => {
  const layout = desktopState();
  const constraints = DASHBOARD_WIDGETS.find((item) => item.id === "study-tip");
  resizeWidget(layout, "study-tip", "se", 10000, 10000, 1200, constraints);
  assert.equal(layout.widgets["study-tip"].w, 1000);
  assert.equal(layout.widgets["study-tip"].h, constraints.maxHeight);
});

test("independent positions permit intentional widget overlap", () => {
  const layout = desktopState();
  const studyTip = layout.widgets["study-tip"];
  const quote = layout.widgets["motivational-quote"];
  moveWidget(layout, "motivational-quote", -quote.x * 1.2, 0, 1200);
  assert.equal(quote.x, 0);
  assert.equal(quote.y, studyTip.y);
  assert.ok(quote.x < studyTip.x + studyTip.w);
  assert.ok(quote.y < studyTip.y + studyTip.h);
  assert.ok(studyTip.x < quote.x + quote.w);
});

test("bring-to-front and send-to-back update z-order without moving widgets", () => {
  const layout = desktopState();
  const before = { ...layout.widgets["study-tip"] };
  setWidgetLayer(layout, "study-tip", "front");
  assert.equal(layout.widgets["study-tip"].z, DASHBOARD_WIDGETS.length - 1);
  assert.equal(layout.widgets["study-tip"].x, before.x);
  setWidgetLayer(layout, "study-tip", "back");
  assert.equal(layout.widgets["study-tip"].z, 0);
});

test("widgets can be hidden and restored without losing their layout", () => {
  const layout = desktopState();
  const before = { ...layout.widgets.recommendations };
  setWidgetVisibility(layout, "recommendations", false);
  assert.equal(layout.widgets.recommendations.visible, false);
  setWidgetVisibility(layout, "recommendations", true);
  assert.deepEqual(layout.widgets.recommendations, before);
});

test("undo and redo restore committed layouts and reset history", () => {
  const initial = createDefaultLayout(DASHBOARD_WIDGETS);
  const history = new LayoutHistory(initial);
  const changed = structuredClone(initial);
  changed.layouts.desktop.widgets.welcome.x = 100;
  history.commit(changed);

  assert.equal(history.canUndo, true);
  assert.equal(history.undo().layouts.desktop.widgets.welcome.x, 0);
  assert.equal(history.canRedo, true);
  assert.equal(history.redo().layouts.desktop.widgets.welcome.x, 100);
  history.replace(initial);
  assert.equal(history.canUndo, false);
});

test("separate tablet and mobile layouts are retained and breakpoint selection is responsive", () => {
  const layout = createDefaultLayout(DASHBOARD_WIDGETS);
  assert.notEqual(layout.layouts.mobile.widgets.welcome.h, layout.layouts.desktop.widgets.welcome.h);
  assert.equal(getDashboardBreakpoint(767), "mobile");
  assert.equal(getDashboardBreakpoint(768), "tablet");
  assert.equal(getDashboardBreakpoint(1200), "desktop");
});

test("canvas height expands to the lowest visible widget", () => {
  const layout = desktopState();
  assert.equal(getVisibleCanvasHeight(layout), 3393);
  setWidgetVisibility(layout, "class-quizzes", false);
  assert.equal(getVisibleCanvasHeight(layout), 3078);
});

test("layout validation rejects unknown widgets, invalid bounds, and malformed versions", () => {
  const defaults = createDefaultLayout(DASHBOARD_WIDGETS);
  const valid = {
    schemaVersion: 1,
    layoutVersion: 1,
    revision: 1,
    widgetId: "welcome",
    layouts: Object.fromEntries(["desktop", "tablet", "mobile"].map((breakpoint) => [
      breakpoint,
      defaults.layouts[breakpoint].widgets.welcome
    ])),
    updatedAt: new Date()
  };
  assert.doesNotThrow(() => validateWidgetDocument(valid, DASHBOARD_WIDGETS, "welcome"));

  const injected = structuredClone(valid);
  injected.widgetId = "injected";
  assert.throws(() => validateWidgetDocument(injected, DASHBOARD_WIDGETS, "injected"), /unregistered/);

  const outOfBounds = structuredClone(valid);
  outOfBounds.layouts.mobile.x = 999;
  assert.throws(() => validateWidgetDocument(outOfBounds, DASHBOARD_WIDGETS, "welcome"), /out-of-range/);

  const oldSchema = structuredClone(valid);
  oldSchema.schemaVersion = 2;
  assert.throws(() => validateWidgetDocument(oldSchema, DASHBOARD_WIDGETS, "welcome"), /unsupported/);
});

test("manual layout operations reject unregistered widget IDs", () => {
  const layout = desktopState();
  assert.throws(() => moveWidget(layout, "user-component", 1, 1, 1000), /Unknown dashboard widget/);
});


test("resetting produces the trusted default for each device layout", () => {
  const layout = createDefaultLayout(DASHBOARD_WIDGETS);
  assert.equal(isDefaultLayout(layout, DASHBOARD_WIDGETS), true);
  assert.equal(isBreakpointDefault(layout.layouts.desktop, DASHBOARD_WIDGETS, "desktop"), true);

  layout.layouts.desktop.widgets.welcome.x = 240;
  assert.equal(isBreakpointDefault(layout.layouts.desktop, DASHBOARD_WIDGETS, "desktop"), false);
  assert.equal(isBreakpointDefault(layout.layouts.mobile, DASHBOARD_WIDGETS, "mobile"), true);
  assert.equal(isDefaultLayout(layout, DASHBOARD_WIDGETS), false);

  layout.layouts.mobile.widgets.tasks.visible = false;
  const reset = createDefaultLayout(DASHBOARD_WIDGETS);
  assert.equal(reset.layouts.desktop.widgets.welcome.x, 0);
  assert.equal(reset.layouts.mobile.widgets.tasks.visible, true);
  assert.equal(reset.layouts.tablet.widgets["study-tip"].w, 1000);
  assert.equal(isDefaultLayout(reset, DASHBOARD_WIDGETS), true);
});
