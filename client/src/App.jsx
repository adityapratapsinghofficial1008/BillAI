import React, { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  DollarSign,
  AlertTriangle,
  Activity,
  RefreshCw,
  Search,
  Filter,
  ArrowUpDown,
  Building2,
  PieChart,
  LogOut,
  User,
  Folder,
  Layers,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check,
  Zap,
  Hash,
  Users,
} from 'lucide-react';
import Auth from './components/Auth';
import OrgManager from './components/OrgManager';
import AcceptInvite from './components/AcceptInvite';
import { apiFetch } from './lib/api';

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem('billai_token') || '');
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('billai_user') || 'null');
    } catch (_) {
      return null;
    }
  });

  // Custom Sidebar & Theme Toggle State
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem('billai_theme') || 'dark');

  // Pricing management state
  const [pricingData, setPricingData] = useState([]);
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingError, setPricingError] = useState('');
  const [pricingSuccess, setPricingSuccess] = useState('');
  const [editingPricing, setEditingPricing] = useState(null); // {provider, model, input_price_per_1k, output_price_per_1k}
  const [newPricing, setNewPricing] = useState({ provider: 'groq', model: '', input_price_per_1k: '', output_price_per_1k: '' });
  const [showAddPricingForm, setShowAddPricingForm] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('billai_theme', theme);
  }, [theme]);

  const path = window.location.pathname;

  const [activeTab, setActiveTab] = useState(() => localStorage.getItem('billai_active_tab') || 'dashboard'); // 'dashboard' | 'hierarchy' | 'pricing'
  const [spendViewMode, setSpendViewMode] = useState('employee'); // 'employee' | 'team'

  // Multi-Tenant Hierarchy Context
  const [orgs, setOrgs] = useState([]);
  const [selectedOrg, setSelectedOrg] = useState(null);
  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState(null);
  const [projectDropdownOpen, setProjectDropdownOpen] = useState(false);

  // Persist activeTab to localStorage
  const handleSetActiveTab = (tab) => {
    setActiveTab(tab);
    localStorage.setItem('billai_active_tab', tab);
  };

  const [summary, setSummary] = useState({
    total_spend_this_month: 0,
    total_input_tokens: 0,
    total_output_tokens: 0,
    total_tokens: 0,
    missing_pricing_count: 0,
    total_requests: 0,
  });
  const [teamSpend, setTeamSpend] = useState([]);
  const [memberSpend, setMemberSpend] = useState([]);
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  // Table Filters & Sorting
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedModel, setSelectedModel] = useState('ALL');
  const [sortField, setSortField] = useState('created_at');
  const [sortOrder, setSortOrder] = useState('desc');

  const authHeaders = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };

  const handleLoginSuccess = (newToken, newUser) => {
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem('billai_token', newToken);
    localStorage.setItem('billai_user', JSON.stringify(newUser));
  };

  const handleLogout = () => {
    setToken('');
    setUser(null);
    localStorage.removeItem('billai_token');
    localStorage.removeItem('billai_user');
    localStorage.removeItem('billai_selected_org_id');
    localStorage.removeItem('billai_selected_project_id');
    localStorage.removeItem('billai_active_tab');
  };

  // Fetch Organizations on login — restores previously selected org from localStorage
  const fetchOrgs = async () => {
    if (!token) return;
    try {
      const res = await apiFetch('/api/organizations', { headers: authHeaders });
      if (res.ok) {
        const data = await res.json();
        setOrgs(data);
        if (data.length > 0) {
          const savedOrgId = localStorage.getItem('billai_selected_org_id');
          setSelectedOrg((prev) => {
            if (prev && data.some((o) => o.id === prev.id)) return prev;
            if (savedOrgId) {
              const saved = data.find((o) => o.id === savedOrgId);
              if (saved) return saved;
            }
            return data[0];
          });
        } else {
          setSelectedOrg(null);
        }
      }
    } catch (err) {
      console.error('Failed to fetch organizations:', err);
    }
  };

  // Persist selectedOrg to localStorage whenever it changes
  useEffect(() => {
    if (selectedOrg) {
      localStorage.setItem('billai_selected_org_id', selectedOrg.id);
    }
  }, [selectedOrg]);

  useEffect(() => {
    fetchOrgs();
  }, [token]);

  // Fetch Projects when selectedOrg changes — restores previously selected project from localStorage
  const fetchProjects = async (targetOrg = selectedOrg) => {
    if (!targetOrg || !token) {
      setProjects([]);
      setSelectedProject(null);
      return;
    }
    try {
      const res = await apiFetch(`/api/organizations/${targetOrg.id}/projects`, { headers: authHeaders });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setProjects(data);
          const savedProjectId = localStorage.getItem('billai_selected_project_id');
          setSelectedProject((prev) => {
            if (data.length === 0) return null;
            if (prev && data.some((p) => p.id === prev.id)) return prev;
            if (savedProjectId) {
              const saved = data.find((p) => p.id === savedProjectId);
              if (saved) return saved;
            }
            // Don't auto-select a project — keep "All Projects" as default
            return null;
          });
        }
      }
    } catch (err) {
      console.error('Failed to fetch projects:', err);
    }
  };

  useEffect(() => {
    fetchProjects(selectedOrg);
  }, [selectedOrg, token]);

  // Persist selectedProject to localStorage whenever it changes
  useEffect(() => {
    if (selectedProject) {
      localStorage.setItem('billai_selected_project_id', selectedProject.id);
    } else {
      localStorage.removeItem('billai_selected_project_id');
    }
  }, [selectedProject]);

  // Fetch Dashboard Data scoped by selected project or organization
  const fetchDashboardData = async () => {
    if (!token) return;
    setLoading(true);

    let queryParam = '';
    if (selectedProject) {
      queryParam = `?project_id=${selectedProject.id}`;
    } else if (selectedOrg) {
      queryParam = `?org_id=${selectedOrg.id}`;
    }

    try {
      const [sumRes, teamRes, memberRes, logsRes] = await Promise.all([
        apiFetch(`/api/dashboard/summary${queryParam}`, { headers: authHeaders }),
        apiFetch(`/api/dashboard/by-team${queryParam}`, { headers: authHeaders }),
        apiFetch(`/api/dashboard/by-member${queryParam}`, { headers: authHeaders }),
        apiFetch(`/api/dashboard/logs${queryParam}`, { headers: authHeaders }),
      ]);

      if (sumRes.ok) setSummary(await sumRes.json());
      if (teamRes.ok) setTeamSpend(await teamRes.json());
      if (memberRes.ok) setMemberSpend(await memberRes.json());
      if (logsRes.ok) setLogs(await logsRes.json());
    } catch (err) {
      console.error('Failed to fetch dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch Pricing Data
  const fetchPricing = async () => {
    if (!token) return;
    setPricingLoading(true);
    try {
      const res = await apiFetch('/api/pricing', { headers: authHeaders });
      if (res.ok) {
        setPricingData(await res.json());
      }
    } catch (err) {
      console.error('Failed to fetch pricing:', err);
    } finally {
      setPricingLoading(false);
    }
  };

  const handleUpsertPricing = async (entry) => {
    setPricingError('');
    setPricingSuccess('');
    try {
      const res = await apiFetch('/api/pricing', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify(entry),
      });
      const data = await res.json();
      if (!res.ok) {
        setPricingError(data.error || 'Failed to save pricing');
      } else {
        setPricingSuccess(`Pricing for ${entry.model} saved successfully!`);
        setEditingPricing(null);
        setShowAddPricingForm(false);
        setNewPricing({ provider: 'groq', model: '', input_price_per_1k: '', output_price_per_1k: '' });
        fetchPricing();
        setTimeout(() => setPricingSuccess(''), 4000);
      }
    } catch (err) {
      setPricingError('Network error saving pricing');
    }
  };

  const handleDeletePricing = async (provider, model) => {
    setPricingError('');
    try {
      const res = await apiFetch(`/api/pricing/${encodeURIComponent(provider)}/${encodeURIComponent(model)}`, {
        method: 'DELETE',
        headers: authHeaders,
      });
      if (res.ok) {
        fetchPricing();
        setPricingSuccess(`Pricing for ${model} deleted.`);
        setTimeout(() => setPricingSuccess(''), 4000);
      } else {
        const d = await res.json();
        setPricingError(d.error || 'Failed to delete');
      }
    } catch (err) {
      setPricingError('Network error deleting pricing');
    }
  };

  const handleBackfill = async () => {
    setPricingError('');
    setPricingSuccess('');
    try {
      const res = await apiFetch('/api/pricing/backfill', {
        method: 'POST',
        headers: authHeaders,
      });
      const data = await res.json();
      if (!res.ok) {
        setPricingError(data.error || 'Backfill failed');
      } else {
        setPricingSuccess(data.message);
        fetchDashboardData(); // refresh spend numbers
        setTimeout(() => setPricingSuccess(''), 5000);
      }
    } catch (err) {
      setPricingError('Network error during backfill');
    }
  };

  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    if (!token) return;
    setRefreshing(true);
    setLoading(true);
    try {
      await Promise.all([
        fetchOrgs(),
        fetchProjects(),
        fetchDashboardData(),
        fetchPricing(),
      ]);
    } catch (err) {
      console.error('Failed to refresh data:', err);
    } finally {
      setTimeout(() => {
        setRefreshing(false);
        setLoading(false);
      }, 400);
    }
  };

  useEffect(() => {
    if (token) {
      fetchDashboardData();
      fetchPricing();
    }
  }, [token, selectedOrg, selectedProject]);

  // Route 1: Employee Invite Acceptance Page
  if (path.startsWith('/accept-invite')) {
    return (
      <div className="dashboard-container">
        <AcceptInvite />
      </div>
    );
  }

  // Route 2: Admin Email Verification Page (or if user not logged in)
  if (path.startsWith('/verify') || !token) {
    return (
      <div className="dashboard-container">
        <Auth onLoginSuccess={handleLoginSuccess} />
      </div>
    );
  }

  // Filter and Sort Logs
  const uniqueModels = ['ALL', ...Array.from(new Set(logs.map((l) => l.model)))];

  const filteredLogs = logs.filter((log) => {
    const searchLower = searchTerm.toLowerCase();
    const matchesSearch =
      log.team_name.toLowerCase().includes(searchLower) ||
      (log.member_email && log.member_email.toLowerCase().includes(searchLower)) ||
      log.provider.toLowerCase().includes(searchLower) ||
      log.model.toLowerCase().includes(searchLower);
    const matchesModel = selectedModel === 'ALL' || log.model === selectedModel;
    return matchesSearch && matchesModel;
  });

  const sortedLogs = [...filteredLogs].sort((a, b) => {
    let valA = a[sortField];
    let valB = b[sortField];

    if (valA === null || valA === undefined) valA = -1;
    if (valB === null || valB === undefined) valB = -1;

    if (typeof valA === 'string') {
      return sortOrder === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
    }
    return sortOrder === 'asc' ? valA - valB : valB - valA;
  });

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
  };

  const chartData = spendViewMode === 'team' ? teamSpend : memberSpend;
  const chartXKey = spendViewMode === 'team' ? 'team_name' : 'member_email';

  // Dynamic bar colors palette matching Canva reference image
  const barColors = ['#3b82f6', '#a855f7', '#f59e0b', '#facc15', '#f43f5e', '#ec4899', '#06b6d4', '#10b981'];

  return (
    <div className="app-layout">
      {/* Custom Left Sidebar */}
      <aside className={`custom-sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-header">
          {!sidebarCollapsed && (
            <span className="sidebar-brand-title">BillAI</span>
          )}
          <button
            className="sidebar-toggle-btn"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {sidebarCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>

        <nav className="sidebar-menu">
          <button
            className={`sidebar-item ${activeTab === 'dashboard' ? 'active' : ''}`}
            onClick={() => handleSetActiveTab('dashboard')}
            title="Spend Dashboard"
          >
            <PieChart size={20} />
            {!sidebarCollapsed && <span>Spend Dashboard</span>}
          </button>

          <button
            className={`sidebar-item ${activeTab === 'hierarchy' ? 'active' : ''}`}
            onClick={() => handleSetActiveTab('hierarchy')}
            title="Org's Hierarchy"
          >
            <Building2 size={20} />
            {!sidebarCollapsed && <span>Org&apos;s Hierarchy</span>}
          </button>

          <button
            className={`sidebar-item ${activeTab === 'pricing' ? 'active' : ''}`}
            onClick={() => handleSetActiveTab('pricing')}
            title="Pricing Config"
          >
            <DollarSign size={20} />
            {!sidebarCollapsed && <span>Pricing Config</span>}
          </button>
        </nav>

        {!sidebarCollapsed && (
          <div className="sidebar-org-section">
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>
              ACTIVE ORGANIZATION
            </span>
            <select
              className="select-filter"
              style={{ width: '100%', fontSize: '0.85rem', padding: '0.4rem 0.6rem' }}
              value={selectedOrg ? selectedOrg.id : ''}
              onChange={(e) => {
                const found = orgs.find((o) => o.id === e.target.value);
                if (found) setSelectedOrg(found);
              }}
            >
              {orgs.length === 0 ? (
                <option value="">No Organizations</option>
              ) : (
                orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))
              )}
            </select>
          </div>
        )}

        <div className="sidebar-footer">
          {user && !sidebarCollapsed && (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', padding: '0 0.25rem' }} title={user.email}>
              <User size={14} color="var(--accent-cyan)" style={{ display: 'inline', marginRight: '4px' }} />
              {user.email}
            </div>
          )}

          <button
            className="sidebar-item"
            style={{ padding: '0.5rem 0.75rem' }}
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Mode`}
          >
            {theme === 'dark' ? <Sun size={18} color="#facc15" /> : <Moon size={18} color="#38bdf8" />}
            {!sidebarCollapsed && <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>}
          </button>

          <button
            className="sidebar-item"
            style={{ padding: '0.5rem 0.75rem' }}
            onClick={handleRefresh}
            disabled={loading || refreshing}
            title="Refresh Data"
          >
            <RefreshCw size={18} className={refreshing ? 'spin' : ''} />
            {!sidebarCollapsed && <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>}
          </button>

          <button
            className="sidebar-item"
            style={{ padding: '0.5rem 0.75rem', color: 'var(--accent-red)' }}
            onClick={handleLogout}
            title="Log Out"
          >
            <LogOut size={18} />
            {!sidebarCollapsed && <span>Log Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="main-content">
        {/* Header Navigation Bar */}
        <header className="header" style={{ marginBottom: '1.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '2rem' }}>
            <h1 style={{ fontSize: '2.2rem', fontFamily: 'var(--font-display)', fontWeight: 700, color: 'var(--header-title-color)', letterSpacing: '-0.02em' }}>
              {activeTab === 'dashboard' ? 'Spend Dashboard' : activeTab === 'hierarchy' ? "Organization's Hierarchy" : 'Pricing Config'}
            </h1>
          </div>

          <div className="header-actions">
            <div className="canva-nav-bar">
              <button
                className={`canva-pill-btn ${activeTab === 'dashboard' ? 'active' : ''}`}
                onClick={() => handleSetActiveTab('dashboard')}
              >
                <PieChart size={16} /> Dashboard
              </button>

              <button
                className={`canva-pill-btn ${activeTab === 'hierarchy' ? 'active' : ''}`}
                onClick={() => handleSetActiveTab('hierarchy')}
              >
                <Building2 size={16} /> Hierarchy
              </button>

              <button
                className={`canva-pill-btn ${activeTab === 'pricing' ? 'active' : ''}`}
                onClick={() => handleSetActiveTab('pricing')}
              >
                <DollarSign size={16} /> Pricing
              </button>
            </div>
          </div>
        </header>

      {/* Main Content Area */}
      {activeTab === 'hierarchy' ? (
        <OrgManager
          token={token}
          orgs={orgs}
          setOrgs={setOrgs}
          selectedOrg={selectedOrg}
          setSelectedOrg={setSelectedOrg}
          projects={projects}
          setProjects={setProjects}
          selectedProject={selectedProject}
          setSelectedProject={setSelectedProject}
          onRefreshAll={fetchOrgs}
        />
      ) : activeTab === 'pricing' ? (
        /* ── Pricing Management Tab ── */
        <div style={{ maxWidth: '900px', margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem' }}>
            <div>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-main)', marginBottom: '0.25rem' }}>Model Pricing Configuration</h2>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)' }}>Set per-1K token prices for each model so BillAI can calculate accurate costs.</p>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <button
                onClick={handleBackfill}
                style={{ background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', color: '#34d399', borderRadius: '10px', padding: '0.55rem 1rem', fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                title="Calculate cost for existing logs that are missing a price"
              >
                ⚡ Backfill Past Costs
              </button>
              <button
                className="btn-primary"
                onClick={() => { setShowAddPricingForm(true); setEditingPricing(null); setPricingError(''); }}
                style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
              >
                <span style={{ fontSize: '1.2rem', lineHeight: 1 }}>+</span> Add Model Price
              </button>
            </div>
          </div>

          {pricingError && (
            <div style={{ background: 'rgba(239,68,68,0.12)', border: '1px solid rgba(239,68,68,0.3)', color: '#f87171', borderRadius: '10px', padding: '0.75rem 1rem', marginBottom: '1rem', fontSize: '0.875rem' }}>
              {pricingError}
            </div>
          )}
          {pricingSuccess && (
            <div style={{ background: 'rgba(16,185,129,0.12)', border: '1px solid rgba(16,185,129,0.3)', color: '#34d399', borderRadius: '10px', padding: '0.75rem 1rem', marginBottom: '1rem', fontSize: '0.875rem' }}>
              {pricingSuccess}
            </div>
          )}

          {/* Add / Edit form */}
          {(showAddPricingForm || editingPricing) && (
            <div style={{ background: 'var(--panel-bg)', border: '1px solid var(--panel-border)', borderRadius: '14px', padding: '1.5rem', marginBottom: '1.5rem' }}>
              <div style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1rem', color: 'var(--accent-cyan)' }}>
                {editingPricing ? `Edit: ${editingPricing.model}` : 'Add New Model Pricing'}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 1fr 1fr', gap: '0.75rem', alignItems: 'end' }}>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>PROVIDER</label>
                  <input
                    className="search-input"
                    placeholder="groq"
                    value={editingPricing ? editingPricing.provider : newPricing.provider}
                    onChange={(e) => editingPricing
                      ? setEditingPricing({ ...editingPricing, provider: e.target.value })
                      : setNewPricing({ ...newPricing, provider: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>MODEL NAME (exact match)</label>
                  <input
                    className="search-input"
                    placeholder="e.g. llama3-8b-8192"
                    value={editingPricing ? editingPricing.model : newPricing.model}
                    onChange={(e) => editingPricing
                      ? setEditingPricing({ ...editingPricing, model: e.target.value })
                      : setNewPricing({ ...newPricing, model: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>INPUT $/1K TOKENS</label>
                  <input
                    className="search-input"
                    type="number"
                    step="0.000001"
                    placeholder="0.00008"
                    value={editingPricing ? editingPricing.input_price_per_1k : newPricing.input_price_per_1k}
                    onChange={(e) => editingPricing
                      ? setEditingPricing({ ...editingPricing, input_price_per_1k: e.target.value })
                      : setNewPricing({ ...newPricing, input_price_per_1k: e.target.value })}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', display: 'block', marginBottom: '0.4rem' }}>OUTPUT $/1K TOKENS</label>
                  <input
                    className="search-input"
                    type="number"
                    step="0.000001"
                    placeholder="0.00008"
                    value={editingPricing ? editingPricing.output_price_per_1k : newPricing.output_price_per_1k}
                    onChange={(e) => editingPricing
                      ? setEditingPricing({ ...editingPricing, output_price_per_1k: e.target.value })
                      : setNewPricing({ ...newPricing, output_price_per_1k: e.target.value })}
                  />
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
                <button
                  className="btn-primary"
                  onClick={() => {
                    const entry = editingPricing || newPricing;
                    if (!entry.provider || !entry.model || entry.input_price_per_1k === '' || entry.output_price_per_1k === '') {
                      setPricingError('All fields are required.');
                      return;
                    }
                    handleUpsertPricing({
                      provider: entry.provider.trim().toLowerCase(),
                      model: entry.model.trim(),
                      input_price_per_1k: parseFloat(entry.input_price_per_1k),
                      output_price_per_1k: parseFloat(entry.output_price_per_1k),
                    });
                  }}
                >
                  {editingPricing ? 'Save Changes' : 'Add Pricing'}
                </button>
                <button
                  style={{ background: 'var(--panel-bg)', border: '1px solid var(--panel-border)', color: 'var(--text-muted)', borderRadius: '8px', padding: '0.5rem 1rem', cursor: 'pointer' }}
                  onClick={() => { setShowAddPricingForm(false); setEditingPricing(null); setPricingError(''); }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Pricing Table */}
          <div className="table-container">
            {pricingLoading ? (
              <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>Loading pricing data...</div>
            ) : pricingData.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
                <DollarSign size={36} style={{ marginBottom: '0.75rem', opacity: 0.4 }} />
                <div style={{ fontWeight: 600, marginBottom: '0.5rem' }}>No pricing configured</div>
                <div style={{ fontSize: '0.875rem' }}>Add model pricing so BillAI can calculate API costs.</div>
              </div>
            ) : (
              <table className="logs-table" style={{ width: '100%' }}>
                <thead>
                  <tr>
                    <th>Provider</th>
                    <th>Model</th>
                    <th>Input $/1K Tokens</th>
                    <th>Output $/1K Tokens</th>
                    <th>Last Updated</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pricingData.map((row) => (
                    <tr key={`${row.provider}-${row.model}`}>
                      <td>
                        <span style={{ textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent-cyan)', background: 'rgba(56,189,248,0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
                          {row.provider}
                        </span>
                      </td>
                      <td className="mono" style={{ fontWeight: 600 }}>{row.model}</td>
                      <td className="mono">${parseFloat(row.input_price_per_1k).toFixed(6)}</td>
                      <td className="mono">${parseFloat(row.output_price_per_1k).toFixed(6)}</td>
                      <td className="mono" style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                        {new Date(row.updated_at).toLocaleDateString()}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button
                            onClick={() => { setEditingPricing({ ...row }); setShowAddPricingForm(false); setPricingError(''); }}
                            style={{ background: 'rgba(56,189,248,0.1)', border: '1px solid rgba(56,189,248,0.2)', color: 'var(--accent-cyan)', borderRadius: '6px', padding: '0.25rem 0.6rem', cursor: 'pointer', fontSize: '0.8rem' }}
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleDeletePricing(row.provider, row.model)}
                            style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.2)', color: '#f87171', borderRadius: '6px', padding: '0.25rem 0.6rem', cursor: 'pointer', fontSize: '0.8rem' }}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div style={{ marginTop: '1.5rem', background: 'rgba(56,189,248,0.06)', border: '1px solid rgba(56,189,248,0.15)', borderRadius: '12px', padding: '1rem 1.25rem' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--accent-cyan)', marginBottom: '0.5rem' }}>💡 HOW PRICING WORKS</div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
              BillAI calculates cost as: <code style={{ background: 'var(--panel-bg)', padding: '0.1rem 0.4rem', borderRadius: '4px', color: 'var(--text-main)' }}>(input_tokens / 1000) × input_$/1K + (output_tokens / 1000) × output_$/1K</code>.<br />
              The <strong>model name must exactly match</strong> what the API returns in its response (e.g. <code style={{ background: 'var(--panel-bg)', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>llama3-8b-8192</code>).<br />
              Requests without a matching price entry will show <code style={{ background: 'var(--panel-bg)', padding: '0.1rem 0.4rem', borderRadius: '4px' }}>—</code> in the cost column.
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Org / Project Context Filter Bar */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: 'var(--panel-bg)',
              border: '1px solid var(--panel-border)',
              borderRadius: '12px',
              padding: '0.85rem 1.25rem',
              marginBottom: '1.5rem',
              flexWrap: 'wrap',
              gap: '1rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-muted)', letterSpacing: '0.05em' }}>
                PROJECT FILTER:
              </span>

              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="custom-dropdown-trigger"
                  onClick={() => setProjectDropdownOpen(!projectDropdownOpen)}
                >
                  <Folder size={16} color="var(--accent-cyan)" />
                  <span>
                    {selectedProject
                      ? selectedProject.name
                      : `All Projects in ${selectedOrg ? selectedOrg.name : 'Organization'}`}
                  </span>
                  <ChevronDown
                    size={16}
                    color="var(--text-muted)"
                    style={{
                      transition: 'transform 0.2s ease',
                      transform: projectDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    }}
                  />
                </button>

                {projectDropdownOpen && (
                  <>
                    <div
                      style={{ position: 'fixed', inset: 0, zIndex: 99 }}
                      onClick={() => setProjectDropdownOpen(false)}
                    />
                    <div className="custom-dropdown-menu">
                      <div className="dropdown-menu-header">SELECT PROJECT</div>

                      <div
                        className={`dropdown-menu-item ${!selectedProject ? 'active' : ''}`}
                        onClick={() => {
                          setSelectedProject(null);
                          setProjectDropdownOpen(false);
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                          <Layers size={16} />
                          <span>All Projects in {selectedOrg ? selectedOrg.name : 'Organization'}</span>
                        </div>
                        {!selectedProject && <Check size={16} color="var(--accent-cyan)" />}
                      </div>

                      {projects.map((p) => {
                        const isSelected = selectedProject?.id === p.id;
                        return (
                          <div
                            key={p.id}
                            className={`dropdown-menu-item ${isSelected ? 'active' : ''}`}
                            onClick={() => {
                              setSelectedProject(p);
                              setProjectDropdownOpen(false);
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                              <Folder size={16} />
                              <span>{p.name}</span>
                            </div>
                            {isSelected && <Check size={16} color="var(--accent-cyan)" />}
                          </div>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            </div>

            <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Viewing spend for:{' '}
              <strong style={{ color: 'var(--accent-cyan)' }}>
                {selectedProject ? selectedProject.name : selectedOrg ? `${selectedOrg.name} (All Projects)` : 'All Organizations'}
              </strong>
            </div>
          </div>

          {/* Summary Cards with Prominent Token & Spend Metrics */}
          <div className="stats-grid">
            <div className="stat-card">
              <div className="stat-label">Total Spend (USD)</div>
              <div className="stat-value mono" style={{ color: 'var(--accent-cyan)' }}>
                ${(summary.total_spend_this_month || 0).toFixed(6)}
              </div>
              <div className="stat-meta">
                <DollarSign size={14} /> Aggregate cost across all employees
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-label">Total Tokens Tracked</div>
              <div className="stat-value mono" style={{ color: 'var(--accent-purple)' }}>
                {(summary.total_tokens || 0).toLocaleString()}
              </div>
              <div className="stat-meta">
                <Zap size={14} /> Combined input + output token volume
              </div>
            </div>

            <div className="stat-card">
              <div className="stat-label">Input / Output Breakdown</div>
              <div style={{ display: 'flex', gap: '1.25rem', marginTop: '0.25rem', marginBottom: '0.25rem' }}>
                <div>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', fontWeight: 600 }}>INPUT TOKENS</span>
                  <span className="stat-value mono" style={{ fontSize: '1.3rem', color: 'var(--accent-cyan)' }}>
                    {(summary.total_input_tokens || 0).toLocaleString()}
                  </span>
                </div>
                <div style={{ borderLeft: '1px solid var(--panel-border)', paddingLeft: '1.25rem' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', fontWeight: 600 }}>OUTPUT TOKENS</span>
                  <span className="stat-value mono" style={{ fontSize: '1.3rem', color: 'var(--accent-green)' }}>
                    {(summary.total_output_tokens || 0).toLocaleString()}
                  </span>
                </div>
              </div>
              <div className="stat-meta">
                <Hash size={14} /> Token volume split
              </div>
            </div>

            <div className={`stat-card ${summary.missing_pricing_count > 0 ? 'warning-card' : ''}`}>
              <div className="stat-label">Total Proxied Requests</div>
              <div className="stat-value mono" style={{ color: summary.missing_pricing_count > 0 ? 'var(--accent-orange)' : 'var(--text-main)' }}>
                {(summary.total_requests || 0).toLocaleString()}
              </div>
              <div className="stat-meta">
                {summary.missing_pricing_count > 0 ? (
                  <span style={{ color: 'var(--accent-orange)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <AlertTriangle size={14} /> {summary.missing_pricing_count} unpriced logs
                  </span>
                ) : (
                  <>
                    <Activity size={14} /> Total gateway requests processed
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Usage & Token Breakdown Section */}
          <div className="chart-section">
            <div className="section-title">
              <span style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                Usage & Spend Breakdown ({spendViewMode === 'employee' ? 'Per-Employee Breakdown' : 'Team-Level Rollup'})
              </span>
              <div className="view-toggle">
                <button
                  className={`toggle-btn ${spendViewMode === 'employee' ? 'active' : ''}`}
                  onClick={() => setSpendViewMode('employee')}
                >
                  Per-Employee
                </button>
                <button
                  className={`toggle-btn ${spendViewMode === 'team' ? 'active' : ''}`}
                  onClick={() => setSpendViewMode('team')}
                >
                  Team View
                </button>
              </div>
            </div>

            {chartData.length === 0 ? (
              <div className="canva-empty-state" style={{ padding: '2.5rem 1rem', background: 'transparent', border: '1px dashed #30363d' }}>
                <Activity size={36} color="var(--text-muted)" style={{ marginBottom: '0.75rem' }} />
                <div className="canva-empty-title">No Usage Logs Recorded</div>
                <div className="canva-empty-desc">
                  No requests have been routed through the BillAI Gateway for this project yet. Send LLM requests using your team member API keys to track live usage.
                </div>
              </div>
            ) : (
              <>
                <div style={{ width: '100%', height: 320 }}>
                  <ResponsiveContainer>
                    <BarChart data={chartData} margin={{ top: 20, right: 30, left: 35, bottom: 25 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--panel-border)" vertical={false} />
                      <XAxis
                        dataKey={chartXKey}
                        stroke="var(--text-muted)"
                        tick={{ fill: 'var(--text-main)', fontSize: 12, fontWeight: 600 }}
                        dy={10}
                      />
                      <YAxis
                        width={100}
                        stroke="var(--text-muted)"
                        tick={{ fill: 'var(--text-muted)', fontSize: 12, fontWeight: 500 }}
                        tickFormatter={(val) => `$${val}`}
                      />
                      <Tooltip
                        content={({ active, payload, label }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            return (
                              <div
                                style={{
                                  backgroundColor: 'var(--panel-bg)',
                                  border: '1px solid var(--panel-border)',
                                  borderRadius: '10px',
                                  padding: '0.75rem 1rem',
                                  color: 'var(--text-main)',
                                  boxShadow: '0 8px 24px rgba(0, 0, 0, 0.4)',
                                }}
                              >
                                <div style={{ color: 'var(--accent-cyan)', fontWeight: 700, fontSize: '0.95rem', marginBottom: '0.4rem' }}>
                                  {label}
                                </div>
                                {data.team_name && spendViewMode === 'employee' && (
                                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>
                                    Team: <strong style={{ color: 'var(--text-main)' }}>{data.team_name}</strong>
                                  </div>
                                )}
                                <div style={{ fontSize: '0.85rem', marginBottom: '0.2rem' }}>
                                  <strong>Total Tokens:</strong> {(data.total_tokens || 0).toLocaleString()}
                                </div>
                                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>
                                  (In: {(data.total_input_tokens || 0).toLocaleString()} | Out: {(data.total_output_tokens || 0).toLocaleString()})
                                </div>
                                <div style={{ fontSize: '0.85rem', marginBottom: '0.2rem' }}>
                                  <strong>Total Cost:</strong> ${parseFloat(data.total_spend || 0).toFixed(6)}
                                </div>
                                <div style={{ fontSize: '0.85rem' }}>
                                  <strong>Requests:</strong> {data.request_count || 0}
                                </div>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="total_spend" radius={[12, 12, 0, 0]}>
                        {chartData.map((entry, index) => (
                          <Cell
                            key={`cell-${index}`}
                            fill={barColors[index % barColors.length]}
                          />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {/* Per-Employee / Team Breakdown Table */}
                <div style={{ marginTop: '2rem', borderTop: '1px solid var(--panel-border)', paddingTop: '1.25rem' }}>
                  <div style={{ fontSize: '1rem', fontWeight: 700, marginBottom: '1rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Users size={18} color="var(--accent-cyan)" />
                    {spendViewMode === 'employee' ? 'Per-Employee Usage Ranking' : 'Team Usage Rollup'}
                  </div>
                  <div className="table-container">
                    <table className="logs-table" style={{ width: '100%' }}>
                      <thead>
                        <tr>
                          {spendViewMode === 'employee' ? (
                            <>
                              <th>Employee Email</th>
                              <th>Team Label</th>
                            </>
                          ) : (
                            <th>Team Name</th>
                          )}
                          <th>Input Tokens</th>
                          <th>Output Tokens</th>
                          <th style={{ color: 'var(--accent-cyan)' }}>Total Tokens</th>
                          <th>Cost (USD)</th>
                          <th>Requests</th>
                        </tr>
                      </thead>
                      <tbody>
                        {chartData.map((item, idx) => (
                          <tr key={item.member_id || item.team_id || idx}>
                            {spendViewMode === 'employee' ? (
                              <>
                                <td style={{ fontWeight: 600, color: 'var(--accent-cyan)' }}>
                                  {item.member_email}
                                </td>
                                <td>
                                  <span
                                    className="status-badge"
                                    style={{
                                      background: 'rgba(56, 189, 248, 0.1)',
                                      color: 'var(--accent-cyan)',
                                      border: '1px solid rgba(56, 189, 248, 0.2)',
                                      padding: '0.2rem 0.6rem',
                                      fontSize: '0.75rem',
                                      fontWeight: 600,
                                    }}
                                  >
                                    {item.team_name}
                                  </span>
                                </td>
                              </>
                            ) : (
                              <td style={{ fontWeight: 600 }}>{item.team_name}</td>
                            )}
                            <td className="mono">{(item.total_input_tokens || 0).toLocaleString()}</td>
                            <td className="mono">{(item.total_output_tokens || 0).toLocaleString()}</td>
                            <td className="mono" style={{ fontWeight: 700, color: 'var(--accent-cyan)' }}>
                              {(item.total_tokens || 0).toLocaleString()}
                            </td>
                            <td className="mono" style={{ fontWeight: 600 }}>
                              ${parseFloat(item.total_spend || 0).toFixed(6)}
                            </td>
                            <td className="mono">{item.request_count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Raw Usage Logs Table Section */}
          <div className="table-section">
            <div className="section-title">
              <span style={{ fontSize: '1.4rem', fontFamily: 'var(--font-display)', fontWeight: 700 }}>Raw Usage Logs</span>
            </div>

            {/* Table Search and Filters */}
            <div className="table-controls">
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1 }}>
                <Search size={16} color="var(--text-muted)" />
                <input
                  type="text"
                  placeholder="Search team, employee email, provider, or model..."
                  className="search-input"
                  style={{ width: '100%' }}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Filter size={16} color="var(--text-muted)" />
                <select
                  className="select-filter"
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                >
                  {uniqueModels.map((m) => (
                    <option key={m} value={m}>
                      {m === 'ALL' ? 'All Models' : m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Logs Table */}
            <div className="table-container">
              <table className="logs-table">
                <thead>
                  <tr>
                    <th onClick={() => handleSort('created_at')}>
                      Date & Time <ArrowUpDown size={12} />
                    </th>
                    <th onClick={() => handleSort('team_name')}>
                      Team <ArrowUpDown size={12} />
                    </th>
                    <th onClick={() => handleSort('member_email')}>
                      Employee Email <ArrowUpDown size={12} />
                    </th>
                    <th onClick={() => handleSort('provider')}>Provider</th>
                    <th onClick={() => handleSort('model')}>Model</th>
                    <th onClick={() => handleSort('input_tokens')}>
                      Input Tokens <ArrowUpDown size={12} />
                    </th>
                    <th onClick={() => handleSort('output_tokens')}>
                      Output Tokens <ArrowUpDown size={12} />
                    </th>
                    <th onClick={() => handleSort('cost_usd')}>
                      Cost (USD) <ArrowUpDown size={12} />
                    </th>
                    <th onClick={() => handleSort('latency_ms')}>
                      Latency <ArrowUpDown size={12} />
                    </th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedLogs.length === 0 ? (
                    <tr>
                      <td colSpan="10" style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
                        No usage logs found matching filters.
                      </td>
                    </tr>
                  ) : (
                    sortedLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="mono" style={{ color: 'var(--text-muted)' }}>
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td style={{ fontWeight: 600 }}>{log.team_name}</td>
                        <td style={{ color: 'var(--accent-cyan)' }}>{log.member_email}</td>
                        <td>
                          <span style={{ textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 600, color: 'var(--accent-cyan)' }}>
                            {log.provider}
                          </span>
                        </td>
                        <td className="mono">{log.model}</td>
                        <td className="mono">{log.input_tokens.toLocaleString()}</td>
                        <td className="mono">{log.output_tokens.toLocaleString()}</td>
                        <td className="mono" style={{ fontWeight: 600 }}>
                          {log.cost_usd === null || log.cost_usd === undefined ? (
                            <span className="null-cost">—</span>
                          ) : (
                            `$${log.cost_usd.toFixed(6)}`
                          )}
                        </td>
                        <td className="mono">{log.latency_ms} ms</td>
                        <td>
                          <span className={`status-badge ${log.status_code === 200 ? 'status-200' : 'status-error'}`}>
                            {log.status_code}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
      </main>
    </div>
  );
}
