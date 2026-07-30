import { useState, useEffect, useCallback } from 'react';

const PIN = '1504';
const PIN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function isPinVerified() {
  const stored = localStorage.getItem('ph_pin_verified');
  if (!stored) return false;
  try {
    const { ts } = JSON.parse(stored);
    return Date.now() - ts < PIN_TTL_MS;
  } catch { return false; }
}

function savePinVerified() {
  localStorage.setItem('ph_pin_verified', JSON.stringify({ ts: Date.now() }));
}

function clearPinVerified() {
  localStorage.removeItem('ph_pin_verified');
}

// ---- Hidden Companies (per-device, localStorage) ----
function getHiddenCompanyIds() {
  try {
    return JSON.parse(localStorage.getItem('ph_hidden_companies') || '[]');
  } catch { return []; }
}

function toggleHiddenCompany(id) {
  const ids = getHiddenCompanyIds();
  const next = ids.includes(id) ? ids.filter(i => i !== id) : [...ids, id];
  localStorage.setItem('ph_hidden_companies', JSON.stringify(next));
  return next;
}

function App() {
  const [tab, setTab] = useState('dashboard');
  const [companies, setCompanies] = useState([]);
  const [rounds, setRounds] = useState([]);
  const [stats, setStats] = useState({});
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(isPinVerified());
  const [selectedCompanyId, setSelectedCompanyId] = useState(null);
  const [hiddenIds, setHiddenIds] = useState(getHiddenCompanyIds());

  const handleToggleHide = useCallback((id) => {
    const next = toggleHiddenCompany(id);
    setHiddenIds(next);
  }, []);

  const fetchData = useCallback(async () => {
    try {
      const [cRes, rRes, sRes, lRes] = await Promise.all([
        fetch('/api/companies'),
        fetch('/api/rounds'),
        fetch('/api/stats'),
        fetch('/api/logs'),
      ]);
      setCompanies(await cRes.json());
      setRounds(await rRes.json());
      setStats(await sRes.json());
      setLogs(await lRes.json());
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Browser history management for mobile back button
  const changeTab = useCallback((newTab) => {
    setTab(prev => {
      if (prev !== newTab) {
        history.pushState({ tab: newTab }, '', '');
      }
      return newTab;
    });
  }, []);

  useEffect(() => {
    // Set initial history state
    history.replaceState({ tab: 'dashboard' }, '', '');

    const handlePopState = (e) => {
      if (e.state && e.state.tab) {
        setTab(e.state.tab);
        if (e.state.companyId) setSelectedCompanyId(e.state.companyId);
      } else {
        setTab('dashboard');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateToCompany = useCallback((id) => {
    setSelectedCompanyId(id);
    setTab('company-detail');
    history.pushState({ tab: 'company-detail', companyId: id }, '', '');
  }, []);

  const handleAdminLogin = () => {
    savePinVerified();
    setIsAdmin(true);
  };

  const handleAdminLogout = () => {
    clearPinVerified();
    setIsAdmin(false);
  };

  // Filter out hidden companies' rounds for Dashboard & Calendar
  const hiddenSet = new Set(hiddenIds);
  const visibleRounds = rounds.filter(r => !hiddenSet.has(r.company_id));
  const visibleCompanies = companies.filter(c => !hiddenSet.has(c.id || c._id));

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900">
      <Header tab={tab} setTab={changeTab} stats={stats} isAdmin={isAdmin} onAdminLogin={handleAdminLogin} onAdminLogout={handleAdminLogout} />
      <main className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-8 pb-20 lg:pb-8">
        {loading ? <Loading /> : (
          <>
            {tab === 'dashboard' && <Dashboard stats={stats} rounds={visibleRounds} companies={visibleCompanies} onRefresh={fetchData} setTab={changeTab} navigateToCompany={navigateToCompany} />}
            {tab === 'companies' && <CompanyList companies={companies} onRefresh={fetchData} setTab={changeTab} isAdmin={isAdmin} navigateToCompany={navigateToCompany} hiddenIds={hiddenIds} onToggleHide={handleToggleHide} />}
            {tab === 'calendar' && <CalendarView rounds={visibleRounds} companies={visibleCompanies} navigateToCompany={navigateToCompany} />}
            {tab === 'logs' && <LogsView logs={logs} onRefresh={fetchData} companies={companies} navigateToCompany={navigateToCompany} />}
            {tab === 'company-detail' && <CompanyDetail companies={companies} rounds={rounds} onRefresh={fetchData} setTab={changeTab} isAdmin={isAdmin} selectedCompanyId={selectedCompanyId} hiddenIds={hiddenIds} onToggleHide={handleToggleHide} />}
          </>
        )}
      </main>
      <MobileNav tab={tab} setTab={changeTab} />
    </div>
  );
}

function Loading() {
  return (
    <div className="flex items-center justify-center h-80">
      <div className="w-8 h-8 border-2 border-gray-200 border-t-indigo-500 rounded-full animate-spin"></div>
    </div>
  );
}

/* ─────────── PIN MODAL ─────────── */

function PinModal({ onSuccess, onClose }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [shake, setShake] = useState(false);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (pin === PIN) {
      onSuccess();
      onClose();
    } else {
      setError('Incorrect PIN');
      setShake(true);
      setTimeout(() => setShake(false), 500);
      setPin('');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/30 backdrop-blur-sm flex items-center justify-center z-[100] p-4" onClick={onClose}>
      <div className={`bg-white rounded-2xl shadow-xl w-full max-w-xs p-6 border border-gray-100 transition-transform ${shake ? 'animate-shake' : ''}`} onClick={e => e.stopPropagation()}>
        <div className="text-center mb-5">
          <div className="w-14 h-14 bg-gradient-to-br from-indigo-500 to-violet-500 rounded-2xl flex items-center justify-center text-white text-xl mx-auto mb-3 shadow-lg">
            <svg className="w-7 h-7" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
          </div>
          <h3 className="text-base font-semibold text-gray-800">Enter Admin PIN</h3>
          <p className="text-xs text-gray-400 mt-1">Required to make changes</p>
        </div>
        <form onSubmit={handleSubmit}>
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]*"
            maxLength={6}
            value={pin}
            onChange={e => { setPin(e.target.value); setError(''); }}
            placeholder="••••"
            autoFocus
            className="w-full text-center text-2xl tracking-[0.5em] px-3 py-3 bg-gray-50 border border-gray-200 rounded-xl text-gray-700 placeholder-gray-300 focus:outline-none focus:border-indigo-400 focus:bg-white transition-colors"
          />
          {error && <p className="text-red-400 text-xs text-center mt-2">{error}</p>}
          <button type="submit" className="w-full mt-4 py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-medium rounded-xl shadow-sm hover:shadow transition-all duration-200">Unlock</button>
        </form>
      </div>
    </div>
  );
}

/* ─────────── HEADER ─────────── */

function Header({ tab, setTab, stats, isAdmin, onAdminLogin, onAdminLogout }) {
  const [showPin, setShowPin] = useState(false);
  const navItems = [
    { key: 'dashboard', label: 'Dashboard' },
    { key: 'companies', label: 'Companies' },
    { key: 'calendar', label: 'Calendar' },
    { key: 'logs', label: 'Logs' },
  ];

  return (
    <>
      <header className="bg-white/80 backdrop-blur-lg border-b border-gray-200/60 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-3 sm:px-6">
          <div className="flex items-center justify-between h-14 sm:h-16">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className="w-8 h-8 bg-gradient-to-br from-indigo-500 to-violet-500 rounded-lg flex items-center justify-center text-white text-xs font-bold shadow-sm">PS</div>
              <h1 className="text-sm sm:text-base font-semibold text-gray-800 tracking-tight">Placement<span className="text-indigo-500">Hub</span></h1>
              <span className="bg-indigo-50 text-indigo-600 text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full font-medium border border-indigo-100/50">{stats.totalCompanies || 0}</span>
            </div>
            {/* Desktop nav */}
            <nav className="hidden md:flex gap-1 p-0.5 bg-gray-100/80 rounded-xl">
              {navItems.map(t => (
                <button key={t.key} onClick={() => setTab(t.key)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 ${tab === t.key || (tab === 'company-detail' && t.key === 'companies') ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                  {t.label}
                </button>
              ))}
            </nav>
            {/* Admin toggle */}
            <button
              onClick={() => isAdmin ? onAdminLogout() : setShowPin(true)}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-all duration-200 border ${
                isAdmin
                  ? 'bg-emerald-50 text-emerald-600 border-emerald-200 hover:bg-emerald-100'
                  : 'bg-gray-50 text-gray-400 border-gray-200 hover:bg-gray-100 hover:text-gray-600'
              }`}
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                {isAdmin
                  ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 11V7a4 4 0 118 0m-4 8v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2z" />
                  : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                }
              </svg>
              <span className="hidden sm:inline">{isAdmin ? 'Admin' : 'Lock'}</span>
            </button>
          </div>
        </div>
      </header>
      {showPin && <PinModal onSuccess={onAdminLogin} onClose={() => setShowPin(false)} />}
    </>
  );
}

/* ─────────── MOBILE BOTTOM NAV ─────────── */

function MobileNav({ tab, setTab }) {
  const items = [
    { key: 'dashboard', label: 'Home', icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></svg> },
    { key: 'companies', label: 'Companies', icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" /></svg> },
    { key: 'calendar', label: 'Calendar', icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg> },
    { key: 'logs', label: 'Logs', icon: <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></svg> },
  ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur-lg border-t border-gray-200/60 z-50 safe-area-bottom">
      <div className="flex items-center justify-around h-14 px-2">
        {items.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-lg transition-all duration-200 ${
              tab === t.key || (tab === 'company-detail' && t.key === 'companies')
                ? 'text-indigo-600'
                : 'text-gray-400'
            }`}>
            {t.icon}
            <span className="text-[10px] font-medium">{t.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}

/* ─────────── DASHBOARD ─────────── */

function Dashboard({ stats, rounds, companies, onRefresh, setTab, navigateToCompany }) {
  const today = new Date().toISOString().slice(0,10);
  const upcoming = rounds.filter(r => r.status === 'scheduled' && r.date && r.date >= today).slice(0,5);

  const statCards = [
    { label: 'Companies', value: stats.totalCompanies, color: 'from-indigo-500 to-violet-500' },
    { label: 'Total Rounds', value: stats.totalRounds, color: 'from-rose-400 to-pink-500' },
    { label: 'Upcoming', value: stats.upcomingRounds, color: 'from-emerald-400 to-teal-500' },
    { label: 'Rounds Done', value: stats.completedRounds, color: 'from-sky-400 to-blue-500' },
    { label: 'TBD Rounds', value: stats.notAnnounced, color: 'from-amber-400 to-orange-500' },
  ];
  const companyStatCards = [
    { label: 'Yet to Start', value: stats.yetToStart, color: 'from-gray-400 to-gray-500' },
    { label: 'Active', value: stats.active, color: 'from-emerald-400 to-teal-500' },
    { label: 'Completed', value: stats.completedCompanies, color: 'from-sky-400 to-blue-500' },
  ];

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-gray-800">Overview</h2>
          <p className="text-xs sm:text-sm text-gray-400 mt-0.5">Placement season at a glance</p>
        </div>
        <button onClick={onRefresh} className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-500 hover:text-gray-700 bg-white border border-gray-200 rounded-lg hover:border-gray-300 transition-all duration-200">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* Horizontal scroll on mobile, grid on desktop */}
      <div className="flex gap-3 overflow-x-auto pb-1 sm:pb-0 sm:grid sm:grid-cols-5 sm:overflow-visible scrollbar-hide">
        {statCards.map(s => (
          <div key={s.label} className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4 hover:shadow-sm transition-all duration-200 min-w-[140px] sm:min-w-0 flex-shrink-0 sm:flex-shrink">
            <div className="flex items-center gap-2 sm:gap-3">
              <div className={`w-9 h-9 sm:w-10 sm:h-10 bg-gradient-to-br ${s.color} rounded-lg flex items-center justify-center text-white text-sm font-bold shadow-sm`}>
                {s.value || 0}
              </div>
              <span className="text-xs sm:text-sm text-gray-500">{s.label}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        {companyStatCards.map(s => (
          <div key={s.label} className="bg-white rounded-xl border border-gray-100 p-2.5 sm:p-3 hover:shadow-sm transition-all duration-200">
            <div className="flex items-center gap-2">
              <div className={`w-7 h-7 sm:w-8 sm:h-8 bg-gradient-to-br ${s.color} rounded-lg flex items-center justify-center text-white text-[10px] sm:text-xs font-bold shadow-sm`}>{s.value || 0}</div>
              <span className="text-[10px] sm:text-xs text-gray-500">{s.label}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        <div className="bg-white rounded-xl border border-gray-100 p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-3 sm:mb-4 flex items-center gap-2">
            <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full"></span>
            Upcoming Rounds
          </h3>
          {upcoming.length === 0 ? (
            <div className="text-center py-8 sm:py-10">
              <p className="text-2xl text-gray-200 mb-2">~</p>
              <p className="text-sm text-gray-400">No upcoming rounds</p>
              <button onClick={() => setTab('companies')} className="mt-2 text-xs text-indigo-500 hover:text-indigo-600">Add rounds →</button>
            </div>
          ) : (
            <div className="space-y-2">
              {upcoming.map(r => (
                <div key={r.id} onClick={() => r.company_id && navigateToCompany(r.company_id)} className="flex items-center gap-2 sm:gap-3 p-2.5 sm:p-3 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors">
                  <Countdown date={r.date} time={r.time} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{r.company_name}</p>
                    <p className="text-[11px] sm:text-xs text-gray-400 truncate">{r.name} &middot; {formatDate(r.date)} {r.time}</p>
                  </div>
                  <span className="text-[10px] sm:text-[11px] text-gray-400 bg-white px-1.5 sm:px-2 py-0.5 rounded border border-gray-100 hidden sm:inline">{r.venue || 'TBD'}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-gray-100 p-4 sm:p-5">
          <h3 className="text-sm font-semibold text-gray-700 mb-3 sm:mb-4 flex items-center gap-2">
            <span className="w-1.5 h-1.5 bg-indigo-400 rounded-full"></span>
            Companies
          </h3>
          {companies.length === 0 ? (
            <div className="text-center py-8 sm:py-10">
              <p className="text-2xl text-gray-200 mb-2">~</p>
              <p className="text-sm text-gray-400">No companies yet</p>
              <button onClick={() => setTab('companies')} className="mt-2 text-xs text-indigo-500 hover:text-indigo-600">Add your first →</button>
            </div>
          ) : (
            <div className="space-y-1">
              {companies.slice(0,5).map(c => (
                <button key={c.id} onClick={() => navigateToCompany(c.id)}
                  className="w-full flex items-center gap-2 sm:gap-3 p-2 sm:p-2.5 rounded-lg hover:bg-gray-50 text-left transition-all duration-150 group">
                  <div className="w-8 h-8 bg-gradient-to-br from-indigo-400 to-violet-400 rounded-lg flex items-center justify-center text-xs font-bold text-white shadow-sm flex-shrink-0">{c.name[0]}</div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-700 group-hover:text-indigo-600 transition-colors truncate">{c.name}</p>
                    <p className="text-[11px] sm:text-xs text-gray-400 truncate">{c.role || 'No role'} &middot; {c.round_count || 0} rds</p>
                  </div>
                  <CompanyStatusBadge status={c.status} />
                </button>
              ))}
              {companies.length > 5 && <p className="text-xs text-center text-gray-400 mt-2">+{companies.length - 5} more</p>}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-3 sm:mb-4 flex items-center gap-2">
          <span className="w-1.5 h-1.5 bg-rose-400 rounded-full"></span>
          Activity
        </h3>
        {rounds.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-6">No activity yet</p>
        ) : (
          <div className="space-y-1">
            {rounds.slice(0, 8).map(r => (
              <div key={r.id} onClick={() => r.company_id && navigateToCompany(r.company_id)} className="flex items-center gap-2 sm:gap-3 text-sm py-2 sm:py-2.5 border-b border-gray-50 last:border-0 cursor-pointer hover:bg-gray-50 rounded-lg px-1 -mx-1 transition-colors">
                <StatusBadge status={r.status} />
                <div className="flex-1 min-w-0">
                  <span className="font-medium text-gray-700 truncate hover:text-indigo-600 transition-colors block">{r.company_name}</span>
                  <span className="text-[11px] sm:text-xs text-gray-400 truncate block">{r.name}</span>
                </div>
                <span className="text-gray-300 ml-auto text-[11px] sm:text-xs whitespace-nowrap flex-shrink-0">{r.date ? formatDate(r.date) : 'TBD'} {r.time || ''}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─────────── COMPANY LIST ─────────── */

function CompanyList({ companies, onRefresh, setTab, isAdmin, navigateToCompany, hiddenIds, onToggleHide }) {
  const hiddenSet = new Set(hiddenIds || []);
  const [showForm, setShowForm] = useState(false);
  const [editCompany, setEditCompany] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [showPinForAction, setShowPinForAction] = useState(null);

  const filtered = companies.filter(c => {
    const match = c.name.toLowerCase().includes(search.toLowerCase()) || c.role.toLowerCase().includes(search.toLowerCase());
    if (filter === 'yet_to_start') return match && c.status === 'yet_to_start';
    if (filter === 'active') return match && c.status === 'active';
    if (filter === 'completed') return match && c.status === 'completed';
    return match;
  });

  const handleAdminAction = (action) => {
    if (isPinVerified()) {
      action();
    } else {
      setShowPinForAction(() => action);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-gray-800">Companies</h2>
          <p className="text-xs sm:text-sm text-gray-400 mt-0.5">{companies.length} registered</p>
        </div>
        {isAdmin && (
          <button onClick={() => handleAdminAction(() => { setEditCompany(null); setShowForm(true); })}
            className="flex items-center gap-1.5 px-3 sm:px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-medium rounded-lg shadow-sm hover:shadow transition-all duration-200">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
            Add
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-3 bg-white rounded-xl border border-gray-100 p-2.5 sm:p-3">
        <div className="relative flex-1">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          <input type="text" placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-100 rounded-lg text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:border-indigo-300 focus:bg-white transition-colors" />
        </div>
        <select value={filter} onChange={e => setFilter(e.target.value)}
          className="px-3 py-2 bg-gray-50 border border-gray-100 rounded-lg text-sm text-gray-600 focus:outline-none focus:border-indigo-300 focus:bg-white transition-colors cursor-pointer">
          <option value="all">All</option>
          <option value="yet_to_start">Yet to Start</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-12 sm:p-16 text-center">
          <p className="text-3xl text-gray-200 mb-3">~</p>
          <p className="text-gray-400 mb-2">No companies found</p>
          {isAdmin && <button onClick={() => handleAdminAction(() => { setEditCompany(null); setShowForm(true); })} className="text-sm text-indigo-500 hover:text-indigo-600">Add one →</button>}
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map(c => (
            <div key={c.id} onClick={() => navigateToCompany(c.id)}
              className={`bg-white rounded-xl border p-3 sm:p-4 hover:shadow-sm transition-all duration-200 group cursor-pointer ${hiddenSet.has(c.id) ? 'border-orange-200/60 opacity-60' : 'border-gray-100 hover:border-indigo-200'}`}>
              <div className="flex items-start justify-between mb-2 sm:mb-3">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
                  <div className={`w-9 h-9 sm:w-10 sm:h-10 bg-gradient-to-br ${hiddenSet.has(c.id) ? 'from-gray-300 to-gray-400' : 'from-indigo-400 to-violet-400'} rounded-xl flex items-center justify-center text-white font-bold text-sm shadow-sm flex-shrink-0`}>{c.name[0]}</div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-gray-800 truncate">{c.name}</h3>
                    <p className="text-[11px] sm:text-xs text-gray-400 truncate">{c.role || 'No role'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  {hiddenSet.has(c.id) && <span className="text-[10px] sm:text-[11px] px-1.5 py-0.5 rounded-full font-medium whitespace-nowrap bg-orange-50 text-orange-400 border border-orange-200">Hidden</span>}
                  <CompanyStatusBadge status={c.status} />
                  <button onClick={e => { e.stopPropagation(); onToggleHide(c.id); }} className={`p-1.5 rounded-lg transition-all ${hiddenSet.has(c.id) ? 'text-orange-400 hover:text-emerald-500 hover:bg-emerald-50' : 'text-gray-300 hover:text-orange-400 hover:bg-orange-50'}`} title={hiddenSet.has(c.id) ? 'Unhide' : 'Hide'}>
                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      {hiddenSet.has(c.id)
                        ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                        : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                      }
                    </svg>
                  </button>
                  {isAdmin && (
                    <div className="flex gap-0.5 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <button onClick={e => { e.stopPropagation(); handleAdminAction(() => { setEditCompany(c); setShowForm(true); }); }} className="p-1.5 text-gray-300 hover:text-indigo-500 rounded-lg hover:bg-indigo-50 transition-all">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                      </button>
                      <button onClick={async (e) => { e.stopPropagation(); if (confirm('Delete ' + c.name + '?')) { await fetch('/api/companies/' + c.id, { method: 'DELETE' }); onRefresh(); } }} className="p-1.5 text-gray-300 hover:text-red-400 rounded-lg hover:bg-red-50 transition-all">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                      </button>
                    </div>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-2 sm:gap-3 text-[11px] sm:text-xs text-gray-400 mb-2 sm:mb-3 flex-wrap">
                {c.package && <span className="flex items-center gap-1">💰 {c.package}</span>}
                <span className="flex items-center gap-1">🔄 {c.round_count || 0}</span>
                {c.location && <span className="flex items-center gap-1 truncate">📍 {c.location}</span>}
              </div>
              <div className="flex items-center gap-2">
                <div className="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full bg-gradient-to-r from-indigo-400 to-emerald-400 rounded-full transition-all duration-500" style={{ width: c.round_count ? `${(c.completed_rounds / c.round_count) * 100}%` : '0%' }}></div>
                </div>
                <span className="text-[11px] text-gray-400 font-mono">{c.completed_rounds}/{c.round_count}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {showForm && <CompanyForm company={editCompany} onClose={() => { setShowForm(false); setEditCompany(null); }} onSave={onRefresh} />}
      {showPinForAction && <PinModal onSuccess={() => { savePinVerified(); window.location.reload(); }} onClose={() => setShowPinForAction(null)} />}
    </div>
  );
}

/* ─────────── COMPANY FORM ─────────── */

function CompanyForm({ company, onClose, onSave }) {
  const [form, setForm] = useState({ name: '', role: '', package: '', eligibility: '', location: '', notes: '', status: 'yet_to_start' });

  useEffect(() => {
    if (company) setForm({ name: company.name, role: company.role || '', package: company.package || '', eligibility: company.eligibility || '', location: company.location || '', notes: company.notes || '', status: company.status || 'yet_to_start' });
  }, [company]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const url = company ? '/api/companies/' + company.id : '/api/companies';
    const method = company ? 'PUT' : 'POST';
    await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) });
    onSave();
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-0 sm:p-4" onClick={onClose}>
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full sm:max-w-lg p-5 pb-24 sm:p-6 sm:pb-6 border border-gray-100 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4 sm:mb-5">
          <h3 className="text-base font-semibold text-gray-800">{company ? 'Edit' : 'Add'} Company</h3>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-300 hover:text-gray-500 hover:bg-gray-100 transition-all">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
          <Input label="Company Name *" value={form.name} onChange={v => setForm({...form, name: v})} required />
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <Input label="Role" value={form.role} onChange={v => setForm({...form, role: v})} />
            <Input label="Package" value={form.package} onChange={v => setForm({...form, package: v})} />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Status</label>
            <select value={form.status} onChange={e => setForm({...form, status: e.target.value})}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:border-indigo-300 focus:bg-white transition-colors cursor-pointer">
              <option value="yet_to_start">Yet to Start</option>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
            </select>
          </div>
          <Input label="Eligibility" value={form.eligibility} onChange={v => setForm({...form, eligibility: v})} />
          <Input label="Location" value={form.location} onChange={v => setForm({...form, location: v})} />
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Notes</label>
            <textarea value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} rows={3}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:border-indigo-300 focus:bg-white transition-colors resize-none" />
          </div>
          <div className="flex gap-3 pt-1">
            <button type="submit" className="flex-1 py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-medium rounded-lg shadow-sm hover:shadow transition-all duration-200">{company ? 'Update' : 'Add'} Company</button>
            <button type="button" onClick={onClose} className="px-5 py-2.5 border border-gray-200 text-gray-500 hover:text-gray-700 rounded-lg text-sm hover:bg-gray-50 transition-all">Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function Input({ label, value, onChange, required }) {
  return (
    <div>
      <label className="block text-sm font-medium text-gray-600 mb-1">{label}</label>
      <input type="text" value={value} onChange={e => onChange(e.target.value)} required={required}
        className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:border-indigo-300 focus:bg-white transition-colors" />
    </div>
  );
}

/* ─────────── COMPANY DETAIL ─────────── */

function CompanyDetail({ companies, rounds, onRefresh, setTab, isAdmin, selectedCompanyId, hiddenIds, onToggleHide }) {
  const isHidden = (hiddenIds || []).includes(selectedCompanyId);
  const [showRoundForm, setShowRoundForm] = useState(false);
  const [editRound, setEditRound] = useState(null);
  const [showCompanyForm, setShowCompanyForm] = useState(false);
  const company = companies.find(c => c.id === selectedCompanyId);
  const companyRounds = rounds.filter(r => r.company_id === selectedCompanyId);

  if (!company) return (
    <div className="text-center py-20">
      <p className="text-3xl text-gray-200 mb-3">~</p>
      <p className="text-gray-400">Select a company</p>
      <button onClick={() => setTab('companies')} className="mt-3 text-sm text-indigo-500 hover:text-indigo-600">Go to companies →</button>
    </div>
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      <button onClick={() => setTab('companies')} className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-600 transition-colors">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
        Back
      </button>

      <div className="bg-white rounded-xl border border-gray-100 p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-gradient-to-br from-indigo-400 to-violet-400 rounded-2xl flex items-center justify-center text-white text-lg sm:text-xl font-bold shadow-sm flex-shrink-0">{company.name[0]}</div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-semibold text-gray-800">{company.name}</h2>
                <CompanyStatusBadge status={company.status} />
              </div>
              <p className="text-xs sm:text-sm text-gray-400 truncate">{company.role || 'No role specified'}</p>
            </div>
          </div>
          {isAdmin && (
            <button onClick={() => setShowRoundForm(true)}
              className="flex items-center justify-center gap-1.5 px-4 py-2 bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-medium rounded-lg shadow-sm hover:shadow transition-all duration-200 w-full sm:w-auto">
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
              Add Round
            </button>
          )}
        </div>
        {isHidden && (
          <div className="mt-3 p-2.5 bg-orange-50 border border-orange-200 rounded-lg flex items-center gap-2">
            <svg className="w-4 h-4 text-orange-400 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" /></svg>
            <p className="text-xs text-orange-600">Hidden from your Dashboard & Calendar. Tap unhide below to show again.</p>
          </div>
        )}
        <div className="flex gap-1.5 mt-3 sm:mt-4 flex-wrap">
          {isAdmin && (
            <button onClick={() => setShowCompanyForm(true)} className="flex items-center gap-1 px-3 py-1.5 text-xs text-gray-400 hover:text-indigo-500 hover:bg-indigo-50 border border-gray-200 rounded-lg transition-all">
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
              Edit Company
            </button>
          )}
          <button onClick={() => onToggleHide(selectedCompanyId)} className={`flex items-center gap-1 px-3 py-1.5 text-xs border rounded-lg transition-all ${isHidden ? 'text-emerald-500 hover:text-emerald-600 hover:bg-emerald-50 border-emerald-200' : 'text-orange-400 hover:text-orange-500 hover:bg-orange-50 border-gray-200'}`}>
            <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              {isHidden
                ? <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                : <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
              }
            </svg>
            {isHidden ? 'Unhide' : 'Hide'}
          </button>
        </div>
        {/* Company info pills */}
        <div className="flex flex-wrap gap-2 mt-3 sm:mt-4 text-xs text-gray-500">
          {company.package && <span className="bg-gray-50 border border-gray-100 px-2.5 py-1 rounded-lg">💰 {company.package}</span>}
          {company.location && <span className="bg-gray-50 border border-gray-100 px-2.5 py-1 rounded-lg">📍 {company.location}</span>}
          {company.eligibility && <span className="bg-gray-50 border border-gray-100 px-2.5 py-1 rounded-lg">🎯 {company.eligibility}</span>}
        </div>
        {company.notes && (
          <div className="mt-3 sm:mt-4 p-3 bg-gray-50 rounded-lg border border-gray-100">
            <p className="text-sm text-gray-500">{company.notes}</p>
          </div>
        )}
      </div>

      <h3 className="text-sm font-semibold text-gray-700 flex items-center gap-2">
        <span className="w-1.5 h-1.5 bg-rose-400 rounded-full"></span>
        Rounds ({companyRounds.length})
      </h3>

      {companyRounds.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-12 sm:p-16 text-center">
          <p className="text-3xl text-gray-200 mb-3">~</p>
          <p className="text-gray-400">No rounds yet</p>
          {isAdmin && <button onClick={() => setShowRoundForm(true)} className="mt-2 text-sm text-indigo-500 hover:text-indigo-600">Add first round →</button>}
        </div>
      ) : (
        <div className="space-y-2">
          {companyRounds.map(r => (
            <div key={r.id} className="bg-white rounded-xl border border-gray-100 p-3 sm:p-4 hover:border-gray-200 hover:shadow-sm transition-all duration-200">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <RoundIcon status={r.status} />
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-gray-800">{r.name}</h4>
                    <p className="text-[11px] sm:text-xs text-gray-400 mt-0.5 truncate">
                      {r.date ? formatDate(r.date) : 'Date TBD'} {r.time || ''}
                      {r.venue && <span className="text-gray-300"> &middot; {r.venue}</span>}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 flex-shrink-0">
                  <StatusBadge status={r.status} />
                  {isAdmin && (
                    <>
                      <button onClick={() => { setEditRound(r); setShowRoundForm(true); }} className="p-1.5 text-gray-300 hover:text-indigo-500 rounded-lg hover:bg-indigo-50 transition-all">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                      </button>
                      <button onClick={async () => { if (confirm('Delete this round?')) { await fetch('/api/rounds/' + r.id, { method: 'DELETE' }); onRefresh(); } }} className="p-1.5 text-gray-300 hover:text-red-400 rounded-lg hover:bg-red-50 transition-all">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                      </button>
                    </>
                  )}
                </div>
              </div>
              {r.notes && <p className="mt-2 text-xs text-gray-400 ml-7 sm:ml-9">{r.notes}</p>}
              {r.status === 'scheduled' && r.date && (
                <div className="mt-2 ml-7 sm:ml-9">
                  <Countdown date={r.date} time={r.time} small />
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {showRoundForm && <RoundForm round={editRound} companyId={company.id} onClose={() => { setShowRoundForm(false); setEditRound(null); }} onSave={onRefresh} />}
      {showCompanyForm && <CompanyForm company={company} onClose={() => setShowCompanyForm(false)} onSave={onRefresh} />}
    </div>
  );
}

/* ─────────── ROUND FORM ─────────── */

function RoundForm({ round, companyId, onClose, onSave }) {
  const [form, setForm] = useState({ name: '', date: '', time: '', status: 'not_announced', venue: '', notes: '' });

  useEffect(() => {
    if (round) setForm({ name: round.name, date: round.date || '', time: round.time || '', status: round.status, venue: round.venue || '', notes: round.notes || '' });
  }, [round]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    const url = round ? '/api/rounds/' + round.id : '/api/rounds';
    const method = round ? 'PUT' : 'POST';
    await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, company_id: companyId }) });
    onSave();
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-0 sm:p-4" onClick={onClose}>
      <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full sm:max-w-lg p-5 pb-24 sm:p-6 sm:pb-6 border border-gray-100 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4 sm:mb-5">
          <h3 className="text-base font-semibold text-gray-800">{round ? 'Edit' : 'Add'} Round</h3>
          <button onClick={onClose} className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-300 hover:text-gray-500 hover:bg-gray-100 transition-all">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
        <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
          <Input label="Round Name *" value={form.name} onChange={v => setForm({...form, name: v})} required />
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Date</label>
              <input type="date" value={form.date} onChange={e => setForm({...form, date: e.target.value})}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:border-indigo-300 focus:bg-white transition-colors" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">Time</label>
              <input type="time" value={form.time} onChange={e => setForm({...form, time: e.target.value})}
                className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:border-indigo-300 focus:bg-white transition-colors" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Status</label>
            <select value={form.status} onChange={e => setForm({...form, status: e.target.value})}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:border-indigo-300 focus:bg-white transition-colors cursor-pointer">
              <option value="not_announced">Not Announced</option>
              <option value="scheduled">Scheduled</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>
          <Input label="Venue / Link" value={form.venue} onChange={v => setForm({...form, venue: v})} />
          <div>
            <label className="block text-sm font-medium text-gray-600 mb-1">Notes</label>
            <textarea value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} rows={2}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:border-indigo-300 focus:bg-white transition-colors resize-none" />
          </div>
          <div className="flex gap-3 pt-1">
            <button type="submit" className="flex-1 py-2.5 bg-indigo-500 hover:bg-indigo-600 text-white text-sm font-medium rounded-lg shadow-sm hover:shadow transition-all duration-200">{round ? 'Update' : 'Add'} Round</button>
            <button type="button" onClick={onClose} className="px-5 py-2.5 border border-gray-200 text-gray-500 hover:text-gray-700 rounded-lg text-sm hover:bg-gray-50 transition-all">Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ─────────── CALENDAR VIEW ─────────── */

function CalendarView({ rounds, companies, navigateToCompany }) {
  const findCompanyId = (companyName) => {
    const c = companies?.find(co => co.name === companyName);
    return c?.id || c?._id;
  };
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth());
  const [year, setYear] = useState(today.getFullYear());
  const [selectedDay, setSelectedDay] = useState(null);

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDay = new Date(year, month, 1).getDay();

  const monthRounds = rounds.filter(r => {
    if (!r.date) return false;
    const d = new Date(r.date);
    return d.getMonth() === month && d.getFullYear() === year;
  });

  const roundsByDate = {};
  monthRounds.forEach(r => {
    const day = new Date(r.date).getDate();
    if (!roundsByDate[day]) roundsByDate[day] = [];
    roundsByDate[day].push(r);
  });

  const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const days = ['S','M','T','W','T','F','S'];
  const daysFull = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];

  const navigate = (dir) => {
    const d = new Date(year, month + dir, 1);
    setMonth(d.getMonth());
    setYear(d.getFullYear());
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h2 className="text-lg sm:text-xl font-semibold text-gray-800">Calendar</h2>
        <p className="text-xs sm:text-sm text-gray-400 mt-0.5">All placement rounds</p>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 p-3 sm:p-6">
        <div className="flex items-center justify-between mb-4 sm:mb-5">
          <button onClick={() => navigate(-1)} className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 text-gray-400 hover:text-gray-600 hover:bg-gray-50 transition-all">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" /></svg>
          </button>
          <h3 className="text-sm sm:text-base font-semibold text-gray-800">{months[month]} {year}</h3>
          <button onClick={() => navigate(1)} className="w-8 h-8 flex items-center justify-center rounded-lg border border-gray-200 text-gray-400 hover:text-gray-600 hover:bg-gray-50 transition-all">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
          </button>
        </div>

        <div className="grid grid-cols-7 gap-0.5 sm:gap-1">
          {(window.innerWidth < 640 ? days : daysFull).map((d, i) => <div key={i} className="text-center text-[10px] sm:text-xs font-medium text-gray-400 py-1 sm:py-2">{d}</div>)}
          {Array.from({length: firstDay}).map((_, i) => <div key={`e-${i}`} className="min-h-[48px] sm:min-h-[80px] p-0.5 sm:p-1" />)}
          {Array.from({length: daysInMonth}).map((_, i) => {
            const day = i + 1;
            const dayRounds = roundsByDate[day] || [];
            const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear();
            return (
              <div key={day} onClick={() => dayRounds.length > 0 && setSelectedDay(day)} className={`min-h-[48px] sm:min-h-[80px] p-1 sm:p-1.5 rounded-lg border ${isToday ? 'border-indigo-300 bg-indigo-50' : 'border-gray-100'} hover:border-indigo-200 transition-colors ${dayRounds.length > 0 ? 'cursor-pointer' : ''}`}>
                <p className={`text-[10px] sm:text-xs font-medium mb-0.5 sm:mb-1 ${isToday ? 'text-indigo-600' : 'text-gray-400'}`}>{day}</p>
                {dayRounds.slice(0, window.innerWidth < 640 ? 1 : 2).map(r => (
                  <div key={r.id} className={`text-[8px] sm:text-[10px] px-1 sm:px-1.5 py-0.5 rounded mb-0.5 truncate font-medium ${
                    r.status === 'completed' ? 'bg-emerald-50 text-emerald-600' :
                    r.status === 'cancelled' ? 'bg-red-50 text-red-500' :
                    'bg-indigo-50 text-indigo-600'
                  }`}>
                    {r.company_name}
                  </div>
                ))}
                {dayRounds.length > (window.innerWidth < 640 ? 1 : 2) && <p className="text-[8px] sm:text-[10px] text-gray-400 px-1">+{dayRounds.length - (window.innerWidth < 640 ? 1 : 2)}</p>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Day Detail Popup */}
      {selectedDay && roundsByDate[selectedDay] && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-sm flex items-end sm:items-center justify-center z-50 p-0 sm:p-4" onClick={() => setSelectedDay(null)}>
          <div className="bg-white rounded-t-2xl sm:rounded-2xl shadow-xl w-full sm:max-w-lg p-5 pb-24 sm:p-6 sm:pb-6 border border-gray-100 max-h-[80vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold text-gray-800">{months[month]} {selectedDay}, {year}</h3>
                <p className="text-xs text-gray-400 mt-0.5">{roundsByDate[selectedDay].length} round{roundsByDate[selectedDay].length !== 1 ? 's' : ''}</p>
              </div>
              <button onClick={() => setSelectedDay(null)} className="w-7 h-7 flex items-center justify-center rounded-lg text-gray-300 hover:text-gray-500 hover:bg-gray-100 transition-all">
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
              </button>
            </div>
            <div className="space-y-2">
              {roundsByDate[selectedDay].map(r => {
                const cid = r.company_id || findCompanyId(r.company_name);
                return (
                  <div key={r.id} onClick={() => { if (cid) { setSelectedDay(null); navigateToCompany(cid); } }} className="bg-gray-50 rounded-xl p-3 sm:p-4 hover:bg-gray-100 transition-colors cursor-pointer">
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-gray-800 truncate">{r.company_name}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{r.name}</p>
                      </div>
                      <StatusBadge status={r.status} />
                    </div>
                    <div className="flex items-center gap-3 text-[11px] sm:text-xs text-gray-400 mt-2 flex-wrap">
                      {r.time && <span className="flex items-center gap-1">🕒 {r.time}</span>}
                      {r.venue && <span className="flex items-center gap-1 truncate">📍 {r.venue}</span>}
                      {!r.time && !r.venue && <span className="text-gray-300">No time/venue set</span>}
                    </div>
                    {r.notes && <p className="text-[11px] text-gray-400 mt-1.5 line-clamp-2">{r.notes}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-100 p-4 sm:p-5">
        <h3 className="text-sm font-semibold text-gray-700 mb-3">This month</h3>
        {monthRounds.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-6">No rounds this month</p>
        ) : (
          <div className="space-y-1.5">
            {monthRounds.map(r => {
              const cid = r.company_id || findCompanyId(r.company_name);
              return (
              <div key={r.id} onClick={() => cid && navigateToCompany(cid)} className="flex items-center gap-2 sm:gap-3 p-2 sm:p-2.5 rounded-lg hover:bg-gray-50 transition-all text-sm cursor-pointer">
                <span className="text-xs font-mono text-gray-400 w-5 sm:w-7 text-right">{new Date(r.date).getDate()}</span>
                <StatusBadge status={r.status} />
                <div className="flex-1 min-w-0">
                  <span className="font-medium text-gray-700 truncate hover:text-indigo-600 transition-colors block">{r.company_name}</span>
                  <span className="text-[11px] sm:text-xs text-gray-400 truncate block">{r.name}</span>
                </div>
                <span className="text-gray-300 ml-auto text-xs whitespace-nowrap flex-shrink-0">{r.time || ''}</span>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ─────────── LOGS VIEW ─────────── */

function LogsView({ logs, onRefresh, companies, navigateToCompany }) {
  const findCompanyId = (name) => {
    const c = companies?.find(co => co.name === name);
    return c?.id || c?._id;
  };
  const actionIcons = {
    create: { icon: '+', color: 'bg-emerald-50 text-emerald-600 border-emerald-200' },
    update: { icon: '✎', color: 'bg-amber-50 text-amber-600 border-amber-200' },
    delete: { icon: '×', color: 'bg-red-50 text-red-500 border-red-200' },
  };
  const entityIcons = { company: '🏢', round: '🔄' };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-gray-800">Activity Logs</h2>
          <p className="text-xs sm:text-sm text-gray-400 mt-0.5">All changes and updates</p>
        </div>
        <button onClick={onRefresh} className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-gray-500 hover:text-gray-700 bg-white border border-gray-200 rounded-lg hover:border-gray-300 transition-all duration-200">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {logs.length === 0 ? (
        <div className="bg-white rounded-xl border border-gray-100 p-12 sm:p-16 text-center">
          <p className="text-3xl text-gray-200 mb-3">~</p>
          <p className="text-gray-400">No activity logs yet</p>
          <p className="text-xs text-gray-300 mt-1">Logs will appear here when you create, update, or delete items</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
          {/* Timeline */}
          <div className="divide-y divide-gray-50">
            {logs.map((log, i) => {
              const style = actionIcons[log.action] || actionIcons.update;
              const ts = new Date(log.timestamp);
              const timeAgo = getTimeAgo(ts);
              const isNewDay = i === 0 || new Date(logs[i-1].timestamp).toDateString() !== ts.toDateString();

              return (
                <div key={log.id}>
                  {isNewDay && (
                    <div className="px-4 sm:px-5 py-2 bg-gray-50/50">
                      <p className="text-[11px] sm:text-xs font-medium text-gray-400">
                        {ts.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                      </p>
                    </div>
                  )}
                  <div onClick={() => { if (log.entity === 'company') { const cid = findCompanyId(log.entityName); if (cid) navigateToCompany(cid); } }} className={`px-3 sm:px-5 py-3 sm:py-3.5 hover:bg-gray-50/50 transition-colors ${log.entity === 'company' ? 'cursor-pointer' : ''}`}>
                    <div className="flex items-start gap-2.5 sm:gap-3">
                      <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg border flex items-center justify-center text-xs sm:text-sm font-bold flex-shrink-0 mt-0.5 ${style.color}`}>
                        {style.icon}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] sm:text-xs font-medium px-1.5 sm:px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 capitalize">{log.action}</span>
                          <span className="text-[11px] sm:text-xs text-gray-400">{entityIcons[log.entity]} {log.entity}</span>
                        </div>
                        <p className={`text-xs sm:text-sm text-gray-700 mt-1 font-medium ${log.entity === 'company' ? 'hover:text-indigo-600 transition-colors' : ''}`}>{log.entityName}</p>
                        {log.details && <p className="text-[11px] sm:text-xs text-gray-400 mt-0.5 truncate">{log.details}</p>}
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-[10px] sm:text-[11px] text-gray-300 whitespace-nowrap">{timeAgo}</p>
                        <p className="text-[10px] sm:text-[11px] text-gray-300 mt-0.5 whitespace-nowrap">
                          {ts.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─────────── HELPER COMPONENTS ─────────── */

function Countdown({ date, time, small }) {
  const target = new Date(date + 'T' + (time || '00:00'));
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const diff = target - now;
  if (diff <= 0) return <span className="text-xs text-emerald-500 font-medium">Done</span>;

  const d = Math.floor(diff / (1000 * 60 * 60 * 24));
  const h = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  const m = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));

  return (
    <div className={`font-mono font-bold ${small ? 'text-[11px] sm:text-xs' : 'text-xs sm:text-sm'} ${d === 0 ? 'text-amber-500' : 'text-emerald-500'}`}>
      {d > 0 ? `${d}d ` : ''}{h}h {m}m
    </div>
  );
}

function RoundIcon({ status }) {
  const icons = { scheduled: '◈', completed: '✓', cancelled: '✕', not_announced: '?' };
  const colors = { scheduled: '#10b981', completed: '#3b82f6', cancelled: '#f87171', not_announced: '#f59e0b' };
  return <span className="text-sm font-bold flex-shrink-0" style={{ color: colors[status] || '#6366f1' }}>{icons[status] || '⬡'}</span>;
}

function StatusBadge({ status }) {
  const styles = {
    scheduled: 'bg-emerald-50 text-emerald-600',
    completed: 'bg-blue-50 text-blue-600',
    cancelled: 'bg-red-50 text-red-500',
    not_announced: 'bg-amber-50 text-amber-600',
  };
  const labels = { scheduled: 'Scheduled', completed: 'Completed', cancelled: 'Cancelled', not_announced: 'TBD' };
  return <span className={`text-[10px] sm:text-[11px] px-1.5 sm:px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${styles[status] || 'bg-gray-50 text-gray-500'}`}>{labels[status] || status}</span>;
}

function CompanyStatusBadge({ status }) {
  const styles = {
    yet_to_start: 'bg-gray-100 text-gray-500',
    active: 'bg-emerald-50 text-emerald-600',
    completed: 'bg-blue-50 text-blue-600',
  };
  const labels = { yet_to_start: 'Yet to Start', active: 'Active', completed: 'Completed' };
  return <span className={`text-[10px] sm:text-[11px] px-1.5 sm:px-2 py-0.5 rounded-full font-medium whitespace-nowrap ${styles[status] || 'bg-gray-50 text-gray-500'}`}>{labels[status] || status}</span>;
}

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function getTimeAgo(date) {
  const seconds = Math.floor((new Date() - date) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return `${Math.floor(days / 7)}w ago`;
}

export default App;