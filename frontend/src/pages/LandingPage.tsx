import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../store/auth';
import { authApi } from '../api/auth';
import { useI18n } from '../i18n';
import { LanguageSwitcher } from '../components/ui/LanguageSwitcher';
import {
  Building2,
  Wallet,
  Gauge,
  Receipt,
  FileText,
  ShieldCheck,
  Layers,
  ArrowRight,
  Check,
  Megaphone,
  LogIn,
  UserPlus,
  Loader2,
  AlertCircle,
  KeyRound,
} from 'lucide-react';

export function LandingPage() {
  const navigate = useNavigate();
  const { isAuthenticated, user, setAuth } = useAuthStore();
  const { t } = useI18n();

  const [demoLoading, setDemoLoading] = useState<'admin' | 'resident' | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);

  const getDashboardPath = () => {
    if (!user) return '/login';
    if (user.role === 'owner') return '/owner/sites';
    if (user.role === 'admin') return '/admin/dashboard';
    return '/resident/dashboard';
  };

  const handleDemoLogin = async (role: 'admin' | 'resident') => {
    setDemoError(null);
    setDemoLoading(role);

    try {
      const login = role === 'admin' ? '05551234567' : '05423010001';
      const response = await authApi.login({ login, password: 'Demo1234!' });
      setAuth(response);

      if (role === 'admin') {
        navigate('/admin/dashboard');
      } else {
        navigate('/resident/dashboard');
      }
    } catch (err: unknown) {
      if (
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        typeof (err as { response?: { data?: { error?: string } } }).response?.data?.error === 'string'
      ) {
        setDemoError((err as { response: { data: { error: string } } }).response.data.error);
      } else {
        setDemoError(t.landing.demoLoginFailed);
      }
    } finally {
      setDemoLoading(null);
    }
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col selection:bg-blue-500 selection:text-white">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Logo & Brand */}
          <Link to="/" className="flex items-center gap-3 shrink-0">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
              <Building2 className="w-5 h-5" />
            </div>
            <span className="font-bold text-slate-900 text-lg tracking-tight hidden sm:inline">
              {t.common.brandName}
            </span>
          </Link>

          {/* Center Navigation Links */}
          <nav className="hidden md:flex items-center gap-8">
            <a
              href="#ozellikler"
              className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
            >
              {t.landing.navFeatures}
            </a>
            <a
              href="#fiyatlandirma"
              className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
            >
              {t.landing.navPricing}
            </a>
            <a
              href="#demo"
              className="text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors"
            >
              {t.landing.navDemo}
            </a>
          </nav>

          {/* Right Action Buttons */}
          <div className="flex items-center gap-2 sm:gap-3">
            <LanguageSwitcher />
            {isAuthenticated && user ? (
              <Link
                to={getDashboardPath()}
                className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors shadow-xs"
              >
                <span>{t.landing.navGoDashboard}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-slate-700 hover:text-slate-900 transition-colors"
                >
                  <LogIn className="w-4 h-4 text-slate-500" />
                  <span className="hidden sm:inline">{t.landing.navLogin}</span>
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors shadow-xs"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{t.landing.navRegister}</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-slate-50/70 border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-20 sm:pt-24 sm:pb-28 text-center">
            {/* Top Badge */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-semibold mb-6 shadow-xs">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              <span>{t.landing.heroBadge}</span>
            </div>

            {/* Main Headline */}
            <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight max-w-4xl mx-auto leading-tight">
              {t.landing.heroTitle}
            </h1>

            {/* Subheadline */}
            <p className="mt-6 text-base sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed">
              {t.landing.heroSubtitle}
            </p>

            {/* Primary CTAs */}
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
              <Link
                to="/register"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-base shadow-sm transition-colors"
              >
                <UserPlus className="w-5 h-5" />
                <span>{t.landing.heroCtaRegister}</span>
              </Link>
              <a
                href="#demo"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 bg-white hover:bg-slate-100 text-slate-800 font-semibold rounded-xl text-base border border-slate-300 shadow-xs transition-colors"
              >
                <LogIn className="w-5 h-5 text-slate-500" />
                <span>{t.landing.heroCtaDemo}</span>
              </a>
            </div>

            {/* Key Facts Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-16 text-left">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm mb-3">
                  01
                </div>
                <h2 className="text-sm font-bold text-slate-900 mb-1">
                  {t.landing.fact1Title}
                </h2>
                <p className="text-xs text-slate-600 leading-normal">
                  {t.landing.fact1Desc}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm mb-3">
                  02
                </div>
                <h2 className="text-sm font-bold text-slate-900 mb-1">
                  {t.landing.fact2Title}
                </h2>
                <p className="text-xs text-slate-600 leading-normal">
                  {t.landing.fact2Desc}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm mb-3">
                  03
                </div>
                <h2 className="text-sm font-bold text-slate-900 mb-1">
                  {t.landing.fact3Title}
                </h2>
                <p className="text-xs text-slate-600 leading-normal">
                  {t.landing.fact3Desc}
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-sm mb-3">
                  04
                </div>
                <h2 className="text-sm font-bold text-slate-900 mb-1">
                  {t.landing.fact4Title}
                </h2>
                <p className="text-xs text-slate-600 leading-normal">
                  {t.landing.fact4Desc}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Core Capabilities Section */}
        <section id="ozellikler" className="py-20 sm:py-24 bg-white border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-16">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
                {t.landing.featuresEyebrow}
              </span>
              <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 tracking-tight mt-4">
                {t.landing.featuresTitle}
              </h2>
              <p className="mt-3 text-base text-slate-600">
                {t.landing.featuresSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {/* Feature 1 */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 transition-colors hover:border-slate-300">
                <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center mb-5 shadow-xs">
                  <Receipt className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">
                  {t.landing.feature1Title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t.landing.feature1Desc}
                </p>
              </div>

              {/* Feature 2 */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 transition-colors hover:border-slate-300">
                <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center mb-5 shadow-xs">
                  <Wallet className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">
                  {t.landing.feature2Title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t.landing.feature2Desc}
                </p>
              </div>

              {/* Feature 3 */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 transition-colors hover:border-slate-300">
                <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center mb-5 shadow-xs">
                  <FileText className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">
                  {t.landing.feature3Title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t.landing.feature3Desc}
                </p>
              </div>

              {/* Feature 4 */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 transition-colors hover:border-slate-300">
                <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center mb-5 shadow-xs">
                  <Gauge className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">
                  {t.landing.feature4Title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t.landing.feature4Desc}
                </p>
              </div>

              {/* Feature 5 */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 transition-colors hover:border-slate-300">
                <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center mb-5 shadow-xs">
                  <Layers className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">
                  {t.landing.feature5Title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t.landing.feature5Desc}
                </p>
              </div>

              {/* Feature 6 */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-6 transition-colors hover:border-slate-300">
                <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center mb-5 shadow-xs">
                  <Megaphone className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-slate-900 mb-2">
                  {t.landing.feature6Title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {t.landing.feature6Desc}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing / Free Tier Section */}
        <section id="fiyatlandirma" className="py-20 sm:py-24 bg-slate-50/70 border-b border-slate-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-16">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
                {t.landing.pricingEyebrow}
              </span>
              <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 tracking-tight mt-4">
                {t.landing.pricingTitle}
              </h2>
              <p className="mt-3 text-base text-slate-600">
                {t.landing.pricingSubtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
              {/* Plan 1: Free Tier */}
              <div className="bg-white border-2 border-blue-600 rounded-3xl p-8 shadow-sm flex flex-col justify-between relative">
                <div className="absolute -top-3.5 left-8 bg-blue-600 text-white text-xs font-semibold px-3 py-1 rounded-full shadow-xs">
                  {t.landing.planFreeBadge}
                </div>
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xl font-bold text-slate-900">
                      {t.landing.planFreeTitle}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mb-6">
                    {t.landing.planFreeSubtitle}
                  </p>

                  <div className="flex items-baseline gap-2 mb-6">
                    <span className="text-4xl font-extrabold text-slate-900">{t.landing.planFreePrice}</span>
                    <span className="text-sm font-medium text-slate-500">{t.landing.planFreePeriod}</span>
                  </div>

                  <ul className="space-y-3.5 text-sm text-slate-700 mb-8">
                    <li className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{t.landing.planFreeItem1}</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{t.landing.planFreeItem2}</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{t.landing.planFreeItem3}</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{t.landing.planFreeItem4}</span>
                    </li>
                  </ul>
                </div>

                <Link
                  to="/register"
                  className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-xs text-sm"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{t.landing.planFreeCta}</span>
                </Link>
              </div>

              {/* Plan 2: Large Sites */}
              <div className="bg-white border border-slate-200 rounded-3xl p-8 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xl font-bold text-slate-900">
                      {t.landing.planProTitle}
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mb-6">
                    {t.landing.planProSubtitle}
                  </p>

                  <div className="flex items-baseline gap-2 mb-6">
                    <span className="text-3xl font-extrabold text-slate-900">{t.landing.planProPrice}</span>
                    <span className="text-sm font-medium text-slate-500">{t.landing.planProPeriod}</span>
                  </div>

                  <ul className="space-y-3.5 text-sm text-slate-700 mb-8">
                    <li className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                      <span>{t.landing.planProItem1}</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                      <span>{t.landing.planProItem2}</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                      <span>{t.landing.planProItem3}</span>
                    </li>
                    <li className="flex items-start gap-3">
                      <Check className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                      <span>{t.landing.planProItem4}</span>
                    </li>
                  </ul>
                </div>

                <Link
                  to="/register"
                  className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 transition-colors text-sm"
                >
                  <span>{t.landing.planProCta}</span>
                  <ArrowRight className="w-4 h-4 text-slate-500" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Live Demo Section */}
        <section id="demo" className="py-20 sm:py-24 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-3xl mx-auto mb-12">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
                {t.landing.demoEyebrow}
              </span>
              <h2 className="text-2xl sm:text-4xl font-bold text-slate-900 tracking-tight mt-4">
                {t.landing.demoTitle}
              </h2>
              <p className="mt-3 text-base text-slate-600">
                {t.landing.demoSubtitle}
              </p>
            </div>

            {demoError && (
              <div className="max-w-2xl mx-auto mb-8 bg-rose-50 border border-rose-200 text-rose-700 px-4 py-3 rounded-2xl text-sm flex items-center gap-2.5">
                <AlertCircle className="w-5 h-5 shrink-0 text-rose-500" />
                <span>{demoError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
              {/* Admin Demo Card */}
              <div className="bg-slate-50 border border-slate-200 rounded-3xl p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-blue-100 text-blue-800">
                      {t.landing.demoAdminBadge}
                    </span>
                    <KeyRound className="w-4 h-4 text-slate-400" />
                  </div>

                  <h3 className="text-xl font-bold text-slate-900 mb-2">
                    {t.landing.demoAdminTitle}
                  </h3>
                  <p className="text-xs text-slate-600 mb-5 leading-relaxed">
                    {t.landing.demoAdminDesc}
                  </p>

                  <div className="bg-white border border-slate-200 rounded-2xl p-4 mb-6 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{t.landing.demoPhoneLabel}</span>
                      <code className="font-mono font-bold text-slate-900">0555 123 45 67</code>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{t.landing.demoPasswordLabel}</span>
                      <code className="font-mono font-bold text-slate-900">Demo1234!</code>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={demoLoading !== null}
                  onClick={() => handleDemoLogin('admin')}
                  className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl font-semibold text-white bg-blue-600 hover:bg-blue-700 transition-colors shadow-xs text-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {demoLoading === 'admin' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t.landing.demoAdminLoading}</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4" />
                      <span>{t.landing.demoAdminCta}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Resident Demo Card */}
              <div className="bg-slate-50 border border-slate-200 rounded-3xl p-6 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-semibold px-3 py-1 rounded-full bg-emerald-100 text-emerald-800">
                      {t.landing.demoResidentBadge}
                    </span>
                    <KeyRound className="w-4 h-4 text-slate-400" />
                  </div>

                  <h3 className="text-xl font-bold text-slate-900 mb-2">
                    {t.landing.demoResidentTitle}
                  </h3>
                  <p className="text-xs text-slate-600 mb-5 leading-relaxed">
                    {t.landing.demoResidentDesc}
                  </p>

                  <div className="bg-white border border-slate-200 rounded-2xl p-4 mb-6 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{t.landing.demoPhoneLabel}</span>
                      <code className="font-mono font-bold text-slate-900">0542 301 00 01</code>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">{t.landing.demoPasswordLabel}</span>
                      <code className="font-mono font-bold text-slate-900">Demo1234!</code>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={demoLoading !== null}
                  onClick={() => handleDemoLogin('resident')}
                  className="w-full flex justify-center items-center gap-2 py-3 px-4 rounded-xl font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 transition-colors shadow-xs text-sm disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                >
                  {demoLoading === 'resident' ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{t.landing.demoResidentLoading}</span>
                    </>
                  ) : (
                    <>
                      <LogIn className="w-4 h-4 text-slate-600" />
                      <span>{t.landing.demoResidentCta}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <span className="font-bold text-slate-900 text-base tracking-tight block">
                  {t.common.brandName}
                </span>
                <span className="text-xs text-slate-500">
                  {t.landing.footerTagline}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-6 text-sm text-slate-600">
              <a href="#ozellikler" className="hover:text-slate-900 transition-colors">
                {t.landing.footerFeatures}
              </a>
              <a href="#fiyatlandirma" className="hover:text-slate-900 transition-colors">
                {t.landing.footerPricing}
              </a>
              <a href="#demo" className="hover:text-slate-900 transition-colors">
                {t.landing.footerDemo}
              </a>
              <Link to="/register" className="font-semibold text-blue-600 hover:text-blue-700">
                {t.landing.footerRegister}
              </Link>
              <Link to="/login" className="font-semibold text-slate-700 hover:text-slate-900">
                {t.landing.footerLogin}
              </Link>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500 gap-3">
            <span>{t.landing.footerRights}</span>
            <span>{t.landing.footerFreeNote}</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
