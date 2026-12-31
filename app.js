(function () {
  const stage = document.getElementById('demo-stage');
  const iconWrap = document.getElementById('demo-icon-wrap');
  const iconBtn = document.getElementById('demo-icon-btn');
  const badge = document.getElementById('demo-badge');
  const panel = document.getElementById('demo-panel');
  const panelBody = document.getElementById('demo-panel-body');
  const pendingPill = document.getElementById('demo-pending-pill');
  const collapseBtn = document.getElementById('demo-collapse-btn');
  const quitBtn = document.getElementById('demo-quit-btn');
  const relaunchBtn = document.getElementById('demo-relaunch-btn');
  const undoToast = document.getElementById('demo-undo-toast');
  const undoLabel = document.getElementById('demo-undo-label');
  const undoBtn = document.getElementById('demo-undo-btn');
  const tabBtns = Array.from(document.querySelectorAll('.panel-tab'));
  const copyBuildBtn = document.getElementById('copy-build-btn');
  const buildCmd = document.getElementById('build-cmd');

  if (!stage || !iconWrap || !iconBtn || !panel || !panelBody) return;

  const TODAY_KEY = '2026-12-31';
  const WEEKDAYS_SINGLE = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

  const state = {
    appRunning: true,
    panelOpen: true,
    activeTab: 'tasks',
    taskView: 'today',
    completedOpen: false,
    inputValue: '',
    dismissedDateSpan: null,
    iconX: 396,
    iconY: 472,
    tasks: [
      {
        id: 't1',
        title: 'Review Q1 design notes',
        completed: false,
        dueDate: TODAY_KEY,
        dueTime: '10:00',
        duration: 60,
        priority: 'high',
      },
      {
        id: 't2',
        title: 'Send client invoice',
        completed: false,
        dueDate: '2026-12-30',
        dueTime: null,
        duration: 30,
        priority: 'normal',
      },
      {
        id: 't3',
        title: 'Pick up coffee beans',
        completed: false,
        dueDate: null,
        dueTime: null,
        duration: 30,
        priority: 'normal',
      },
      {
        id: 't4',
        title: 'Team sync',
        completed: false,
        dueDate: TODAY_KEY,
        dueTime: '10:30',
        duration: 30,
        priority: 'normal',
      },
      {
        id: 't5',
        title: 'Call plumber',
        completed: false,
        dueDate: '2027-01-01',
        dueTime: '15:00',
        duration: 30,
        priority: 'high',
      },
    ],
    habits: [
      {
        id: 'h1',
        name: 'Morning walk (20 min)',
        schedule: 'daily',
        streak: 5,
        dots: ['done', 'done', 'done', 'done', 'done', 'done', 'today'],
        doneToday: false,
      },
      {
        id: 'h2',
        name: 'Deep work block',
        schedule: 'Mon, Wed, Fri',
        streak: 3,
        dots: ['done', 'rest', 'rest', 'done', 'rest', 'done', 'rest'],
        doneToday: false,
      },
    ],
    undoTimer: null,
    undoRestore: null,
  };

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatTime12h(hhmm) {
    const parts = hhmm.split(':').map(Number);
    const h = parts[0];
    const m = parts[1];
    const period = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return m === 0 ? h12 + ' ' + period : h12 + ':' + pad2(m) + ' ' + period;
  }

  function parseNaturalInput(raw) {
    let text = raw;
    let priority = 'normal';
    const prioMatch = text.match(/(?:^|\s)!(high|normal)(?=\s|$)/i);
    if (prioMatch) {
      priority = prioMatch[1].toLowerCase();
      text = text.replace(/(?:^|\s)!(high|normal)(?=\s|$)/gi, ' ').replace(/\s+/g, ' ').trim();
    }

    let dueDate = null;
    let dueTime = null;
    let dateSpan = null;

    const dateMatch = text.match(/\b(today|tomorrow|friday|monday|next\s+monday)\b(?:\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)))?/i);
    const timeOnlyMatch = !dateMatch && text.match(/\b(\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/i);

    const parseTime = (tStr) => {
      if (!tStr) return null;
      const m = tStr.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/i);
      if (!m) return null;
      let h = Number(m[1]);
      const min = m[2] ? Number(m[2]) : 0;
      const ap = m[3].toLowerCase();
      if (ap === 'pm' && h < 12) h += 12;
      if (ap === 'am' && h === 12) h = 0;
      return pad2(h) + ':' + pad2(min);
    };

    if (dateMatch) {
      dateSpan = dateMatch[0];
      const word = dateMatch[1].toLowerCase();
      if (word === 'today') dueDate = TODAY_KEY;
      else if (word === 'tomorrow' || word === 'friday') dueDate = '2027-01-01';
      else dueDate = '2027-01-04';
      dueTime = parseTime(dateMatch[2]);
    } else if (timeOnlyMatch) {
      dateSpan = timeOnlyMatch[0];
      dueDate = TODAY_KEY;
      dueTime = parseTime(timeOnlyMatch[1]);
    }

    const dismissed = dateSpan && state.dismissedDateSpan === dateSpan;
    const cleanTitle =
      dateSpan && !dismissed
        ? text.replace(dateSpan, '').replace(/\s+/g, ' ').trim() || text
        : text;

    return {
      cleanTitle,
      dueDate: dismissed ? null : dueDate,
      dueTime: dismissed ? null : dueTime,
      priority,
      dateSpan,
      dismissed,
    };
  }

  function showUndo(label, restoreFn) {
    if (state.undoTimer) clearTimeout(state.undoTimer);
    state.undoRestore = restoreFn;
    undoLabel.textContent = label;
    undoToast.hidden = false;
    state.undoTimer = setTimeout(() => {
      undoToast.hidden = true;
      state.undoRestore = null;
    }, 5000);
  }

  undoBtn.addEventListener('click', () => {
    if (state.undoTimer) clearTimeout(state.undoTimer);
    const fn = state.undoRestore;
    undoToast.hidden = true;
    state.undoRestore = null;
    if (fn) fn();
    render();
  });

  function positionWidgets() {
    const stageW = stage.clientWidth || 480;
    const stageH = stage.clientHeight || 600;
    const maxIconX = Math.max(8, stageW - 72 - 8);
    const maxIconY = Math.max(44, stageH - 36 - 72 - 8);

    state.iconX = Math.min(Math.max(8, state.iconX), maxIconX);
    state.iconY = Math.min(Math.max(44, state.iconY), maxIconY);

    iconWrap.style.left = state.iconX + 'px';
    iconWrap.style.top = state.iconY + 'px';

    const panelW = Math.min(356, stageW - 20);
    const gap = 10;
    const spaceLeft = state.iconX - 10;
    const spaceRight = stageW - (state.iconX + 72) - 10;

    let px =
      spaceLeft >= panelW + gap
        ? state.iconX - gap - panelW
        : spaceRight >= panelW + gap
          ? state.iconX + 72 + gap
          : spaceLeft >= spaceRight
            ? state.iconX - gap - panelW
            : state.iconX + 72 + gap;

    px = Math.min(Math.max(10, px), Math.max(10, stageW - panelW - 10));

    const panelH = Math.min(480, stageH - 96);
    const iconCenterY = state.iconY + 36;
    let py = iconCenterY > stageH / 2 ? state.iconY + 72 - panelH : state.iconY;
    py = Math.min(Math.max(44, py), stageH - 36 - panelH - 8);

    panel.style.left = px + 'px';
    panel.style.top = py + 'px';
    panel.classList.toggle('is-closed', !state.appRunning || !state.panelOpen);
    iconWrap.classList.toggle('is-stopped', !state.appRunning);
    if (relaunchBtn) relaunchBtn.hidden = state.appRunning;
  }

  function updateCounts() {
    const pending = state.tasks.filter((t) => !t.completed).length;
    pendingPill.textContent = pending + ' pending';
    if (pending <= 0) {
      badge.classList.add('is-hidden');
    } else {
      badge.classList.remove('is-hidden');
      badge.textContent = pending > 99 ? '99+' : String(pending);
    }
  }

  function renderTasksTab() {
    const activeInput = document.getElementById('demo-task-input');
    const hadFocus = activeInput && document.activeElement === activeInput;
    const selStart = activeInput ? activeInput.selectionStart : null;

    const parsed = parseNaturalInput(state.inputValue);
    let chipHtml = '';
    if (parsed.dueDate && !parsed.dismissed) {
      const dateStr =
        parsed.dueDate === TODAY_KEY
          ? 'Today'
          : parsed.dueDate === '2027-01-01'
            ? 'Tomorrow'
            : 'Mon, Jan 4';
      const label = parsed.dueTime
        ? dateStr + ', ' + formatTime12h(parsed.dueTime)
        : dateStr;
      chipHtml +=
        '<span class="chip chip-date">' +
        label +
        ' <button type="button" data-action="dismiss-date" aria-label="Remove detected date">×</button></span>';
    }
    if (parsed.priority === 'high') {
      chipHtml += '<span class="chip chip-high">High priority</span>';
    }

    const activeTasks = state.tasks.filter((t) => {
      if (t.completed) return false;
      if (state.taskView === 'today') return !t.dueDate || t.dueDate <= TODAY_KEY;
      if (state.taskView === 'upcoming') return t.dueDate && t.dueDate > TODAY_KEY;
      return true;
    });

    const completedTasks = state.tasks.filter((t) => t.completed);

    const taskHtml =
      activeTasks.length === 0
        ? '<div class="demo-task-row" style="justify-content:center;color:var(--besu-text-secondary);font-size:12px;">All clear here — try typing “Call plumber Friday 3pm !high”</div>'
        : activeTasks
            .map((t) => {
              const isOverdue = t.dueDate && t.dueDate < TODAY_KEY;
              let meta = '';
              if (t.dueDate) {
                const dTxt =
                  t.dueDate === TODAY_KEY
                    ? 'Today'
                    : t.dueDate === '2027-01-01'
                      ? 'Tomorrow'
                      : 'Dec 30';
                const full = t.dueTime ? dTxt + ', ' + formatTime12h(t.dueTime) : dTxt;
                const cls = isOverdue
                  ? 'meta-overdue'
                  : t.dueDate === TODAY_KEY
                    ? 'meta-today'
                    : 'meta-upcoming';
                meta +=
                  '<span class="meta-pill ' +
                  cls +
                  '">' +
                  (isOverdue ? 'Overdue · ' + full : full) +
                  '</span>';
              }
              if (t.priority === 'high') {
                meta += '<span class="meta-pill meta-high">High</span>';
              }
              return (
                '<div class="demo-task-row ' +
                (isOverdue ? 'is-overdue' : '') +
                '">' +
                '<button type="button" class="demo-check" data-action="toggle-task" data-id="' +
                t.id +
                '" aria-label="Complete task"></button>' +
                '<div class="demo-task-content">' +
                '<div class="demo-task-title">' +
                escapeHtml(t.title) +
                '</div>' +
                (meta ? '<div class="demo-task-meta">' + meta + '</div>' : '') +
                '</div>' +
                '<button type="button" class="demo-del-btn" data-action="delete-task" data-id="' +
                t.id +
                '" aria-label="Delete task">×</button>' +
                '</div>'
              );
            })
            .join('');

    const completedSection =
      completedTasks.length > 0
        ? '<div class="completed-bar">' +
          '<button type="button" class="completed-toggle" data-action="toggle-completed">' +
          (state.completedOpen ? '▾ ' : '▸ ') +
          'Completed (' +
          completedTasks.length +
          ')</button>' +
          '<button type="button" class="clear-completed-btn" data-action="clear-completed">Clear Completed</button>' +
          '</div>' +
          (state.completedOpen
            ? '<div class="demo-task-list">' +
              completedTasks
                .map(
                  (t) =>
                    '<div class="demo-task-row">' +
                    '<button type="button" class="demo-check is-done" data-action="toggle-task" data-id="' +
                    t.id +
                    '">✓</button>' +
                    '<div class="demo-task-content"><div class="demo-task-title is-done">' +
                    escapeHtml(t.title) +
                    '</div></div>' +
                    '<button type="button" class="demo-del-btn" data-action="delete-task" data-id="' +
                    t.id +
                    '">×</button>' +
                    '</div>',
                )
                .join('') +
              '</div>'
            : '')
        : '';

    panelBody.innerHTML =
      '<form class="demo-form" id="demo-task-form">' +
      '<div class="demo-input-box">' +
      '<input id="demo-task-input" type="text" placeholder="What needs to be done?" value="' +
      escapeAttr(state.inputValue) +
      '" />' +
      '<button type="submit" class="demo-add-btn">Add</button>' +
      '</div>' +
      (chipHtml ? '<div class="demo-chips">' + chipHtml + '</div>' : '') +
      '</form>' +
      '<div class="demo-views">' +
      '<div class="view-pills">' +
      ['today', 'upcoming', 'all']
        .map(
          (v) =>
            '<button type="button" class="view-pill ' +
            (state.taskView === v ? 'is-active' : '') +
            '" data-action="set-view" data-view="' +
            v +
            '">' +
            v[0].toUpperCase() +
            v.slice(1) +
            '</button>',
        )
        .join('') +
      '</div>' +
      '<span style="font-size:11px;color:var(--besu-text-secondary)">' +
      activeTasks.length +
      ' active</span>' +
      '</div>' +
      '<div class="panel-scroll"><div class="demo-task-list">' +
      taskHtml +
      '</div>' +
      completedSection +
      '</div>';

    const inputEl = document.getElementById('demo-task-input');
    if (hadFocus && inputEl) {
      inputEl.focus();
      if (selStart !== null) inputEl.setSelectionRange(selStart, selStart);
    }
  }

  function renderHabitsTab() {
    const cards = state.habits
      .map((h) => {
        const dots = h.dots
          .map((d, idx) => {
            const label = WEEKDAYS_SINGLE[(idx + 5) % 7];
            const isToday = idx === 6;
            const effectiveStatus = isToday && h.doneToday ? 'done' : d;
            const dotEl =
              effectiveStatus === 'done'
                ? '<span class="dot dot-done"></span>'
                : effectiveStatus === 'today'
                  ? '<span class="dot dot-today"></span>'
                  : effectiveStatus === 'missed'
                    ? '<span class="dot dot-missed"></span>'
                    : '<span class="dot-rest"></span>';
            return (
              '<div class="dot-col ' +
              (isToday ? 'is-today' : '') +
              '"><span>' +
              label +
              '</span>' +
              dotEl +
              '</div>'
            );
          })
          .join('');

        return (
          '<div class="habit-card">' +
          '<div class="habit-top">' +
          '<button type="button" class="habit-check ' +
          (h.doneToday ? 'is-done' : '') +
          '" data-action="toggle-habit" data-id="' +
          h.id +
          '">' +
          (h.doneToday ? '✓' : '') +
          '</button>' +
          '<div class="habit-info">' +
          '<div class="habit-name">' +
          escapeHtml(h.name) +
          '</div>' +
          '<div class="habit-sched">' +
          (h.schedule === 'daily' ? 'Daily' : h.schedule) +
          '</div>' +
          '</div>' +
          '<span class="streak-pill">' +
          (h.streak + (h.doneToday ? 1 : 0)) +
          'd streak</span>' +
          '</div>' +
          '<div class="dot-row">' +
          dots +
          '</div>' +
          '</div>'
        );
      })
      .join('');

    panelBody.innerHTML =
      '<div class="panel-scroll" style="padding-top:4px">' + cards + '</div>';
  }

  function renderPlanTab() {
    const unscheduled = state.tasks.filter(
      (t) => !t.completed && !t.dueTime && (!t.dueDate || t.dueDate <= TODAY_KEY),
    );
    const timed = state.tasks.filter(
      (t) => !t.completed && t.dueDate === TODAY_KEY && t.dueTime,
    );

    const trayHtml =
      unscheduled.length === 0
        ? '<span style="font-size:11px;color:var(--besu-text-secondary)">All today tasks scheduled.</span>'
        : unscheduled
            .map(
              (t) =>
                '<button type="button" class="plan-chip" data-action="quick-schedule" data-id="' +
                t.id +
                '" title="Click to schedule at 11:30 AM">+ ' +
                escapeHtml(t.title) +
                '</button>',
            )
            .join('');

    // 9 AM to 4 PM condensed window in demo preview (with 6 AM..11 PM in desktop app)
    const startMin = 9 * 60;
    const endMin = 15 * 60;
    const slotH = 24;
    const slots = [];
    for (let m = startMin; m < endMin; m += 30) slots.push(m);

    const slotsHtml = slots
      .map((m) => {
        const isHour = m % 60 === 0;
        const h24 = Math.floor(m / 60);
        const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
        const ap = h24 >= 12 ? 'PM' : 'AM';
        return (
          '<div class="timeline-slot">' +
          '<span class="timeline-hour">' +
          (isHour ? h12 + ' ' + ap : '') +
          '</span>' +
          '<div class="timeline-line ' +
          (isHour ? '' : 'is-half') +
          '"></div>' +
          '</div>'
        );
      })
      .join('');

    // Overlap columns
    const parsedBlocks = timed
      .map((t) => {
        const parts = t.dueTime.split(':').map(Number);
        const s = parts[0] * 60 + parts[1];
        return { task: t, start: s, end: s + (t.duration || 30) };
      })
      .filter((b) => b.end > startMin && b.start < endMin)
      .sort((a, b) => a.start - b.start);

    const blocksHtml = parsedBlocks
      .map((b, i) => {
        const overlapsPrev = i > 0 && parsedBlocks[i - 1].end > b.start;
        const overlapsNext =
          i + 1 < parsedBlocks.length && b.end > parsedBlocks[i + 1].start;
        const cols = overlapsPrev || overlapsNext ? 2 : 1;
        const col = overlapsPrev ? 1 : 0;
        const top = ((b.start - startMin) / 30) * slotH + 1;
        const height = ((b.end - b.start) / 30) * slotH - 2;
        const widthPct = 100 / cols;
        const leftPct = col * widthPct;
        return (
          '<div class="plan-block ' +
          (b.task.priority === 'high' ? 'is-high' : '') +
          '" style="top:' +
          top +
          'px;height:' +
          height +
          'px;left:calc(' +
          leftPct +
          '% + 1px);width:calc(' +
          widthPct +
          '% - 2px)">' +
          '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' +
          escapeHtml(b.task.title) +
          '</span>' +
          '<button type="button" data-action="unschedule" data-id="' +
          b.task.id +
          '" title="Unschedule without deleting">×</button>' +
          '</div>'
        );
      })
      .join('');

    const nowOffset = ((11 * 60 + 15 - startMin) / 30) * slotH;

    panelBody.innerHTML =
      '<div class="plan-tray">' +
      trayHtml +
      '</div>' +
      '<div class="panel-scroll">' +
      '<div class="timeline-wrap">' +
      slotsHtml +
      '<div class="now-line" style="top:' +
      nowOffset +
      'px"><span class="now-dot"></span><span class="now-rule"></span></div>' +
      '<div class="plan-blocks-layer">' +
      blocksHtml +
      '</div>' +
      '</div>' +
      '</div>';
  }

  function render() {
    updateCounts();
    positionWidgets();
    tabBtns.forEach((btn) => {
      const active = btn.dataset.tab === state.activeTab;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });

    if (state.activeTab === 'tasks') renderTasksTab();
    else if (state.activeTab === 'habits') renderHabitsTab();
    else renderPlanTab();
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/"/g, '&quot;');
  }

  // Tabs
  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.activeTab = btn.dataset.tab;
      render();
    });
  });

  collapseBtn.addEventListener('click', () => {
    state.panelOpen = false;
    positionWidgets();
  });

  if (quitBtn) {
    quitBtn.addEventListener('click', () => {
      state.appRunning = false;
      state.panelOpen = false;
      positionWidgets();
    });
  }

  if (relaunchBtn) {
    relaunchBtn.addEventListener('click', () => {
      state.appRunning = true;
      state.panelOpen = true;
      render();
    });
  }

  // Panel event delegation
  panelBody.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'demo-task-input') {
      state.inputValue = e.target.value;
      if (!state.inputValue.trim()) state.dismissedDateSpan = null;
      renderTasksTab();
    }
  });

  panelBody.addEventListener('submit', (e) => {
    if (e.target && e.target.id === 'demo-task-form') {
      e.preventDefault();
      const parsed = parseNaturalInput(state.inputValue);
      if (!parsed.cleanTitle) return;
      state.tasks.unshift({
        id: 't_' + Date.now(),
        title: parsed.cleanTitle,
        completed: false,
        dueDate: parsed.dueDate,
        dueTime: parsed.dueTime,
        duration: 30,
        priority: parsed.priority,
      });
      state.inputValue = '';
      state.dismissedDateSpan = null;
      render();
    }
  });

  panelBody.addEventListener('click', (e) => {
    const target = e.target.closest('[data-action]');
    if (!target) return;
    const action = target.dataset.action;
    const id = target.dataset.id;

    if (action === 'dismiss-date') {
      const parsed = parseNaturalInput(state.inputValue);
      state.dismissedDateSpan = parsed.dateSpan;
      renderTasksTab();
    } else if (action === 'set-view') {
      state.taskView = target.dataset.view;
      renderTasksTab();
    } else if (action === 'toggle-task') {
      const t = state.tasks.find((item) => item.id === id);
      if (t) t.completed = !t.completed;
      render();
    } else if (action === 'delete-task') {
      const idx = state.tasks.findIndex((item) => item.id === id);
      if (idx !== -1) {
        const [removed] = state.tasks.splice(idx, 1);
        showUndo('Deleted "' + removed.title + '"', () => {
          state.tasks.splice(idx, 0, removed);
        });
        render();
      }
    } else if (action === 'toggle-completed') {
      state.completedOpen = !state.completedOpen;
      renderTasksTab();
    } else if (action === 'clear-completed') {
      const snapshot = state.tasks.slice();
      const count = snapshot.filter((t) => t.completed).length;
      state.tasks = state.tasks.filter((t) => !t.completed);
      showUndo('Cleared ' + count + ' completed', () => {
        state.tasks = snapshot;
      });
      render();
    } else if (action === 'toggle-habit') {
      const h = state.habits.find((item) => item.id === id);
      if (h) h.doneToday = !h.doneToday;
      renderHabitsTab();
    } else if (action === 'unschedule') {
      const t = state.tasks.find((item) => item.id === id);
      if (t) t.dueTime = null;
      renderPlanTab();
    } else if (action === 'quick-schedule') {
      const t = state.tasks.find((item) => item.id === id);
      if (t) {
        t.dueDate = TODAY_KEY;
        t.dueTime = '11:30';
        t.duration = 30;
      }
      renderPlanTab();
    }
  });

  // >5px Drag vs Click on Floating Icon inside stage
  let dragInfo = null;
  iconBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    iconBtn.classList.add('is-pressed');
    dragInfo = {
      startX: e.clientX,
      startY: e.clientY,
      origIconX: state.iconX,
      origIconY: state.iconY,
      dragging: false,
    };
    try {
      iconBtn.setPointerCapture(e.pointerId);
    } catch (_) {}
  });

  iconBtn.addEventListener('pointermove', (e) => {
    if (!dragInfo) return;
    const dx = e.clientX - dragInfo.startX;
    const dy = e.clientY - dragInfo.startY;
    if (!dragInfo.dragging && Math.hypot(dx, dy) > 5) {
      dragInfo.dragging = true;
      iconBtn.classList.remove('is-pressed');
    }
    if (dragInfo.dragging) {
      state.iconX = dragInfo.origIconX + dx;
      state.iconY = dragInfo.origIconY + dy;
      positionWidgets();
    }
  });

  iconBtn.addEventListener('pointerup', () => {
    iconBtn.classList.remove('is-pressed');
    if (dragInfo && !dragInfo.dragging) {
      state.panelOpen = !state.panelOpen;
      positionWidgets();
    }
    dragInfo = null;
  });

  iconBtn.addEventListener('pointercancel', () => {
    iconBtn.classList.remove('is-pressed');
    dragInfo = null;
  });

  // Ctrl+Alt+B / Esc in demo
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey && e.altKey && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      state.panelOpen = true;
      state.activeTab = 'tasks';
      render();
      const inputEl = document.getElementById('demo-task-input');
      if (inputEl) inputEl.focus();
    } else if (e.key === 'Escape' && state.panelOpen) {
      const active = document.activeElement;
      if (stage.contains(active) || active === document.body) {
        state.panelOpen = false;
        positionWidgets();
      }
    }
  });

  // Copy build commands button
  if (copyBuildBtn && buildCmd) {
    copyBuildBtn.addEventListener('click', () => {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(buildCmd.textContent.trim()).then(() => {
          copyBuildBtn.textContent = 'Copied!';
          setTimeout(() => {
            copyBuildBtn.textContent = 'Copy build commands';
          }, 1800);
        });
      }
    });
  }

  window.addEventListener('resize', positionWidgets);
  render();
})();
