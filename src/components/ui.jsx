import React, { createContext, useContext } from 'react';

export const AppCtx = createContext(null);
export const useApp = () => useContext(AppCtx);

const PATHS = {
  today: 'M7 3v3M17 3v3M4 9h16M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Zm4 7h2v2H9z',
  plans: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  library: 'M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11',
  progress: 'M4 19h16M6 16l4-5 3 3 5-7',
  me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 7 0 0 1 14 0',
  back: 'M15 18l-6-6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z',
  up: 'M6 15l6-6 6 6',
  down: 'M6 9l6 6 6-6',
  swap: 'M7 7h11l-3-3M17 17H6l3 3',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  video: 'M4 7h11v10H4zM15 10l5-3v10l-5-3',
  check: 'M5 12l5 5 9-10',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  camera: 'M4 8h3l2-3h6l2 3h3v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  photo: 'M4 5h16v14H4zM4 15l4-4 5 5 3-3 4 4M15 9h.01',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  play: 'M8 5l11 7-11 7z',
  filter: 'M4 5h16l-6 8v6l-4-2v-4z',
  info: 'M12 8h.01M11 12h1v5h1M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
  ban: 'M5.6 5.6l12.8 12.8M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
};

export function Icon({ name, size = 20, fill = 'none', ...rest }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <path d={PATHS[name]} />
    </svg>
  );
}

export function Sheet({ title, subtitle, onClose, children, actions, accent }) {
  return (
    <div className="sheet" role="dialog" aria-label={title}>
      <header className="sheet-head" style={accent ? { '--accent': accent } : undefined}>
        <button className="icon-btn" onClick={onClose} aria-label="Back">
          <Icon name="back" />
        </button>
        <div className="sheet-title">
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        <div className="sheet-actions">{actions}</div>
      </header>
      <div className="sheet-body">{children}</div>
    </div>
  );
}

export function Chip({ active, onClick, children, color, small, title }) {
  return (
    <button type="button" title={title} className={`chip${active ? ' active' : ''}${small ? ' small' : ''}`} onClick={onClick} style={color && active ? { background: color, borderColor: color } : undefined}>
      {children}
    </button>
  );
}

export function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="toggle">
      <span>
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
      <input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} />
      <i />
    </label>
  );
}

export function Stepper({ value, onChange, min = 0, max = 999, step = 1, suffix, label }) {
  const v = Number(value) || 0;
  const set = (n) => onChange(Math.min(max, Math.max(min, Math.round(n * 100) / 100)));
  return (
    <div className="stepper" aria-label={label}>
      <button type="button" onClick={() => set(v - step)} aria-label={`decrease ${label || ''}`}>−</button>
      <input inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value === '' ? '' : Number(e.target.value))} />
      {suffix && <span className="suffix">{suffix}</span>}
      <button type="button" onClick={() => set(v + step)} aria-label={`increase ${label || ''}`}>+</button>
    </div>
  );
}

export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <small className="hint">{hint}</small>}
    </label>
  );
}

export function Empty({ title, children, action }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Section({ title, right, children }) {
  return (
    <section className="section">
      {(title || right) && (
        <div className="section-head">
          <h3>{title}</h3>
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

const JOINT_LABELS = { knee: 'Knee', lowerBack: 'Low back', shoulder: 'Shoulder', wrist: 'Wrist', hip: 'Hip', impact: 'Impact' };
export function StressBadges({ ex, compact }) {
  const items = Object.entries(ex.stress || {}).filter(([, v]) => v > 0);
  if (!items.length) return compact ? null : <span className="badge ok">Joint-friendly</span>;
  return items.map(([k, v]) => (
    <span key={k} className={`badge stress-${v}`} title={`${JOINT_LABELS[k]} stress: ${v === 2 ? 'high' : 'moderate'}`}>
      {JOINT_LABELS[k]}{v === 2 ? ' ●●' : ' ●'}
    </span>
  ));
}

export const DIFF_LABEL = ['', 'Beginner', 'Intermediate', 'Advanced'];
