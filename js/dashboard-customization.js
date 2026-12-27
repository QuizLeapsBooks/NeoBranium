import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.9.1/firebase-auth.js";
import {
  collection,
  documentId,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where
} from "https://www.gstatic.com/firebasejs/11.9.1/firebase-firestore.js";
import { auth, db } from "./auth.js";
import { DASHBOARD_WIDGETS } from "./dashboard-widget-registry.js";
import {
  CANVAS_WIDTH_UNITS,
  DASHBOARD_BREAKPOINTS,
  DASHBOARD_LAYOUT_SCHEMA_VERSION,
  DASHBOARD_LAYOUT_VERSION,
  LayoutHistory,
  cloneLayout,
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

const RESIZE_DIRECTIONS = ["n", "s", "e", "w", "ne", "nw", "se", "sw"];
const SAVE_DEBOUNCE_MS = 800;

function createRevisionMap(revision) {
  return Object.fromEntries(DASHBOARD_WIDGETS.map((widget) => [widget.id, revision]));
}

const customizer = document.getElementById("dashboardCustomizer");
const canvas = document.getElementById("dashboardCanvas");
const customizeButton = document.getElementById("customizeDashboardButton");
const editorToolbar = document.getElementById("dashboardEditorToolbar");
const libraryPanel = document.getElementById("dashboardWidgetLibrary");
const libraryList = document.getElementById("dashboardWidgetLibraryList");
const statusElement = document.getElementById("dashboardLayoutStatus");
const conflictPanel = document.getElementById("dashboardLayoutConflict");

if (customizer && canvas && customizeButton && editorToolbar && libraryPanel && libraryList && statusElement && conflictPanel) {
  let layout = createDefaultLayout(DASHBOARD_WIDGETS);
  let history = new LayoutHistory(layout);
  let breakpoint = getDashboardBreakpoint(window.innerWidth);
  let currentUser = null;
  let ready = false;
  let editing = false;
  let selectedWidgetId = null;
  let expectedRevisions = createRevisionMap(0);
  let conflict = false;
  let localVersion = 0;
  let savedVersion = 0;
  let saveTimer = 0;
  let activePointer = null;
  let savingPromise = null;
  let activeUid = "";
  let authEpoch = 0;
  let pendingPointerEvent = null;
  let pointerFrame = 0;
  let canvasMounted = false;
  let hasSavedCustomization = false;
  let dirtySinceReset = false;
  const widgetElements = new Map();
  const widgetEntries = new Map();

  function setStatus(message, state = "idle") {
    statusElement.textContent = message;
    statusElement.dataset.state = state;
  }

  function createButton(className, label, title = label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.title = title;
    button.setAttribute("aria-label", label);
    return button;
  }

  function addWidgetAction(container, widgetId, action, icon, label) {
    const button = createButton("nb-widget-action", label);
    button.dataset.widgetAction = action;
    button.dataset.widgetId = widgetId;
    button.innerHTML = `<i class="bi ${icon}" aria-hidden="true"></i>`;
    container.append(button);
  }

  function findWidgetComponent(widget) {
    const existing = widgetEntries.get(widget.id);
    if (existing?.component) return existing.component;
    const marker = document.querySelector(widget.selector);
    const component = widget.rootSelector ? marker?.closest(widget.rootSelector) : marker;
    if (!component || !document.querySelector("main")?.contains(component)) {
      return null;
    }
    return component;
  }

  function verifyWidgetsPresent() {
    let failed = false;
    for (const widget of DASHBOARD_WIDGETS) {
      if (!findWidgetComponent(widget)) {
        console.error(`Dashboard widget "${widget.id}" could not find its registered component.`);
        failed = true;
      }
    }
    if (failed) {
      customizeButton.disabled = true;
      setStatus("Some dashboard widgets could not be initialized.", "error");
      return false;
    }
    return true;
  }

  function captureFlowBreakpointPositions(targetBreakpoint) {
    if (canvasMounted) return null;
    const customizerRect = customizer.getBoundingClientRect();
    const canvasWidth = customizerRect.width || customizer.clientWidth || 1000;
    const originLeft = customizerRect.left;
    let originTop = null;
    const components = new Map();

    for (const widget of DASHBOARD_WIDGETS) {
      const component = findWidgetComponent(widget);
      if (!component) return null;
      components.set(widget.id, component);
      const rect = component.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && originTop === null) {
        originTop = rect.top;
      }
    }
    if (originTop === null) originTop = customizerRect.bottom;

    const widgets = {};
    let lastBottom = 0;
    DASHBOARD_WIDGETS.forEach((widget, index) => {
      const component = components.get(widget.id);
      const rect = component.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const x = targetBreakpoint === "mobile"
          ? 0
          : Math.max(0, Math.min(CANVAS_WIDTH_UNITS - 1, Math.round(((rect.left - originLeft) / canvasWidth) * CANVAS_WIDTH_UNITS)));
        const w = targetBreakpoint === "mobile"
          ? CANVAS_WIDTH_UNITS
          : Math.max(1, Math.min(CANVAS_WIDTH_UNITS - x, Math.round((rect.width / canvasWidth) * CANVAS_WIDTH_UNITS)));
        const y = Math.max(0, Math.round(rect.top - originTop));
        const h = Math.max(60, Math.min(4000, Math.round(rect.height)));
        widgets[widget.id] = { x, y, w, h, visible: widget.defaultVisible, z: index };
        lastBottom = Math.max(lastBottom, y + h);
      } else {
        widgets[widget.id] = {
          x: 0,
          y: lastBottom,
          w: CANVAS_WIDTH_UNITS,
          h: widget.defaults[targetBreakpoint].h,
          visible: widget.defaultVisible,
          z: index
        };
      }
    });

    return { widgets };
  }

  function installWidget(widget) {
    const component = findWidgetComponent(widget);
    if (!component) {
      console.error(`Dashboard widget "${widget.id}" could not find its registered component.`);
      return false;
    }

    const originalParent = component.parentElement;
    const anchor = document.createComment(`nb-widget-anchor:${widget.id}`);
    originalParent.insertBefore(anchor, component);

    const frame = document.createElement("div");
    frame.className = "nb-canvas-widget";
    frame.dataset.widgetId = widget.id;

    const chrome = document.createElement("div");
    chrome.className = "nb-widget-chrome";

    const actions = document.createElement("div");
    actions.className = "nb-widget-actions";
    addWidgetAction(actions, widget.id, "front", "bi-bring-front", "Bring to front");
    addWidgetAction(actions, widget.id, "back", "bi-send-back", "Send to back");
    if (widget.hideOnly) {
      addWidgetAction(actions, widget.id, "hide", "bi-eye-slash", "Hide widget");
    }

    if (widget.movable) {
      const dragHandle = createButton("nb-widget-drag-handle", `Move ${widget.title}`);
      dragHandle.dataset.dragHandle = "true";
      dragHandle.dataset.widgetId = widget.id;
      dragHandle.innerHTML = `<i class="bi bi-grip-vertical" aria-hidden="true"></i><span></span>`;
      dragHandle.querySelector("span").textContent = widget.title;
      chrome.append(dragHandle);
    }
    chrome.append(actions);

    const content = document.createElement("div");
    content.className = "nb-canvas-widget-content";
    content.append(component);

    frame.append(chrome, content);
    if (widget.resizable) {
      for (const direction of RESIZE_DIRECTIONS) {
        const handle = createButton(
          "nb-widget-resize-handle",
          `Resize ${widget.title} ${direction}`,
          `Resize ${widget.title}`
        );
        handle.dataset.resize = direction;
        handle.dataset.widgetId = widget.id;
        frame.append(handle);
      }
    }

    canvas.append(frame);
    widgetElements.set(widget.id, frame);
    widgetEntries.set(widget.id, { widget, component, anchor, frame });
    return true;
  }

  function mountWidgets() {
    if (canvasMounted) return true;
    let failed = false;
    for (const widget of DASHBOARD_WIDGETS) {
      if (!installWidget(widget)) failed = true;
    }
    if (failed) {
      unmountWidgets();
      customizeButton.disabled = true;
      setStatus("Some dashboard widgets could not be initialized.", "error");
      return false;
    }
    canvasMounted = true;
    canvas.hidden = false;
    return true;
  }

  function unmountWidgets() {
    if (!canvasMounted) {
      canvas.hidden = true;
      return;
    }
    for (const { component, anchor, frame } of widgetEntries.values()) {
      if (anchor.parentNode) {
        anchor.parentNode.insertBefore(component, anchor);
        anchor.remove();
      }
      frame.remove();
    }
    widgetEntries.clear();
    widgetElements.clear();
    canvasMounted = false;
    canvas.hidden = true;
    canvas.style.height = "";
    canvas.classList.remove("is-editing", "is-mobile");
  }

  function shouldUseCanvasMode() {
    if (editing) return true;
    return hasSavedCustomization && !isBreakpointDefault(currentLayout(), DASHBOARD_WIDGETS, breakpoint);
  }

  function currentLayout() {
    return layout.layouts[breakpoint];
  }

  function renderLayout({ updateLibrary = false } = {}) {
    if (!shouldUseCanvasMode()) {
      unmountWidgets();
      if (updateLibrary) renderLibrary();
      updateEditorControls();
      return;
    }
    if (!mountWidgets()) return;

    const current = currentLayout();
    canvas.hidden = false;
    canvas.classList.toggle("is-editing", editing);
    canvas.classList.toggle("is-mobile", breakpoint === "mobile");
    for (const widget of DASHBOARD_WIDGETS) {
      const frame = widgetElements.get(widget.id);
      const entry = widgetEntries.get(widget.id);
      const position = current.widgets[widget.id];
      if (!frame || !position) continue;
      const hiddenInFlow = !editing && widget.id === "continue-learning" && entry?.component &&
        window.getComputedStyle(entry.component).display === "none";
      frame.hidden = !position.visible || hiddenInFlow;
      frame.classList.toggle("is-selected", selectedWidgetId === widget.id);
      frame.style.left = breakpoint === "mobile" ? "0%" : `${position.x / 10}%`;
      frame.style.width = breakpoint === "mobile" ? "100%" : `${position.w / 10}%`;
      frame.style.top = `${position.y}px`;
      frame.style.height = `${position.h}px`;
      frame.style.zIndex = String(position.z + 1);
    }
    canvas.style.height = `${getVisibleCanvasHeight(current)}px`;
    if (updateLibrary) renderLibrary();
    updateEditorControls();
  }

  function updateEditorControls() {
    const undo = editorToolbar.querySelector('[data-editor-action="undo"]');
    const redo = editorToolbar.querySelector('[data-editor-action="redo"]');
    if (undo) undo.disabled = !editing || !history.canUndo;
    if (redo) redo.disabled = !editing || !history.canRedo;
    const libraryToggle = editorToolbar.querySelector('[data-editor-action="library"]');
    if (libraryToggle) {
      libraryToggle.setAttribute("aria-expanded", String(!libraryPanel.hidden));
    }
    conflictPanel.hidden = !editing || !conflict;
  }

  function renderLibrary() {
    if (!ready) return;
    const widgets = currentLayout().widgets;
    const fragment = document.createDocumentFragment();

    for (const widget of DASHBOARD_WIDGETS) {
      const item = document.createElement("article");
      item.className = "nb-library-item";

      const header = document.createElement("div");
      header.className = "nb-library-item-header";
      const icon = document.createElement("span");
      icon.className = "nb-library-icon";
      icon.innerHTML = `<i class="bi ${widget.icon}" aria-hidden="true"></i>`;

      const copy = document.createElement("div");
      copy.className = "nb-library-copy";
      const title = document.createElement("strong");
      title.textContent = widget.title;
      const state = document.createElement("span");
      state.textContent = widgets[widget.id].visible ? "In your workspace" : "Hidden";
      copy.append(title, state);
      header.append(icon, copy);

      const actions = document.createElement("div");
      actions.className = "nb-library-item-actions";
      if (widget.hideOnly) {
        const toggle = document.createElement("button");
        toggle.type = "button";
        toggle.className = "nb-editor-button";
        toggle.dataset.libraryAction = "toggle";
        toggle.dataset.widgetId = widget.id;
        toggle.textContent = widgets[widget.id].visible ? "Hide Widget" : "Add Widget";
        actions.append(toggle);
      }

      const previewButton = document.createElement("button");
      previewButton.type = "button";
      previewButton.className = "nb-editor-button";
      previewButton.dataset.libraryAction = "preview";
      previewButton.dataset.widgetId = widget.id;
      previewButton.setAttribute("aria-expanded", "false");
      previewButton.textContent = "Preview";
      actions.append(previewButton);

      const preview = document.createElement("p");
      preview.className = "nb-widget-preview";
      preview.hidden = true;
      preview.innerHTML = `<i class="bi ${widget.icon}" aria-hidden="true"></i>`;
      const previewText = document.createElement("span");
      previewText.textContent = widget.description;
      preview.append(previewText);
      item.append(header, actions, preview);
      fragment.append(item);
    }

    libraryList.replaceChildren(fragment);
  }

  function setEditing(enabled, { flush = true } = {}) {
    const nextEditing = Boolean(enabled && ready && currentUser && !currentUser.isAnonymous);
    if (nextEditing && !editing) {
      editorToolbar.hidden = false;
      if (!canvasMounted && isBreakpointDefault(layout.layouts[breakpoint], DASHBOARD_WIDGETS, breakpoint)) {
        const measured = captureFlowBreakpointPositions(breakpoint);
        if (measured) {
          layout.layouts[breakpoint] = measured;
          history.replace(layout);
        }
      }
    }
    editing = nextEditing;
    editorToolbar.hidden = !editing;
    customizeButton.closest(".nb-customizer-entry").hidden = false;
    if (!editing) {
      libraryPanel.hidden = true;
      selectedWidgetId = null;
      if (!hasSavedCustomization && !dirtySinceReset) {
        layout = createDefaultLayout(DASHBOARD_WIDGETS);
        history.replace(layout);
      }
      if (flush && localVersion > savedVersion && !conflict) {
        window.clearTimeout(saveTimer);
        void persistLayout();
      }
    }
    renderLayout();
  }

  function markDirty() {
    localVersion += 1;
    dirtySinceReset = true;
    hasSavedCustomization = true;
    setStatus("Unsaved changes", "dirty");
    if (currentUser && !currentUser.isAnonymous && ready && !conflict) {
      window.clearTimeout(saveTimer);
      saveTimer = window.setTimeout(() => { void persistLayout(); }, SAVE_DEBOUNCE_MS);
    }
  }

  function commitMutation(mutate, { updateLibrary = false } = {}) {
    const next = cloneLayout(layout);
    mutate(next.layouts[breakpoint].widgets);
    layout = next;
    history.commit(layout);
    renderLayout({ updateLibrary });
    markDirty();
  }

  function layoutCollection(uid) {
    return collection(db, "users", uid, "dashboard_layouts");
  }

  function layoutReference(uid, widgetId) {
    return doc(db, "users", uid, "dashboard_layouts", widgetId);
  }

  function persistedWidgetValue(source, widgetId, revision) {
    return {
      schemaVersion: DASHBOARD_LAYOUT_SCHEMA_VERSION,
      layoutVersion: DASHBOARD_LAYOUT_VERSION,
      revision,
      widgetId,
      layouts: Object.fromEntries(DASHBOARD_BREAKPOINTS.map((deviceBreakpoint) => [
        deviceBreakpoint,
        cloneLayout(source.layouts[deviceBreakpoint].widgets[widgetId])
      ])),
      updatedAt: serverTimestamp()
    };
  }

  class LayoutConflictError extends Error {
    constructor() {
      super("Dashboard layout has a newer revision in Firestore.");
      this.name = "LayoutConflictError";
    }
  }

  async function persistLayout(force = false) {
    if (!currentUser || currentUser.isAnonymous || !ready) return false;
    if (savingPromise) {
      const saved = await savingPromise;
      if (!saved) return false;
      if (force || localVersion > savedVersion) return persistLayout(force);
      return true;
    }

    window.clearTimeout(saveTimer);
    const uid = currentUser.uid;
    const epoch = authEpoch;
    const baseRevisions = { ...expectedRevisions };
    const version = localVersion;
    const snapshot = cloneLayout(layout);
    savingPromise = (async () => {
      setStatus("Saving…", "saving");
      try {
        const revisions = await runTransaction(db, async (transaction) => {
          const references = DASHBOARD_WIDGETS.map((widget) => layoutReference(uid, widget.id));
          const remoteSnapshots = await Promise.all(
            references.map((reference) => transaction.get(reference))
          );
          const nextRevisions = {};

          for (let index = 0; index < DASHBOARD_WIDGETS.length; index += 1) {
            const widgetId = DASHBOARD_WIDGETS[index].id;
            const remote = remoteSnapshots[index];
            const remoteRevision = remote.exists() && Number.isSafeInteger(remote.data().revision)
              ? remote.data().revision
              : 0;
            if (!force && (
              baseRevisions[widgetId] === null ||
              remoteRevision !== baseRevisions[widgetId]
            )) {
              throw new LayoutConflictError();
            }
            nextRevisions[widgetId] = remoteRevision + 1;
          }

          for (const widget of DASHBOARD_WIDGETS) {
            const documentValue = persistedWidgetValue(
              snapshot,
              widget.id,
              nextRevisions[widget.id]
            );
            validateWidgetDocument(documentValue, DASHBOARD_WIDGETS, widget.id);
            transaction.set(layoutReference(uid, widget.id), documentValue);
          }
          return nextRevisions;
        });

        if (epoch !== authEpoch || currentUser?.uid !== uid) return true;
        expectedRevisions = revisions;
        layout.revision = Math.max(...Object.values(revisions));
        savedVersion = version;
        conflict = false;
        if (version === localVersion) {
          setStatus("All changes saved", "saved");
        } else {
          setStatus("New changes are still saving", "dirty");
        }
        updateEditorControls();
        return true;
      } catch (error) {
        if (epoch !== authEpoch || currentUser?.uid !== uid) return false;
        if (error instanceof LayoutConflictError) {
          conflict = true;
          setStatus("Layout conflict. Choose how to resolve it.", "conflict");
          updateEditorControls();
          return false;
        }
        console.error("Unable to save dashboard layout:", error);
        setStatus("Save failed. Your changes are still here; try Save Changes again.", "error");
        return false;
      } finally {
        savingPromise = null;
      }
    })();

    const saved = await savingPromise;
    if (saved && localVersion > savedVersion && !conflict) {
      saveTimer = window.setTimeout(() => { void persistLayout(); }, 0);
    }
    return saved;
  }

  async function loadLayout(uid, epoch) {
    setStatus("Loading your layout…", "loading");
    let nextLayout;
    let nextRevisions = createRevisionMap(0);
    let nextStatus = ["Default layout", "idle"];
    try {
      const snapshot = await getDocs(query(
        layoutCollection(uid),
        where(documentId(), "in", DASHBOARD_WIDGETS.map((widget) => widget.id))
      ));
      nextLayout = createDefaultLayout(DASHBOARD_WIDGETS);
      if (snapshot.size !== 0 && snapshot.size !== DASHBOARD_WIDGETS.length) {
        throw new TypeError("Dashboard layout has an incomplete widget registry.");
      }
      for (const item of snapshot.docs) {
        const data = item.data();
        const saved = validateWidgetDocument(data, DASHBOARD_WIDGETS, item.id);
        nextRevisions[item.id] = saved.revision;
        for (const deviceBreakpoint of DASHBOARD_BREAKPOINTS) {
          nextLayout.layouts[deviceBreakpoint].widgets[item.id] = saved.layouts[deviceBreakpoint];
        }
      }
      nextStatus = snapshot.size ? ["All changes saved", "saved"] : ["Default layout", "idle"];
    } catch (error) {
      console.error("Unable to load dashboard layout:", error);
      nextRevisions = createRevisionMap(null);
      nextLayout = createDefaultLayout(DASHBOARD_WIDGETS);
      nextStatus = ["Could not load saved layout. Default shown; save to repair.", "error"];
    }
    if (epoch !== authEpoch || currentUser?.uid !== uid) return;
    expectedRevisions = nextRevisions;
    layout = nextLayout;
    hasSavedCustomization = !isDefaultLayout(layout, DASHBOARD_WIDGETS);
    dirtySinceReset = false;
    history.replace(layout);
    localVersion = 0;
    savedVersion = 0;
    conflict = false;
    selectedWidgetId = null;
    setStatus(...nextStatus);
    ready = true;
    renderLayout({ updateLibrary: true });
    customizeButton.disabled = false;
    customizeButton.title = "Arrange dashboard widgets";
  }

  async function reloadRemoteLayout() {
    if (!currentUser) return;
    await loadLayout(currentUser.uid, authEpoch);
    conflictPanel.hidden = true;
    conflict = false;
    updateEditorControls();
  }

  function startPointerInteraction(event, frame, widgetId, direction) {
    if (event.button !== 0 || !editing) return;
    const widget = DASHBOARD_WIDGETS.find((item) => item.id === widgetId);
    if (!widget || (direction === "move" ? !widget.movable : !widget.resizable)) return;
    event.preventDefault();
    event.stopPropagation();
    selectedWidgetId = widgetId;
    activePointer = {
      pointerId: event.pointerId,
      widgetId,
      direction,
      startX: event.clientX,
      startY: event.clientY,
      canvasWidth: canvas.clientWidth,
      initial: cloneLayout(layout)
    };
    frame.setPointerCapture?.(event.pointerId);
    renderLayout();
  }

  function updatePointerPosition(event) {
    if (!activePointer || event.pointerId !== activePointer.pointerId) return;
    const { widgetId, direction, startX, startY, canvasWidth, initial } = activePointer;
    const dx = event.clientX - startX;
    const dy = event.clientY - startY;
    layout = cloneLayout(initial);
    const current = layout.layouts[breakpoint];
    if (direction === "move") {
      moveWidget(current, widgetId, breakpoint === "mobile" ? 0 : dx, dy, canvasWidth);
      if (breakpoint === "mobile") {
        current.widgets[widgetId].x = 0;
        current.widgets[widgetId].w = CANVAS_WIDTH_UNITS;
      }
    } else {
      const widget = DASHBOARD_WIDGETS.find((item) => item.id === widgetId);
      if (!widget?.resizable) return;
      const resizeDirection = breakpoint === "mobile"
        ? (direction.includes("n") ? "n" : "s")
        : direction;
      resizeWidget(
        current,
        widgetId,
        resizeDirection,
        breakpoint === "mobile" ? 0 : dx,
        dy,
        canvasWidth,
        widget
      );
    }
    renderLayout();
  }

  canvas.addEventListener("pointerdown", (event) => {
    if (!editing) return;
    const handle = event.target.closest("[data-resize]");
    const dragHandle = event.target.closest("[data-drag-handle]");
    const frame = event.target.closest(".nb-canvas-widget");
    if (!frame) return;

    const widgetId = frame.dataset.widgetId;
    if (handle) {
      startPointerInteraction(event, frame, widgetId, handle.dataset.resize);
    } else if (dragHandle) {
      startPointerInteraction(event, frame, widgetId, "move");
    } else if (selectedWidgetId !== widgetId) {
      selectedWidgetId = widgetId;
      renderLayout();
    }
  });

  window.addEventListener("pointermove", (event) => {
    if (!activePointer || event.pointerId !== activePointer.pointerId) return;
    pendingPointerEvent = event;
    if (!pointerFrame) {
      pointerFrame = window.requestAnimationFrame(() => {
        pointerFrame = 0;
        const latestEvent = pendingPointerEvent;
        pendingPointerEvent = null;
        if (latestEvent) updatePointerPosition(latestEvent);
      });
    }
  });

  function finishPointerInteraction(event) {
    if (!activePointer || (event && event.pointerId !== activePointer.pointerId)) return;
    if (event) updatePointerPosition(event);
    if (pointerFrame) window.cancelAnimationFrame(pointerFrame);
    pointerFrame = 0;
    pendingPointerEvent = null;
    const changed = JSON.stringify(activePointer.initial) !== JSON.stringify(layout);
    activePointer = null;
    if (changed) {
      history.commit(layout);
      markDirty();
    }
    renderLayout();
  }

  window.addEventListener("pointerup", finishPointerInteraction);
  window.addEventListener("pointercancel", finishPointerInteraction);

  canvas.addEventListener("click", (event) => {
    if (editing && !event.target.closest(".nb-canvas-widget") && selectedWidgetId) {
      selectedWidgetId = null;
      renderLayout();
    }
  });

  canvas.addEventListener("click", (event) => {
    const action = event.target.closest("[data-widget-action]");
    if (!action || !editing) return;
    event.preventDefault();
    event.stopPropagation();
    const { widgetId, widgetAction } = action.dataset;
    if (widgetAction === "hide") {
      selectedWidgetId = null;
      commitMutation((widgets) => setWidgetVisibility(widgets, widgetId, false), { updateLibrary: true });
    } else if (widgetAction === "front" || widgetAction === "back") {
      commitMutation((widgets) => setWidgetLayer(widgets, widgetId, widgetAction));
    }
    renderLayout();
  }, true);

  editorToolbar.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-editor-action]");
    if (!button) return;
    const action = button.dataset.editorAction;
    if (action === "exit") {
      setEditing(false);
    } else if (action === "undo") {
      const previous = history.undo();
      if (previous) {
        layout = previous;
        markDirty();
        renderLayout();
      }
    } else if (action === "redo") {
      const next = history.redo();
      if (next) {
        layout = next;
        markDirty();
        renderLayout();
      }
    } else if (action === "library") {
      libraryPanel.hidden = !libraryPanel.hidden;
      renderLayout({ updateLibrary: !libraryPanel.hidden });
    } else if (action === "save") {
      await persistLayout();
    } else if (action === "reset") {
      if (!window.confirm("Reset all device layouts to the NeoBranium defaults?")) return;
      layout = createDefaultLayout(DASHBOARD_WIDGETS);
      history.replace(layout);
      selectedWidgetId = null;
      conflict = false;
      hasSavedCustomization = false;
      dirtySinceReset = false;
      unmountWidgets();
      localVersion += 1;
      setStatus("Resetting to default…", "saving");
      renderLayout({ updateLibrary: true });
      const saved = await persistLayout();
      if (editing && saved) {
        const measured = captureFlowBreakpointPositions(breakpoint);
        if (measured) {
          layout.layouts[breakpoint] = measured;
          history.replace(layout);
        }
        renderLayout({ updateLibrary: true });
      }
    } else if (action === "reload-remote") {
      await reloadRemoteLayout();
    } else if (action === "overwrite-remote") {
      conflict = false;
      await persistLayout(true);
    }
  });

  libraryList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-library-action]");
    if (!button) return;
    const item = button.closest(".nb-library-item");
    if (button.dataset.libraryAction === "toggle") {
      const widgetId = button.dataset.widgetId;
      commitMutation((widgets) => setWidgetVisibility(widgets, widgetId, !widgets[widgetId].visible), { updateLibrary: true });
      selectedWidgetId = widgetId;
      renderLayout();
    } else if (button.dataset.libraryAction === "preview") {
      const preview = item?.querySelector(".nb-widget-preview");
      if (!preview) return;
      preview.hidden = !preview.hidden;
      button.setAttribute("aria-expanded", String(!preview.hidden));
    }
  });

  customizeButton.addEventListener("click", () => {
    if (!currentUser || currentUser.isAnonymous) return;
    setEditing(true);
  });

  document.addEventListener("keydown", (event) => {
    if (!editing) return;
    const target = event.target;
    const typing = target instanceof HTMLElement &&
      (target.isContentEditable || ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName));
    if (typing) return;

    if (event.key === "Escape") {
      if (!libraryPanel.hidden) {
        libraryPanel.hidden = true;
        renderLayout();
      } else {
        setEditing(false);
      }
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      editorToolbar.querySelector(`[data-editor-action="${event.shiftKey ? "redo" : "undo"}"]`)?.click();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "y") {
      event.preventDefault();
      editorToolbar.querySelector('[data-editor-action="redo"]')?.click();
      return;
    }
    if (!selectedWidgetId || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const distance = event.shiftKey ? 40 : 10;
    const dx = event.key === "ArrowLeft" ? -distance : event.key === "ArrowRight" ? distance : 0;
    const dy = event.key === "ArrowUp" ? -distance : event.key === "ArrowDown" ? distance : 0;
    commitMutation((widgets) => {
      moveWidget(widgets, selectedWidgetId, breakpoint === "mobile" ? 0 : dx, dy, canvas.clientWidth);
      if (breakpoint === "mobile") {
        widgets[selectedWidgetId].x = 0;
        widgets[selectedWidgetId].w = CANVAS_WIDTH_UNITS;
      }
    });
  });

  window.addEventListener("resize", () => {
    const nextBreakpoint = getDashboardBreakpoint(window.innerWidth);
    if (nextBreakpoint !== breakpoint) {
      activePointer = null;
      breakpoint = nextBreakpoint;
      selectedWidgetId = null;
      if (editing && isBreakpointDefault(layout.layouts[breakpoint], DASHBOARD_WIDGETS, breakpoint)) {
        unmountWidgets();
        const measured = captureFlowBreakpointPositions(breakpoint);
        if (measured) {
          layout.layouts[breakpoint] = measured;
          history.replace(layout);
        }
      }
      renderLayout();
    }
  });

  window.addEventListener("online", () => {
    if (localVersion > savedVersion && !conflict) void persistLayout();
  });

  window.addEventListener("beforeunload", (event) => {
    if (localVersion > savedVersion && currentUser && !currentUser.isAnonymous) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  const mounted = verifyWidgetsPresent();
  renderLayout();
  if (!mounted) {
    ready = false;
  }

  onAuthStateChanged(auth, (user) => {
    authEpoch += 1;
    const epoch = authEpoch;
    window.clearTimeout(saveTimer);
    activePointer = null;
    currentUser = user;
    customizeButton.disabled = true;
    if (!user || user.isAnonymous) {
      activeUid = "";
      ready = true;
      hasSavedCustomization = false;
      dirtySinceReset = false;
      setEditing(false, { flush: false });
      layout = createDefaultLayout(DASHBOARD_WIDGETS);
      history.replace(layout);
      expectedRevisions = createRevisionMap(0);
      localVersion = 0;
      savedVersion = 0;
      conflict = false;
      customizeButton.title = "Sign in with an account to save your dashboard";
      setStatus(user ? "Guest users cannot save layouts" : "Sign in to customize");
      renderLayout();
      return;
    }
    if (activeUid === user.uid && ready) return;
    activeUid = user.uid;
    ready = false;
    setEditing(false, { flush: false });
    void loadLayout(user.uid, epoch);
  });
}
