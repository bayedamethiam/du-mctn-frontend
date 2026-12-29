import { useState, useEffect, useCallback, useMemo } from 'react';
import { Users, ListChecks, Settings, Plus, Pencil, Trash2, KeyRound, Eye, EyeOff, Save, Mail, ShieldOff, LogOut, History, RefreshCw, ShieldCheck, UserPlus, Upload } from 'lucide-react';
import { usersApi, refApi, settingsApi, rolesApi } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useRefData } from '../context/RefContext.jsx';
import { hasPerm } from '../permissions.js';
import HeroBanner from '../components/HeroBanner.jsx';
import PasswordChecklist, { usePasswordPolicy } from '../components/PasswordChecklist.jsx';
import { Card, RoleChip, Btn, Input, Select, Textarea, Modal, ModalFooter, Spinner, ErrorBanner, EmptyState } from '../components/UI.jsx';
import { checkPassword } from '../utils/passwordPolicy.js';
import { fmtDateTime, isFuture, shortUserAgent } from '../utils/authFormat.js';
import { T, alpha } from '../theme.js';

/* Libellés et regroupement des référentiels */
const DOMAINS = [
  { group: 'Général',            items: [['priority','Priorités'], ['user_role','Rôles utilisateurs (couleurs d\'affichage)']] },
  { group: 'Portefeuille',       items: [['program_status','Statuts des programmes'], ['project_status','Statuts de projet (hors phases)'], ['meeting_type','Types de rendez-vous projet']] },
  { group: 'Suivi-Évaluation',   items: [['indicator_category','Catégories d\'indicateurs'], ['indicator_status','Statuts d\'indicateurs'], ['revue_type','Types de revue'], ['revue_status','Statuts de revue'], ['evaluation_status','Statuts d\'évaluation'], ['eval_criteria','Critères d\'évaluation'], ['doc_tag','Catégories de documents']] },
  { group: 'Diligences',         items: [['diligence_type','Types de diligence'], ['diligence_status','Statuts de diligence']] },
  { group: 'Audiences',          items: [['audience_status','Statuts d\'audience'], ['action_status','Statuts des actions de suivi']] },
  { group: 'Partenariats',       items: [['partnership_type','Types de partenaires'], ['partnership_status','Statuts de partenariat']] },
  { group: 'Instances',          items: [['instance_category','Catégories d\'instances'], ['instance_level','Niveaux de représentation'], ['contribution_status','Statuts des contributions'], ['contribution_impact','Impact des contributions']] },
  { group: 'Calendrier',         items: [['event_type','Types d\'événements'], ['event_level','Niveaux d\'événements']] },
  { group: 'Équipe',             items: [['team_level','Niveaux hiérarchiques'], ['team_pole','Pôles']] },
];

const KNOWN_DOMAINS = DOMAINS.flatMap(g => g.items.map(([d]) => d));
// Référentiels fixes : valeurs liées aux droits d'accès (libellés et couleurs modifiables uniquement)
const FIXED_DOMAINS = ['user_role'];

const SETTINGS_FORM = [
  { group: 'Organisation', fields: [
    ['org_short_name','Sigle affiché (logo)'], ['org_subtitle','Sous-titre du logo'], ['org_name','Nom de l\'unité'],
    ['ministry_short','Sigle du ministère'], ['ministry_name','Nom complet du ministère'], ['country','Pays'],
    ['email_domain','Domaine email'], ['phone_prefix','Indicatif téléphonique'],
    ['app_url','Adresse publique de l\'application (liens envoyés par email)'],
    ['default_theme','Apparence proposée par défaut', 'select', [['dark','Mode nuit'], ['light','Mode jour']]],
  ]},
  { group: 'Logo', fields: [
    ['logo_file','Fichier logo', 'logo'],
    ['logo_flag_colors','Couleurs du bandeau', 'colors'],
    ['logo_star_color','Couleur de l\'étoile', 'color'],
    ['logo_line_color','Couleur du trait', 'color'],
  ]},
  { group: 'Plan stratégique', fields: [
    ['plan_name','Nom du plan'], ['plan_short','Sigle du plan'], ['plan_start','Année de début'], ['plan_end','Année de fin'],
    ['plan_ambition','Ambition stratégique', 'textarea'], ['currency_unit','Unité budgétaire'],
  ]},
  { group: 'Calculs & seuils', fields: [
    ['program_progress_mode','Avancement des programmes', 'select', [['manual','Saisi manuellement'], ['projects','Calculé depuis les projets']]],
    ['stats_excluded_programs','Programmes exclus des statistiques (codes, JSON)', 'json'],
    ['project_closed_statuses','Statuts de projet considérés comme clôturés (codes, JSON)', 'json'],
    ['project_workflow_levels','Niveaux de workflow des projets (JSON)', 'json'],
    ['currencies','Devises proposées (JSON)', 'json'],
    ['score_thresholds','Seuils de score vert / bleu / orange (JSON)', 'json'],
    ['alert_days','Seuil d\'alerte échéance (jours)'],
    ['instance_urgency_days','Seuils d\'urgence réunions internationales (jours, JSON)', 'json'],
    ['instance_pillars','Piliers du score de représentation (JSON)', 'json'],
    ['se_cycle','Cycle de pilotage S&E (JSON)', 'json'],
  ]},
  { group: 'Sécurité', fields: [
    ['password_min_length','Longueur minimale des mots de passe'],
    ['login_max_attempts','Tentatives de connexion avant verrouillage'],
    ['login_lock_minutes','Durée du verrouillage (minutes)'],
    ['invite_expiry_days','Validité du lien d\'invitation (jours)'],
    ['mfa_required_roles','Rôles soumis à la double authentification obligatoire (codes, JSON)', 'json'],
  ]},
];

/* Chaque onglet s'affiche si l'utilisateur possède au moins un des droits listés */
const TABS = [
  { id: 'users',    label: 'Utilisateurs',        icon: Users,       perms: ['users.read', 'users.manage'] },
  { id: 'roles',    label: 'Rôles & droits',      icon: ShieldCheck, perms: ['roles.manage'] },
  { id: 'ref',      label: 'Référentiels',        icon: ListChecks,  perms: ['ref.manage'] },
  { id: 'settings', label: 'Paramètres',          icon: Settings,    perms: ['settings.manage'] },
  { id: 'logins',   label: 'Journal de connexion', icon: History,    perms: ['audit.read'] },
];

const METHOD_LABELS = { password: 'Mot de passe', mfa: '2FA (code OTP)', 'mfa:recovery': '2FA (code de secours)', reset: 'Réinitialisation' };
const methodLabel = m => METHOD_LABELS[m] || m || '-';

const lbl = { fontFamily: 'DM Sans', fontSize: 11, color: T.textDim, display: 'block', marginBottom: 5 };
const Field = ({ label, children }) => <div><label style={lbl}>{label}</label>{children}</div>;

