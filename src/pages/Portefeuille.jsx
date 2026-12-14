import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { MotionConfig, motion } from 'motion/react';
import { Toaster, toast } from 'sonner';
import {
  AlertTriangle,
  FolderKanban,
  KanbanSquare,
  Layers,
  Plus,
  Search,
  X,
} from 'lucide-react';
import { axesApi, programsApi, teamApi, workflowTemplatesApi } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRefData } from '../context/RefContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { hasPerm } from '../permissions.js';
import HeroBanner from '../components/HeroBanner.jsx';
import { ErrorBanner, Input, Spinner } from '../components/UI.jsx';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { TooltipProvider } from '@/components/ui/tooltip';
import {
  buildProjectColumns,
  filterProgramsByAxis,
  filterProjects,
  isProjectLate,
  normalizeSteps,
  PROJECT_STATUS_FALLBACK,
  todayYmd,
} from '../features/portfolio/model.js';
import { PortfolioSelectors } from '../features/portfolio/PortfolioSelectors.jsx';
import { PortfolioBoard } from '../features/portfolio/PortfolioBoard.jsx';
import { PortfolioProgramsView } from '../features/portfolio/PortfolioProgramsView.jsx';
import { ProjectDialog } from '../features/portfolio/ProjectDialog.jsx';
import { TemplatesDialog } from '../features/portfolio/TemplatesDialog.jsx';
import { AxesDialog, ProgramDialog, ProjectMeetingsDialog } from '../features/portfolio/PortfolioMetaModals.jsx';

const VIEW_KEY = 'du_portefeuille_vue';
let dialogSeq = 0;

const readView = () => {
  try {
    return localStorage.getItem(VIEW_KEY) === 'programs' ? 'programs' : 'board';
  } catch {
    return 'board';
  }
};

