import React, { useState, useEffect } from 'react';
import {
  Building2,
  Folder,
  Users,
  UserPlus,
  Copy,
  Check,
  Plus,
  AlertCircle,
  ChevronRight,
  X,
  Mail,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileText,
  Trash2,
  ShieldOff,
  Shield,
  DollarSign,
  Edit2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';

export default function OrgManager({
  token,
  orgs = [],
  setOrgs,
  selectedOrg,
  setSelectedOrg,
  projects = [],
  setProjects,
  selectedProject,
  setSelectedProject,
  onRefreshAll,
}) {
  const [drillLevel, setDrillLevel] = useState('projects'); // 'projects' | 'teams' | 'members'

  const [teams, setTeams] = useState([]);
  const [selectedTeam, setSelectedTeam] = useState(null);
  const [members, setMembers] = useState([]);

  // Modal Control States
  const [showOrgModal, setShowOrgModal] = useState(false);
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [budgetModalMember, setBudgetModalMember] = useState(null);
  const [budgetInput, setBudgetInput] = useState('');
  const [budgetSaving, setBudgetSaving] = useState(false);
  const [budgetModalError, setBudgetModalError] = useState('');

  // Form Inputs
  const [newOrgName, setNewOrgName] = useState('');
  const [newProjectName, setNewProjectName] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [inviteText, setInviteText] = useState('');

  // Status & Feedback States
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [creating, setCreating] = useState(false);
  const [copiedKey, setCopiedKey] = useState(null);
  const [inviteSummary, setInviteSummary] = useState(null);
  const [inviting, setInviting] = useState(false);

  // Per-member action loading state (keyed by memberId)
  const [memberActionLoading, setMemberActionLoading] = useState({});

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  // Helper to open modals cleanly
  const openOrgModal = () => {
    setModalError('');
    setNewOrgName('');
    setShowOrgModal(true);
  };

  const openProjectModal = () => {
    setModalError('');
    setNewProjectName('');
    if (!selectedOrg) {
      setShowOrgModal(true);
    } else {
      setShowProjectModal(true);
    }
  };

  const openTeamModal = () => {
    setModalError('');
    setNewTeamName('');
    if (!selectedProject) {
      setError('Please select or create a project first');
      return;
    }
    setShowTeamModal(true);
  };

  // Fetch Teams when selectedProject changes
  useEffect(() => {
    if (!selectedProject) {
      setTeams([]);
      setSelectedTeam(null);
      return;
    }
    apiFetch(`/api/projects/${selectedProject.id}/teams`, { headers: authHeaders })
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error('Failed to fetch teams');
      })
      .then((data) => {
        setTeams(data);
        if (data.length > 0) {
          setSelectedTeam(data[0]);
        } else {
          setSelectedTeam(null);
        }
      })
      .catch((err) => setError(err.message));
  }, [selectedProject]);

  // Fetch Members when selectedTeam changes
  const fetchMembers = async () => {
    if (!selectedTeam) {
      setMembers([]);
      return;
    }
    try {
      const res = await apiFetch(`/api/teams/${selectedTeam.id}/members`, { headers: authHeaders });
      if (res.ok) {
        const data = await res.json();
        setMembers(data);
      }
    } catch (_) {
      setError('Failed to fetch members');
    }
  };

  useEffect(() => {
    fetchMembers();
  }, [selectedTeam]);

  // Create Organization
  const handleCreateOrg = async (e) => {
    e.preventDefault();
    if (!newOrgName.trim()) return;
    setCreating(true);
    setModalError('');
    setError('');

    try {
      const res = await apiFetch('/api/organizations', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name: newOrgName.trim() }),
      });
      const data = await res.json();

      if (res.ok) {
        const updatedOrgs = [data, ...(orgs || [])];
        setOrgs(updatedOrgs);
        setSelectedOrg(data);
        setNewOrgName('');
        setShowOrgModal(false);
        if (onRefreshAll) onRefreshAll();
      } else {
        setModalError(data.error || 'Failed to create organization');
      }
    } catch (err) {
      setModalError('Network error failed to create organization');
    } finally {
      setCreating(false);
    }
  };

  // Delete Organization
  const handleDeleteOrg = async (orgId, orgName) => {
    if (!window.confirm(`Are you sure you want to delete organization "${orgName}"? All its projects, teams, and API keys will be permanently deleted.`)) {
      return;
    }
    setError('');
    try {
      const res = await apiFetch(`/api/organizations/${orgId}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (res.ok) {
        const updatedOrgs = orgs.filter((o) => o.id !== orgId);
        setOrgs(updatedOrgs);
        if (selectedOrg?.id === orgId) {
          setSelectedOrg(updatedOrgs.length > 0 ? updatedOrgs[0] : null);
        }
        if (onRefreshAll) onRefreshAll();
      } else {
        const data = await res.json();
        setError(data.error || 'Failed to delete organization');
      }
    } catch (err) {
      setError('Network error failed to delete organization');
    }
  };

  // Create Project
  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (!newProjectName.trim()) return;

    if (!selectedOrg) {
      setModalError('Please select or create an organization first');
      return;
    }

    setCreating(true);
    setModalError('');
    setError('');

    try {
      const res = await apiFetch(`/api/organizations/${selectedOrg.id}/projects`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name: newProjectName.trim() }),
      });
      const data = await res.json();

      if (res.ok) {
        setProjects([data, ...(projects || [])]);
        setSelectedProject(data);
        setNewProjectName('');
        setShowProjectModal(false);
      } else {
        setModalError(data.error || 'Failed to create project');
      }
    } catch (err) {
      setModalError('Network error failed to create project');
    } finally {
      setCreating(false);
    }
  };

  // Delete Project
  const handleDeleteProject = async (projectId, projectName, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Are you sure you want to delete project "${projectName}"? All teams inside it will be permanently deleted.`)) {
      return;
    }
    setError('');
    try {
      const res = await apiFetch(`/api/projects/${projectId}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (res.ok) {
        const updatedProjects = projects.filter((p) => p.id !== projectId);
        setProjects(updatedProjects);
        if (selectedProject?.id === projectId) {
          setSelectedProject(updatedProjects.length > 0 ? updatedProjects[0] : null);
        }
      } else {
        const data = await res.json();
        setError(data.error || 'Failed to delete project');
      }
    } catch (err) {
      setError('Network error failed to delete project');
    }
  };

  // Create Team
  const handleCreateTeam = async (e) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;

    if (!selectedProject) {
      setModalError('Please select or create a project first');
      return;
    }

    setCreating(true);
    setModalError('');
    setError('');

    try {
      const res = await apiFetch(`/api/projects/${selectedProject.id}/teams`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ name: newTeamName.trim() }),
      });
      const data = await res.json();

      if (res.ok) {
        setTeams([data, ...(teams || [])]);
        setSelectedTeam(data);
        setNewTeamName('');
        setShowTeamModal(false);
      } else {
        setModalError(data.error || 'Failed to create team');
      }
    } catch (err) {
      setModalError('Network error failed to create team');
    } finally {
      setCreating(false);
    }
  };

  // Delete Team
  const handleDeleteTeam = async (teamId, teamName, e) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Are you sure you want to delete team "${teamName}"?`)) {
      return;
    }
    setError('');
    try {
      const res = await apiFetch(`/api/teams/${teamId}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (res.ok) {
        const updatedTeams = teams.filter((t) => t.id !== teamId);
        setTeams(updatedTeams);
        if (selectedTeam?.id === teamId) {
          setSelectedTeam(updatedTeams.length > 0 ? updatedTeams[0] : null);
        }
      } else {
        const data = await res.json();
        setError(data.error || 'Failed to delete team');
      }
    } catch (err) {
      setError('Network error failed to delete team');
    }
  };

  // Delete Team Member
  const handleDeleteMember = async (memberId, email) => {
    if (!window.confirm(`Are you sure you want to remove member ${email} from this team?`)) {
      return;
    }
    setError('');
    try {
      const res = await apiFetch(`/api/team-members/${memberId}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (res.ok) {
        setMembers(members.filter((m) => m.id !== memberId));
      } else {
        const data = await res.json();
        setError(data.error || 'Failed to remove team member');
      }
    } catch (err) {
      setError('Network error failed to remove team member');
    }
  };

  // Revoke / Unrevoke a member's API key
  const handleToggleRevoke = async (member) => {
    const action = member.is_revoked ? 'unrevoke' : 'revoke';
    const confirmMsg = member.is_revoked
      ? `Reinstate API key for ${member.email}? They will be able to make requests again immediately.`
      : `Revoke API key for ${member.email}? Their requests will be blocked immediately.`;

    if (!window.confirm(confirmMsg)) return;

    setMemberActionLoading((prev) => ({ ...prev, [member.id]: 'revoke' }));
    setError('');

    try {
      const res = await apiFetch(`/api/team-members/${member.id}/${action}`, {
        method: 'PUT',
        headers: authHeaders,
      });
      if (res.ok) {
        await fetchMembers();
      } else {
        const data = await res.json();
        setError(data.error || `Failed to ${action} API key`);
      }
    } catch (err) {
      setError(`Network error failed to ${action} API key`);
    } finally {
      setMemberActionLoading((prev) => ({ ...prev, [member.id]: null }));
    }
  };

  // Open budget modal for a member
  const openBudgetModal = (member) => {
    setBudgetModalMember(member);
    setBudgetInput(member.monthly_budget_usd !== null && member.monthly_budget_usd !== undefined
      ? String(parseFloat(member.monthly_budget_usd).toFixed(2))
      : '');
    setBudgetModalError('');
    setShowBudgetModal(true);
  };

  // Save budget for a member
  const handleSaveBudget = async (e) => {
    e.preventDefault();
    if (!budgetModalMember) return;

    setBudgetSaving(true);
    setBudgetModalError('');

    // Empty string means "remove cap"
    const payload = {
      monthly_budget_usd: budgetInput.trim() === '' ? null : parseFloat(budgetInput),
    };

    if (payload.monthly_budget_usd !== null && (isNaN(payload.monthly_budget_usd) || payload.monthly_budget_usd < 0)) {
      setBudgetModalError('Please enter a valid positive number, or leave blank to remove the cap.');
      setBudgetSaving(false);
      return;
    }

    try {
      const res = await apiFetch(`/api/team-members/${budgetModalMember.id}/budget`, {
        method: 'PUT',
        headers: authHeaders,
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setShowBudgetModal(false);
        setBudgetModalMember(null);
        await fetchMembers();
      } else {
        const data = await res.json();
        setBudgetModalError(data.error || 'Failed to update budget');
      }
    } catch (err) {
      setBudgetModalError('Network error failed to update budget');
    } finally {
      setBudgetSaving(false);
    }
  };

  // Bulk Member Invitation Handler
  const handleBulkInvite = async (e) => {
    e.preventDefault();
    if (!inviteText.trim() || !selectedTeam) return;

    setInviting(true);
    setError('');
    setInviteSummary(null);

    const rawEmails = inviteText.split(/[\n,;]+/).map((e) => e.trim()).filter(Boolean);
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    const invalidEmails = rawEmails.filter((e) => !emailRegex.test(e));
    if (invalidEmails.length > 0 && rawEmails.length === invalidEmails.length) {
      setError(`All entered emails have invalid format (e.g. ${invalidEmails[0]})`);
      setInviting(false);
      return;
    }

    try {
      const res = await apiFetch(`/api/teams/${selectedTeam.id}/members/bulk`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ emails: rawEmails }),
      });

      if (res.ok) {
        const summary = await res.json();
        setInviteSummary(summary);
        setInviteText('');
        fetchMembers();
      } else {
        const errData = await res.json();
        setError(errData.error || 'Failed to submit bulk invitations');
      }
    } catch (err) {
      setError('Network error submitting invitations');
    } finally {
      setInviting(false);
    }
  };

  const copyToClipboard = (text, keyId) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(keyId);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  // Format USD spend
  const fmtUsd = (val) => {
    const n = parseFloat(val);
    if (isNaN(n)) return '$0.00';
    return `$${n.toFixed(4)}`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {error && (
        <div className="alert-box alert-error" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertCircle size={18} />
          <span>{error}</span>
          <button
            style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}
            onClick={() => setError('')}
          >
            ✕
          </button>
        </div>
      )}

      {/* Breadcrumb Path Navigation */}
      <div className="breadcrumb-nav">
        <span
          className="breadcrumb-item"
          onClick={() => {
            setDrillLevel('projects');
          }}
        >
          {selectedOrg ? selectedOrg.name : 'Organizations'}
        </span>
        {selectedProject && drillLevel !== 'projects' && (
          <>
            <ChevronRight size={14} />
            <span
              className="breadcrumb-item"
              onClick={() => {
                setDrillLevel('teams');
              }}
            >
              {selectedProject.name}
            </span>
          </>
        )}
        {selectedTeam && drillLevel === 'members' && (
          <>
            <ChevronRight size={14} />
            <span style={{ color: 'var(--text-main)' }}>{selectedTeam.name}</span>
          </>
        )}
      </div>

      {/* Canva Target UI Container Box */}
      <div className="canva-card-wrapper">
        {/* LEVEL 1: Organization's Projects View */}
        {drillLevel === 'projects' && (
          <>
            {!selectedOrg ? (
              <div className="canva-empty-state">
                <div className="canva-empty-icon">
                  <Building2 size={36} color="var(--accent-cyan)" />
                </div>
                <div className="canva-empty-title">No Organization Selected</div>
                <div className="canva-empty-desc">
                  You haven&apos;t created or selected an organization yet. Create your organization to start organizing projects, teams, and tracking spend.
                </div>
                <button className="canva-action-btn" onClick={openOrgModal}>
                  <Plus size={18} /> Create New Organization
                </button>
              </div>
            ) : (
              <>
                <h2 className="canva-card-title">
                  <span className="underline">{selectedOrg.name}&apos;s Projects</span>
                </h2>

                {projects.length === 0 ? (
                  <div className="canva-empty-state">
                    <div className="canva-empty-icon">
                      <Folder size={32} />
                    </div>
                    <div className="canva-empty-title">No Projects Yet in {selectedOrg.name}</div>
                    <div className="canva-empty-desc">
                      This organization doesn&apos;t have any projects. Create your first project to start organizing teams and tracking spend.
                    </div>
                    <button className="canva-action-btn" onClick={openProjectModal}>
                      <Plus size={18} /> Create First Project
                    </button>
                  </div>
                ) : (
                  <div className="canva-grid">
                    {projects.map((proj) => (
                      <div
                        key={proj.id}
                        className={`canva-item-card ${selectedProject?.id === proj.id ? 'selected' : ''}`}
                        onClick={() => {
                          setSelectedProject(proj);
                          setDrillLevel('teams');
                        }}
                        style={{ position: 'relative' }}
                      >
                        <button
                          type="button"
                          className="card-delete-btn"
                          onClick={(e) => handleDeleteProject(proj.id, proj.name, e)}
                          title="Delete Project"
                        >
                          <Trash2 size={15} />
                        </button>
                        <FileText size={36} className="card-file-icon" />
                        <span>{proj.name}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="canva-bottom-actions">
                  <button className="canva-action-btn" onClick={openOrgModal}>
                    <Plus size={18} /> Create New Org.
                  </button>
                  <button className="canva-action-btn" onClick={openProjectModal}>
                    <Plus size={18} /> Create New Project
                  </button>
                  <button
                    className="canva-action-btn btn-danger"
                    onClick={() => handleDeleteOrg(selectedOrg.id, selectedOrg.name)}
                    title="Delete Current Organization"
                  >
                    <Trash2 size={18} /> Delete Org
                  </button>
                </div>
              </>
            )}
          </>
        )}

        {/* LEVEL 2: Project's Teams View */}
        {drillLevel === 'teams' && selectedProject && (
          <>
            <h2 className="canva-card-title">
              <span className="underline">{selectedProject.name}/Teams</span>
            </h2>

            {teams.length === 0 ? (
              <div className="canva-empty-state">
                <div className="canva-empty-icon">
                  <Users size={32} />
                </div>
                <div className="canva-empty-title">No Teams in {selectedProject.name}</div>
                <div className="canva-empty-desc">
                  Create your first team under this project to start inviting employees and generating dedicated BillAI API keys.
                </div>
                <button className="canva-action-btn" onClick={openTeamModal}>
                  <Plus size={18} /> Create First Team
                </button>
              </div>
            ) : (
              <div className="canva-grid">
                {teams.map((t) => (
                  <div
                    key={t.id}
                    className={`canva-item-card ${selectedTeam?.id === t.id ? 'selected' : ''}`}
                    onClick={() => {
                      setSelectedTeam(t);
                      setDrillLevel('members');
                    }}
                    style={{ position: 'relative' }}
                  >
                    <button
                      type="button"
                      className="card-delete-btn"
                      onClick={(e) => handleDeleteTeam(t.id, t.name, e)}
                      title="Delete Team"
                    >
                      <Trash2 size={15} />
                    </button>
                    <Users size={36} className="card-team-icon" />
                    <span>{t.name}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="canva-bottom-actions">
              <button
                className="canva-action-btn"
                style={{ background: 'var(--panel-bg)', color: 'var(--text-main)' }}
                onClick={() => setDrillLevel('projects')}
              >
                ← Back to Projects
              </button>
              <button className="canva-action-btn" onClick={openTeamModal}>
                <Plus size={18} /> Create New Team
              </button>
              <button
                className="canva-action-btn btn-danger"
                onClick={(e) => handleDeleteProject(selectedProject.id, selectedProject.name, e)}
                title="Delete Current Project"
              >
                <Trash2 size={18} /> Delete Project
              </button>
            </div>
          </>
        )}

        {/* LEVEL 3: Team Members Table View */}
        {drillLevel === 'members' && selectedTeam && (
          <>
            <h2 className="canva-card-title">
              <span className="underline">
                {selectedProject?.name}/Teams/{selectedTeam.name}
              </span>
            </h2>

            <div className="table-container" style={{ marginBottom: 'auto' }}>
              <table className="logs-table">
                <thead>
                  <tr>
                    <th>Employee Email</th>
                    <th>Per-Employee Key</th>
                    <th>Invite Status</th>
                    <th>Key Status</th>
                    <th style={{ textAlign: 'right' }}>Budget / Month</th>
                    <th style={{ textAlign: 'right' }}>This Month Spend</th>
                    <th>Joined</th>
                    <th style={{ width: '140px', textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {members.length === 0 ? (
                    <tr>
                      <td colSpan="8" style={{ textAlign: 'center', padding: '3rem 1rem' }}>
                        <div style={{ color: 'var(--text-muted)', marginBottom: '1rem', fontSize: '0.95rem' }}>
                          No team members added yet to <strong>{selectedTeam.name}</strong>.
                        </div>
                        <button className="canva-action-btn" style={{ fontSize: '0.9rem', padding: '0.5rem 1.25rem' }} onClick={() => setShowInviteModal(true)}>
                          <UserPlus size={16} /> Add Members
                        </button>
                      </td>
                    </tr>
                  ) : (
                    members.map((m) => {
                      const isLoadingRevoke = memberActionLoading[m.id] === 'revoke';
                      const monthSpend = parseFloat(m.current_month_spend) || 0;
                      const budget = m.monthly_budget_usd !== null && m.monthly_budget_usd !== undefined
                        ? parseFloat(m.monthly_budget_usd)
                        : null;
                      const isOverBudget = budget !== null && monthSpend >= budget;

                      return (
                        <tr key={m.id} style={{ opacity: m.is_revoked ? 0.65 : 1 }}>
                          <td style={{ fontWeight: 600, color: 'var(--text-main)' }}>{m.email}</td>
                          <td className="mono">
                            <span style={{ fontSize: '0.82rem', color: m.is_revoked ? 'var(--text-muted)' : 'var(--accent-cyan)' }}>
                              {m.billai_key}
                            </span>{' '}
                            <button
                              className="copy-key"
                              onClick={() => copyToClipboard(m.billai_key, m.id)}
                              title="Copy API Key"
                            >
                              {copiedKey === m.id ? <Check size={12} color="var(--accent-green)" /> : <Copy size={12} />}
                            </button>
                          </td>
                          <td>
                            <span className={`status-badge ${m.invite_status === 'active' ? 'status-active' : 'status-pending'}`}>
                              {m.invite_status.toUpperCase()}
                            </span>
                          </td>
                          <td>
                            {m.is_revoked ? (
                              <span
                                className="status-badge"
                                style={{
                                  background: 'rgba(239,68,68,0.15)',
                                  color: '#ef4444',
                                  border: '1px solid rgba(239,68,68,0.3)',
                                  fontSize: '0.72rem',
                                }}
                                title={m.revoked_at ? `Revoked at ${new Date(m.revoked_at).toLocaleString()}` : 'Revoked'}
                              >
                                REVOKED
                              </span>
                            ) : (
                              <span
                                className="status-badge"
                                style={{
                                  background: 'rgba(34,197,94,0.12)',
                                  color: '#22c55e',
                                  border: '1px solid rgba(34,197,94,0.25)',
                                  fontSize: '0.72rem',
                                }}
                              >
                                ACTIVE
                              </span>
                            )}
                          </td>
                          <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>
                            <button
                              className="copy-key"
                              style={{ marginRight: '4px', padding: '2px 5px' }}
                              onClick={() => openBudgetModal(m)}
                              title="Set / Edit Budget"
                            >
                              <Edit2 size={11} />
                            </button>
                            {budget !== null ? (
                              <span style={{ color: isOverBudget ? '#ef4444' : 'var(--text-main)' }}>
                                ${budget.toFixed(2)}
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>No cap</span>
                            )}
                          </td>
                          <td style={{ textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>
                            <span style={{ color: isOverBudget ? '#ef4444' : 'var(--text-main)', fontWeight: isOverBudget ? 700 : 400 }}>
                              {fmtUsd(monthSpend)}
                              {isOverBudget && (
                                <span title="Over budget" style={{ marginLeft: '4px' }}>⚠️</span>
                              )}
                            </span>
                          </td>
                          <td className="mono" style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                            {new Date(m.created_at).toLocaleDateString()}
                          </td>
                          <td style={{ textAlign: 'center' }}>
                            <div style={{ display: 'flex', gap: '6px', justifyContent: 'center', alignItems: 'center' }}>
                              {/* Revoke / Unrevoke button */}
                              <button
                                type="button"
                                className={`copy-key ${m.is_revoked ? '' : 'btn-revoke-active'}`}
                                style={{
                                  padding: '4px 8px',
                                  fontSize: '0.75rem',
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '3px',
                                  background: m.is_revoked ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
                                  color: m.is_revoked ? '#22c55e' : '#ef4444',
                                  border: `1px solid ${m.is_revoked ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'}`,
                                  borderRadius: '6px',
                                  cursor: 'pointer',
                                  opacity: isLoadingRevoke ? 0.6 : 1,
                                }}
                                onClick={() => handleToggleRevoke(m)}
                                disabled={isLoadingRevoke}
                                title={m.is_revoked ? 'Reinstate API Key' : 'Revoke API Key'}
                              >
                                {m.is_revoked ? <Shield size={12} /> : <ShieldOff size={12} />}
                                {isLoadingRevoke ? '...' : m.is_revoked ? 'Reinstate' : 'Revoke'}
                              </button>

                              {/* Delete button */}
                              <button
                                type="button"
                                className="delete-row-btn"
                                onClick={() => handleDeleteMember(m.id, m.email)}
                                title="Remove Team Member"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="canva-bottom-actions">
              <button
                className="canva-action-btn"
                style={{ background: 'var(--panel-bg)', color: 'var(--text-main)' }}
                onClick={() => setDrillLevel('teams')}
              >
                ← Back to Teams
              </button>
              <button className="canva-action-btn" onClick={() => setShowInviteModal(true)}>
                <UserPlus size={18} /> Add Members
              </button>
              <button
                className="canva-action-btn btn-danger"
                onClick={(e) => handleDeleteTeam(selectedTeam.id, selectedTeam.name, e)}
                title="Delete Current Team"
              >
                <Trash2 size={18} /> Delete Team
              </button>
            </div>
          </>
        )}
      </div>

      {/* MODAL 1: Create Organization */}
      {showOrgModal && (
        <div className="modal-overlay" onClick={() => setShowOrgModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Create New Organization</h3>
              <button className="modal-close-btn" onClick={() => setShowOrgModal(false)}>
                <X size={20} />
              </button>
            </div>
            {modalError && (
              <div className="alert-box alert-error" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={16} />
                <span>{modalError}</span>
              </div>
            )}
            <form onSubmit={handleCreateOrg}>
              <div className="form-group">
                <label>Organization Name</label>
                <input
                  type="text"
                  required
                  autoFocus
                  className="form-input"
                  placeholder="e.g. Acme Corp"
                  value={newOrgName}
                  onChange={(e) => setNewOrgName(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
                <button type="button" className="btn-secondary" onClick={() => setShowOrgModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={creating}>
                  {creating ? 'Creating...' : 'Create Organization'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Create Project */}
      {showProjectModal && (
        <div className="modal-overlay" onClick={() => setShowProjectModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Create New Project in {selectedOrg?.name || 'Organization'}</h3>
              <button className="modal-close-btn" onClick={() => setShowProjectModal(false)}>
                <X size={20} />
              </button>
            </div>
            {modalError && (
              <div className="alert-box alert-error" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={16} />
                <span>{modalError}</span>
              </div>
            )}
            <form onSubmit={handleCreateProject}>
              <div className="form-group">
                <label>Project Name</label>
                <input
                  type="text"
                  required
                  autoFocus
                  className="form-input"
                  placeholder="e.g. Project-5 or Marketing-App"
                  value={newProjectName}
                  onChange={(e) => setNewProjectName(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
                <button type="button" className="btn-secondary" onClick={() => setShowProjectModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={creating}>
                  {creating ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Create Team */}
      {showTeamModal && (
        <div className="modal-overlay" onClick={() => setShowTeamModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Create New Team in {selectedProject?.name || 'Project'}</h3>
              <button className="modal-close-btn" onClick={() => setShowTeamModal(false)}>
                <X size={20} />
              </button>
            </div>
            {modalError && (
              <div className="alert-box alert-error" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={16} />
                <span>{modalError}</span>
              </div>
            )}
            <form onSubmit={handleCreateTeam}>
              <div className="form-group">
                <label>Team Name</label>
                <input
                  type="text"
                  required
                  autoFocus
                  className="form-input"
                  placeholder="e.g. Team-E or Frontend-Devs"
                  value={newTeamName}
                  onChange={(e) => setNewTeamName(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
                <button type="button" className="btn-secondary" onClick={() => setShowTeamModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={creating}>
                  {creating ? 'Creating...' : 'Create Team'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Bulk Add Members */}
      {showInviteModal && (
        <div className="modal-overlay" onClick={() => setShowInviteModal(false)}>
          <div className="modal-card" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Add Members to {selectedTeam?.name}</h3>
              <button
                className="modal-close-btn"
                onClick={() => {
                  setShowInviteModal(false);
                  setInviteSummary(null);
                }}
              >
                <X size={20} />
              </button>
            </div>

            {inviteSummary ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div
                  className={`alert-box ${inviteSummary.failed === 0 ? 'alert-success' : 'alert-error'}`}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                >
                  {inviteSummary.failed === 0 ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
                  <span>
                    {inviteSummary.succeeded} invited successfully, {inviteSummary.failed} failed
                  </span>
                </div>

                <div style={{ maxHeight: '200px', overflowY: 'auto', background: 'var(--bg-color)', borderRadius: '8px', padding: '0.75rem' }}>
                  {inviteSummary.results.map((res, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.4rem 0',
                        borderBottom: i < inviteSummary.results.length - 1 ? '1px solid var(--panel-border)' : 'none',
                        fontSize: '0.85rem',
                      }}
                    >
                      <span className="mono" style={{ color: 'var(--text-main)' }}>{res.email}</span>
                      {res.status === 'invited' ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ color: 'var(--accent-green)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                            <CheckCircle2 size={14} /> Invited
                          </span>
                          {res.inviteUrl && (
                            <button
                              type="button"
                              className="copy-key"
                              onClick={() => copyToClipboard(res.inviteUrl, `inv-${i}`)}
                              title="Copy Direct Invite Link"
                              style={{ padding: '2px 6px', fontSize: '0.75rem' }}
                            >
                              {copiedKey === `inv-${i}` ? 'Copied!' : 'Copy Link'}
                            </button>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: 'var(--accent-red)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                          <XCircle size={14} /> {res.reason}
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                  <button
                    className="btn-primary"
                    onClick={() => {
                      setShowInviteModal(false);
                      setInviteSummary(null);
                    }}
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleBulkInvite}>
                <div className="form-group">
                  <label>Employee Emails (Enter line-by-line or comma-separated)</label>
                  <textarea
                    rows={5}
                    required
                    autoFocus
                    className="form-input"
                    style={{ resize: 'vertical', fontFamily: 'var(--font-mono)' }}
                    placeholder={`alice@company.com\nbob@company.com, charlie@company.com`}
                    value={inviteText}
                    onChange={(e) => setInviteText(e.target.value)}
                  />
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    Each invited employee will receive an invite email with their unique <code>X-BillAI-Key</code>.
                  </span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setShowInviteModal(false)}
                  >
                    Cancel
                  </button>
                  <button type="submit" className="btn-primary" disabled={inviting}>
                    <Mail size={16} /> {inviting ? 'Inviting...' : 'Send Invitations'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* MODAL 5: Set / Edit Monthly Budget */}
      {showBudgetModal && budgetModalMember && (
        <div className="modal-overlay" onClick={() => setShowBudgetModal(false)}>
          <div className="modal-card" style={{ maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <DollarSign size={18} color="var(--accent-cyan)" />
                Monthly Budget for {budgetModalMember.email.split('@')[0]}
              </h3>
              <button className="modal-close-btn" onClick={() => setShowBudgetModal(false)}>
                <X size={20} />
              </button>
            </div>

            <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: '1rem' }}>
              Set a monthly spending cap in USD for this employee. Leave blank to remove the cap entirely.
              Requests will be blocked (HTTP 403) once the cap is reached for the calendar month.
            </p>

            {budgetModalError && (
              <div className="alert-box alert-error" style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={16} />
                <span>{budgetModalError}</span>
              </div>
            )}

            <form onSubmit={handleSaveBudget}>
              <div className="form-group">
                <label>Monthly Budget (USD)</label>
                <div style={{ position: 'relative' }}>
                  <span style={{
                    position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)',
                    color: 'var(--text-muted)', fontSize: '1rem', pointerEvents: 'none',
                  }}>$</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    autoFocus
                    className="form-input"
                    style={{ paddingLeft: '26px' }}
                    placeholder="e.g. 50.00 — leave blank to remove cap"
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                  />
                </div>
                {budgetModalMember.current_month_spend !== undefined && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                    Current month spend: <strong style={{ color: 'var(--text-main)' }}>{fmtUsd(budgetModalMember.current_month_spend)}</strong>
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setBudgetInput('');
                    setBudgetModalError('');
                  }}
                  title="Clear cap"
                >
                  Remove Cap
                </button>
                <button type="button" className="btn-secondary" onClick={() => setShowBudgetModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn-primary" disabled={budgetSaving}>
                  {budgetSaving ? 'Saving...' : 'Save Budget'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
