/* Règles métier pures du Portefeuille NDT (sans dépendance React) :
 *   - étapes à cocher (checklist) avec dates début/fin, sans poids ni % par phase ;
 *   - compatibilité ascendante avec les anciennes étapes pondérées (progress >= 100 -> cochée) ;
 *   - verrouillage du modèle dès qu'une étape a évolué (cochée, datée ou modifiée) ;
 *   - filtrage en cascade Axe NDT -> Programme -> Projets et fil d'Ariane Axe / Programme ;
 *   - colonnes Kanban par statut simple + détection des retards projet / étapes. */

export const PROJECT_STATUS_FALLBACK = [
  { code: 'non_initie', label: 'Non initié', color: '#94a3b8' },
  { code: 'en_cours',   label: 'En cours',   color: '#06b6d4' },
  { code: 'a_valider',  label: 'À valider',  color: '#f59e0b' },
  { code: 'termine',    label: 'Terminé',    color: '#10b981', meta: { closed: true, done: true } },
  { code: 'abandonne',  label: 'Abandonné',  color: '#ef4444', meta: { closed: true } },
];

export const FALLBACK_STEPS = [
  { key: 'idee',       label: 'Idée',       color: '#94a3b8' },
  { key: 'cadrage',    label: 'Cadrage',    color: '#f59e0b' },
  { key: 'conception', label: 'Conception', color: '#8b5cf6' },
  { key: 'execution',  label: 'Exécution',  color: '#06b6d4' },
  { key: 'cloture',    label: 'Clôture',    color: '#10b981' },
];

export const PALETTE_COLORS = ['#3b82f6', '#14b8a6', '#f59e0b', '#a78bfa', '#10b981', '#ef4444', '#8b5cf6', '#06b6d4'];

let uidSeq = 0;
export const newStepUid = () => `st_${++uidSeq}_${Math.random().toString(36).slice(2, 7)}`;

export function parseJson(raw, fallback) {
  if (raw == null || raw === '') return fallback;
  if (typeof raw !== 'string') return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed == null ? fallback : parsed;
  } catch {
    return fallback;
  }
}

export function todayYmd(now = new Date()) {
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

export const ymd = value => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : '');

export function fmtDateShort(value, today = todayYmd()) {
  const d = ymd(value);
  if (!d) return '';
  const withYear = d.slice(0, 4) !== today.slice(0, 4);
  const parsed = new Date(`${d}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' } : {}),
  }).format(parsed);
}

export function fmtDateFull(value) {
  const d = ymd(value);
  if (!d) return '';
  const parsed = new Date(`${d}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(parsed);
}

export function slugKey(label, index = 0) {
  const base = String(label || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 48);
  return base || `etape_${index + 1}`;
}

export function clampProgress(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, n));
}

/* Normalise les étapes d'un projet (compatibilité avec les anciennes étapes pondérées) */
export function normalizeSteps(project) {
  const direct = parseJson(project?.phases, null);
  const wf = parseJson(project?.workflows, null);
  const source = Array.isArray(direct) && direct.length > 0
    ? direct
    : Array.isArray(wf?.phase?.steps)
      ? wf.phase.steps
      : [];

  return source
    .filter(item => item && typeof item === 'object')
    .map((s, i) => {
      const label = String(s.label || `Étape ${i + 1}`).trim();
      const key = typeof s.key === 'string' && s.key.trim() ? s.key.trim() : slugKey(label, i);
      const color = typeof s.color === 'string' && /^#[0-9a-f]{6}$/i.test(s.color.trim())
        ? s.color.trim().toLowerCase()
        : '#06b6d4';
      const done = typeof s.done === 'boolean' ? s.done : Number(s.progress) >= 100;
      return {
        _uid: s._uid || newStepUid(),
        key,
        label,
        color,
        start_date: ymd(s.start_date),
        end_date: ymd(s.end_date),
        done,
      };
    });
}

export function parseTrackingMeta(project) {
  const wf = parseJson(project?.workflows, {});
  const tracking = wf && typeof wf === 'object' ? wf.tracking : null;
  return {
    stepsLocked: tracking?.steps_locked === true || project?.template_locked === true,
    templateName: (typeof tracking?.template_name === 'string' && tracking.template_name) || project?.template_name || null,
  };
}

