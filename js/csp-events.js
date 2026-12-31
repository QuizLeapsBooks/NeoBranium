(function () {
  var ALLOWED_FNS = new Set([
    'animateBlock',
    'calculateEcho',
    'checkAnswer',
    'closeQuestionModal',
    'closeSolution',
    'closeWarning',
    'copySolution',
    'filterBlogs',
    'filterMarks',
    'filterSubject',
    'goToSubjectPage',
    'handleSearch',
    'hideToast',
    'openSolution',
    'openSubjectModal',
    'openTab',
    'openUploadModal',
    'setFilter',
    'setType',
    'showInfo',
    'showKingdom',
    'showLevel',
    'solveMotion',
    'sortItem',
    'startSwing',
    'stopSwing',
    'switchClass',
    'toggleAllAnswers',
    'toggleAnswer',
    'toggleImportant',
    'toggleReadMore'
  ]);

  function invokeAllowedFn(el, fnName, rawArgs, event) {
    if (!fnName || !ALLOWED_FNS.has(fnName)) return;
    var fn = window[fnName];
    if (typeof fn !== 'function') return;
    var parsedArgs = [];
    if (rawArgs) {
      try {
        parsedArgs = JSON.parse(rawArgs);
      } catch (_) {
        parsedArgs = [];
      }
    }
    var finalArgs = parsedArgs.map(function (arg) {
      if (arg === '$this') return el;
      if (arg === '$event') return event;
      return arg;
    });
    fn.apply(el, finalArgs);
  }

  document.addEventListener('click', function (e) {
    var target = e.target.closest('[data-href], [data-action], [data-fn], [data-toggle-class]');
    if (!target) return;

    if (target.dataset.href) {
      window.location.href = target.dataset.href;
      return;
    }

    if (target.dataset.fn) {
      invokeAllowedFn(target, target.dataset.fn, target.dataset.args, e);
      return;
    }

    var action = target.dataset.action;
    if (action === 'print') {
      window.print();
    } else if (action === 'reload') {
      window.location.reload();
    } else if (action === 'scroll-to' && target.dataset.target) {
      document.getElementById(target.dataset.target)?.scrollIntoView({ behavior: 'smooth' });
    } else if (action === 'click-target' && target.dataset.target) {
      document.getElementById(target.dataset.target)?.click();
    }

    if (target.dataset.toggleClass) {
      target.classList.toggle(target.dataset.toggleClass);
    }
  });

  document.addEventListener('mouseover', function (e) {
    var target = e.target.closest('[data-hover-fn]');
    if (!target) return;
    invokeAllowedFn(target, target.dataset.hoverFn, target.dataset.hoverArgs, e);
  });

  document.addEventListener('focusin', function (e) {
    if (e.target && e.target.dataset && e.target.dataset.focusLeft !== undefined) {
      e.target.style.left = e.target.dataset.focusLeft;
    }
  });

  document.addEventListener('focusout', function (e) {
    if (e.target && e.target.dataset && e.target.dataset.blurLeft !== undefined) {
      e.target.style.left = e.target.dataset.blurLeft;
    }
  });

  document.addEventListener('input', function (e) {
    var el = e.target;
    if (!el || !el.dataset) return;
    if (el.dataset.typingTarget) {
      var indicator = document.getElementById(el.dataset.typingTarget);
      if (indicator) indicator.style.display = el.value.trim() ? 'block' : 'none';
    }
    if (el.dataset.inputFn) {
      invokeAllowedFn(el, el.dataset.inputFn, el.dataset.inputArgs, e);
    }
  });

  document.addEventListener('error', function (e) {
    var el = e.target;
    if (el && el.dataset && el.dataset.hideOnError === 'true') {
      el.style.display = 'none';
    }
  }, true);

  document.addEventListener('submit', function (e) {
    var form = e.target;
    if (form && form.dataset && form.dataset.preventSubmit === 'true') {
      e.preventDefault();
    }
  });
})();
