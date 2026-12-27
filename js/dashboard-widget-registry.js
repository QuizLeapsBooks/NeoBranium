const widgetCapabilities = Object.freeze({
  defaultVisible: true,
  movable: true,
  resizable: true,
  hideOnly: true
});

export const DASHBOARD_WIDGETS = [
  {
    ...widgetCapabilities,
    id: "welcome",
    title: "Welcome & study streak",
    description: "Your profile, daily thought, and learning streak.",
    icon: "bi-stars",
    selector: 'main > section[aria-label="Welcome"]',
    minWidth: 280,
    maxWidth: 1600,
    minHeight: 150,
    maxHeight: 700,
    defaults: {
      desktop: { x: 0, y: 0, w: 1000, h: 190 },
      tablet: { x: 0, y: 0, w: 1000, h: 190 },
      mobile: { x: 0, y: 0, w: 1000, h: 180 }
    }
  },
  {
    ...widgetCapabilities,
    id: "ai-usage",
    title: "Shared AI budget",
    description: "Your existing shared AI usage and quota status.",
    icon: "bi-graph-up-arrow",
    selector: "[data-ai-quota-overview]",
    minWidth: 280,
    maxWidth: 1600,
    minHeight: 100,
    maxHeight: 500,
    defaults: {
      desktop: { x: 0, y: 205, w: 1000, h: 122 },
      tablet: { x: 0, y: 205, w: 1000, h: 122 },
      mobile: { x: 0, y: 194, w: 1000, h: 125 }
    }
  },
  {
    ...widgetCapabilities,
    id: "continue-learning",
    title: "Continue Learning",
    description: "A shortcut to resume your recent quiz practice.",
    icon: "bi-play-circle",
    selector: "#nbContinueLearning",
    minWidth: 280,
    maxWidth: 1600,
    minHeight: 100,
    maxHeight: 500,
    defaults: {
      desktop: { x: 0, y: 342, w: 1000, h: 120 },
      tablet: { x: 0, y: 342, w: 1000, h: 120 },
      mobile: { x: 0, y: 333, w: 1000, h: 140 }
    }
  },
  {
    ...widgetCapabilities,
    id: "quick-actions",
    title: "Quick Actions",
    description: "Shortcuts to NeoBranium learning tools and features.",
    icon: "bi-lightning-charge",
    selector: "#shortcutsBtn",
    rootSelector: "section",
    minWidth: 300,
    maxWidth: 1600,
    minHeight: 180,
    maxHeight: 900,
    defaults: {
      desktop: { x: 0, y: 477, w: 1000, h: 310 },
      tablet: { x: 0, y: 477, w: 1000, h: 310 },
      mobile: { x: 0, y: 487, w: 1000, h: 370 }
    }
  },
  {
    ...widgetCapabilities,
    id: "recommendations",
    title: "Smart Recommendations",
    description: "Personalized learning suggestions and preferences.",
    icon: "bi-compass",
    selector: "#nbRecsTitle",
    rootSelector: "section",
    minWidth: 300,
    maxWidth: 1600,
    minHeight: 220,
    maxHeight: 1200,
    defaults: {
      desktop: { x: 0, y: 812, w: 1000, h: 390 },
      tablet: { x: 0, y: 812, w: 1000, h: 390 },
      mobile: { x: 0, y: 871, w: 1000, h: 450 }
    }
  },
  {
    ...widgetCapabilities,
    id: "study-tip",
    title: "Study Tip of the Day",
    description: "The existing rotating study tips carousel.",
    icon: "bi-lightbulb",
    selector: "#studyTipCarousel",
    rootSelector: ".nb-widget",
    minWidth: 280,
    maxWidth: 1600,
    minHeight: 150,
    maxHeight: 700,
    defaults: {
      desktop: { x: 0, y: 1230, w: 490, h: 230 },
      tablet: { x: 0, y: 1217, w: 1000, h: 230 },
      mobile: { x: 0, y: 1335, w: 1000, h: 240 }
    }
  },
  {
    ...widgetCapabilities,
    id: "motivational-quote",
    title: "Motivational Quote",
    description: "The daily motivational quote from your dashboard.",
    icon: "bi-quote",
    selector: "#nbMotivationalQuote",
    rootSelector: ".nb-widget",
    minWidth: 280,
    maxWidth: 1600,
    minHeight: 130,
    maxHeight: 700,
    defaults: {
      desktop: { x: 510, y: 1230, w: 490, h: 230 },
      tablet: { x: 0, y: 1462, w: 1000, h: 200 },
      mobile: { x: 0, y: 1589, w: 1000, h: 180 }
    }
  },
  {
    ...widgetCapabilities,
    id: "neocalender",
    title: "NeoCalender",
    description: "Today's tasks, focus time, and productivity summary.",
    icon: "bi-calendar2-check",
    selector: "#neocalenderDashboardWidget",
    rootSelector: "section",
    minWidth: 300,
    maxWidth: 1600,
    minHeight: 220,
    maxHeight: 1400,
    defaults: {
      desktop: { x: 0, y: 1475, w: 1000, h: 430 },
      tablet: { x: 0, y: 1677, w: 1000, h: 430 },
      mobile: { x: 0, y: 1783, w: 1000, h: 440 }
    }
  },
  {
    ...widgetCapabilities,
    id: "activity-calendar",
    title: "Activity Calendar",
    description: "Your quiz and learning activity history.",
    icon: "bi-calendar3",
    selector: "#activityCalendar",
    rootSelector: ".nb-activity-card",
    minWidth: 280,
    maxWidth: 1600,
    minHeight: 240,
    maxHeight: 1200,
    defaults: {
      desktop: { x: 0, y: 1920, w: 600, h: 430 },
      tablet: { x: 0, y: 2122, w: 1000, h: 430 },
      mobile: { x: 0, y: 2237, w: 1000, h: 430 }
    }
  },
  {
    ...widgetCapabilities,
    id: "tasks",
    title: "Tasks",
    description: "Your personal dashboard task list and task form.",
    icon: "bi-check2-square",
    selector: "#taskList",
    rootSelector: ".nb-task-card",
    minWidth: 260,
    maxWidth: 1600,
    minHeight: 200,
    maxHeight: 1200,
    defaults: {
      desktop: { x: 620, y: 1920, w: 380, h: 430 },
      tablet: { x: 0, y: 2567, w: 1000, h: 370 },
      mobile: { x: 0, y: 2671, w: 1000, h: 400 }
    }
  },
  {
    ...widgetCapabilities,
    id: "learning-progress",
    title: "Learning Progress",
    description: "Your quiz history, practice charts, and progress summary.",
    icon: "bi-bar-chart-line",
    selector: "#learningProgress",
    rootSelector: "section",
    minWidth: 300,
    maxWidth: 1600,
    minHeight: 300,
    maxHeight: 1800,
    defaults: {
      desktop: { x: 0, y: 2370, w: 1000, h: 660 },
      tablet: { x: 0, y: 2952, w: 1000, h: 660 },
      mobile: { x: 0, y: 3085, w: 1000, h: 800 }
    }
  },
  {
    ...widgetCapabilities,
    id: "class-quizzes",
    title: "Explore Quizzes by Class",
    description: "The existing Class 9 and Class 10 quiz selection.",
    icon: "bi-journals",
    selector: "main > section.mb-5",
    minWidth: 300,
    maxWidth: 1600,
    minHeight: 200,
    maxHeight: 900,
    defaults: {
      desktop: { x: 0, y: 3045, w: 1000, h: 300 },
      tablet: { x: 0, y: 3627, w: 1000, h: 300 },
      mobile: { x: 0, y: 3899, w: 1000, h: 350 }
    }
  }
];

export const DASHBOARD_WIDGET_BY_ID = new Map(
  DASHBOARD_WIDGETS.map((widget) => [widget.id, widget])
);
