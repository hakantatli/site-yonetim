import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '../../store/auth';
import { authApi } from '../../api/auth';
import { expenseApi } from '../../api/expense';
import { meterApi } from '../../api/meter';
import { announcementApi } from '../../api/announcement';
import { residentApi } from '../../api/resident';
import { formatPeriodMonthYear } from '../../utils/date';
import { isDemoUser } from '../../utils/demo';
import { ChangePasswordModal } from '../../components/auth/ChangePasswordModal';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { useI18n } from '../../i18n';
import {
  Home,
  LogOut,
  KeyRound,
  Wallet,
  TrendingUp,
  TrendingDown,
  Calendar,
  Tag,
  History,
  Loader2,
  ShieldCheck,
  Building,
  Landmark,
  Gauge,
  Info,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
  Receipt,
  Megaphone,
  CreditCard,
  ArrowLeftRight,
  FileText,
  ExternalLink,
} from 'lucide-react';

export function ResidentDashboard() {
  const { user, logout } = useAuthStore();
  const { t, language, locale, fmt } = useI18n();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'debts' | 'treasury' | 'meters' | 'announcements' | 'overview'>('debts');
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isFirstLoginPrompt, setIsFirstLoginPrompt] = useState(false);

  useEffect(() => {
    if (user?.role === 'resident' && user?.must_change_password && !isDemoUser(user)) {
      setIsFirstLoginPrompt(true);
      setIsPasswordModalOpen(true);
    }
  }, [user?.role, user?.must_change_password, user]);

  const handleOpenPasswordModal = () => {
    setIsFirstLoginPrompt(false);
    setIsPasswordModalOpen(true);
  };

  const { data: myApartments = [] } = useQuery({
    queryKey: ['resident', 'my-apartments'],
    queryFn: residentApi.getMyApartments,
  });

  const activeSiteId =
    searchParams.get('site_id') || myApartments[0]?.site_id || user?.site_id || undefined;

  const currentSiteApartments = activeSiteId
    ? myApartments.filter((a) => a.site_id === activeSiteId)
    : myApartments;

  const uniqueSites = Array.from(
    new Map(myApartments.map((a) => [a.site_id, { id: a.site_id, name: a.site_name }])).values()
  );

  const handleLogout = async () => {
    await authApi.logout();
    logout();
    navigate('/login');
  };

  const { data: treasuryData, isLoading: isLoadingTreasury } = useQuery({
    queryKey: ['resident', 'treasury', activeSiteId],
    queryFn: () => expenseApi.getResidentTreasury(activeSiteId),
    enabled: activeTab === 'treasury' && !!activeSiteId,
  });

  const { data: meterHistory, isLoading: isLoadingMeters } = useQuery({
    queryKey: ['resident', 'meter-history', activeSiteId],
    queryFn: () => meterApi.getResidentMeterHistory(activeSiteId),
    enabled: activeTab === 'meters' && !!activeSiteId,
  });

  const { data: announcements = [], isLoading: isLoadingAnnouncements } = useQuery({
    queryKey: ['resident', 'announcements', activeSiteId],
    queryFn: () => announcementApi.getResidentAnnouncements(activeSiteId),
    enabled: activeTab === 'announcements' && !!activeSiteId,
  });

  const { data: debts = [], isLoading: isLoadingDebts } = useQuery({
    queryKey: ['resident', 'debts', activeSiteId],
    queryFn: () => residentApi.getResidentDebts(activeSiteId),
    enabled: activeTab === 'debts' && !!activeSiteId,
  });

  const { data: payments = [], isLoading: isLoadingPayments } = useQuery({
    queryKey: ['resident', 'payments', activeSiteId],
    queryFn: () => residentApi.getResidentPayments(activeSiteId),
    enabled: activeTab === 'debts' && !!activeSiteId,
  });

  const getRoleLabel = (role?: string) => {
    switch (role) {
      case 'resident':
        return t.resident.roleResident;
      case 'admin':
        return t.resident.roleAdmin;
      case 'owner':
        return t.resident.roleOwner;
      default:
        return t.resident.roleDefault;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="bg-emerald-600 text-white p-2 rounded-xl shadow-xs shrink-0">
              <Building className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-slate-900 text-base leading-tight truncate">{t.resident.portalTitle}</h1>
              <p className="text-[11px] text-slate-400 truncate">
                {currentSiteApartments[0]?.site_name
                  ? fmt(t.resident.portalSubtitleWithSite, { site: currentSiteApartments[0].site_name })
                  : t.resident.portalSubtitleDefault}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <LanguageSwitcher />
            {user?.role === 'owner' && (
              <>
                {activeSiteId && (
                  <button
                    onClick={() => navigate(`/admin/dashboard?siteId=${activeSiteId}`)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 py-1.5 px-3 rounded-xl transition-colors cursor-pointer"
                    title={t.resident.switchToAdminTitle}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{t.resident.switchToAdminBtn}</span>
                  </button>
                )}
                <button
                  onClick={() => navigate('/owner/sites')}
                  className="flex items-center gap-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 py-1.5 px-3 rounded-xl transition-colors cursor-pointer"
                  title={t.resident.switchToOwnerTitle}
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.resident.switchToOwnerBtn}</span>
                </button>
              </>
            )}
            {user?.role === 'admin' && (
              <button
                onClick={() => navigate('/admin/dashboard')}
                className="flex items-center gap-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 py-1.5 px-3 rounded-xl transition-colors cursor-pointer"
                title={t.resident.backToAdminTitle}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t.resident.switchToAdminBtn}</span>
              </button>
            )}
            <div className="hidden sm:flex flex-col text-right">
              <span className="text-xs font-bold text-slate-900">{user?.full_name}</span>
              <span className="text-[11px] text-emerald-600 font-medium">{getRoleLabel(user?.role)}</span>
            </div>
            {!isDemoUser(user) && (
              <button
                onClick={handleOpenPasswordModal}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 py-1.5 px-3 rounded-xl transition-colors cursor-pointer"
                title={t.resident.changePasswordTitle}
              >
                <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden sm:inline">{t.resident.changePasswordBtn}</span>
              </button>
            )}
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-xs text-rose-600 hover:text-rose-700 font-semibold py-1.5 px-3 rounded-xl border border-rose-100 hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">{t.common.logout}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Welcome Card */}
        <div className="bg-gradient-to-r from-emerald-800 to-teal-700 text-white rounded-3xl p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-xs text-xs font-semibold text-emerald-200">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{t.resident.badgeTransparent}</span>
                </div>
                {currentSiteApartments.map((apt) => (
                  <span
                    key={apt.id}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/20 text-white text-xs font-bold"
                  >
                    <Home className="w-3.5 h-3.5" />
                    <span>
                      {fmt(t.resident.aptChip, {
                        site: apt.site_name,
                        block: apt.block_name ? `${apt.block_name} ` : '',
                        door: apt.door_number,
                        role: apt.is_owner ? t.resident.ownerLabel : t.resident.tenantLabel,
                      })}
                    </span>
                  </span>
                ))}
                {uniqueSites.length > 1 && (
                  <select
                    value={activeSiteId || ''}
                    onChange={(e) => setSearchParams({ site_id: e.target.value })}
                    className="bg-white/20 text-white text-xs font-bold px-2.5 py-1 rounded-full border border-white/30 focus:outline-hidden cursor-pointer"
                  >
                    {uniqueSites.map((s) => (
                      <option key={s.id} value={s.id} className="text-slate-900">
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-black tracking-tight">
                {fmt(t.resident.welcomeTitle, { name: user?.full_name || '' })}
              </h2>
              <p className="text-xs sm:text-sm text-emerald-100/90 max-w-xl">
                {t.resident.welcomeSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setActiveTab('debts')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                  activeTab === 'debts'
                    ? 'bg-white text-emerald-900 shadow-md'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span>{t.resident.tabDebts}</span>
              </button>
              <button
                onClick={() => setActiveTab('treasury')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                  activeTab === 'treasury'
                    ? 'bg-white text-emerald-900 shadow-md'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                <Wallet className="w-4 h-4" />
                <span>{t.resident.tabTreasury}</span>
              </button>
              <button
                onClick={() => setActiveTab('meters')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                  activeTab === 'meters'
                    ? 'bg-white text-emerald-900 shadow-md'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                <Gauge className="w-4 h-4" />
                <span>{t.resident.tabMeters}</span>
              </button>
              <button
                onClick={() => setActiveTab('announcements')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                  activeTab === 'announcements'
                    ? 'bg-white text-emerald-900 shadow-md'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                <Megaphone className="w-4 h-4" />
                <span>{t.resident.tabAnnouncements}</span>
                {announcements.length > 0 && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                      activeTab === 'announcements'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-white/20 text-white'
                    }`}
                  >
                    {announcements.length}
                  </span>
                )}
              </button>
              <button
                onClick={() => setActiveTab('overview')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-bold text-xs transition-all cursor-pointer ${
                  activeTab === 'overview'
                    ? 'bg-white text-emerald-900 shadow-md'
                    : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                <Home className="w-4 h-4" />
                <span>{t.resident.tabOverview}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Tab 0: Debts & Payments */}
        {activeTab === 'debts' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Open Debts */}
              <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6">
                <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
                  <CreditCard className="w-5 h-5 text-rose-600" />
                  <h3 className="font-bold text-slate-900">{t.resident.debts.openTitle}</h3>
                </div>
                {isLoadingDebts ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                  </div>
                ) : debts.filter((d) => d.status !== 'paid').length === 0 ? (
                  <div className="text-center py-8 text-slate-500">
                    <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-500 mb-2 opacity-50" />
                    <p className="text-sm">{t.resident.debts.noOpenDebts}</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {debts
                      .filter((d) => d.status !== 'paid')
                      .map((debt) => (
                        <div key={debt.id} className="p-4 rounded-2xl border border-slate-100 bg-slate-50/50">
                          <div className="flex justify-between items-start mb-2">
                            <div>
                              <span className="font-bold text-slate-800 text-sm block">
                                {debt.type === 'monthly_due'
                                  ? t.resident.debts.typeDue
                                  : debt.type === 'utility'
                                  ? t.resident.debts.typeUtility
                                  : t.resident.debts.typeExtra}
                              </span>
                              <span className="text-xs text-slate-500">
                                {debt.due_month &&
                                  fmt(t.resident.debts.periodSuffix, {
                                    period:
                                      formatPeriodMonthYear(debt.due_month, undefined, language) ||
                                      debt.due_month.substring(0, 7),
                                  })}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="font-black text-rose-600">
                                ₺{debt.remaining.toLocaleString(locale, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                          </div>
                          {debt.description && (
                            <p className="text-xs text-slate-600 mb-3">{debt.description}</p>
                          )}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] text-slate-500 font-medium">
                              <span>
                                {fmt(t.resident.debts.paidProgress, {
                                  paid: debt.paid_amount.toLocaleString(locale, { minimumFractionDigits: 2 }),
                                })}
                              </span>
                              <span>
                                {fmt(t.resident.debts.totalProgress, {
                                  total: debt.amount.toLocaleString(locale, { minimumFractionDigits: 2 }),
                                })}
                              </span>
                            </div>
                            <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                              <div
                                className="bg-emerald-500 h-full rounded-full transition-all"
                                style={{ width: `${Math.min((debt.paid_amount / debt.amount) * 100, 100)}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Past Payments */}
              <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6">
                <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
                  <History className="w-5 h-5 text-emerald-600" />
                  <h3 className="font-bold text-slate-900">{t.resident.debts.paymentsTitle}</h3>
                </div>
                {isLoadingPayments ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                  </div>
                ) : payments.length === 0 ? (
                  <div className="text-center py-8 text-slate-500">
                    <History className="w-10 h-10 mx-auto text-slate-300 mb-2" />
                    <p className="text-sm">{t.resident.debts.noPayments}</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {payments.map((payment) => (
                      <div key={payment.id} className="flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition-colors border border-transparent hover:border-slate-100">
                        <div className="flex items-center gap-3">
                          <div className={`p-2 rounded-lg ${payment.payment_method === 'cash' ? 'bg-emerald-50 text-emerald-600' : 'bg-blue-50 text-blue-600'}`}>
                            <Wallet className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-semibold text-slate-800 text-xs block">
                              {(() => {
                                const period = formatPeriodMonthYear(
                                  payment.debt_due_month,
                                  payment.debt_description,
                                  language
                                );
                                if (payment.debt_type === 'monthly_due') {
                                  return period
                                    ? fmt(t.resident.debts.duePaymentPeriod, { period })
                                    : t.resident.debts.duePaymentDefault;
                                }
                                if (payment.debt_type === 'utility') {
                                  return period
                                    ? fmt(t.resident.debts.utilityPaymentPeriod, { period })
                                    : t.resident.debts.utilityPaymentDefault;
                                }
                                return payment.debt_description || t.resident.debts.paymentDefault;
                              })()}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {new Date(payment.payment_date).toLocaleDateString(locale)} •{' '}
                              {payment.payment_method === 'cash'
                                ? t.resident.debts.methodCash
                                : t.resident.debts.methodTransfer}
                            </span>
                          </div>
                        </div>
                        <span className="font-bold text-emerald-600 text-sm font-mono">
                          ₺{payment.amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab 1: Transparent Treasury */}
        {activeTab === 'treasury' && (
          <div className="space-y-6">
            {isLoadingTreasury ? (
              <div className="text-center py-16 text-slate-400 bg-white rounded-3xl border border-slate-200 p-8">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-emerald-600" />
                <span className="text-sm font-medium">{t.resident.treasury.loading}</span>
              </div>
            ) : (
              <>
                {/* Treasury Metric Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Net Treasury Balance */}
                  <div
                    className={`p-6 rounded-3xl border shadow-xs ${
                      (treasuryData?.net_balance ?? 0) >= 0
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : 'bg-rose-600 text-white border-rose-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold uppercase tracking-wider opacity-90">
                        {t.resident.treasury.netBalance}
                      </span>
                      <div className="p-2 rounded-xl bg-white/20 backdrop-blur-xs">
                        <Wallet className="w-5 h-5 text-white" />
                      </div>
                    </div>
                    <div className="text-3xl font-extrabold tracking-tight">
                      ₺{treasuryData ? treasuryData.net_balance.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                    </div>
                    <div className="mt-3 pt-3 border-t border-white/20 text-xs flex items-center justify-between opacity-95">
                      <span>{t.resident.treasury.thisMonthNet}</span>
                      <span className="font-bold font-mono">
                        {(treasuryData?.this_month_net ?? 0) >= 0 ? '+' : ''}₺
                        {treasuryData ? treasuryData.this_month_net.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                      </span>
                    </div>
                  </div>

                  {/* Opening / Carried-Over Balance */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        {t.resident.treasury.initialBalance}
                      </span>
                      <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                        <Landmark className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="text-3xl font-extrabold text-slate-900 tracking-tight">
                      ₺{treasuryData ? treasuryData.initial_balance.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 text-xs flex items-center justify-between text-slate-500">
                      <span>{t.resident.treasury.initialStatusLabel}</span>
                      <span className="text-[11px] font-medium text-slate-400">{t.resident.treasury.initialStatusValue}</span>
                    </div>
                  </div>

                  {/* Total Income */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        {t.resident.treasury.totalIncome}
                      </span>
                      <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                        <TrendingUp className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="text-3xl font-extrabold text-emerald-600 tracking-tight">
                      ₺{treasuryData ? treasuryData.total_income.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 text-xs flex items-center justify-between text-slate-500">
                      <span>{t.resident.treasury.thisMonthIncome}</span>
                      <span className="font-bold text-emerald-600 font-mono">
                        +₺{treasuryData ? treasuryData.this_month_income.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                      </span>
                    </div>
                  </div>

                  {/* Total Expense */}
                  <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        {t.resident.treasury.totalExpense}
                      </span>
                      <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
                        <TrendingDown className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="text-3xl font-extrabold text-rose-600 tracking-tight">
                      ₺{treasuryData ? treasuryData.total_expense.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 text-xs flex items-center justify-between text-slate-500">
                      <span>{t.resident.treasury.thisMonthExpense}</span>
                      <span className="font-bold text-rose-600 font-mono">
                        -₺{treasuryData ? treasuryData.this_month_expense.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Two-Column Section: Category Breakdown and Monthly Cash Flow */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  {/* Expense Breakdown by Category (1 Column) */}
                  <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 lg:col-span-1">
                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <Tag className="w-4 h-4 text-emerald-600" />
                        <h4 className="font-bold text-slate-900 text-sm">{t.resident.treasury.categoryTitle}</h4>
                      </div>
                    </div>

                    {!treasuryData?.category_breakdown || treasuryData.category_breakdown.length === 0 ? (
                      <div className="text-center py-8 text-slate-400 text-xs">
                        {t.resident.treasury.noCategories}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {treasuryData.category_breakdown.map((cat) => (
                          <div key={cat.category_id} className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-700">{cat.category_name}</span>
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900 font-mono">
                                  ₺{cat.total_amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                                </span>
                                <span className="text-[11px] text-slate-400 font-mono w-10 text-right">
                                  %{cat.percentage.toFixed(1)}
                                </span>
                              </div>
                            </div>
                            <div className="w-full bg-slate-100 h-2.5 rounded-full overflow-hidden">
                              <div
                                className="bg-emerald-600 h-full rounded-full transition-all duration-500"
                                style={{ width: `${Math.min(cat.percentage, 100)}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Monthly Cash Flow History Table (2 Columns) */}
                  <div className="bg-white rounded-3xl border border-slate-200 shadow-xs p-6 lg:col-span-2">
                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <History className="w-4 h-4 text-teal-600" />
                        <h4 className="font-bold text-slate-900 text-sm">{t.resident.treasury.monthlyTitle}</h4>
                      </div>
                      <span className="text-xs text-slate-400">{t.resident.treasury.monthlyHint}</span>
                    </div>

                    {!treasuryData?.monthly_flow || treasuryData.monthly_flow.length === 0 ? (
                      <div className="text-center py-8 text-slate-400 text-xs">
                        {t.resident.treasury.noMonthly}
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-100 bg-slate-50/75 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                              <th className="px-4 py-2.5">{t.resident.treasury.thPeriod}</th>
                              <th className="px-4 py-2.5">{t.resident.treasury.thIncome}</th>
                              <th className="px-4 py-2.5">{t.resident.treasury.thExpense}</th>
                              <th className="px-4 py-2.5 text-right">{t.resident.treasury.thNet}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {treasuryData.monthly_flow.map((m) => (
                              <tr key={m.month} className="hover:bg-slate-50/50 transition-colors">
                                <td className="px-4 py-3 font-semibold text-slate-800">
                                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 font-mono text-[11px]">
                                    <Calendar className="w-3 h-3 text-slate-400" />
                                    {m.month}
                                  </span>
                                </td>
                                <td className="px-4 py-3 font-bold text-emerald-600">
                                  +₺{m.income.toLocaleString(locale, { minimumFractionDigits: 2 })}
                                </td>
                                <td className="px-4 py-3 font-bold text-rose-600">
                                  -₺{m.expense.toLocaleString(locale, { minimumFractionDigits: 2 })}
                                </td>
                                <td className="px-4 py-3 font-extrabold text-right">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-mono text-xs ${
                                      m.net >= 0
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                                    }`}
                                  >
                                    {m.net >= 0 ? '+' : ''}₺
                                    {m.net.toLocaleString(locale, { minimumFractionDigits: 2 })}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Tab 2: Meters & Consumption */}
        {activeTab === 'meters' && (
          <div className="space-y-6">
            {isLoadingMeters ? (
              <div className="text-center py-16 text-slate-400 bg-white rounded-3xl border border-slate-200 p-8">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-emerald-600" />
                <span className="text-sm font-medium">{t.resident.meters.loading}</span>
              </div>
            ) : !meterHistory || meterHistory.length === 0 ? (
              <div className="text-center py-16 text-slate-500 bg-white rounded-3xl border border-slate-200 p-8 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 flex items-center justify-center mx-auto text-slate-400">
                  <Gauge className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-slate-800 text-base">{t.resident.meters.emptyTitle}</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  {t.resident.meters.emptyBody}
                </p>
              </div>
            ) : (
              <>
                {/* Metric Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        {t.resident.meters.totalDebtCard}
                      </span>
                      <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                        <Receipt className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="text-2xl font-black text-slate-900 tracking-tight">
                      ₺{meterHistory.reduce((sum, item) => sum + item.total_amount, 0).toLocaleString(locale, { minimumFractionDigits: 2 })}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{t.resident.meters.totalDebtHint}</p>
                  </div>

                  <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        {t.resident.meters.lastPeriodCard}
                      </span>
                      <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                        <Calendar className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="text-2xl font-black text-slate-900 tracking-tight font-mono">
                      {meterHistory[0]?.period || '-'}
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{meterHistory[0]?.meter_type_name || '-'}</p>
                  </div>

                  <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                        {t.resident.meters.totalCountCard}
                      </span>
                      <div className="p-2 rounded-xl bg-teal-50 text-teal-600">
                        <Gauge className="w-4 h-4" />
                      </div>
                    </div>
                    <div className="text-2xl font-black text-slate-900 tracking-tight">
                      {meterHistory.length} <span className="text-sm font-medium text-slate-400">{t.resident.meters.periodUnit}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-1">{t.resident.meters.totalCountHint}</p>
                  </div>
                </div>

                {/* Periods List */}
                <div className="space-y-4">
                  {meterHistory.map((item) => {
                    const isPaid = item.debt_status === 'paid';
                    const isPartial = item.debt_status === 'partial';

                    return (
                      <div
                        key={item.reading_id}
                        className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden transition-all hover:border-slate-300"
                      >
                        {/* Header Row */}
                        <div className="p-5 bg-slate-50/75 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-emerald-600 shadow-xs">
                              <Gauge className="w-5 h-5" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-bold text-slate-900 text-sm">{item.meter_type_name}</h4>
                                <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600 font-mono text-[11px] font-semibold">
                                  {item.period}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400">
                                {fmt(t.resident.meters.readingDate, {
                                  date: new Date(item.reading_date).toLocaleDateString(locale),
                                })}
                                {item.bill_no ? fmt(t.resident.meters.billNoSuffix, { no: item.bill_no }) : ''}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 self-end sm:self-auto">
                            {item.invoice_id && (
                              <a
                                href={meterApi.getResidentPeriodInvoiceUrl(item.consumption_period_id, activeSiteId)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 transition-colors"
                                title={item.invoice_file_name || t.resident.meters.invoiceTitle}
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>{t.resident.meters.invoiceBtn}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                            <div className="text-right">
                              <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                                {t.resident.meters.aptTotalLabel}
                              </span>
                              <span className="text-lg font-black text-emerald-700 font-mono">
                                ₺{item.total_amount.toLocaleString(locale, { minimumFractionDigits: item.total_amount % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}
                              </span>
                            </div>

                            {isPaid ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold bg-emerald-100 text-emerald-800">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {t.resident.meters.statusPaid}
                              </span>
                            ) : isPartial ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold bg-amber-100 text-amber-800">
                                <Clock className="w-3.5 h-3.5" />
                                {t.resident.meters.statusPartial}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold bg-rose-100 text-rose-800">
                                <AlertCircle className="w-3.5 h-3.5" />
                                {t.resident.meters.statusUnpaid}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Details Grid */}
                        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          {/* Apartment Meter Info */}
                          <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-100/80 space-y-2.5">
                            <div className="flex items-center gap-2 text-emerald-900 font-bold border-b border-emerald-100 pb-2">
                              <Gauge className="w-4 h-4 text-emerald-600" />
                              <span>{t.resident.meters.aptCalcTitle}</span>
                            </div>
                            <div className="flex justify-between items-center text-slate-600">
                              <span>{t.resident.meters.prevReading}</span>
                              <span className="font-mono font-semibold text-slate-800">
                                {item.previous_reading.toLocaleString(locale, { minimumFractionDigits: 2 })} {item.meter_type_unit}
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-slate-600">
                              <span>{t.resident.meters.currReading}</span>
                              <span className="font-mono font-semibold text-slate-800">
                                {item.current_reading.toLocaleString(locale, { minimumFractionDigits: 2 })} {item.meter_type_unit}
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-slate-700 font-medium">
                              <span>{t.resident.meters.aptConsumption}</span>
                              <span className="font-mono font-bold text-emerald-700">
                                {item.consumption.toLocaleString(locale, { minimumFractionDigits: 2 })} {item.meter_type_unit}
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-slate-600 border-t border-emerald-100/60 pt-2">
                              <span>{t.resident.meters.unitCost}</span>
                              <span className="font-mono text-slate-700">
                                ₺{item.unit_cost.toLocaleString(locale, { minimumFractionDigits: 4 })} / {item.meter_type_unit}
                              </span>
                            </div>
                            <div className="flex justify-between items-center font-bold text-slate-900 pt-1">
                              <span>{t.resident.meters.aptCharge}</span>
                              <span className="font-mono text-emerald-700">
                                ₺{item.individual_amount.toLocaleString(locale, { minimumFractionDigits: item.individual_amount % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}
                              </span>
                            </div>
                          </div>

                          {/* Building & Common Area Info */}
                          <div className="p-4 rounded-2xl bg-blue-50/40 border border-blue-100/80 space-y-2.5">
                            <div className="flex items-center gap-2 text-blue-900 font-bold border-b border-blue-100 pb-2">
                              <Building className="w-4 h-4 text-blue-600" />
                              <span>{t.resident.meters.buildingTitle}</span>
                            </div>
                            <div className="flex justify-between items-center text-slate-600">
                              <span>{t.resident.meters.buildingTotalBill}</span>
                              <span className="font-mono font-semibold text-slate-800">
                                ₺{item.total_bill_amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-slate-600">
                              <span>{t.resident.meters.buildingTotalConsumption}</span>
                              <span className="font-mono font-semibold text-slate-800">
                                {item.total_billed_consumption.toLocaleString(locale, { minimumFractionDigits: 2 })} {item.meter_type_unit}
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-slate-600">
                              <span>{t.resident.meters.commonAreaConsumption}</span>
                              <span className="font-mono font-semibold text-blue-700">
                                {item.common_area_consumption.toLocaleString(locale, { minimumFractionDigits: 2 })} {item.meter_type_unit}
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-slate-600 border-t border-blue-100/60 pt-2">
                              <span>{t.resident.meters.commonAreaStatus}</span>
                              <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                {item.common_area_amount > 0
                                  ? fmt(t.resident.meters.commonAreaCharged, { amount: item.common_area_amount.toFixed(2) })
                                  : t.resident.meters.commonAreaCovered}
                              </span>
                            </div>
                            <div className="flex justify-between items-center font-bold text-slate-900 pt-1">
                              <span>{t.resident.meters.aptCommonShare}</span>
                              <span className="font-mono text-blue-700">
                                {item.common_area_amount > 0
                                  ? `+₺${item.common_area_amount.toLocaleString(locale, { minimumFractionDigits: 2 })}`
                                  : t.resident.meters.noCommonShare}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Footer Note */}
                        <div className="px-5 py-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                          <div className="flex items-center gap-1.5">
                            <Info className="w-3.5 h-3.5 text-slate-400" />
                            <span>
                              {item.common_area_amount > 0
                                ? t.resident.meters.formulaWithCommon
                                : t.resident.meters.formulaNoCommon}
                            </span>
                          </div>
                          <span className="font-mono text-slate-700 font-semibold">
                            {item.common_area_amount > 0
                              ? `₺${item.individual_amount.toFixed(2)} + ₺${item.common_area_amount.toFixed(2)} = ₺${item.total_amount.toFixed(2)}`
                              : `₺${item.individual_amount % 1 === 0 ? item.individual_amount.toFixed(0) : item.individual_amount.toFixed(2)}`}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}

        {/* Tab 3: Announcements */}
        {activeTab === 'announcements' && (
          <div className="space-y-6">
            {isLoadingAnnouncements ? (
              <div className="text-center py-16 text-slate-400 bg-white rounded-3xl border border-slate-200 p-8">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-emerald-600" />
                <span className="text-sm font-medium">{t.resident.announcements.loading}</span>
              </div>
            ) : announcements.length === 0 ? (
              <div className="text-center py-16 text-slate-500 bg-white rounded-3xl border border-slate-200 p-8 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center mx-auto text-emerald-600">
                  <Megaphone className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-slate-800 text-base">{t.resident.announcements.emptyTitle}</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  {t.resident.announcements.emptyBody}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Urgent Alert */}
                {announcements.some((a) => a.priority === 'urgent') && (
                  <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-3">
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                    <div>
                      <strong className="block font-bold">{t.resident.announcements.urgentBannerTitle}</strong>
                      <span>{t.resident.announcements.urgentBannerBody}</span>
                    </div>
                  </div>
                )}

                {/* Announcements List */}
                {announcements.map((a) => (
                  <div
                    key={a.id}
                    className={`bg-white rounded-3xl border shadow-xs overflow-hidden transition-all ${
                      a.priority === 'urgent'
                        ? 'border-rose-200 ring-2 ring-rose-500/10'
                        : a.priority === 'important'
                        ? 'border-amber-200 ring-2 ring-amber-500/10'
                        : 'border-slate-200'
                    }`}
                  >
                    {/* Header */}
                    <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/40">
                      <div className="flex items-center gap-2.5">
                        {a.priority === 'urgent' ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200 shrink-0">
                            <AlertCircle className="w-3.5 h-3.5" />
                            {t.resident.announcements.badgeUrgent}
                          </span>
                        ) : a.priority === 'important' ? (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {t.resident.announcements.badgeImportant}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-3 py-1 rounded-xl text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200 shrink-0">
                            <Info className="w-3.5 h-3.5" />
                            {t.resident.announcements.badgeInfo}
                          </span>
                        )}
                        <h4 className="font-bold text-slate-900 text-sm sm:text-base">
                          {a.title}
                        </h4>
                      </div>

                      <div className="flex items-center gap-1.5 text-slate-400 font-mono text-[11px] self-end sm:self-auto">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>
                          {new Date(a.published_at).toLocaleString(locale, {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>

                    {/* Content */}
                    <div className="p-5 sm:p-6">
                      <div className="text-xs sm:text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50/60 p-4 sm:p-5 rounded-2xl border border-slate-100/80">
                        {a.content}
                      </div>
                    </div>

                    {/* Footer */}
                    <div className="px-5 py-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                      <div className="flex items-center gap-1.5">
                        <span>{t.resident.announcements.publishedBy}</span>
                        <strong className="text-slate-800 font-semibold">
                          {a.author_name || t.resident.announcements.defaultAuthor}
                        </strong>
                      </div>
                      <span className="text-emerald-700 font-medium text-[10px]">
                        {t.resident.announcements.officialFooter}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: About */}
        {activeTab === 'overview' && (
          <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 space-y-4">
            <h3 className="font-bold text-slate-900 text-base">{t.resident.overview.title}</h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              {t.resident.overview.body}
            </p>
          </div>
        )}
      </main>

      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        isFirstLogin={isFirstLoginPrompt}
      />
    </div>
  );
}