/* ── Utilisateurs ─────────────────────────────────────────────── */
function UsersTab() {
  const ref = useRefData();
  const { user: me } = useAuth();
  const [users, setUsers]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError]   = useState('');
  const [modal, setModal]   = useState(null);   // null | 'create' | user
  const [pwdFor, setPwdFor] = useState(null);
  const [form, setForm]     = useState({});
  const [saving, setSaving] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [info, setInfo]     = useState('');
  const policy = usePasswordPolicy();
  const canTeam = hasPerm(me, 'team.manage');
  /* Fiche équipe : création depuis un compte, et désactivation conjointe */
  const [memberFor, setMemberFor]   = useState(null);
  const [memberForm, setMemberForm] = useState({ role: '', level: '' });
  const [deactFor, setDeactFor]     = useState(null);
  const [deactMember, setDeactMember] = useState(true);

  const load = useCallback(() => {
    usersApi.list().then(setUsers).catch(e => setError(e.message)).finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  const f = k => v => setForm(p => ({ ...p, [k]: v }));
  // Les rôles attribuables viennent de la table roles (chargée par RefContext via rolesApi.list())
  const roles = ref.roles || [];

  const mailEnabled = !!policy?.email_enabled;
  // users.read donne la consultation ; toutes les actions exigent users.manage
  const canManageUsers = hasPerm(me, 'users.manage');
  // Rôle proposé par défaut : le dernier de la liste (les rôles sont ordonnés du plus large au plus restreint)
  const defaultRole = roles[roles.length - 1]?.code || 'analyst';
  const openCreate = () => { setError(''); setForm({ name: '', email: '', role: defaultRole, department: '', phone: '', password: '', invite: mailEnabled }); setModal('create'); };
  const openEdit   = u => { setError(''); setForm({ name: u.name, email: u.email, role: u.role, department: u.department || '', phone: u.phone || '' }); setModal(u); };

  const policyError = (pwd, u) => {
    const unmet = checkPassword(pwd || '', policy, { email: u?.email, name: u?.name });
    return unmet.length ? `Mot de passe non conforme : ${unmet.join(' · ')}` : '';
  };

  const save = async () => {
    setError(''); setInfo('');
    const invite = modal === 'create' && form.invite && mailEnabled;
    if (modal === 'create' && !invite) { const pe = policyError(form.password, form); if (pe) return setError(pe); }
    setSaving(true);
    try {
      if (modal === 'create') {
        const { invite: _i, password, ...rest } = form;
        const created = await usersApi.create(invite ? { ...rest, send_invite: true } : { ...rest, password, send_invite: false });
        setInfo(created.invite_error || (created.invited ? `Invitation envoyée à ${created.email}` : `Compte ${created.email} créé`));
        if (created.invite_error) setError(created.invite_error);
      } else await usersApi.update(modal.id, form);
      setModal(null); load();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  const resendInvite = u => secAction(
    `Renvoyer une invitation à ${u.email} ? Le lien précédent sera annulé.`,
    () => usersApi.invite(u.id), `Invitation envoyée à ${u.email}`);

  /* Désactivation : si une fiche équipe active est liée, on propose de la retirer aussi de l'organigramme */
  const toggleActive = async u => {
    setError(''); setInfo('');
    if (u.is_active && u.team_member?.is_active) { setDeactMember(true); setDeactFor(u); return; }
    try { await usersApi.update(u.id, { is_active: u.is_active ? 0 : 1 }); load(); }
    catch (e) { setError(e.message); }
  };

  const confirmDeactivate = async () => {
    setSaving(true);
    try {
      const r = await usersApi.update(deactFor.id, { is_active: 0, deactivate_member: deactMember });
      setInfo(r?.member_deactivated ? `Compte et fiche équipe de ${deactFor.name} désactivés` : `Compte de ${deactFor.name} désactivé`);
      setDeactFor(null); load();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  /* Création de la fiche équipe (organigramme) à partir du compte */
  const levels = ref.list('team_level');
  // Niveau proposé par défaut : avant-dernier du référentiel (ex. « Chargé de mission »)
  const defaultLevel = String((levels.length >= 2 ? levels[levels.length - 2] : levels[0])?.code ?? '');
  const openMember = u => { setError(''); setInfo(''); setMemberForm({ role: '', level: defaultLevel }); setMemberFor(u); };

  const saveMember = async () => {
    setError('');
    if (!memberForm.role.trim()) return setError('Fonction requise');
    if (!/^\d+$/.test(String(memberForm.level))) return setError(levels.length ? 'Niveau hiérarchique requis' : 'Niveau hiérarchique requis - référentiel des niveaux vide (onglet Référentiels)');
    setSaving(true);
    try {
      await usersApi.createTeamMember(memberFor.id, { role: memberForm.role.trim(), level: parseInt(memberForm.level, 10) });
      setInfo(`Fiche équipe créée pour ${memberFor.name}`);
      setMemberFor(null); load();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  const resetPwd = async () => {
    setError(''); setInfo('');
    const pe = policyError(form.password, pwdFor); if (pe) return setError(pe);
    setSaving(true);
    try { await usersApi.resetPassword(pwdFor.id, form.password); setPwdFor(null); load(); }
    catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  /* Actions de sécurité avec confirmation (déverrouillage, reset 2FA, révocation des sessions) */
  const secAction = async (question, fn, success) => {
    if (question && !window.confirm(question)) return;
    setError(''); setInfo('');
    try { const r = await fn(); setInfo(r?.message || success); load(); }
    catch (e) { setError(e.message); }
  };

  if (loading) return <div style={{ padding: 40, display: 'flex', justifyContent: 'center' }}><Spinner /></div>;

  return (
    <div>
      <ErrorBanner error={!modal && !pwdFor && !memberFor && !deactFor ? error : ''} onDismiss={() => setError('')} />
      {info && <div style={{ fontFamily: 'DM Sans', fontSize: 12, color: T.success, marginBottom: 12 }}>✓ {info}</div>}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ fontFamily: 'DM Sans', fontSize: 13, color: T.textMuted }}>{users.filter(u => u.is_active).length} comptes actifs · {users.length} au total</div>
        {canManageUsers && <Btn onClick={openCreate}><Plus size={14} /> Nouveau compte</Btn>}
      </div>
      <Card>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'DM Sans', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: T.textDim, fontSize: 11, textTransform: 'uppercase', letterSpacing: 1 }}>
                {['Nom', 'Email', 'Rôle', 'Pôle', 'Fiche équipe', '2FA', 'Dernière connexion', 'Statut', ''].map(h => <th key={h} style={{ padding: '12px 16px', borderBottom: `1px solid ${T.border}`, whiteSpace: 'nowrap' }}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {users.map(u => {
                const locked = isFuture(u.locked_until);
                const mfaOn  = !!Number(u.mfa_enabled);
                return (
                <tr key={u.id} style={{ borderBottom: `1px solid ${T.border}`, opacity: u.is_active ? 1 : 0.5 }}>
                  <td style={{ padding: '12px 16px', color: T.text, fontWeight: 600 }}>
                    {u.name}
                    {u.must_change_password ? <span style={{ marginLeft: 8, fontSize: 10, color: T.warning }}>mot de passe provisoire</span> : null}

                  </td>
                  <td style={{ padding: '12px 16px', color: T.textMuted }}>{u.email}</td>
                  <td style={{ padding: '12px 16px' }}><RoleChip code={u.role} title={ref.role(u.role)?.description || undefined} /></td>
                  <td style={{ padding: '12px 16px', color: T.textMuted }}>{u.department || '-'}</td>
                  <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                    {u.team_member
                      ? <span style={{ color: T.textMuted }}>{u.team_member.name}{u.team_member.is_active ? '' : <span style={{ color: T.textDim, fontSize: 11 }}> · fiche désactivée</span>}</span>
                      : canTeam
                        ? <Btn size="sm" variant="ghost" color={T.teal} onClick={() => openMember(u)}><UserPlus size={12} /> Créer la fiche</Btn>
                        : <span style={{ color: T.textDim }}>-</span>}
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    {mfaOn
                      ? <span style={{ background: 'rgba(16,185,129,0.15)', color: T.success, padding: '2px 8px', borderRadius: 20, fontSize: 11, fontWeight: 600, whiteSpace: 'nowrap' }}>Activée</span>
                      : <span style={{ color: T.textDim }}>-</span>}
                  </td>
                  <td style={{ padding: '12px 16px', color: T.textMuted, whiteSpace: 'nowrap', fontSize: 12 }}>{fmtDateTime(u.last_login_at, 'Jamais')}</td>
                  <td style={{ padding: '12px 16px', whiteSpace: 'nowrap' }}>
                    <button onClick={() => canManageUsers && toggleActive(u)} disabled={u.id === me?.id || !canManageUsers}
                      style={{ background: 'none', border: 'none', cursor: u.id === me?.id ? 'default' : 'pointer', fontFamily: 'DM Sans', fontSize: 12, fontWeight: 600, color: u.is_active ? T.success : T.textDim }}>
                      {u.is_active ? '● Actif' : '○ Désactivé'}
                    </button>
                    {locked && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                        <span title={`Verrouillé jusqu'au ${fmtDateTime(u.locked_until)}${u.failed_logins ? ` · ${u.failed_logins} échec(s)` : ''}`} style={{ fontSize: 11, color: T.danger, fontWeight: 600 }}>🔒 Verrouillé</span>
                        <Btn size="sm" variant="ghost" color={T.danger} style={{ padding: '2px 8px', fontSize: 11 }}
                          onClick={() => secAction(null, () => usersApi.unlock(u.id), `Compte de ${u.name} déverrouillé`)}>Déverrouiller</Btn>
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '12px 16px', whiteSpace: 'nowrap', textAlign: 'right' }}>
                    {canManageUsers && <><span title="Modifier"><Btn size="sm" variant="ghost" onClick={() => openEdit(u)}><Pencil size={12} /></Btn></span>{' '}
                    {mailEnabled && !!u.is_active && <><span title="Renvoyer l'invitation par email"><Btn size="sm" variant="ghost" color={T.teal}
                      onClick={() => resendInvite(u)}><Mail size={12} /></Btn></span>{' '}</>}
                    <span title="Réinitialiser le mot de passe"><Btn size="sm" variant="ghost" color={T.warning} onClick={() => { setError(''); setShowPwd(false); setForm({ password: '' }); setPwdFor(u); }}><KeyRound size={12} /></Btn></span>{' '}
                    {mfaOn && <><span title="Réinitialiser la 2FA"><Btn size="sm" variant="ghost" color={T.purple}
                      onClick={() => secAction(`Réinitialiser la double authentification de ${u.name} ? Il devra la reconfigurer à sa prochaine connexion si elle est obligatoire pour son rôle.`, () => usersApi.resetMfa(u.id), `2FA de ${u.name} réinitialisée`)}><ShieldOff size={12} /></Btn></span>{' '}</>}
                    <span title="Déconnecter toutes ses sessions"><Btn size="sm" variant="ghost" color={T.danger}
                      onClick={() => secAction(`Déconnecter toutes les sessions de ${u.name} ?`, () => usersApi.revokeSessions(u.id), `Sessions de ${u.name} déconnectées`)}><LogOut size={12} /></Btn></span>{' '}
                    {u.id !== me?.id && <span title="Supprimer définitivement le compte"><Btn size="sm" variant="ghost" color={T.danger}
                      onClick={() => secAction(
                        `Supprimer définitivement le compte de ${u.name} (${u.email}) ?\n\nCette action est irréversible. Pour retirer l'accès en gardant la trace du compte, préférez « Désactivé ».`,
                        () => usersApi.delete(u.id), `Compte de ${u.name} supprimé`)}><Trash2 size={12} /></Btn></span>}</>}
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal === 'create' ? 'Nouveau compte' : 'Modifier le compte'}>
        <ErrorBanner error={error} onDismiss={() => setError('')} />
        <div style={{ display: 'grid', gap: 12 }}>
          <Field label="Nom complet"><Input value={form.name || ''} onChange={f('name')} /></Field>
          <Field label="Email"><Input value={form.email || ''} onChange={f('email')} placeholder={`prenom.nom@${ref.setting('email_domain')}`} /></Field>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="Rôle">
              <Select value={form.role || ''} onChange={f('role')}>
                {roles.map(r => <option key={r.code} value={r.code} title={r.description || ''}>{r.label}</option>)}
              </Select>
              {ref.role(form.role)?.description
                && <div style={{ fontFamily: 'DM Sans', fontSize: 11, color: T.textDim, marginTop: 5 }}>{ref.role(form.role).description}</div>}
            </Field>
            <Field label="Pôle / département">
              <Select value={form.department || ''} onChange={f('department')}>
                <option value="">-</option>
                {ref.list('team_pole').map(p => <option key={p.code} value={p.code}>{p.label}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Téléphone"><Input value={form.phone || ''} onChange={f('phone')} placeholder={ref.setting('phone_prefix')} /></Field>
          {modal === 'create' && (
            mailEnabled ? (
              <>
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, cursor: 'pointer' }}>
                  <input type="checkbox" checked={!!form.invite} onChange={e => f('invite')(e.target.checked)} style={{ marginTop: 3, accentColor: T.teal }} />
                  <span>
                    <span style={{ fontFamily: 'DM Sans', fontSize: 13, color: T.text }}>Envoyer une invitation par email</span>
                    <span style={{ display: 'block', fontFamily: 'DM Sans', fontSize: 11, color: T.textDim, marginTop: 2 }}>
                      La personne reçoit un lien pour choisir elle-même son mot de passe. Aucun mot de passe n'est transmis par email.
                    </span>
                  </span>
                </label>
                {!form.invite && (
                  <Field label="Mot de passe provisoire (à changer à la 1re connexion)">
                    <Input type="password" value={form.password || ''} onChange={f('password')} />
                    <PasswordChecklist password={form.password} policy={policy} email={form.email} name={form.name} />
                  </Field>
                )}
              </>
            ) : (
              <Field label="Mot de passe provisoire (à changer à la 1re connexion)">
                <Input type="password" value={form.password || ''} onChange={f('password')} />
                <PasswordChecklist password={form.password} policy={policy} email={form.email} name={form.name} />
                <div style={{ fontFamily: 'DM Sans', fontSize: 11, color: T.textDim, marginTop: 6 }}>
                  L'envoi d'emails n'est pas configuré : l'invitation automatique est indisponible.
                </div>
              </Field>
            )
          )}
        </div>
        <ModalFooter onCancel={() => setModal(null)} onConfirm={save} loading={saving} />
      </Modal>

      <Modal open={!!pwdFor} onClose={() => setPwdFor(null)} title={`Réinitialiser le mot de passe - ${pwdFor?.name || ''}`}>
        <ErrorBanner error={error} onDismiss={() => setError('')} />
        <Field label="Nouveau mot de passe provisoire">
          <div style={{ position: 'relative' }}>
            <Input type={showPwd ? 'text' : 'password'} value={form.password || ''} onChange={f('password')} />
            <button onClick={() => setShowPwd(v => !v)} style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: T.textDim, cursor: 'pointer' }}>
              {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
          <PasswordChecklist password={form.password} policy={policy} email={pwdFor?.email} name={pwdFor?.name} />
        </Field>
        <p style={{ fontFamily: 'DM Sans', fontSize: 12, color: T.textDim, marginTop: 10 }}>L'utilisateur sera déconnecté et devra choisir un nouveau mot de passe à sa prochaine connexion.</p>
        <ModalFooter onCancel={() => setPwdFor(null)} onConfirm={resetPwd} loading={saving} confirmLabel="Réinitialiser" color={T.warning} />
      </Modal>

      {/* Création de la fiche équipe depuis un compte */}
      <Modal open={!!memberFor} onClose={() => setMemberFor(null)} title={`Créer la fiche équipe - ${memberFor?.name || ''}`} width={460}>
        <ErrorBanner error={error} onDismiss={() => setError('')} />
        <div style={{ display: 'grid', gap: 12 }}>
          <Field label="Fonction / rôle dans l'organigramme">
            <Input value={memberForm.role} onChange={v => { setError(''); setMemberForm(p => ({ ...p, role: v })); }} placeholder="Ex: Coordonnateur S&E" />
          </Field>
          <Field label="Niveau hiérarchique">
            <Select value={memberForm.level} onChange={v => setMemberForm(p => ({ ...p, level: v }))}>
              {!memberForm.level && <option value="">-</option>}
              {levels.map(l => <option key={l.code} value={String(l.code)}>Niveau {l.code} - {l.label}</option>)}
            </Select>
          </Field>
          <div style={{ fontFamily: 'DM Sans', fontSize: 11, color: T.textDim, lineHeight: 1.6 }}>
            Le nom, l'email, le téléphone et le pôle sont repris du compte ; les initiales sont calculées automatiquement.
            La fiche apparaîtra ensuite dans l'organigramme (page Équipe).
          </div>
        </div>
        <ModalFooter onCancel={() => setMemberFor(null)} onConfirm={saveMember} loading={saving} confirmLabel="Créer la fiche" />
      </Modal>

      {/* Désactivation d'un compte lié à une fiche équipe active */}
      <Modal open={!!deactFor} onClose={() => setDeactFor(null)} title="Désactiver le compte" width={460}>
        <ErrorBanner error={error} onDismiss={() => setError('')} />
        <p style={{ fontFamily: 'DM Sans', fontSize: 13, color: T.textMuted, lineHeight: 1.6 }}>
          <strong style={{ color: T.text }}>{deactFor?.name}</strong> ne pourra plus se connecter et ses sessions seront fermées.
        </p>
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, cursor: 'pointer', marginTop: 14 }}>
          <input type="checkbox" checked={deactMember} onChange={e => setDeactMember(e.target.checked)} style={{ marginTop: 3, accentColor: T.teal }} />
          <span>
            <span style={{ fontFamily: 'DM Sans', fontSize: 13, color: T.text }}>Désactiver aussi sa fiche équipe</span>
            <span style={{ display: 'block', fontFamily: 'DM Sans', fontSize: 11, color: T.textDim, marginTop: 2 }}>
              La fiche « {deactFor?.team_member?.name} » sera retirée de l'organigramme.
            </span>
          </span>
        </label>
        <ModalFooter onCancel={() => setDeactFor(null)} onConfirm={confirmDeactivate} loading={saving} confirmLabel="Désactiver" color={T.danger} />
      </Modal>
    </div>
  );
}

/* ── Journal de connexion ─────────────────────────────────────── */
function LoginEventsTab() {
  const { user } = useAuth();
  const canListUsers = hasPerm(user, 'users.read', 'users.manage');
  const [events, setEvents]   = useState([]);
  const [people, setPeople]   = useState([]);   // options du filtre utilisateur
  const [userId, setUserId]   = useState('');
  const [result, setResult]   = useState('');   // '' | 'success' | 'failure'
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');

  const load = useCallback(() => {
    setLoading(true); setError('');
    usersApi.loginEvents({ user_id: userId, limit: 200 })
      .then(list => {
        setEvents(list);
        // Sans droit sur la liste des comptes → options déduites du journal
        if (!userId && !canListUsers) {
          const seen = new Map();
          list.forEach(e => e.user_id && !seen.has(e.user_id) && seen.set(e.user_id, { id: e.user_id, name: e.user_name || e.email }));
          setPeople(p => [...new Map([...p, ...seen.values()].map(x => [String(x.id), x])).values()]);
        }
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [userId, canListUsers]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (canListUsers) usersApi.list().then(list => setPeople(list.map(u => ({ id: u.id, name: u.name })))).catch(() => {});
  }, [canListUsers]);

  const shown = events.filter(e => !result || (result === 'success' ? Number(e.success) : !Number(e.success)));
  const td = { padding: '10px 14px', verticalAlign: 'top' };

  return (
    <div>
      <ErrorBanner error={error} onDismiss={() => setError('')} />
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 16, flexWrap: 'wrap' }}>
        <Select value={userId} onChange={setUserId} style={{ width: 240 }}>
          <option value="">Tous les utilisateurs</option>
          {[...people].sort((a, b) => String(a.name).localeCompare(String(b.name), 'fr')).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Select value={result} onChange={setResult} style={{ width: 180 }}>
          <option value="">Tous les résultats</option>
          <option value="success">Réussites</option>
          <option value="failure">Échecs</option>
        </Select>
        <Btn size="sm" variant="ghost" onClick={load} disabled={loading}><RefreshCw size={12} /> Actualiser</Btn>
        <span style={{ fontFamily: 'DM Sans', fontSize: 12, color: T.textDim, marginLeft: 'auto' }}>{shown.length} événement(s) · 200 derniers max.</span>
      </div>
      <Card>
        {loading ? <div style={{ padding: 40, display: 'flex', justifyContent: 'center' }}><Spinner /></div>
          : shown.length === 0 ? <EmptyState icon={History} title="Aucun événement" />
          : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'DM Sans', fontSize: 12 }}>
              <thead>
                <tr style={{ textAlign: 'left', color: T.textDim, fontSize: 11, textTransform: 'uppercase', letterSpacing: 1 }}>
                  {['Date', 'Utilisateur', 'Méthode', 'Résultat', 'IP', 'Navigateur'].map(h => <th key={h} style={{ padding: '12px 14px', borderBottom: `1px solid ${T.border}`, whiteSpace: 'nowrap' }}>{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {shown.map(e => {
                  const ok = !!Number(e.success);
                  return (
                    <tr key={e.id} style={{ borderBottom: `1px solid ${T.border}` }}>
                      <td style={{ ...td, color: T.textMuted, whiteSpace: 'nowrap' }}>{fmtDateTime(e.created_at)}</td>
                      <td style={td}>
                        <div style={{ color: T.text, fontWeight: 600 }}>{e.user_name || '-'}</div>
                        <div style={{ color: T.textDim, fontSize: 11 }}>{e.email}</div>
                      </td>
                      <td style={{ ...td, color: T.textMuted, whiteSpace: 'nowrap' }}>{methodLabel(e.method)}</td>
                      <td style={td}>
                        <span style={{ color: ok ? T.success : T.danger, fontWeight: 700 }}>{ok ? '✓' : '✗'}</span>
                        {!ok && e.reason && <span style={{ color: T.textMuted, marginLeft: 6 }}>{e.reason}</span>}
                      </td>
                      <td style={{ ...td, color: T.textMuted, fontFamily: 'monospace', fontSize: 11 }}>{e.ip || '-'}</td>
                      <td style={{ ...td, color: T.textMuted, whiteSpace: 'nowrap' }} title={e.user_agent || ''}>{e.user_agent ? shortUserAgent(e.user_agent) : '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

/* ── Rôles & droits ───────────────────────────────────────────── */
const CODE_RE = /^[a-z0-9_]+$/;

function RolesTab() {
  const ref = useRefData();
  const [roles, setRoles]     = useState([]);
  const [catalog, setCatalog] = useState([]);   // [{ key, group, label }]
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');
  const [modal, setModal]     = useState(null); // null | 'create' | rôle
  const [form, setForm]       = useState({ code: '', label: '', description: '', permissions: [] });
  const [saving, setSaving]   = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    Promise.all([rolesApi.list(), rolesApi.permissions()])
      .then(([r, p]) => { setRoles(r); setCatalog(p); })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  /* Droits regroupés par famille, dans l'ordre du catalogue */
  const groups = useMemo(() => {
    const by = new Map();
    for (const p of catalog) { if (!by.has(p.group)) by.set(p.group, []); by.get(p.group).push(p); }
    return [...by.entries()].map(([group, items]) => ({ group, items }));
  }, [catalog]);

  const allKeys  = catalog.map(p => p.key);
  const isSystem = !!(modal && modal !== 'create' && Number(modal.is_system));
  const checked  = isSystem ? allKeys : (form.permissions || []);

  const f = k => v => setForm(p => ({ ...p, [k]: v }));

  const openCreate = () => { setError(''); setForm({ code: '', label: '', description: '', permissions: [] }); setModal('create'); };
  const openEdit   = r => {
    setError('');
    setForm({ code: r.code, label: r.label, description: r.description || '', permissions: r.permissions?.includes('*') ? [...allKeys] : [...(r.permissions || [])] });
    setModal(r);
  };

  const toggle = key => setForm(p => ({ ...p, permissions: p.permissions.includes(key) ? p.permissions.filter(k => k !== key) : [...p.permissions, key] }));
  const setGroup = (keys, on) => setForm(p => ({
    ...p,
    permissions: on ? [...new Set([...p.permissions, ...keys])] : p.permissions.filter(k => !keys.includes(k)),
  }));

  const save = async () => {
    setError('');
    if (!form.label.trim()) return setError('Le libellé est obligatoire');
    if (modal === 'create' && !CODE_RE.test(form.code.trim())) return setError('Code invalide : lettres minuscules, chiffres et « _ » uniquement');
    setSaving(true);
    try {
      if (modal === 'create') await rolesApi.create({ code: form.code.trim(), label: form.label.trim(), description: form.description || null, permissions: form.permissions });
      // Les droits du rôle système ne sont pas modifiables : on n'envoie que le libellé et la description
      else await rolesApi.update(modal.id, isSystem
        ? { label: form.label.trim(), description: form.description || null }
        : { label: form.label.trim(), description: form.description || null, permissions: form.permissions });
      setModal(null); load(); ref.reload();
    } catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  const remove = async r => {
    if (!window.confirm(`Supprimer le rôle « ${r.label} » ?\n\nCette action est irréversible. Les comptes doivent d'abord être réaffectés à un autre rôle.`)) return;
    setError('');
    try { await rolesApi.delete(r.id); load(); ref.reload(); }
    catch (e) { setError(e.message); }   // l'API précise le nombre de comptes concernés
  };

  if (loading) return <div style={{ padding: 40, display: 'flex', justifyContent: 'center' }}><Spinner /></div>;

  return (
    <div>
      <ErrorBanner error={!modal ? error : ''} onDismiss={() => setError('')} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ fontFamily: 'DM Sans', fontSize: 13, color: T.textMuted }}>{roles.length} rôle(s) · {catalog.length} droits disponibles</div>
        <Btn onClick={openCreate}><Plus size={14} /> Nouveau rôle</Btn>
      </div>
      <Card>
        {roles.length === 0 ? <EmptyState icon={ShieldCheck} title="Aucun rôle" /> : roles.map((r, idx) => {
          const sys  = !!Number(r.is_system);
          const nb   = r.permissions?.includes('*') ? catalog.length : (r.permissions || []).length;
          return (
            <div key={r.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '13px 16px', borderBottom: idx < roles.length - 1 ? `1px solid ${T.border}` : 'none' }}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
                  <span style={{ fontFamily: 'DM Sans', fontSize: 14, color: T.text, fontWeight: 600 }}>{r.label}</span>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: ref.roleColor(r.code), flexShrink: 0 }} />
                  {sys && <span style={{ background: 'rgba(245,158,11,0.13)', color: T.warning, padding: '2px 8px', borderRadius: 20, fontSize: 10, fontWeight: 700, letterSpacing: 0.5 }}>système</span>}
                </div>
                {r.description && <div style={{ fontFamily: 'DM Sans', fontSize: 12, color: T.textMuted, marginTop: 3 }}>{r.description}</div>}
                <div style={{ fontFamily: 'DM Sans', fontSize: 11, color: T.textDim, marginTop: 3 }}>
                  code : {r.code} · {sys ? 'tous les droits' : `${nb} droit(s) sur ${catalog.length}`} · {r.users_count || 0} compte(s)
                </div>
              </div>
              <Btn size="sm" variant="ghost" onClick={() => openEdit(r)}><Pencil size={12} /></Btn>
              {!sys && <Btn size="sm" variant="ghost" color={T.danger} onClick={() => remove(r)}><Trash2 size={12} /></Btn>}
            </div>
          );
        })}
      </Card>
      <p style={{ fontFamily: 'DM Sans', fontSize: 12, color: T.textDim, marginTop: 10 }}>
        Le code du rôle est enregistré sur les comptes : il n'est pas modifiable après création. Un rôle encore utilisé ne peut pas être supprimé.
      </p>

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal === 'create' ? 'Nouveau rôle' : `Modifier le rôle - ${modal?.label || ''}`} width={720}>
        <ErrorBanner error={error} onDismiss={() => setError('')} />
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <Field label="Libellé"><Input value={form.label} onChange={f('label')} placeholder="Chargé de mission" /></Field>
            <Field label={modal === 'create' ? 'Code (minuscules, chiffres, « _ »)' : 'Code (non modifiable)'}>
              <Input value={form.code} onChange={v => f('code')(v.toLowerCase().replace(/[^a-z0-9_]/g, '_'))} disabled={modal !== 'create'} placeholder="charge_mission" />
            </Field>
          </div>
          <Field label="Description"><Textarea value={form.description} onChange={f('description')} rows={2} /></Field>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontFamily: 'DM Sans', fontSize: 11, fontWeight: 700, letterSpacing: 1.2, textTransform: 'uppercase', color: T.textDim }}>Droits</span>
              <span style={{ fontFamily: 'DM Sans', fontSize: 12, color: T.teal, fontWeight: 600 }}>{checked.length} droits sur {catalog.length}</span>
            </div>
            {isSystem && (
              <div style={{ background: 'rgba(245,158,11,0.12)', border: '1px solid rgba(245,158,11,0.27)', borderRadius: 8, padding: '9px 13px', marginBottom: 10, fontFamily: 'DM Sans', fontSize: 12, color: T.warning }}>
                Tous les droits, non modifiables
              </div>
            )}
            <div style={{ display: 'grid', gap: 10 }}>
              {groups.map(g => {
                const keys = g.items.map(p => p.key);
                const on   = keys.every(k => checked.includes(k));
                return (
                  <div key={g.group} style={{ border: `1px solid ${T.border}`, borderRadius: 10, padding: '10px 14px', background: T.surface }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <span style={{ fontFamily: 'DM Sans', fontSize: 12, fontWeight: 700, color: T.text }}>{g.group}</span>
                      <button onClick={() => setGroup(keys, !on)} disabled={isSystem}
                        style={{ background: 'none', border: 'none', fontFamily: 'DM Sans', fontSize: 11, color: isSystem ? T.textDim : T.teal, cursor: isSystem ? 'default' : 'pointer' }}>
                        {on ? 'Tout décocher' : 'Tout cocher'}
                      </button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(250px,1fr))', gap: 6 }}>
                      {g.items.map(p => (
                        <label key={p.key} title={p.key}
                          style={{ display: 'flex', alignItems: 'flex-start', gap: 8, cursor: isSystem ? 'default' : 'pointer', opacity: isSystem ? 0.7 : 1 }}>
                          <input type="checkbox" checked={checked.includes(p.key)} disabled={isSystem} onChange={() => toggle(p.key)} style={{ marginTop: 2, accentColor: T.teal }} />
                          <span style={{ fontFamily: 'DM Sans', fontSize: 12, color: T.textMuted }}>{p.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <ModalFooter onCancel={() => setModal(null)} onConfirm={save} loading={saving} />
      </Modal>
    </div>
  );
}

/* ── Référentiels ─────────────────────────────────────────────── */
function RefTab() {
  const ref = useRefData();
  const [domain, setDomain] = useState('priority');
  const [error, setError]   = useState('');
  const [modal, setModal]   = useState(null);   // null | 'create' | item
  const [form, setForm]     = useState({});
  const [saving, setSaving] = useState(false);

  const items = ref.list(domain, { includeInactive: true });
  const domainLabel = DOMAINS.flatMap(g => g.items).find(([d]) => d === domain)?.[1] || domain;
  const f = k => v => setForm(p => ({ ...p, [k]: v }));

  const openCreate = () => { setForm({ code: '', label: '', color: '#06b6d4', meta: '' }); setModal('create'); };
  const openEdit   = it => { setForm({ code: it.code, label: it.label, color: it.color || '#06b6d4', meta: Object.keys(it.meta || {}).length ? JSON.stringify(it.meta) : '' }); setModal(it); };

  const run = async fn => {
    setError('');
    try { await fn(); await ref.reload(); } catch (e) { setError(e.message); }
  };

  const save = async () => {
    let meta = null;
    if (form.meta?.trim()) {
      try { meta = JSON.parse(form.meta); } catch { setError('Métadonnées : JSON invalide'); return; }
    }
    setSaving(true);
    await run(async () => {
      if (modal === 'create') await refApi.create({ domain, code: form.code || form.label, label: form.label, color: form.color, meta });
      else await refApi.update(modal.id, { label: form.label, color: form.color, meta });
      setModal(null);
    });
    setSaving(false);
  };

  const move = (it, dir) => run(async () => {
    const i = items.findIndex(x => x.id === it.id), j = i + dir;
    if (j < 0 || j >= items.length) return;
    const other = items[j];
    await Promise.all([refApi.update(it.id, { position: j }), refApi.update(other.id, { position: i })]);
  });

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(200px,260px) 1fr', gap: 20, alignItems: 'start' }}>
      <Card style={{ padding: 10 }}>
        {[...DOMAINS, { group: 'Autres', items: [...new Set(ref.items.map(i => i.domain))].filter(d => !KNOWN_DOMAINS.includes(d)).map(d => [d, d]) }]
          .filter(g => g.items.length).map(g => (
          <div key={g.group} style={{ marginBottom: 8 }}>
            <div style={{ fontFamily: 'DM Sans', fontSize: 10, fontWeight: 700, letterSpacing: 1.5, textTransform: 'uppercase', color: T.textDim, padding: '8px 10px 4px' }}>{g.group}</div>
            {g.items.map(([d, l]) => (
              <button key={d} onClick={() => setDomain(d)}
                style={{ display: 'block', width: '100%', textAlign: 'left', padding: '7px 10px', borderRadius: 7, border: 'none', cursor: 'pointer', fontFamily: 'DM Sans', fontSize: 12, background: domain === d ? 'rgba(6,182,212,0.13)' : 'transparent', color: domain === d ? T.teal : T.textMuted }}>
                {l}
              </button>
            ))}
          </div>
        ))}
      </Card>
      <div>
        <ErrorBanner error={error} onDismiss={() => setError('')} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ fontFamily: 'EB Garamond', fontSize: 22, color: T.text }}>{domainLabel}</h3>
          {!FIXED_DOMAINS.includes(domain) && <Btn onClick={openCreate}><Plus size={14} /> Ajouter</Btn>}
        </div>
        <Card>
          {items.length === 0 ? <EmptyState icon={ListChecks} title="Aucune valeur" /> : items.map((it, idx) => (
            <div key={it.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '11px 16px', borderBottom: idx < items.length - 1 ? `1px solid ${T.border}` : 'none', opacity: it.is_active ? 1 : 0.45 }}>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <button onClick={() => move(it, -1)} disabled={idx === 0} style={{ background: 'none', border: 'none', color: T.textDim, cursor: 'pointer', fontSize: 10, lineHeight: 1 }}>▲</button>
                <button onClick={() => move(it, 1)} disabled={idx === items.length - 1} style={{ background: 'none', border: 'none', color: T.textDim, cursor: 'pointer', fontSize: 10, lineHeight: 1 }}>▼</button>
              </div>
              <span style={{ width: 14, height: 14, borderRadius: 4, background: it.color || T.textDim, flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: 'DM Sans', fontSize: 13, color: T.text, fontWeight: 600 }}>{it.label}</div>
                <div style={{ fontFamily: 'DM Sans', fontSize: 11, color: T.textDim }}>code : {it.code}{it.is_system ? ' · valeur système' : ''}{it.is_active ? '' : ' · désactivée'}</div>
              </div>
              {(!it.is_system || !it.is_active) && (
                <Btn size="sm" variant="ghost" color={it.is_active ? T.textMuted : T.success} onClick={() => run(() => refApi.update(it.id, { is_active: it.is_active ? 0 : 1 }))}>
                  {it.is_active ? 'Désactiver' : 'Activer'}
                </Btn>
              )}
              <Btn size="sm" variant="ghost" onClick={() => openEdit(it)}><Pencil size={12} /></Btn>
              {!it.is_system && (
                <Btn size="sm" variant="ghost" color={T.danger} onClick={() => window.confirm(`Supprimer « ${it.label} » ? Les données qui l'utilisent afficheront le code brut.`) && run(() => refApi.delete(it.id))}><Trash2 size={12} /></Btn>
              )}
            </div>
          ))}
        </Card>
        <p style={{ fontFamily: 'DM Sans', fontSize: 12, color: T.textDim, marginTop: 10 }}>
          Le code est enregistré dans les données : il ne change pas quand on renomme une valeur. Préférez « Désactiver » à la suppression pour une valeur déjà utilisée.
        </p>
      </div>

      <Modal open={!!modal} onClose={() => setModal(null)} title={modal === 'create' ? `Ajouter - ${domainLabel}` : 'Modifier la valeur'}>
        <div style={{ display: 'grid', gap: 12 }}>
          <Field label="Libellé"><Input value={form.label || ''} onChange={f('label')} /></Field>
          <Field label={modal === 'create' ? 'Code (laisser vide = libellé)' : 'Code (non modifiable)'}>
            <Input value={form.code || ''} onChange={f('code')} disabled={modal !== 'create'} />
          </Field>
          <Field label="Couleur">
            <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <input type="color" value={form.color || '#06b6d4'} onChange={e => f('color')(e.target.value)} style={{ width: 44, height: 36, background: 'none', border: 'none', cursor: 'pointer' }} />
              <Input value={form.color || ''} onChange={f('color')} style={{ flex: 1 }} />
            </div>
          </Field>
          <Field label="Métadonnées (JSON, optionnel - ex. {&quot;desc&quot;:&quot;…&quot;} ou {&quot;strong&quot;:true})">
            <Textarea value={form.meta || ''} onChange={f('meta')} rows={2} />
          </Field>
        </div>
        <ModalFooter onCancel={() => setModal(null)} onConfirm={save} loading={saving} />
      </Modal>
    </div>
  );
}

/* ── Paramètres : widgets du logo ─────────────────────────────── */

/* Couleur unique ; vide = élément masqué sur le logo dessiné */
function ColorField({ value, onChange }) {
  const set = value && /^#[0-9a-f]{6}$/i.test(value);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <input type="color" value={set ? value : '#000000'} onChange={e => onChange(e.target.value)}
        style={{ width: 38, height: 34, padding: 2, border: `1px solid ${T.border}`, borderRadius: 7, background: T.field, cursor: 'pointer' }} />
      <Input value={value || ''} onChange={onChange} placeholder="#1DB954 (vide = masqué)" style={{ flex: 1 }} />
    </div>
  );
}

/* Liste de couleurs (bandeau du logo), stockée en JSON */
function ColorsField({ value, onChange }) {
  let colors = [];
  try { const p = JSON.parse(value || '[]'); if (Array.isArray(p)) colors = p; } catch { /* valeur illisible */ }
  const emit = next => onChange(JSON.stringify(next));

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      {colors.map((c, i) => (
        <div key={i} style={{ position: 'relative' }}>
          <input type="color" value={/^#[0-9a-f]{6}$/i.test(c) ? c : '#000000'}
            onChange={e => emit(colors.map((x, j) => j === i ? e.target.value : x))}
            style={{ width: 38, height: 34, padding: 2, border: `1px solid ${T.border}`, borderRadius: 7, background: T.field, cursor: 'pointer' }} />
          <button type="button" title="Retirer cette couleur" onClick={() => emit(colors.filter((_, j) => j !== i))}
            style={{ position: 'absolute', top: -7, right: -7, width: 17, height: 17, borderRadius: '50%', border: 'none', cursor: 'pointer', background: T.danger, color: T.onAccent, fontSize: 11, lineHeight: '17px', padding: 0 }}>×</button>
        </div>
      ))}
      {colors.length < 6 && (
        <button type="button" onClick={() => emit([...colors, '#3B82F6'])}
          style={{ width: 38, height: 34, borderRadius: 7, border: `1px dashed ${T.border}`, background: 'transparent', color: T.textMuted, cursor: 'pointer', fontSize: 16 }}>+</button>
      )}
      {!colors.length && <span style={{ fontFamily: 'DM Sans', fontSize: 11, color: T.textDim }}>Aucune couleur : pas de bandeau</span>}
    </div>
  );
}

/* Fichier logo : enregistré immédiatement (hors formulaire), il remplace le logo dessiné */
function LogoField({ onError }) {
  const ref = useRefData();
  const [busy, setBusy] = useState(false);
  const file = ref.setting('logo_file');

  const run = async action => {
    setBusy(true); onError('');
    try { await action(); await ref.reload(); }
    catch (e) { onError(e.message); }
    finally { setBusy(false); }
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
      <div style={{ width: 92, height: 62, borderRadius: 9, border: `1px solid ${T.border}`, background: T.surface2, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        {file
          ? <img src={settingsApi.logoUrl(file)} alt="Logo" style={{ maxWidth: '86%', maxHeight: '86%', objectFit: 'contain' }} />
          : <span style={{ fontFamily: 'DM Sans', fontSize: 10, color: T.textDim, textAlign: 'center', padding: 6 }}>Logo dessiné</span>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <label style={{ fontFamily: 'DM Sans', fontSize: 12, fontWeight: 600, padding: '8px 14px', borderRadius: 8, cursor: busy ? 'default' : 'pointer', border: `1px solid ${T.border}`, color: T.text, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            {busy ? <Spinner size={13} /> : <Upload size={13} />} Choisir un fichier
            <input type="file" accept=".png,.jpg,.jpeg,.webp,.svg" disabled={busy} style={{ display: 'none' }}
              onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(() => settingsApi.uploadLogo(f)); }} />
          </label>
          {file && (
            <button type="button" disabled={busy} onClick={() => run(() => settingsApi.deleteLogo())}
              style={{ fontFamily: 'DM Sans', fontSize: 12, fontWeight: 600, padding: '8px 14px', borderRadius: 8, cursor: 'pointer', border: `1px solid ${alpha(T.danger, 30)}`, background: 'transparent', color: T.danger }}>
              Supprimer
            </button>
          )}
        </div>
        <span style={{ fontFamily: 'DM Sans', fontSize: 11, color: T.textDim }}>
          PNG, JPG, WEBP ou SVG, 2 Mo maximum. Un fichier remplace le logo dessiné et ses couleurs.
        </span>
      </div>
    </div>
  );
}

/* ── Paramètres ───────────────────────────────────────────────── */
function SettingsTab() {
  const ref = useRefData();
  const [form, setForm]     = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState('');
  const [saved, setSaved]   = useState(false);

  useEffect(() => {
    const pretty = {};
    for (const g of SETTINGS_FORM) for (const [k, , type] of g.fields) {
      if (type === 'logo') continue;   // enregistré par sa propre route, pas par le formulaire
      const v = ref.settings[k] ?? '';
      pretty[k] = type === 'json' && v ? (() => { try { return JSON.stringify(JSON.parse(v), null, 2); } catch { return v; } })() : v;
    }
    setForm(pretty);
  }, [ref.settings]);

  const save = async () => {
    setError(''); setSaved(false);
    const payload = {};
    for (const g of SETTINGS_FORM) for (const [k, l, type] of g.fields) {
      if (type === 'logo') continue;
      // Paramètre absent en base et laissé vide : ne pas l'écraser (le serveur applique sa valeur par défaut)
      if (!(k in ref.settings) && !String(form[k] ?? '').trim()) continue;
      if (type === 'json') {
        try { payload[k] = JSON.stringify(JSON.parse(form[k] || 'null')); }
        catch { setError(`« ${l} » : JSON invalide`); return; }
      } else payload[k] = form[k] ?? '';
    }
    setSaving(true);
    try { await settingsApi.update(payload); await ref.reload(); setSaved(true); }
    catch (e) { setError(e.message); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <ErrorBanner error={error} onDismiss={() => setError('')} />
      {SETTINGS_FORM.map(g => (
        <Card key={g.group} style={{ padding: '20px 24px', marginBottom: 16 }}>
          <h3 style={{ fontFamily: 'EB Garamond', fontSize: 20, color: T.text, marginBottom: 14 }}>{g.group}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))', gap: 14 }}>
            {g.fields.map(([k, l, type, opts]) => (
              <div key={k} style={{
                gridColumn: type === 'json' || type === 'textarea' || type === 'logo' ? '1 / -1' : undefined,
                // Couleurs du logo dessiné : sans effet tant qu'un fichier est téléversé
                opacity: (type === 'color' || type === 'colors') && ref.setting('logo_file') ? 0.45 : 1,
              }}>
                <Field label={l}>
                  {type === 'logo'
                    ? <LogoField onError={setError} />
                    : type === 'colors'
                      ? <ColorsField value={form[k] || ''} onChange={v => setForm(p => ({ ...p, [k]: v }))} />
                      : type === 'color'
                        ? <ColorField value={form[k] || ''} onChange={v => setForm(p => ({ ...p, [k]: v }))} />
                        : type === 'select'
                          ? <Select value={form[k] || ''} onChange={v => setForm(p => ({ ...p, [k]: v }))}>{opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</Select>
                          : type === 'json' || type === 'textarea'
                            ? <Textarea value={form[k] || ''} onChange={v => setForm(p => ({ ...p, [k]: v }))} rows={type === 'json' ? Math.min(10, (form[k] || '').split('\n').length + 1) : 2} style={type === 'json' ? { fontFamily: 'monospace', fontSize: 12 } : {}} />
                            : <Input value={form[k] || ''} onChange={v => setForm(p => ({ ...p, [k]: v }))} />}
                </Field>
                {k === 'project_workflow_levels' && (
                  <div style={{ fontFamily: 'DM Sans', fontSize: 11, color: T.textDim, marginTop: 6 }}>
                    Un workflow par niveau sur la fiche projet. Le niveau portant <code>"main": true</code> est celui affiché sur la carte du projet ;
                    le niveau de clé <code>status</code> alimente le statut utilisé par le tableau de bord. Les modèles de chaque niveau se gèrent depuis la fiche projet.
                  </div>
                )}
                {k === 'mfa_required_roles' && (
                  <div style={{ fontFamily: 'DM Sans', fontSize: 11, color: T.textDim, marginTop: 6 }}>
                    Codes de rôle disponibles : {(ref.roles || []).map(r => r.code).join(', ') || '-'} · exemple : ["admin","director"]
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      ))}
      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 12 }}>
        {saved && <span style={{ fontFamily: 'DM Sans', fontSize: 12, color: T.success }}>✓ Paramètres enregistrés</span>}
        <Btn onClick={save} disabled={saving}>{saving ? <Spinner size={14} color={T.onAccent} /> : <><Save size={14} /> Enregistrer</>}</Btn>
      </div>
    </div>
  );
}

export default function Administration() {
  const { user } = useAuth();
  const ref = useRefData();
  const tabs = TABS.filter(t => hasPerm(user, ...t.perms));
  const [tab, setTab] = useState(tabs[0]?.id);

  return (
    <div>
      <HeroBanner eyebrow={`${ref.setting('org_name')} · ${ref.setting('ministry_short')}`} title="Administration"
        subtitle="Comptes utilisateurs, listes de référence et paramètres de l'organisation" />
      <div style={{ padding: '24px 36px' }}>
        <div style={{ display: 'flex', gap: 6, marginBottom: 22 }}>
          {tabs.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              style={{ display: 'flex', alignItems: 'center', gap: 7, fontFamily: 'DM Sans', fontSize: 13, fontWeight: 600, padding: '9px 16px', borderRadius: 8, cursor: 'pointer', border: `1px solid ${tab === t.id ? T.teal : T.border}`, background: tab === t.id ? 'rgba(6,182,212,0.12)' : 'transparent', color: tab === t.id ? T.teal : T.textMuted }}>
              <t.icon size={14} />{t.label}
            </button>
          ))}
        </div>
        {tabs.length === 0 && <EmptyState icon={Settings} title="Aucun écran accessible" subtitle="Votre rôle ne donne accès à aucune section de l'administration." />}
        {tab === 'users' && <UsersTab />}
        {tab === 'roles' && <RolesTab />}
        {tab === 'ref' && <RefTab />}
        {tab === 'settings' && <SettingsTab />}
        {tab === 'logins' && <LoginEventsTab />}
      </div>
    </div>
  );
}
