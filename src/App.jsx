import React, { useCallback, useMemo, useState } from 'react';
import { AppCtx, Icon } from './components/ui.jsx';
import { useStore } from './lib/store.js';
import Today from './screens/Today.jsx';
import Plans from './screens/Plans.jsx';
import PlanBuilder from './screens/PlanBuilder.jsx';
import PlanDetail from './screens/PlanDetail.jsx';
import Library from './screens/Library.jsx';
import ExerciseDetail from './screens/ExerciseDetail.jsx';
import LogSession from './screens/LogSession.jsx';
import Progress from './screens/Progress.jsx';
import FormStudio from './screens/FormStudio.jsx';
import Profile from './screens/Profile.jsx';
import GoalGuide from './screens/GoalGuide.jsx';

const TABS = [
  { id: 'today', label: 'Today', icon: 'today' },
  { id: 'plans', label: 'Plans', icon: 'plans' },
  { id: 'library', label: 'Library', icon: 'library' },
  { id: 'progress', label: 'Progress', icon: 'progress' },
  { id: 'me', label: 'Me', icon: 'me' },
];

const OVERLAYS = { guide: GoalGuide, builder: PlanBuilder, plan: PlanDetail, exercise: ExerciseDetail, log: LogSession, form: FormStudio };

export default function App() {
  const store = useStore();
  const [tab, setTab] = useState(() => new URLSearchParams(location.search).get('tab') || 'today');
  const [stack, setStack] = useState([]);
  const push = useCallback((o) => setStack((s) => [...s, o]), []);
  const pop = useCallback(() => setStack((s) => s.slice(0, -1)), []);
  const replaceTop = useCallback((o) => setStack((s) => [...s.slice(0, -1), o]), []);
  const ctx = useMemo(() => ({ ...store, push, pop, replaceTop, setTab }), [store, push, pop, replaceTop]);

  const top = stack[stack.length - 1];
  const Overlay = top && OVERLAYS[top.type];
  const Screen = { today: Today, plans: Plans, library: Library, progress: Progress, me: Profile }[tab] || Today;

  return (
    <AppCtx.Provider value={ctx}>
      <div className="app">
        <main className="screen" aria-hidden={!!Overlay}>
          <Screen />
        </main>
        <nav className="tabbar">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => { setTab(t.id); setStack([]); }} data-tab={t.id}>
              <Icon name={t.icon} size={22} />
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
        {stack.map((o, i) => {
          const C = OVERLAYS[o.type];
          return (
            <div key={i} className="overlay" style={{ zIndex: 50 + i, display: i === stack.length - 1 ? 'block' : 'none' }}>
              <C {...o} />
            </div>
          );
        })}
      </div>
    </AppCtx.Provider>
  );
}