/* Indique si une étape porte déjà un état coché ou des dates */
export const stepHasActivity = step => Boolean(step?.done || ymd(step?.start_date) || ymd(step?.end_date));

/* Le modèle est verrouillé dès que les étapes ont été modifiées, cochées ou datées */
export function isTemplateLocked(project, steps = null) {
  if (parseTrackingMeta(project).stepsLocked) return true;
  const list = steps ?? normalizeSteps(project);
  return list.some(stepHasActivity);
}

/* Sérialisation compatible module portfolio ET code historique / tableau de bord */
export function serializeStepsForApi(steps) {
  const seen = new Set();
  return (steps || [])
    .filter(s => String(s?.label || '').trim().length > 0)
    .map((s, i) => {
      const label = String(s.label).trim();
      let key = typeof s.key === 'string' && /^[a-z0-9_-]{1,64}$/i.test(s.key.trim())
        ? s.key.trim()
        : slugKey(label, i);
      let suffix = 2;
      while (seen.has(key)) key = `${key.slice(0, 56)}_${suffix++}`;
      seen.add(key);
      const done = Boolean(s.done);
      return {
        key,
        label,
        color: /^#[0-9a-f]{6}$/i.test(String(s.color || '')) ? String(s.color).toLowerCase() : '#06b6d4',
        weight: 0,
        start_date: ymd(s.start_date),
        end_date: ymd(s.end_date),
        done,
        progress: done ? 100 : 0,
      };
    });
}

/* Seuls les modèles de phases (étapes) sont exposés dans la fenêtre dédiée */
export function phaseTemplatesOnly(templates) {
  return [...(templates || [])]
    .filter(t => (t.level || 'phase') === 'phase')
    .sort((a, b) => Number(b.is_default || 0) - Number(a.is_default || 0) || String(a.name || '').localeCompare(String(b.name || ''), 'fr'));
}

/* Étapes vierges extraites d'un modèle */
export function templateSteps(template) {
  const raw = parseJson(template?.phases, []);
  const list = Array.isArray(raw) && raw.length > 0 ? raw : FALLBACK_STEPS;
  return list.map((s, i) => ({
    _uid: newStepUid(),
    key: typeof s.key === 'string' && s.key.trim() ? s.key.trim() : slugKey(s.label || `etape_${i + 1}`, i),
    label: String(s.label || `Étape ${i + 1}`).trim(),
    color: /^#[0-9a-f]{6}$/i.test(String(s.color || '')) ? String(s.color).toLowerCase() : PALETTE_COLORS[i % PALETTE_COLORS.length],
    start_date: '',
    end_date: '',
    done: false,
  }));
}

export function defaultPhaseTemplate(templates) {
  const pool = phaseTemplatesOnly(templates);
  return pool.find(t => Number(t.is_default) === 1) || pool[0] || null;
}

export function isStepLate(step, today = todayYmd(), projectClosed = false) {
  if (projectClosed || step?.done) return false;
  const end = ymd(step?.end_date);
  return Boolean(end && end < today);
}

export function stepsStats(steps, today = todayYmd(), projectClosed = false) {
  const list = steps || [];
  const total = list.length;
  const done = list.filter(s => s.done).length;
  const lateCount = list.filter(s => isStepLate(s, today, projectClosed)).length;
  return { total, done, lateCount, allDone: total > 0 && done === total };
}

export function isProjectLate(project, steps = null, today = todayYmd(), closedCodes = ['termine', 'abandonne', 'cloture']) {
  const closed = closedCodes.includes(String(project?.status || ''));
  if (closed) return false;
  const end = ymd(project?.end_date);
  if (end && end < today && clampProgress(project?.progress) < 100) return true;
  const list = steps ?? normalizeSteps(project);
  return list.some(s => isStepLate(s, today, false));
}