export default function Portefeuille() {
  const { user } = useAuth();
  const ref = useRefData();
  const { isDark } = useTheme();

  const perms = useMemo(() => ({
    progCreate: hasPerm(user, 'programs.create'),
    progUpdate: hasPerm(user, 'programs.update'),
    progDelete: hasPerm(user, 'programs.delete'),
    axes:       hasPerm(user, 'axes.manage'),
    projCreate: hasPerm(user, 'projects.create'),
    projUpdate: hasPerm(user, 'projects.update'),
    projDelete: hasPerm(user, 'projects.delete'),
    tplCreate:  hasPerm(user, 'templates.manage'),
    tplUpdate:  hasPerm(user, 'templates.manage'),
    tplDelete:  hasPerm(user, 'templates.delete'),
    rdvEdit:    hasPerm(user, 'meetings.manage'),
    rdvDelete:  hasPerm(user, 'meetings.delete'),
  }), [user]);

  const planShort = ref.setting('plan_short') || 'NDT';
  const currency = ref.setting('currency_unit') || 'Mds FCFA';
  const progressMode = ref.setting('program_progress_mode') || 'manual';
  const progStatuses = useMemo(() => ref.list('program_status'), [ref]);
  const meetingTypes = useMemo(() => ref.list('meeting_type'), [ref]);

  const projectStatuses = useMemo(() => {
    const active = ref.list('project_status');
    return active.length > 0 ? active : PROJECT_STATUS_FALLBACK;
  }, [ref]);

  const closedCodes = useMemo(() => {
    const fromMeta = ref.codes('project_status', 'closed');
    const fromSetting = ref.json('project_closed_statuses', ['termine', 'abandonne']);
    const list = Array.isArray(fromSetting) ? fromSetting.map(String) : [];
    return [...new Set([...fromMeta, ...list, 'termine', 'abandonne', 'cloture'])];
  }, [ref]);

  const excludedProgs = useMemo(() => {
    const v = ref.json('stats_excluded_programs', []);
    return Array.isArray(v) ? v.map(String) : [];
  }, [ref]);

  const today = todayYmd();

  const [axes, setAxes] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [projects, setProjects] = useState([]);
  const [team, setTeam] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [trackingReady, setTrackingReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Vue Tableau (Trello) par défaut
  const [view, setView] = useState(readView);
  const [axisFilter, setAxisFilter] = useState('all');
  const [programFilter, setProgramFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [lateOnly, setLateOnly] = useState(false);

  // Modales
  const [projDialog, setProjDialog] = useState(null);
  const [showProjModal, setShowProjModal] = useState(false);
  const [tplModalOpen, setTplModalOpen] = useState(false);
  const [progModal, setProgModal] = useState({ open: false, program: null });
  const [axesModalOpen, setAxesModalOpen] = useState(false);
  const [meetingsModal, setMeetingsModal] = useState({ open: false, project: null });
  const [deleteTarget, setDeleteTarget] = useState({ kind: null, item: null, open: false });

  const loadAll = useCallback(() => {
    Promise.all([
      programsApi.list(),
      programsApi.allProjects(),
      axesApi.list(),
      teamApi.list(),
      workflowTemplatesApi.list(),
    ])
      .then(([progs, projs, axList, teamList, tpls]) => {
        setPrograms(Array.isArray(progs) ? progs : []);
        setProjects(Array.isArray(projs) ? projs : []);
        setAxes(Array.isArray(axList) ? axList : []);
        setTeam(Array.isArray(teamList) ? teamList : []);
        setTemplates(Array.isArray(tpls) ? tpls : []);
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));

    programsApi.trackingReady()
      .then(() => setTrackingReady(true))
      .catch(() => setTrackingReady(false));
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const refreshData = useCallback(async () => {
    try {
      const [progs, projs] = await Promise.all([programsApi.list(), programsApi.allProjects()]);
      setPrograms(Array.isArray(progs) ? progs : []);
      setProjects(Array.isArray(projs) ? projs : []);
    } catch {
      // silencieux : l'état local reste affiché
    }
  }, []);

  const chooseView = next => {
    if (!next) return;
    setView(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      // stockage indisponible
    }
  };

  const validAxisIds = useMemo(() => new Set(axes.map(a => String(a.id))), [axes]);
  const axisById = useMemo(() => new Map(axes.map(a => [String(a.id), a])), [axes]);
  const programById = useMemo(() => new Map(programs.map(p => [String(p.id), p])), [programs]);

  const filteredPrograms = useMemo(
    () => filterProgramsByAxis(programs, axisFilter, validAxisIds),
    [programs, axisFilter, validAxisIds],
  );

  /* Changement d'axe : réinitialise le programme sélectionné s'il n'appartient pas au nouvel axe */
  const handleSelectAxis = useCallback(nextAxis => {
    setAxisFilter(nextAxis);
    setProgramFilter(prev => {
      if (prev === 'all') return 'all';
      const allowed = filterProgramsByAxis(programs, nextAxis, validAxisIds);
      return allowed.some(p => String(p.id) === String(prev)) ? prev : 'all';
    });
  }, [programs, validAxisIds]);

  const visibleProjects = useMemo(
    () => filterProjects({
      projects,
      axisFilter,
      programFilter,
      search,
      lateOnly,
      programById,
      axisById,
      validAxisIds,
      today,
      closedCodes,
    }),
    [projects, axisFilter, programFilter, search, lateOnly, programById, axisById, validAxisIds, today, closedCodes],
  );

  const visibleProgramsForList = useMemo(() => {
    if (programFilter !== 'all') return filteredPrograms.filter(p => String(p.id) === String(programFilter));
    if (!search.trim() && !lateOnly) return filteredPrograms;
    const idsWithProjects = new Set(visibleProjects.map(pr => String(pr.program_id)));
    const q = search.trim().toLowerCase();
    return filteredPrograms.filter(
      p => idsWithProjects.has(String(p.id))
        || (!lateOnly && (p.code.toLowerCase().includes(q) || p.name.toLowerCase().includes(q))),
    );
  }, [filteredPrograms, programFilter, search, lateOnly, visibleProjects]);

  const columns = useMemo(
    () => buildProjectColumns({ projects: visibleProjects, statuses: projectStatuses, closedCodes }),
    [visibleProjects, projectStatuses, closedCodes],
  );

  const lateCount = useMemo(
    () => projects.filter(p => isProjectLate(p, normalizeSteps(p), today, closedCodes)).length,
    [projects, today, closedCodes],
  );

  /* ── Actions projet ── */
  const openCreateProject = useCallback((status = null, programOverrideId = null) => {
    if (!perms.projCreate) return;
    if (programs.length === 0) {
      toast.info('Créez d\'abord un programme pour y rattacher un projet.');
      return;
    }
    const targetProgId = programOverrideId != null
      ? String(programOverrideId)
      : programFilter !== 'all'
        ? String(programFilter)
        : null;
    setProjDialog({
      key: ++dialogSeq,
      project: null,
      initialStatus: status || projectStatuses[0]?.code || 'non_initie',
      initialAxisId: axisFilter,
      initialProgramId: targetProgId,
    });
    setShowProjModal(true);
  }, [perms.projCreate, programs.length, programFilter, axisFilter, projectStatuses]);

  const openEditProject = useCallback(project => {
    if (!perms.projUpdate) return;
    setProjDialog({
      key: ++dialogSeq,
      project,
      initialStatus: project.status,
      initialAxisId: null,
      initialProgramId: String(project.program_id),
    });
    setShowProjModal(true);
  }, [perms.projUpdate]);

  const saveProject = async values => {
    const editId = projDialog?.project?.id;
    const metaPayload = {
      name: values.name,
      description: values.description,
      budget: values.budget,
      start_date: values.start_date,
      end_date: values.end_date,
      responsible: values.responsible,
    };

    if (trackingReady) {
      if (editId) {
        // 1. Métadonnées seules (COALESCE préserve le suivi existant)
        await programsApi.updateProject(editId, metaPayload);
        // 2. Application éventuelle d'un modèle si encore déverrouillé
        if (values.templateChanged && values.appliedTemplateId) {
          await programsApi.applyTemplate(editId, values.appliedTemplateId);
        }
        // 3. Mise à jour atomique du suivi (programme, statut, avancement manuel, étapes)
        const trackingPayload = {
          program_id: values.programId,
          status: values.status,
          progress: values.progress,
          ...(values.templateChanged && !values.stepsDirty ? {} : { steps: values.steps }),
        };
        await programsApi.updateTracking(editId, trackingPayload);
      } else {
        const created = await programsApi.createProject(values.programId, {
          ...metaPayload,
          status: values.status,
          progress: values.progress,
          phases: [],
        });
        if (values.appliedTemplateId && !values.stepsDirty) {
          await programsApi.applyTemplate(created.id, values.appliedTemplateId);
          if (values.progress > 0 || values.status !== created.status) {
            await programsApi.updateTracking(created.id, { status: values.status, progress: values.progress });
          }
        } else if (values.steps.length > 0) {
          await programsApi.updateTracking(created.id, {
            status: values.status,
            progress: values.progress,
            steps: values.steps,
          });
        }
      }
    } else {
      // Mode de compatibilité si le module backend portfolio n'est pas activé
      if (editId) {
        await programsApi.updateProject(editId, { ...metaPayload, phases: values.steps });
        await programsApi.updateProject(editId, { progress: values.progress, status: values.status });
      } else {
        const created = await programsApi.createProject(values.programId, {
          ...metaPayload,
          status: values.status,
          progress: values.progress,
          phases: values.steps,
        });
        if (values.steps.length > 0) {
          await programsApi.updateProject(created.id, { progress: values.progress, status: values.status });
        }
      }
    }

    await refreshData();
    toast.success(editId ? 'Projet enregistré' : 'Projet créé', { description: values.name });
    setShowProjModal(false);
  };

  /* Changement rapide de statut (glisser-déposer Kanban ou menu) avec bouton Annuler */
  const moveProject = useCallback(async (project, nextStatus, { quiet = false } = {}) => {
    const previous = project.status;
    setProjects(prev => prev.map(p => (p.id === project.id ? { ...p, status: nextStatus } : p)));
    try {
      if (trackingReady) {
        await programsApi.updateProjectStatus(project.id, nextStatus);
      } else {
        await programsApi.updateProject(project.id, { status: nextStatus });
      }
      if (!quiet) {
        const label = projectStatuses.find(s => String(s.code) === String(nextStatus))?.label || nextStatus;
        toast.success(`${label} : ${project.name}`, {
          action: {
            label: 'Annuler',
            onClick: () => moveProject({ ...project, status: nextStatus }, previous, { quiet: true }),
          },
        });
      }
    } catch (e) {
      setProjects(prev => prev.map(p => (p.id === project.id ? { ...p, status: previous } : p)));
      toast.error('Statut non modifié', { description: e.message });
    }
  }, [trackingReady, projectStatuses]);

  const askDeleteProject = useCallback(project => {
    setDeleteTarget({ kind: 'project', item: project, open: true });
  }, []);

  const askDeleteProgram = useCallback(program => {
    setDeleteTarget({ kind: 'program', item: program, open: true });
  }, []);

  const confirmDelete = async () => {
    const { kind, item } = deleteTarget;
    if (!item) return;
    try {
      if (kind === 'project') {
        await programsApi.deleteProject(item.id);
        setProjects(prev => prev.filter(p => p.id !== item.id));
        refreshData();
        toast.success('Projet supprimé', { description: item.name });
      } else if (kind === 'program') {
        await programsApi.delete(item.id);
        setPrograms(prev => prev.filter(p => p.id !== item.id));
        setProjects(prev => prev.filter(p => String(p.program_id) !== String(item.id)));
        if (String(programFilter) === String(item.id)) setProgramFilter('all');
        toast.success('Programme supprimé', { description: `${item.code} - ${item.name}` });
      }
    } catch (e) {
      toast.error('Suppression impossible', { description: e.message });
    }
  };

  /* ── Actions Programmes, Axes et Modèles ── */
  const handleSaveProgram = async (payload, existing) => {
    if (existing) {
      const updated = await programsApi.update(existing.id, payload);
      setPrograms(ps => ps.map(p => (p.id === existing.id ? { ...p, ...updated } : p)));
      toast.success('Programme mis à jour', { description: `${updated.code} - ${updated.name}` });
    } else {
      const created = await programsApi.create(payload);
      setPrograms(ps => [...ps, created]);
      toast.success('Programme créé', { description: `${created.code} - ${created.name}` });
    }
  };

  const handleSaveAxe = async (payload, existing) => {
    if (existing) {
      const updated = await axesApi.update(existing.id, payload);
      setAxes(as => as.map(a => (a.id === existing.id ? updated : a)).sort((a, b) => a.position - b.position));
      toast.success('Axe mis à jour', { description: updated.label });
    } else {
      const created = await axesApi.create(payload);
      setAxes(as => [...as, created].sort((a, b) => a.position - b.position));
      toast.success('Axe créé', { description: created.label });
    }
  };

  const handleDeleteAxe = async axe => {
    await axesApi.delete(axe.id);
    setAxes(as => as.filter(a => a.id !== axe.id));
    if (String(axisFilter) === String(axe.id)) {
      setAxisFilter('all');
      setProgramFilter('all');
    }
    toast.success('Axe supprimé', { description: axe.label });
  };

  const handleCreateTemplate = async payload => {
    const created = await workflowTemplatesApi.create(payload);
    setTemplates(ts => [
      ...(payload.is_default ? ts.map(x => ((x.level || 'phase') === 'phase' ? { ...x, is_default: 0 } : x)) : ts),
      created,
    ]);
    toast.success('Modèle créé', { description: created.name });
    return created;
  };

  const handleUpdateTemplate = async (id, payload) => {
    const updated = await workflowTemplatesApi.update(id, payload);
    setTemplates(ts =>
      ts.map(x => (x.id === id ? updated : payload.is_default && (x.level || 'phase') === 'phase' ? { ...x, is_default: 0 } : x)),
    );
    toast.success('Modèle mis à jour', { description: updated.name });
    return updated;
  };

  const handleDeleteTemplate = async tpl => {
    await workflowTemplatesApi.delete(tpl.id);
    setTemplates(ts => ts.filter(x => x.id !== tpl.id));
    toast.success('Modèle supprimé', { description: tpl.name });
  };

  /* ── Statistiques bandeau haut ── */
  const totalBudget = programs.reduce((s, p) => s + (Number(p.budget) || 0), 0).toFixed(1);
  const statProgs = programs.filter(p => !excludedProgs.includes(String(p.code)));
  const avgProgress = statProgs.length
    ? Math.round(statProgs.reduce((s, p) => s + (Number(p.progress) || 0), 0) / statProgs.length)
    : 0;

  const boardCtx = useMemo(() => ({
    team,
    statuses: projectStatuses,
    closedCodes,
    today,
    currency,
    programById,
    axisById,
    canCreate: perms.projCreate,
    canEdit: perms.projUpdate,
    canDelete: perms.projDelete,
    onOpen: openEditProject,
    onMove: moveProject,
    onDelete: askDeleteProject,
    onOpenMeetings: proj => setMeetingsModal({ open: true, project: proj }),
  }), [
    team, projectStatuses, closedCodes, today, currency, programById, axisById,
    perms.projCreate, perms.projUpdate, perms.projDelete,
    openEditProject, moveProject, askDeleteProject,
  ]);

  const filtersOn = axisFilter !== 'all' || programFilter !== 'all' || search.trim() !== '' || lateOnly;

  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={250}>
        <div className="fade-in">
          <HeroBanner
            eyebrow={`Portefeuille ${planShort} ${ref.planPeriod}`}
            title={`${programs.length} programmes · ${projects.length} projets`}
            subtitle={`${ref.setting('plan_name')} · Suivi par étapes à cocher et avancement global`}
            stats={[
              { value: programs.length, label: 'Programmes' },
              { value: projects.length, label: 'Projets total' },
              { value: totalBudget, label: `${currency} total`, color: '#10b981' },
              { value: `${avgProgress}%`, label: 'Avancement moyen' },
              ...(lateCount > 0 ? [{ value: lateCount, label: 'En retard', color: '#ef4444' }] : []),
            ]}
          />

          <div className="tw px-4 pb-8 pt-5 sm:px-7">
            <ErrorBanner error={error} onDismiss={() => setError('')} />

            {/* ── Sélecteurs en cascade sous forme de cartes : 1. Axes NDT -> 2. Programmes ── */}
            {!loading && (
              <PortfolioSelectors
                planShort={planShort}
                currency={currency}
                axes={axes}
                allPrograms={programs}
                filteredPrograms={filteredPrograms}
                allProjects={projects}
                axisFilter={axisFilter}
                programFilter={programFilter}
                onSelectAxis={handleSelectAxis}
                onSelectProgram={setProgramFilter}
                perms={perms}
                onManageAxes={() => setAxesModalOpen(true)}
                onCreateProgram={() => setProgModal({ open: true, program: null })}
                onEditProgram={prog => setProgModal({ open: true, program: prog })}
                onDeleteProgram={askDeleteProgram}
              />
            )}

            {/* ── Barre d'outils principale ── */}
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-4 flex flex-wrap items-center gap-2.5"
            >
              <div className="min-w-56 flex-1">
                <Input
                  placeholder={`Rechercher un projet, une étape, un responsable ou un programme ${planShort}…`}
                  value={search}
                  onChange={setSearch}
                  icon={Search}
                />
              </div>

              <Button
                type="button"
                variant={lateOnly ? 'destructive' : 'outline'}
                className="h-10 gap-1.5"
                onClick={() => setLateOnly(v => !v)}
              >
                <AlertTriangle className="size-4" />
                En retard
                {lateCount > 0 && (
                  <span
                    className={
                      lateOnly
                        ? 'rounded-full bg-white/20 px-1.5 text-[11px] font-bold'
                        : 'rounded-full bg-du-danger/15 px-1.5 text-[11px] font-bold text-du-danger'
                    }
                  >
                    {lateCount}
                  </span>
                )}
              </Button>

              {filtersOn && (
                <Button
                  type="button"
                  variant="ghost"
                  className="h-10"
                  onClick={() => {
                    setAxisFilter('all');
                    setProgramFilter('all');
                    setSearch('');
                    setLateOnly(false);
                  }}
                >
                  <X /> Effacer
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                className="h-10 gap-1.5 bg-du-field"
                onClick={() => setTplModalOpen(true)}
              >
                <Layers className="size-4" /> Modèles
              </Button>

              <ToggleGroup type="single" value={view} onValueChange={chooseView} aria-label="Affichage du portefeuille">
                <ToggleGroupItem value="board" aria-label="Vue Tableau">
                  <KanbanSquare /> Tableau
                </ToggleGroupItem>
                <ToggleGroupItem value="programs" aria-label="Vue par programme">
                  <FolderKanban /> Programmes
                </ToggleGroupItem>
              </ToggleGroup>

              {perms.projCreate && (
                <Button
                  type="button"
                  className="h-10 px-4 shadow-md shadow-primary/25"
                  onClick={() => openCreateProject()}
                >
                  <Plus /> Nouveau projet
                </Button>
              )}
            </motion.div>

            {/* ── Contenu principal : Vue Tableau (par défaut) ou Vue par programme ── */}
            {loading ? (
              <div className="flex justify-center py-16">
                <Spinner size={36} />
              </div>
            ) : view === 'board' ? (
              <PortfolioBoard
                columns={columns}
                ctx={boardCtx}
                onAdd={statusCode => openCreateProject(statusCode)}
              />
            ) : (
              <PortfolioProgramsView
                axes={axes}
                programs={visibleProgramsForList}
                projects={visibleProjects}
                axisFilter={axisFilter}
                currency={currency}
                progressMode={progressMode}
                refData={ref}
                perms={perms}
                ctx={boardCtx}
                onEditProgram={prog => setProgModal({ open: true, program: prog })}
                onDeleteProgram={askDeleteProgram}
                onCreateProjectInProgram={prog => openCreateProject(null, prog.id)}
              />
            )}
          </div>

          {/* ── Fiche projet (création / modification) ── */}
          {projDialog && (
            <ProjectDialog
              key={projDialog.key}
              open={showProjModal}
              onClose={() => setShowProjModal(false)}
              onSubmit={saveProject}
              project={projDialog.project}
              initialStatus={projDialog.initialStatus}
              initialAxisId={projDialog.initialAxisId}
              initialProgramId={projDialog.initialProgramId}
              axes={axes}
              programs={programs}
              templates={templates}
              statuses={projectStatuses}
              closedCodes={closedCodes}
              team={team}
              currency={currency}
              planShort={planShort}
              today={today}
              trackingReady={trackingReady}
              onOpenTemplates={() => setTplModalOpen(true)}
            />
          )}

          {/* ── Fenêtre dédiée aux modèles d'étapes ── */}
          <TemplatesDialog
            open={tplModalOpen}
            onClose={() => setTplModalOpen(false)}
            templates={templates}
            perms={perms}
            onCreate={handleCreateTemplate}
            onUpdate={handleUpdateTemplate}
            onDelete={handleDeleteTemplate}
          />

          {/* ── Modales Programme, Axes et Rendez-vous ── */}
          <ProgramDialog
            open={progModal.open}
            onClose={() => setProgModal(m => ({ ...m, open: false }))}
            program={progModal.program}
            defaultAxisId={axisFilter}
            axes={axes}
            progStatuses={progStatuses}
            currency={currency}
            planShort={planShort}
            progressMode={progressMode}
            onSave={handleSaveProgram}
          />

          <AxesDialog
            open={axesModalOpen}
            onClose={() => setAxesModalOpen(false)}
            axes={axes}
            planShort={planShort}
            onSaveAxe={handleSaveAxe}
            onDeleteAxe={handleDeleteAxe}
          />

          <ProjectMeetingsDialog
            open={meetingsModal.open}
            onClose={() => setMeetingsModal(m => ({ ...m, open: false }))}
            project={meetingsModal.project}
            meetingTypes={meetingTypes}
            perms={perms}
          />

          {/* ── Confirmation de suppression (projet ou programme) ── */}
          <ConfirmDialog
            open={deleteTarget.open}
            onOpenChange={open => setDeleteTarget(t => ({ ...t, open }))}
            title={deleteTarget.kind === 'program' ? 'Supprimer le programme ?' : 'Supprimer le projet ?'}
            confirmLabel="Supprimer"
            onConfirm={confirmDelete}
            description={
              deleteTarget.kind === 'program' ? (
                <>
                  Le programme « <span className="font-semibold text-du-text">{deleteTarget.item?.code} - {deleteTarget.item?.name}</span> » et tous ses projets seront supprimés définitivement.
                </>
              ) : (
                <>
                  Le projet « <span className="font-semibold text-du-text">{deleteTarget.item?.name}</span> » sera supprimé définitivement avec ses étapes et ses rendez-vous.
                </>
              )
            }
          />

          {createPortal(
            <Toaster
              theme={isDark ? 'dark' : 'light'}
              position="bottom-right"
              richColors
              closeButton
              toastOptions={{ style: { fontFamily: 'DM Sans' } }}
            />,
            document.body,
          )}
        </div>
      </TooltipProvider>
    </MotionConfig>
  );
}