/* Programmes filtrés par axe sélectionné (cascade Axe -> Programme) */
export function filterProgramsByAxis(programs, axisFilter, validAxisIds = null) {
  const list = programs || [];
  if (axisFilter === 'all' || axisFilter == null || axisFilter === '') return list;
  if (axisFilter === 'none') {
    return list.filter(p => !p.axis_id || (validAxisIds && !validAxisIds.has(String(p.axis_id))));
  }
  return list.filter(p => String(p.axis_id) === String(axisFilter));
}

/* Fil d'Ariane Axe / Programme d'un projet */
export function resolveProjectLineage(project, programById, axisById) {
  const program = programById.get(String(project?.program_id)) || null;
  const axis = program?.axis_id ? (axisById.get(String(program.axis_id)) || null) : null;
  return { program, axis };
}

/* Filtrage multi-critères des projets (axe, programme, recherche, retards) */
export function filterProjects({
  projects,
  axisFilter = 'all',
  programFilter = 'all',
  search = '',
  lateOnly = false,
  programById,
  axisById,
  validAxisIds = null,
  today = todayYmd(),
  closedCodes = ['termine', 'abandonne', 'cloture'],
}) {
  const q = search.trim().toLowerCase();
  return (projects || []).filter(proj => {
    const { program, axis } = resolveProjectLineage(proj, programById, axisById);

    if (axisFilter !== 'all') {
      if (axisFilter === 'none') {
        const hasValidAxis = program?.axis_id && (!validAxisIds || validAxisIds.has(String(program.axis_id)));
        if (hasValidAxis) return false;
      } else if (String(program?.axis_id || '') !== String(axisFilter)) {
        return false;
      }
    }

    if (programFilter !== 'all' && String(proj.program_id) !== String(programFilter)) {
      return false;
    }

    const steps = normalizeSteps(proj);
    if (lateOnly && !isProjectLate(proj, steps, today, closedCodes)) {
      return false;
    }

    if (q) {
      const hay = [
        proj.name,
        proj.description,
        proj.responsible,
        program?.code,
        program?.name,
        axis?.code,
        axis?.label,
        ...steps.map(s => s.label),
      ];
      if (!hay.some(v => String(v || '').toLowerCase().includes(q))) return false;
    }

    return true;
  });
}

/* Colonnes du tableau Trello groupées par statut simple */
export function buildProjectColumns({ projects, statuses, closedCodes = [] }) {
  const activeStatuses = Array.isArray(statuses) && statuses.length > 0 ? statuses : PROJECT_STATUS_FALLBACK;
  const known = new Set(activeStatuses.map(s => String(s.code)));

  const columns = activeStatuses.map(s => ({
    id: String(s.code),
    label: s.label,
    color: s.color || '#94a3b8',
    closed: closedCodes.includes(String(s.code)) || Boolean(s.meta?.closed),
    done: Boolean(s.meta?.done) || String(s.code) === 'termine',
    items: projects.filter(p => String(p.status || 'non_initie') === String(s.code)),
  }));

  // Statuts historiques encore présents sur certains projets (ex. cloture, exploitation)
  const orphans = [...new Set(
    projects
      .map(p => String(p.status || 'non_initie'))
      .filter(code => !known.has(code)),
  )];
  for (const code of orphans) {
    columns.push({
      id: code,
      label: code,
      color: '#6b7280',
      closed: closedCodes.includes(code),
      done: false,
      orphan: true,
      items: projects.filter(p => String(p.status || 'non_initie') === code),
    });
  }

  return columns;
}

/* Initiales et couleur d'avatar d'un chef de projet */
export function initials(name = '') {
  const parts = String(name).replace(/[^\p{L}\s-]/gu, ' ').split(/[\s-]+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : parts[0]?.[1] || '')).toUpperCase() || '?';
}

const AVATAR_COLORS = ['#0ea5e9', '#8b5cf6', '#f97316', '#10b981', '#ec4899', '#eab308', '#6366f1', '#14b8a6'];
export function avatarColor(name = '') {
  let h = 0;
  for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

export const memberFor = (team, responsible) => {
  const r = String(responsible || '').trim().toLowerCase();
  return r ? (team || []).find(m => String(m.name || '').trim().toLowerCase() === r) : undefined;
};
