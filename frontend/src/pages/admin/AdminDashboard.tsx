import { useState, useMemo, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { adminApi } from '../../api/admin';
import { ownerApi } from '../../api/owner';
import { dueApi } from '../../api/due';
import { paymentApi } from '../../api/payment';
import { expenseApi } from '../../api/expense';
import { meterApi } from '../../api/meter';
import { announcementApi } from '../../api/announcement';
import { residentApi } from '../../api/resident';
import { useAuthStore } from '../../store/auth';
import { authApi } from '../../api/auth';
import { toast } from '../../store/toast';
import { MonthlyReportModal } from '../../components/reports/MonthlyReportModal';
import { MeterTypesModal } from '../../components/meters/MeterTypesModal';
import { MeterDistributionModal } from '../../components/meters/MeterDistributionModal';
import { MeterDistributionDetailModal } from '../../components/meters/MeterDistributionDetailModal';
import { AnnouncementModal } from '../../components/announcements/AnnouncementModal';
import type { Apartment, CreateApartmentRequest, ResidentInput, RemoveTenantRequest } from '../../types/apartment';
import type { SetDueRatePayload, CreateManualDebtPayload, CreateBulkDebtPayload, DebtType, DebtDetail } from '../../types/due';
import type { RecordPaymentRequest, PaymentMethod } from '../../types/payment';
import type { ExpenseCategory, CreateExpensePayload } from '../../types/expense';
import type { Announcement } from '../../types/announcement';
import { maskPhoneInput, cleanPhone, formatPhone } from '../../utils/phone';
import { formatPeriodMonthYear } from '../../utils/date';
import { isDemoUser } from '../../utils/demo';
import { ChangePasswordModal } from '../../components/auth/ChangePasswordModal';
import { LanguageSwitcher } from '../../components/ui/LanguageSwitcher';
import { useI18n } from '../../i18n';
import {
  Building,
  Plus,
  Home,
  Layers,
  LogOut,
  KeyRound,
  ArrowLeft,
  ArrowLeftRight,
  UserCheck,
  UserX,
  UserPlus,
  History,
  Trash2,
  AlertTriangle,
  X,
  Loader2,
  Shield,
  Search,
  Receipt,
  BadgeDollarSign,
  CheckCircle2,
  RotateCcw,
  CreditCard,
  Banknote,
  Calendar,
  Users,
  Wallet,
  TrendingDown,
  TrendingUp,
  Tag,
  FileText,
  Pencil,
  Landmark,
  Printer,
  Gauge,
  Megaphone,
  Info,
  AlertCircle,
  Paperclip,
  ExternalLink,
} from 'lucide-react';

export function AdminDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, updateUser, logout } = useAuthStore();
  const { t, language, locale, fmt } = useI18n();

  const { data: adminSites = [] } = useQuery({
    queryKey: ['admin', 'sites'],
    queryFn: adminApi.listSites,
  });

  const siteIdQuery = searchParams.get('siteId') || user?.site_id || adminSites[0]?.id || undefined;
  const currentAdminSite = useMemo(
    () => adminSites.find((s) => s.id === siteIdQuery) || adminSites[0],
    [adminSites, siteIdQuery]
  );

  const isOwnerViewing = user?.role === 'owner';

  const [activeTab, setActiveTab] = useState<'apartments' | 'blocks' | 'dues' | 'debts' | 'payments' | 'expenses' | 'treasury' | 'meters' | 'announcements'>('apartments');
  const [search, setSearch] = useState('');

  // Modals state
  const [isAptModalOpen, setIsAptModalOpen] = useState(false);
  const [isBlockModalOpen, setIsBlockModalOpen] = useState(false);
  const [newBlockName, setNewBlockName] = useState('');

  // Meter Modals State
  const [isMeterTypesModalOpen, setIsMeterTypesModalOpen] = useState(false);
  const [isMeterDistModalOpen, setIsMeterDistModalOpen] = useState(false);
  const [selectedPeriodForDetail, setSelectedPeriodForDetail] = useState<string | null>(null);

  // Announcement Modals State
  const [isAnnouncementModalOpen, setIsAnnouncementModalOpen] = useState(false);
  const [selectedAnnouncementForEdit, setSelectedAnnouncementForEdit] = useState<Announcement | null>(null);
  const [announcementToDelete, setAnnouncementToDelete] = useState<Announcement | null>(null);
  const [announcementSearch, setAnnouncementSearch] = useState('');

  // Resident Modals
  const [activeAptForAction, setActiveAptForAction] = useState<Apartment | null>(null);
  const [residentModalMode, setResidentModalMode] = useState<'owner' | 'tenant' | null>(null);
  const [editingResidentId, setEditingResidentId] = useState<string | null>(null);
  const [residentForm, setResidentForm] = useState<ResidentInput>({
    full_name: '',
    email: '',
    phone: '',
    password: '',
  });

  // Remove Tenant Modal
  const [isRemoveTenantModalOpen, setIsRemoveTenantModalOpen] = useState(false);
  const [removeTenantForm, setRemoveTenantForm] = useState<RemoveTenantRequest>({
    debt_action: 'keep',
    notes: '',
  });

  // History Modal
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);

  // Monthly Report Modal
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportModalType, setReportModalType] = useState<'income' | 'expense'>('income');

  // Change Password Modal
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  // Create Site Modal State
  const [isCreateSiteModalOpen, setIsCreateSiteModalOpen] = useState(false);
  const [newSiteForm, setNewSiteForm] = useState<{ name: string; address: string }>({
    name: '',
    address: '',
  });
  const [createSiteError, setCreateSiteError] = useState<string | null>(null);

  // Site Details (when owner views a specific site)
  const { data: siteDetails } = useQuery({
    queryKey: ['owner', 'site', siteIdQuery],
    queryFn: () => ownerApi.getSiteDetails(siteIdQuery!),
    enabled: isOwnerViewing && !!siteIdQuery,
  });
  const currentSiteName = siteDetails?.name || currentAdminSite?.name || t.admin.header.defaultSiteName;

  const createSiteMutation = useMutation({
    mutationFn: (payload: { name: string; address?: string }) => adminApi.createSite(payload),
    onSuccess: (createdSite) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'sites'] });
      if (!user?.site_id) {
        updateUser({ site_id: createdSite.id });
      }
      setSearchParams({ siteId: createdSite.id });
      setIsCreateSiteModalOpen(false);
      setNewSiteForm({ name: '', address: '' });
      setCreateSiteError(null);
      toast.success(t.admin.toasts.siteCreated);
    },
    onError: (err: unknown) => {
      if (
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        typeof (err as { response?: { data?: { error?: string } } }).response?.data?.error === 'string'
      ) {
        setCreateSiteError((err as { response: { data: { error: string } } }).response.data.error);
      } else {
        setCreateSiteError(t.admin.toasts.siteCreateError);
      }
    },
  });

  // New Apartment Form
  const [newApt, setNewApt] = useState<CreateApartmentRequest>({
    door_number: '',
    floor: undefined,
    block_id: undefined,
    owner: undefined,
    tenant: undefined,
  });
  const [hasOwnerOnCreate, setHasOwnerOnCreate] = useState(false);
  const [hasTenantOnCreate, setHasTenantOnCreate] = useState(false);
  const [aptError, setAptError] = useState<string | null>(null);

  // Queries
  const { data: myApartments = [] } = useQuery({
    queryKey: ['resident', 'my-apartments'],
    queryFn: residentApi.getMyApartments,
  });

  const { data: rawApartments = [], isLoading: isLoadingApts } = useQuery({
    queryKey: ['admin', 'apartments', siteIdQuery],
    queryFn: () => adminApi.listApartments(siteIdQuery),
  });

  const apartments = useMemo(() => {
    return [...rawApartments].sort((a, b) => {
      const blockCompare = (a.block_name || '').localeCompare(b.block_name || '', locale, { numeric: true });
      if (blockCompare !== 0) return blockCompare;
      return a.door_number.localeCompare(b.door_number, locale, { numeric: true });
    });
  }, [rawApartments, locale]);

  const { data: blocks = [], isLoading: isLoadingBlocks } = useQuery({
    queryKey: ['admin', 'blocks', siteIdQuery],
    queryFn: () => adminApi.listBlocks(siteIdQuery),
  });

  const { data: tenantHistory = [], isLoading: isLoadingHistory } = useQuery({
    queryKey: ['admin', 'tenant-history', activeAptForAction?.id],
    queryFn: () => adminApi.listTenantHistory(activeAptForAction!.id),
    enabled: !!activeAptForAction && isHistoryModalOpen,
  });

  // Mutations
  const createAptMutation = useMutation({
    mutationFn: (payload: CreateApartmentRequest) => adminApi.createApartment(payload, siteIdQuery),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'apartments', siteIdQuery] });
      queryClient.invalidateQueries({ queryKey: ['resident', 'my-apartments'] });
      if (user?.phone) {
        const myCleanPhone = cleanPhone(user.phone);
        if (variables.owner && cleanPhone(variables.owner.phone) === myCleanPhone && variables.owner.full_name.trim()) {
          updateUser({ full_name: variables.owner.full_name.trim() });
        } else if (variables.tenant && cleanPhone(variables.tenant.phone) === myCleanPhone && variables.tenant.full_name.trim()) {
          updateUser({ full_name: variables.tenant.full_name.trim() });
        }
      }
      setIsAptModalOpen(false);
      setNewApt({ door_number: '', floor: undefined, block_id: undefined, is_due_exempt: false });
      setHasOwnerOnCreate(false);
      setHasTenantOnCreate(false);
      setAptError(null);
      toast.success(t.admin.toasts.aptCreated);
    },
    onError: (err: unknown) => {
      if (
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        typeof (err as { response?: { data?: { error?: string } } }).response?.data?.error === 'string'
      ) {
        setAptError((err as { response: { data: { error: string } } }).response.data.error);
      } else {
        setAptError(t.admin.toasts.aptCreateError);
      }
    },
  });

  const [selectedExemptAptId, setSelectedExemptAptId] = useState<string>('');

  const setDueExemptMutation = useMutation({
    mutationFn: ({ aptId, isDueExempt }: { aptId: string; isDueExempt: boolean }) =>
      adminApi.setDueExempt(aptId, isDueExempt, siteIdQuery),
    onSuccess: (updatedApt) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'apartments', siteIdQuery] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'debts', siteIdQuery] });
      queryClient.invalidateQueries({ queryKey: ['resident', 'debts'] });
      setSelectedExemptAptId('');
      toast.success(
        updatedApt.is_due_exempt
          ? fmt(t.admin.toasts.exemptEnabled, { door: updatedApt.door_number })
          : fmt(t.admin.toasts.exemptDisabled, { door: updatedApt.door_number })
      );
    },
    onError: () => {
      toast.error(t.admin.toasts.exemptError);
    },
  });

  const softDeleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.softDeleteApartment(id, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'apartments', siteIdQuery] });
      queryClient.invalidateQueries({ queryKey: ['resident', 'my-apartments'] });
      toast.success(t.admin.toasts.aptDeleted);
    },
    onError: () => {
      toast.error(t.admin.toasts.aptDeleteError);
    },
  });

  const createBlockMutation = useMutation({
    mutationFn: (name: string) => adminApi.createBlock(name, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'blocks', siteIdQuery] });
      setNewBlockName('');
      setIsBlockModalOpen(false);
      toast.success(t.admin.toasts.blockCreated);
    },
    onError: () => {
      toast.error(t.admin.toasts.blockCreateError);
    },
  });

  const deleteBlockMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteBlock(id, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'blocks', siteIdQuery] });
      toast.success(t.admin.toasts.blockDeleted);
    },
    onError: () => {
      toast.error(t.admin.toasts.blockDeleteError);
    },
  });

  const setResidentMutation = useMutation({
    mutationFn: ({ aptId, res, mode }: { aptId: string; res: ResidentInput; mode: 'owner' | 'tenant' }) =>
      mode === 'owner'
        ? adminApi.setOwner(aptId, res, siteIdQuery)
        : adminApi.setTenant(aptId, res, siteIdQuery),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'apartments', siteIdQuery] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'debts'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] });
      queryClient.invalidateQueries({ queryKey: ['report', 'payments'] });
      queryClient.invalidateQueries({ queryKey: ['resident', 'my-apartments'] });
      if (user?.phone && cleanPhone(variables.res.phone) === cleanPhone(user.phone) && variables.res.full_name.trim()) {
        updateUser({ full_name: variables.res.full_name.trim() });
      }
      setResidentModalMode(null);
      setEditingResidentId(null);
      setActiveAptForAction(null);
      setResidentForm({ full_name: '', email: '', phone: '', password: '' });
      toast.success(t.admin.toasts.residentSaved);
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || t.admin.toasts.residentSaveError;
      toast.error(msg);
    },
  });

  const updateResidentMutation = useMutation({
    mutationFn: ({ residentId, res }: { residentId: string; res: ResidentInput }) =>
      adminApi.updateResident(residentId, res, siteIdQuery),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'apartments', siteIdQuery] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'debts'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] });
      queryClient.invalidateQueries({ queryKey: ['report', 'payments'] });
      queryClient.invalidateQueries({ queryKey: ['resident', 'my-apartments'] });
      if (
        user &&
        (variables.residentId === user.id ||
          (user.phone && cleanPhone(variables.res.phone) === cleanPhone(user.phone)))
      ) {
        updateUser({
          full_name: variables.res.full_name.trim(),
          phone: cleanPhone(variables.res.phone),
          email: variables.res.email?.trim() || null,
        });
      }
      setResidentModalMode(null);
      setEditingResidentId(null);
      setActiveAptForAction(null);
      setResidentForm({ full_name: '', email: '', phone: '', password: '' });
      toast.success(t.admin.toasts.residentUpdated);
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || t.admin.toasts.residentUpdateError;
      toast.error(msg);
    },
  });

  const removeTenantMutation = useMutation({
    mutationFn: ({ aptId, payload }: { aptId: string; payload: RemoveTenantRequest }) =>
      adminApi.removeTenant(aptId, payload, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'apartments', siteIdQuery] });
      queryClient.invalidateQueries({ queryKey: ['resident', 'my-apartments'] });
      setIsRemoveTenantModalOpen(false);
      setActiveAptForAction(null);
      setRemoveTenantForm({ debt_action: 'keep', notes: '' });
      toast.success(t.admin.toasts.tenantRemoved);
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || t.admin.toasts.tenantRemoveError;
      toast.error(msg);
    },
  });

  // Due & Debt State
  const [isSetDueModalOpen, setIsSetDueModalOpen] = useState(false);
  const [dueForm, setDueForm] = useState<SetDueRatePayload>({
    amount: 1000,
    effective_type: 'this_month',
    valid_from: '',
  });
  const [dueError, setDueError] = useState<string | null>(null);
  const [accrueSuccess, setAccrueSuccess] = useState<string | null>(null);

  // Debts Filter & Modal State
  const [debtStatusFilter, setDebtStatusFilter] = useState<string>('all');
  const [debtTypeFilter, setDebtTypeFilter] = useState<string>('all');
  const [debtAptFilter, setDebtAptFilter] = useState<string>('all');
  const [isManualDebtModalOpen, setIsManualDebtModalOpen] = useState(false);
  const [debtTargetMode, setDebtTargetMode] = useState<'single' | 'all'>('single');
  const [bulkDebtorTarget, setBulkDebtorTarget] = useState<'owner' | 'auto'>('owner');
  const [manualDebtForm, setManualDebtForm] = useState<CreateManualDebtPayload>({
    apartment_id: '',
    type: 'fixture',
    amount: 0,
    description: '',
  });
  const [manualDebtError, setManualDebtError] = useState<string | null>(null);

  // Payment Modal State
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [selectedDebtForPayment, setSelectedDebtForPayment] = useState<DebtDetail | null>(null);
  const [paymentForm, setPaymentForm] = useState<{
    amount: number;
    payment_method: PaymentMethod;
    payment_date: string;
    notes: string;
  }>({
    amount: 0,
    payment_method: 'cash',
    payment_date: new Date().toISOString().split('T')[0],
    notes: '',
  });
  const [paymentError, setPaymentError] = useState<string | null>(null);

  // Debt Payment History Modal State
  const [isDebtPaymentHistoryModalOpen, setIsDebtPaymentHistoryModalOpen] = useState(false);
  const [selectedDebtForHistory, setSelectedDebtForHistory] = useState<DebtDetail | null>(null);

  // Payments Tab Filters
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<string>('all');
  const [paymentAptFilter, setPaymentAptFilter] = useState<string>('all');
  const [paymentStartDate, setPaymentStartDate] = useState<string>('');
  const [paymentEndDate, setPaymentEndDate] = useState<string>('');

  // Expenses Tab State & Filters
  const [expenseCatFilter, setExpenseCatFilter] = useState<string>('all');
  const [expenseStartDate, setExpenseStartDate] = useState<string>('');
  const [expenseEndDate, setExpenseEndDate] = useState<string>('');

  // Expense Modal State
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);
  const [expenseForm, setExpenseForm] = useState<CreateExpensePayload>({
    category_id: '',
    amount: 0,
    expense_date: new Date().toISOString().split('T')[0],
    description: '',
    receipt_note: '',
  });
  const [expenseInvoiceFile, setExpenseInvoiceFile] = useState<File | null>(null);
  const expenseFileInputRef = useRef<HTMLInputElement>(null);
  const [isParsingExpense, setIsParsingExpense] = useState(false);
  const [expenseParseMessage, setExpenseParseMessage] = useState<{ type: 'success' | 'warning'; text: string } | null>(null);
  const [expenseError, setExpenseError] = useState<string | null>(null);

  const resetExpenseInvoiceState = () => {
    setExpenseInvoiceFile(null);
    setExpenseParseMessage(null);
    setIsParsingExpense(false);
    if (expenseFileInputRef.current) {
      expenseFileInputRef.current.value = '';
    }
  };

  const runExpenseInvoiceParse = async (file: File) => {
    setIsParsingExpense(true);
    setExpenseParseMessage(null);
    try {
      const parsed = await expenseApi.parseExpenseInvoice(file, siteIdQuery);
      const filledFields: string[] = [];

      setExpenseForm((prev) => {
        const next = { ...prev };
        if (parsed.category_id) {
          next.category_id = parsed.category_id;
          filledFields.push(t.admin.expenses.fieldCategory);
        }
        if (typeof parsed.amount === 'number' && parsed.amount > 0) {
          next.amount = parsed.amount;
          filledFields.push(t.admin.expenses.fieldAmount);
        }
        if (parsed.expense_date) {
          next.expense_date = parsed.expense_date;
          filledFields.push(t.admin.expenses.fieldDate);
        }
        if (parsed.description) {
          next.description = parsed.description;
          filledFields.push(t.admin.expenses.fieldDesc);
        }
        if (parsed.receipt_note) {
          next.receipt_note = parsed.receipt_note;
          filledFields.push(t.admin.expenses.fieldReceipt);
        }
        return next;
      });

      if (filledFields.length > 0) {
        setExpenseParseMessage({
          type: 'success',
          text: fmt(t.admin.expenses.parseSuccess, { fields: filledFields.join(', ') }),
        });
      } else {
        setExpenseParseMessage({
          type: 'warning',
          text: t.admin.expenses.parseNoFields,
        });
      }
    } catch (err: any) {
      setExpenseParseMessage({
        type: 'warning',
        text: err.response?.data?.error || t.admin.expenses.parseFailed,
      });
    } finally {
      setIsParsingExpense(false);
    }
  };

  // Category Management Modal State
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCategory, setEditingCategory] = useState<ExpenseCategory | null>(null);
  const [categoryError, setCategoryError] = useState<string | null>(null);

  // Initial Balance Modal State
  const [isInitialBalanceModalOpen, setIsInitialBalanceModalOpen] = useState(false);
  const [initialBalanceForm, setInitialBalanceForm] = useState<number>(0);
  const [initialBalanceError, setInitialBalanceError] = useState<string | null>(null);

  // Due & Debt Queries
  const { data: dueSummary, isLoading: isLoadingDues } = useQuery({
    queryKey: ['admin', 'dues', siteIdQuery],
    queryFn: () => dueApi.getDueRates(siteIdQuery),
  });

  const { data: debtData, isLoading: isLoadingDebts } = useQuery({
    queryKey: ['admin', 'debts', siteIdQuery, debtStatusFilter, debtTypeFilter, debtAptFilter],
    queryFn: () =>
      dueApi.getDebts({
        siteId: siteIdQuery,
        status: debtStatusFilter !== 'all' ? debtStatusFilter : undefined,
        type: debtTypeFilter !== 'all' ? debtTypeFilter : undefined,
        apartment_id: debtAptFilter !== 'all' ? debtAptFilter : undefined,
      }),
  });

  // Payments Queries
  const { data: payments = [], isLoading: isLoadingPayments } = useQuery({
    queryKey: ['admin', 'payments', siteIdQuery, paymentMethodFilter, paymentAptFilter, paymentStartDate, paymentEndDate],
    queryFn: () =>
      paymentApi.getPayments({
        siteId: siteIdQuery,
        payment_method: paymentMethodFilter !== 'all' ? paymentMethodFilter : undefined,
        apartment_id: paymentAptFilter !== 'all' ? paymentAptFilter : undefined,
        start_date: paymentStartDate || undefined,
        end_date: paymentEndDate || undefined,
      }),
  });

  const { data: paymentStats } = useQuery({
    queryKey: ['admin', 'payment-stats', siteIdQuery],
    queryFn: () => paymentApi.getPaymentStats(siteIdQuery),
  });

  const { data: debtPayments = [], isLoading: isLoadingDebtPayments } = useQuery({
    queryKey: ['admin', 'debt-payments', selectedDebtForHistory?.id],
    queryFn: () => paymentApi.getPaymentsByDebt(selectedDebtForHistory!.id, siteIdQuery),
    enabled: !!selectedDebtForHistory && isDebtPaymentHistoryModalOpen,
  });

  // Expense & Treasury Queries
  const { data: expenseCategories = [] } = useQuery({
    queryKey: ['admin', 'expense-categories', siteIdQuery],
    queryFn: () => expenseApi.listCategories(true, siteIdQuery),
  });

  const { data: allExpenseCategories = [] } = useQuery({
    queryKey: ['admin', 'all-expense-categories', siteIdQuery],
    queryFn: () => expenseApi.listCategories(false, siteIdQuery),
    enabled: isCategoryModalOpen,
  });

  const { data: expenseData, isLoading: isLoadingExpenses } = useQuery({
    queryKey: ['admin', 'expenses', siteIdQuery, expenseCatFilter, expenseStartDate, expenseEndDate],
    queryFn: () =>
      expenseApi.listExpenses(
        {
          category_id: expenseCatFilter !== 'all' ? expenseCatFilter : undefined,
          start_date: expenseStartDate || undefined,
          end_date: expenseEndDate || undefined,
        },
        siteIdQuery
      ),
  });

  const { data: treasuryData, isLoading: isLoadingTreasury } = useQuery({
    queryKey: ['admin', 'treasury', siteIdQuery],
    queryFn: () => expenseApi.getAdminTreasury(siteIdQuery),
  });

  // Due & Debt Mutations
  const setDueMutation = useMutation({
    mutationFn: (payload: SetDueRatePayload) => dueApi.setDueRate(payload, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'dues', siteIdQuery] });
      setIsSetDueModalOpen(false);
      setDueError(null);
      toast.success(t.admin.toasts.dueUpdated);
    },
    onError: (err: unknown) => {
      if (
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        typeof (err as { response?: { data?: { error?: string } } }).response?.data?.error === 'string'
      ) {
        setDueError((err as { response: { data: { error: string } } }).response.data.error);
      } else {
        setDueError(t.admin.toasts.dueUpdateError);
      }
    },
  });

  const accrueMutation = useMutation({
    mutationFn: () => dueApi.accrueMonthlyDues(undefined, siteIdQuery),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'debts'] });
      setAccrueSuccess(
        fmt(t.admin.toasts.accrueAlert, {
          month: data.target_month,
          created: data.created_count,
          total: (data.created_count * data.amount).toLocaleString(locale),
          skipped: data.skipped_count,
        })
      );
      toast.success(fmt(t.admin.toasts.accrueToast, { month: data.target_month }));
      setTimeout(() => setAccrueSuccess(null), 8000);
    },
    onError: () => {
      toast.error(t.admin.toasts.accrueError);
    },
  });

  const createDebtMutation = useMutation({
    mutationFn: (payload: CreateManualDebtPayload) => dueApi.createManualDebt(payload, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'debts'] });
      setIsManualDebtModalOpen(false);
      setManualDebtForm({ apartment_id: '', type: 'fixture', amount: 0, description: '' });
      setManualDebtError(null);
      toast.success(t.admin.toasts.debtCreated);
    },
    onError: (err: unknown) => {
      if (
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        typeof (err as { response?: { data?: { error?: string } } }).response?.data?.error === 'string'
      ) {
        setManualDebtError((err as { response: { data: { error: string } } }).response.data.error);
      } else {
        setManualDebtError(t.admin.toasts.debtCreateError);
      }
    },
  });

  const createBulkDebtMutation = useMutation({
    mutationFn: (payload: CreateBulkDebtPayload) => dueApi.createBulkDebt(payload, siteIdQuery),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'debts'] });
      setIsManualDebtModalOpen(false);
      setManualDebtForm({ apartment_id: '', type: 'fixture', amount: 0, description: '' });
      setDebtTargetMode('single');
      setManualDebtError(null);
      const baseAlert = fmt(t.admin.toasts.bulkDebtAlert, {
        created: data.created_count,
        total: data.total_amount.toLocaleString(locale),
      });
      const skippedSuffix =
        data.skipped_count > 0
          ? fmt(t.admin.toasts.bulkDebtSkipped, { skipped: data.skipped_count })
          : '';
      setAccrueSuccess(`${baseAlert}${skippedSuffix}`);
      toast.success(fmt(t.admin.toasts.bulkDebtToast, { created: data.created_count }));
      setTimeout(() => setAccrueSuccess(null), 8000);
    },
    onError: (err: unknown) => {
      if (
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        typeof (err as { response?: { data?: { error?: string } } }).response?.data?.error === 'string'
      ) {
        setManualDebtError((err as { response: { data: { error: string } } }).response.data.error);
      } else {
        setManualDebtError(t.admin.toasts.bulkDebtCreateError);
      }
    },
  });

  const deleteDebtMutation = useMutation({
    mutationFn: (id: string) => dueApi.deleteDebt(id, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'debts'] });
      toast.success(t.admin.toasts.debtDeleted);
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || t.admin.toasts.debtDeleteError;
      toast.error(msg);
    },
  });

  const recordPaymentMutation = useMutation({
    mutationFn: (payload: RecordPaymentRequest) => paymentApi.recordPayment(payload, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'payment-stats'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'debts'] });
      setIsPaymentModalOpen(false);
      setSelectedDebtForPayment(null);
      setPaymentError(null);
      toast.success(t.admin.toasts.paymentRecorded);
    },
    onError: (err: unknown) => {
      if (
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        typeof (err as { response?: { data?: { error?: string } } }).response?.data?.error === 'string'
      ) {
        setPaymentError((err as { response: { data: { error: string } } }).response.data.error);
      } else {
        setPaymentError(t.admin.toasts.paymentRecordError);
      }
    },
  });

  const deletePaymentMutation = useMutation({
    mutationFn: (id: string) => paymentApi.deletePayment(id, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'payments'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'payment-stats'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'debts'] });
      if (selectedDebtForHistory) {
        queryClient.invalidateQueries({ queryKey: ['admin', 'debt-payments', selectedDebtForHistory.id] });
      }
      toast.success(t.admin.toasts.paymentDeleted);
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || t.admin.toasts.paymentDeleteError;
      toast.error(msg);
    },
  });

  // Expense & Category Mutations
  const createExpenseMutation = useMutation({
    mutationFn: (payload: CreateExpensePayload) => expenseApi.createExpense(payload, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'expenses'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'treasury'] });
      setIsExpenseModalOpen(false);
      setExpenseForm({
        category_id: '',
        amount: 0,
        expense_date: new Date().toISOString().split('T')[0],
        description: '',
        receipt_note: '',
      });
      resetExpenseInvoiceState();
      setExpenseError(null);
      toast.success(t.admin.toasts.expenseCreated);
    },
    onError: (err: unknown) => {
      if (
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        typeof (err as { response?: { data?: { error?: string } } }).response?.data?.error === 'string'
      ) {
        setExpenseError((err as { response: { data: { error: string } } }).response.data.error);
      } else {
        setExpenseError(t.admin.toasts.expenseCreateError);
      }
    },
  });

  const deleteExpenseMutation = useMutation({
    mutationFn: (id: string) => expenseApi.deleteExpense(id, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'expenses'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'treasury'] });
      toast.success(t.admin.toasts.expenseDeleted);
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || t.admin.toasts.expenseDeleteError;
      toast.error(msg);
    },
  });

  const createCategoryMutation = useMutation({
    mutationFn: (name: string) => expenseApi.createCategory({ name }, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'expense-categories'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'all-expense-categories'] });
      setNewCategoryName('');
      setCategoryError(null);
      toast.success(t.admin.toasts.categoryCreated);
    },
    onError: (err: unknown) => {
      if (
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        typeof (err as { response?: { data?: { error?: string } } }).response?.data?.error === 'string'
      ) {
        setCategoryError((err as { response: { data: { error: string } } }).response.data.error);
      } else {
        setCategoryError(t.admin.toasts.categoryCreateError);
      }
    },
  });

  const updateCategoryMutation = useMutation({
    mutationFn: ({ id, name, is_active }: { id: string; name: string; is_active?: boolean }) =>
      expenseApi.updateCategory(id, { name, is_active }, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'expense-categories'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'all-expense-categories'] });
      setEditingCategory(null);
      setCategoryError(null);
      toast.success(t.admin.toasts.categoryUpdated);
    },
    onError: (err: unknown) => {
      if (
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        typeof (err as { response?: { data?: { error?: string } } }).response?.data?.error === 'string'
      ) {
        setCategoryError((err as { response: { data: { error: string } } }).response.data.error);
      } else {
        setCategoryError(t.admin.toasts.categoryUpdateError);
      }
    },
  });

  const deleteCategoryMutation = useMutation({
    mutationFn: (id: string) => expenseApi.deleteCategory(id, siteIdQuery),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'expense-categories'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'all-expense-categories'] });
      toast.success(data?.message || t.admin.toasts.categoryDeleted);
    },
    onError: (err: unknown) => {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || t.admin.toasts.categoryDeleteError;
      toast.error(msg);
    },
  });

  const updateInitialBalanceMutation = useMutation({
    mutationFn: (initialBalance: number) =>
      expenseApi.updateInitialBalance({ initial_balance: initialBalance }, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'treasury'] });
      setIsInitialBalanceModalOpen(false);
      setInitialBalanceError(null);
      toast.success(t.admin.toasts.initialBalanceUpdated);
    },
    onError: (err: unknown) => {
      if (
        typeof err === 'object' &&
        err !== null &&
        'response' in err &&
        typeof (err as { response?: { data?: { error?: string } } }).response?.data?.error === 'string'
      ) {
        setInitialBalanceError((err as { response: { data: { error: string } } }).response.data.error);
      } else {
        setInitialBalanceError(t.admin.toasts.initialBalanceUpdateError);
      }
    },
  });

  // Meters & Consumption Periods
  const { data: consumptionPeriods = [], isLoading: isLoadingPeriods } = useQuery({
    queryKey: ['admin', 'consumption-periods', siteIdQuery],
    queryFn: () => meterApi.listConsumptionPeriods(siteIdQuery),
    enabled: activeTab === 'meters',
  });

  const deletePeriodMutation = useMutation({
    mutationFn: (id: string) => meterApi.deleteConsumptionPeriod(id, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'consumption-periods', siteIdQuery] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'debts', siteIdQuery] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'meter-previous-readings', siteIdQuery] });
      toast.success(t.admin.toasts.periodDeleted);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || t.admin.toasts.periodDeleteError);
    },
  });

  const meterTotalBilled = useMemo(() => {
    return consumptionPeriods.reduce((sum, p) => sum + p.total_bill_amount, 0);
  }, [consumptionPeriods]);

  const meterThisMonthBilled = useMemo(() => {
    const currentMonthPrefix = new Date().toISOString().substring(0, 7);
    return consumptionPeriods
      .filter((p) => p.period.startsWith(currentMonthPrefix))
      .reduce((sum, p) => sum + p.total_bill_amount, 0);
  }, [consumptionPeriods]);

  // Announcements Query & Mutation
  const { data: announcements = [], isLoading: isLoadingAnnouncements } = useQuery({
    queryKey: ['admin', 'announcements', siteIdQuery],
    queryFn: () => announcementApi.listAnnouncements(siteIdQuery),
    enabled: activeTab === 'announcements',
  });

  const deleteAnnouncementMutation = useMutation({
    mutationFn: (id: string) => announcementApi.deleteAnnouncement(id, siteIdQuery),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'announcements', siteIdQuery] });
      setAnnouncementToDelete(null);
      toast.success(t.admin.toasts.announcementDeleted);
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.error || t.admin.toasts.announcementDeleteError);
    },
  });

  const filteredAnnouncements = useMemo(() => {
    if (!announcementSearch.trim()) return announcements;
    const q = announcementSearch.toLowerCase();
    return announcements.filter(
      (a) => a.title.toLowerCase().includes(q) || a.content.toLowerCase().includes(q)
    );
  }, [announcements, announcementSearch]);

  const handleLogout = async () => {
    await authApi.logout();
    logout();
    navigate('/login');
  };

  const filteredApartments = apartments.filter((a) => {
    const q = search.toLowerCase();
    return (
      a.door_number.toLowerCase().includes(q) ||
      (a.block_name && a.block_name.toLowerCase().includes(q)) ||
      (a.owner_full_name && a.owner_full_name.toLowerCase().includes(q)) ||
      (a.tenant_full_name && a.tenant_full_name.toLowerCase().includes(q))
    );
  });

  const occupiedTenants = apartments.filter((a) => a.tenant_user_id).length;
  const occupiedOwners = apartments.filter((a) => a.owner_user_id && !a.tenant_user_id).length;
  const emptyCount = apartments.filter((a) => !a.tenant_user_id && !a.owner_user_id).length;

  const myResidentApt =
    (siteIdQuery ? myApartments.find((a) => a.site_id === siteIdQuery) : undefined) ||
    myApartments[0];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-16">
      {/* Top Navbar */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            {isOwnerViewing && (
              <button
                onClick={() => navigate('/owner/sites')}
                className="p-1.5 hover:bg-slate-100 rounded-lg text-slate-500 hover:text-slate-800 transition-colors mr-1 cursor-pointer shrink-0"
                title={t.admin.header.backToOwnerTitle}
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold shadow-md shadow-indigo-500/20 shrink-0">
              <Building className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-bold text-slate-900 leading-tight truncate">
                  {fmt(t.admin.header.panelTitle, {
                    site: isOwnerViewing && siteDetails ? siteDetails.name : currentSiteName,
                  })}
                </h1>
                {isOwnerViewing ? (
                  <span className="bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0">
                    {t.admin.header.ownerBadge}
                  </span>
                ) : (
                  <span className="bg-indigo-100 text-indigo-800 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider shrink-0">
                    {t.admin.header.adminBadge}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 truncate">
                {fmt(t.admin.header.freeLimitSubtitle, {
                  limit: currentAdminSite?.apartment_limit ?? 10,
                  active: apartments.length,
                })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <LanguageSwitcher />
            {!isOwnerViewing && (
              <>
                {adminSites.length > 0 && (
                  <select
                    value={siteIdQuery || ''}
                    onChange={(e) => setSearchParams({ siteId: e.target.value })}
                    className="text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-xl px-2.5 py-1.5 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 cursor-pointer max-w-[200px]"
                    title={t.admin.header.switchSiteTitle}
                  >
                    {adminSites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {fmt(t.admin.header.siteOption, {
                          name: s.name,
                          count: s.apartment_count,
                          limit: s.apartment_limit,
                        })}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => setIsCreateSiteModalOpen(true)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 py-1.5 px-3 rounded-xl transition-colors shadow-xs cursor-pointer"
                  title={t.admin.header.addSiteTitle}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden lg:inline">{t.admin.header.addSiteBtn}</span>
                </button>
              </>
            )}
            {myResidentApt && (
              <button
                onClick={() => navigate(`/resident/dashboard?site_id=${myResidentApt.site_id}`)}
                className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 py-1.5 px-3 rounded-xl transition-colors cursor-pointer"
                title={t.admin.header.residentSwitchTitle}
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">
                  {myResidentApt.is_owner ? t.admin.header.ownerViewLabel : t.admin.header.residentViewLabel} (No: {myResidentApt.door_number})
                </span>
              </button>
            )}
            <div className="hidden sm:flex items-center gap-2 bg-slate-100 py-1.5 px-3 rounded-lg text-xs font-medium text-slate-700">
              <Shield className="w-4 h-4 text-indigo-600" />
              <span>{user?.full_name}</span>
            </div>
            {!isDemoUser(user) && (
              <button
                onClick={() => setIsPasswordModalOpen(true)}
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 py-1.5 px-3 rounded-lg transition-colors cursor-pointer"
                title={t.admin.header.changePasswordTitle}
              >
                <KeyRound className="w-3.5 h-3.5 text-slate-500" />
                <span className="hidden xl:inline">{t.admin.header.changePasswordBtn}</span>
              </button>
            )}
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-xs text-rose-600 hover:text-rose-700 font-medium py-1.5 px-3 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">{t.common.logout}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Stats Row */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.stats.totalApartments}</span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900">{apartments.length}</span>
            </div>
            <span className="text-[11px] text-slate-400 block mt-1">{t.admin.stats.totalApartmentsSub}</span>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.stats.tenantOccupied}</span>
            <span className="text-2xl font-bold text-indigo-600">{occupiedTenants}</span>
            <span className="text-[11px] text-slate-400 block mt-1">{t.admin.stats.tenantOccupiedSub}</span>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.stats.ownerOccupied}</span>
            <span className="text-2xl font-bold text-emerald-600">{occupiedOwners}</span>
            <span className="text-[11px] text-slate-400 block mt-1">{t.admin.stats.ownerOccupiedSub}</span>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.stats.empty}</span>
            <span className="text-2xl font-bold text-slate-600">{emptyCount}</span>
            <span className="text-[11px] text-slate-400 block mt-1">{t.admin.stats.emptySub}</span>
          </div>
        </div>

        {/* Tab Navigation (Full-width, flex-wrap, no horizontal scroll) */}
        <div className="bg-slate-200/60 p-1.5 rounded-2xl flex flex-wrap items-center gap-1.5 shadow-2xs">
          {/* Layout Group */}
          <button
            onClick={() => setActiveTab('apartments')}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeTab === 'apartments'
                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/70'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Home className="w-3.5 h-3.5 shrink-0" />
            <span>{t.admin.tabs.apartments}</span>
            <span
              className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                activeTab === 'apartments' ? 'bg-blue-100 text-blue-800' : 'bg-slate-300/70 text-slate-700'
              }`}
            >
              {apartments.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('blocks')}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeTab === 'blocks'
                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/70'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>{t.admin.tabs.blocks}</span>
            <span
              className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                activeTab === 'blocks' ? 'bg-blue-100 text-blue-800' : 'bg-slate-300/70 text-slate-700'
              }`}
            >
              {blocks.length}
            </span>
          </button>

          <div className="hidden lg:block w-px h-5 bg-slate-300/80 mx-1 shrink-0" />

          {/* Accounting & Treasury Group */}
          <button
            onClick={() => setActiveTab('dues')}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeTab === 'dues'
                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/70'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Receipt className="w-3.5 h-3.5 shrink-0" />
            <span>{t.admin.tabs.dues}</span>
          </button>

          <button
            onClick={() => setActiveTab('debts')}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeTab === 'debts'
                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/70'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <BadgeDollarSign className="w-3.5 h-3.5 shrink-0" />
            <span>{t.admin.tabs.debts}</span>
            <span
              className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                activeTab === 'debts' ? 'bg-blue-100 text-blue-800' : 'bg-slate-300/70 text-slate-700'
              }`}
            >
              {debtData?.stats?.total_count || 0}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('payments')}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeTab === 'payments'
                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/70'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5 shrink-0" />
            <span>{t.admin.tabs.payments}</span>
            <span
              className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                activeTab === 'payments' ? 'bg-blue-100 text-blue-800' : 'bg-slate-300/70 text-slate-700'
              }`}
            >
              {paymentStats?.total_count || 0}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('expenses')}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeTab === 'expenses'
                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/70'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5 shrink-0" />
            <span>{t.admin.tabs.expenses}</span>
            <span
              className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                activeTab === 'expenses' ? 'bg-blue-100 text-blue-800' : 'bg-slate-300/70 text-slate-700'
              }`}
            >
              {expenseData?.stats?.total_count || 0}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('treasury')}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeTab === 'treasury'
                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/70'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Wallet className="w-3.5 h-3.5 shrink-0" />
            <span>{t.admin.tabs.treasury}</span>
          </button>

          <div className="hidden lg:block w-px h-5 bg-slate-300/80 mx-1 shrink-0" />

          {/* Site Operations Group */}
          <button
            onClick={() => setActiveTab('meters')}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeTab === 'meters'
                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/70'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Gauge className="w-3.5 h-3.5 shrink-0" />
            <span>{t.admin.tabs.meters}</span>
            <span
              className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                activeTab === 'meters' ? 'bg-blue-100 text-blue-800' : 'bg-slate-300/70 text-slate-700'
              }`}
            >
              {consumptionPeriods.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('announcements')}
            className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all cursor-pointer ${
              activeTab === 'announcements'
                ? 'bg-white text-blue-700 shadow-xs ring-1 ring-slate-200/70'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5 shrink-0" />
            <span>{t.admin.tabs.announcements}</span>
            <span
              className={`px-1.5 py-0.5 text-[10px] font-bold rounded-full ${
                activeTab === 'announcements' ? 'bg-blue-100 text-blue-800' : 'bg-slate-300/70 text-slate-700'
              }`}
            >
              {announcements.length}
            </span>
          </button>
        </div>

        {/* Tab Context & Action Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-2xs">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {activeTab === 'apartments' && t.admin.section.apartmentsTitle}
              {activeTab === 'blocks' && t.admin.section.blocksTitle}
              {activeTab === 'dues' && t.admin.section.duesTitle}
              {activeTab === 'debts' && t.admin.section.debtsTitle}
              {activeTab === 'payments' && t.admin.section.paymentsTitle}
              {activeTab === 'expenses' && t.admin.section.expensesTitle}
              {activeTab === 'treasury' && t.admin.section.treasuryTitle}
              {activeTab === 'meters' && t.admin.section.metersTitle}
              {activeTab === 'announcements' && t.admin.section.announcementsTitle}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {activeTab === 'apartments' &&
                fmt(t.admin.section.apartmentsSub, {
                  total: apartments.length,
                  occupied: occupiedTenants + occupiedOwners,
                  empty: emptyCount,
                })}
              {activeTab === 'blocks' && fmt(t.admin.section.blocksSub, { count: blocks.length })}
              {activeTab === 'dues' && t.admin.section.duesSub}
              {activeTab === 'debts' && fmt(t.admin.section.debtsSub, { count: debtData?.stats?.total_count || 0 })}
              {activeTab === 'payments' && fmt(t.admin.section.paymentsSub, { count: paymentStats?.total_count || 0 })}
              {activeTab === 'expenses' && fmt(t.admin.section.expensesSub, { count: expenseData?.stats?.total_count || 0 })}
              {activeTab === 'treasury' && t.admin.section.treasurySub}
              {activeTab === 'meters' && fmt(t.admin.section.metersSub, { count: consumptionPeriods.length })}
              {activeTab === 'announcements' && fmt(t.admin.section.announcementsSub, { count: announcements.length })}
            </p>
          </div>

          <div className="flex items-center flex-wrap gap-2.5">
            {activeTab === 'announcements' && (
              <button
                onClick={() => {
                  setSelectedAnnouncementForEdit(null);
                  setIsAnnouncementModalOpen(true);
                }}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 transition-colors cursor-pointer shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.admin.actions.newAnnouncement}</span>
              </button>
            )}
            {activeTab === 'meters' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsMeterTypesModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer shadow-xs"
                >
                  <Tag className="w-3.5 h-3.5 text-slate-500" />
                  <span>{t.admin.actions.meterTypes}</span>
                </button>
                <button
                  onClick={() => setIsMeterDistModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 text-white text-xs font-semibold rounded-xl hover:bg-blue-700 transition-colors cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.admin.actions.newMeterReading}</span>
                </button>
              </div>
            )}
            {activeTab === 'treasury' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setReportModalType('income');
                    setIsReportModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer shadow-xs"
                  title={t.admin.actions.monthlyIncomeReportTitle}
                >
                  <Printer className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t.admin.actions.monthlyIncomeReport}</span>
                </button>
                <button
                  onClick={() => {
                    setReportModalType('expense');
                    setIsReportModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer shadow-xs"
                  title={t.admin.actions.monthlyExpenseReportTitle}
                >
                  <Printer className="w-3.5 h-3.5 text-rose-600" />
                  <span>{t.admin.actions.monthlyExpenseReport}</span>
                </button>
                <button
                  onClick={() => {
                    setInitialBalanceForm(treasuryData?.initial_balance ?? 0);
                    setInitialBalanceError(null);
                    setIsInitialBalanceModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer shadow-xs"
                >
                  <Pencil className="w-3.5 h-3.5 text-slate-500" />
                  <span>{t.admin.actions.setInitialBalance}</span>
                </button>
              </div>
            )}

            {activeTab === 'expenses' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setReportModalType('expense');
                    setIsReportModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer shadow-xs"
                  title={t.admin.actions.monthlyExpenseReportTitle}
                >
                  <Printer className="w-3.5 h-3.5 text-rose-600" />
                  <span>{t.admin.actions.monthlyExpenseReport}</span>
                </button>
                <button
                  onClick={() => setIsCategoryModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer shadow-xs"
                >
                  <Tag className="w-3.5 h-3.5 text-slate-500" />
                  <span>{t.admin.actions.manageCategories}</span>
                </button>
                <button
                  onClick={() => {
                    setIsExpenseModalOpen(true);
                    setExpenseError(null);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 text-white text-xs font-semibold rounded-xl hover:bg-blue-700 transition-colors cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.admin.actions.newExpense}</span>
                </button>
              </div>
            )}

            {activeTab === 'payments' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setReportModalType('income');
                    setIsReportModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors cursor-pointer shadow-xs"
                  title={t.admin.actions.monthlyIncomeReportTitle}
                >
                  <Printer className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t.admin.actions.monthlyIncomeReport}</span>
                </button>
                <button
                  onClick={() => {
                    setActiveTab('debts');
                    setDebtStatusFilter('open');
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-xl hover:bg-emerald-700 transition-colors cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.admin.actions.collectFromOpenDebts}</span>
                </button>
              </div>
            )}

            {activeTab === 'dues' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    if (window.confirm(t.admin.actions.accrueConfirm)) {
                      accrueMutation.mutate();
                    }
                  }}
                  disabled={accrueMutation.isPending}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 text-white text-xs font-semibold rounded-xl hover:bg-emerald-700 transition-colors cursor-pointer shadow-xs disabled:opacity-50"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${accrueMutation.isPending ? 'animate-spin' : ''}`} />
                  <span>{t.admin.actions.accrueThisMonth}</span>
                </button>
                <button
                  onClick={() => setIsSetDueModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 text-white text-xs font-semibold rounded-xl hover:bg-blue-700 transition-colors cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.admin.actions.updateDueRate}</span>
                </button>
              </div>
            )}

            {activeTab === 'debts' && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsManualDebtModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 text-white text-xs font-semibold rounded-xl hover:bg-blue-700 transition-colors cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.admin.actions.newDebt}</span>
                </button>
              </div>
            )}

            {activeTab === 'apartments' && (
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder={t.admin.actions.searchApartmentPlaceholder}
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-9 pr-3.5 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:ring-2 focus:ring-indigo-500 shadow-xs"
                  />
                </div>
                <button
                  onClick={() => setIsAptModalOpen(true)}
                  className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-all cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t.admin.actions.newApartment}</span>
                </button>
              </div>
            )}

            {activeTab === 'blocks' && (
              <button
                onClick={() => setIsBlockModalOpen(true)}
                className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-all cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{t.admin.actions.newBlock}</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab 1: Apartments Table */}
        {activeTab === 'apartments' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            {isLoadingApts ? (
              <div className="p-12 text-center text-slate-500">
                <Loader2 className="w-8 h-8 animate-spin mx-auto text-indigo-600 mb-2" />
                <span className="text-xs">{t.admin.apartments.loading}</span>
              </div>
            ) : filteredApartments.length === 0 ? (
              <div className="p-12 text-center">
                <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                  <Home className="w-6 h-6" />
                </div>
                <h3 className="text-sm font-semibold text-slate-800 mb-1">
                  {search ? t.admin.apartments.emptySearchTitle : t.admin.apartments.emptyTitle}
                </h3>
                <p className="text-xs text-slate-500 mb-4 max-w-sm mx-auto">
                  {search ? t.admin.apartments.emptySearchSub : t.admin.apartments.emptySub}
                </p>
                {!search && (
                  <button
                    onClick={() => setIsAptModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 transition-all cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{t.admin.apartments.addFirstBtn}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold">
                    <tr>
                      <th className="px-5 py-3.5">{t.admin.apartments.thAptBlock}</th>
                      <th className="px-5 py-3.5">{t.admin.apartments.thOwner}</th>
                      <th className="px-5 py-3.5">{t.admin.apartments.thTenant}</th>
                      <th className="px-5 py-3.5">{t.admin.apartments.thStatus}</th>
                      <th className="px-5 py-3.5 text-right">{t.admin.apartments.thActions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700 font-medium">
                    {filteredApartments.map((apt) => (
                      <tr key={apt.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Apartment & Block */}
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold text-xs">
                              {apt.door_number}
                            </div>
                            <div>
                              <span className="font-bold text-slate-900 block text-sm">
                                {apt.block_name ? `${apt.block_name} - No: ${apt.door_number}` : `No: ${apt.door_number}`}
                              </span>
                              {apt.floor !== null && apt.floor !== undefined && (
                                <span className="text-[11px] text-slate-400">
                                  {fmt(t.admin.apartments.floorPrefix, { floor: apt.floor })}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Owner */}
                        <td className="px-5 py-4">
                          {apt.owner_full_name ? (
                            <div className="flex items-start justify-between gap-2 group">
                              <div>
                                <span className="font-semibold text-slate-900 block">
                                  {apt.owner_full_name.startsWith('Sistem Sahibi') ? 'Hakan Tatlı' : apt.owner_full_name}
                                </span>
                                <span className="text-[11px] text-slate-400 block">{apt.owner_email || '-'}</span>
                                {apt.owner_phone && (
                                  <span className="text-[11px] text-slate-400 block">{formatPhone(apt.owner_phone)}</span>
                                )}
                              </div>
                              <div className="flex items-center gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  title={t.admin.apartments.editOwnerTitle}
                                  onClick={() => {
                                    setActiveAptForAction(apt);
                                    setResidentModalMode('owner');
                                    setEditingResidentId(apt.owner_user_id || null);
                                    setResidentForm({
                                      full_name:
                                        apt.owner_full_name && apt.owner_full_name.startsWith('Sistem Sahibi')
                                          ? 'Hakan Tatlı'
                                          : apt.owner_full_name || '',
                                      phone: maskPhoneInput(apt.owner_phone || ''),
                                      email: apt.owner_email || '',
                                      password: '',
                                    });
                                  }}
                                  className="p-1 hover:bg-slate-100 text-slate-500 hover:text-indigo-600 rounded-md transition-colors"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  title={t.admin.apartments.changeOwnerTitle}
                                  onClick={() => {
                                    setActiveAptForAction(apt);
                                    setResidentModalMode('owner');
                                    setEditingResidentId(null);
                                    setResidentForm({ full_name: '', email: '', phone: '', password: '' });
                                  }}
                                  className="p-1 hover:bg-slate-100 text-slate-400 hover:text-amber-600 rounded-md transition-colors"
                                >
                                  <UserPlus className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setActiveAptForAction(apt);
                                setResidentModalMode('owner');
                                setEditingResidentId(null);
                                setResidentForm({ full_name: '', email: '', phone: '', password: '' });
                              }}
                              className="inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:text-indigo-800 font-semibold bg-indigo-50 px-2.5 py-1 rounded-lg"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>{t.admin.apartments.assignOwnerBtn}</span>
                            </button>
                          )}
                        </td>

                        {/* Tenant */}
                        <td className="px-5 py-4">
                          {apt.tenant_full_name ? (
                            <div className="flex items-start justify-between gap-2 group">
                              <div>
                                <span className="font-semibold text-indigo-900 block">{apt.tenant_full_name}</span>
                                <span className="text-[11px] text-slate-400 block">{apt.tenant_email || '-'}</span>
                                {apt.tenant_phone && (
                                  <span className="text-[11px] text-slate-400 block">{formatPhone(apt.tenant_phone)}</span>
                                )}
                              </div>
                              <button
                                type="button"
                                title={t.admin.apartments.editTenantTitle}
                                onClick={() => {
                                  setActiveAptForAction(apt);
                                  setResidentModalMode('tenant');
                                  setEditingResidentId(apt.tenant_user_id || null);
                                  setResidentForm({
                                    full_name: apt.tenant_full_name || '',
                                    phone: maskPhoneInput(apt.tenant_phone || ''),
                                    email: apt.tenant_email || '',
                                    password: '',
                                  });
                                }}
                                className="p-1 hover:bg-slate-100 text-slate-500 hover:text-indigo-600 rounded-md transition-colors opacity-80 group-hover:opacity-100"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              onClick={() => {
                                setActiveAptForAction(apt);
                                setResidentModalMode('tenant');
                                setEditingResidentId(null);
                                setResidentForm({ full_name: '', email: '', phone: '', password: '' });
                              }}
                              className="inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-800 font-semibold bg-slate-100 px-2.5 py-1 rounded-lg"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>{t.admin.apartments.assignTenantBtn}</span>
                            </button>
                          )}
                        </td>

                        {/* Status */}
                        <td className="px-5 py-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {apt.tenant_user_id ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                {t.admin.apartments.statusTenant}
                              </span>
                            ) : apt.owner_user_id ? (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                {t.admin.apartments.statusOwner}
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                                {t.admin.apartments.statusEmpty}
                              </span>
                            )}
                            {apt.is_due_exempt && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                <Shield className="w-3 h-3 text-amber-600" />
                                <span>{t.admin.apartments.statusExempt}</span>
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Actions */}
                        <td className="px-5 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() =>
                                setDueExemptMutation.mutate({
                                  aptId: apt.id,
                                  isDueExempt: !apt.is_due_exempt,
                                })
                              }
                              disabled={setDueExemptMutation.isPending}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                apt.is_due_exempt
                                  ? 'text-amber-600 bg-amber-50 hover:bg-amber-100'
                                  : 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'
                              }`}
                              title={
                                apt.is_due_exempt
                                  ? t.admin.apartments.exemptActiveTitle
                                  : t.admin.apartments.exemptInactiveTitle
                              }
                            >
                              <Shield className="w-4 h-4" />
                            </button>

                            {apt.tenant_user_id && (
                              <button
                                onClick={() => {
                                  setActiveAptForAction(apt);
                                  setIsRemoveTenantModalOpen(true);
                                }}
                                className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg transition-colors"
                                title={t.admin.apartments.removeTenantTitle}
                              >
                                <UserX className="w-4 h-4" />
                              </button>
                            )}

                            <button
                              onClick={() => {
                                setActiveAptForAction(apt);
                                setIsHistoryModalOpen(true);
                              }}
                              className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg transition-colors"
                              title={t.admin.apartments.tenantHistoryTitle}
                            >
                              <History className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => {
                                if (window.confirm(fmt(t.admin.apartments.deleteConfirm, { door: apt.door_number }))) {
                                  softDeleteMutation.mutate(apt.id);
                                }
                              }}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                              title={t.admin.apartments.deleteTitle}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Block Management */}
        {activeTab === 'blocks' && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-900 text-base">{t.admin.blocks.title}</h3>
                <p className="text-xs text-slate-500">{t.admin.blocks.subtitle}</p>
              </div>
              <button
                onClick={() => setIsBlockModalOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.admin.blocks.addBtn}</span>
              </button>
            </div>

            {isLoadingBlocks ? (
              <div className="text-center p-8 text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                <span>{t.admin.blocks.loading}</span>
              </div>
            ) : blocks.length === 0 ? (
              <div className="text-center p-8 text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <Layers className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                <p className="text-xs font-medium">{t.admin.blocks.empty}</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {blocks.map((blk) => (
                  <div key={blk.id} className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold text-xs">
                        <Layers className="w-4 h-4" />
                      </div>
                      <span className="font-bold text-slate-900 text-sm">{blk.name}</span>
                    </div>
                    <button
                      onClick={() => {
                        if (window.confirm(fmt(t.admin.blocks.deleteConfirm, { name: blk.name }))) {
                          deleteBlockMutation.mutate(blk.id);
                        }
                      }}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                      title={t.admin.blocks.deleteTitle}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Success Feedback Alert */}
        {accrueSuccess && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 p-4 rounded-2xl text-xs flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span className="font-medium">{accrueSuccess}</span>
          </div>
        )}

        {/* Tab 3: Due Settings */}
        {activeTab === 'dues' && (
          <div className="space-y-6">
            {/* Due Info Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Active Due */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500">{t.admin.dues.currentTitle}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {t.admin.dues.activeBadge}
                  </span>
                </div>
                {dueSummary?.current_rate ? (
                  <div>
                    <span className="text-2xl font-black text-slate-900">
                      ₺{dueSummary.current_rate.amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                    </span>
                    <span className="text-[11px] text-slate-400 block mt-1">
                      {fmt(t.admin.dues.validFrom, { date: dueSummary.current_rate.valid_from })}
                    </span>
                  </div>
                ) : (
                  <div>
                    <span className="text-sm font-semibold text-slate-400">{t.admin.dues.noRateTitle}</span>
                    <span className="text-[11px] text-slate-400 block mt-1">{t.admin.dues.noRateSub}</span>
                  </div>
                )}
              </div>

              {/* Upcoming Due Plan */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500">{t.admin.dues.upcomingTitle}</span>
                  {dueSummary?.upcoming_rate && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                      {t.admin.dues.scheduledBadge}
                    </span>
                  )}
                </div>
                {dueSummary?.upcoming_rate ? (
                  <div>
                    <span className="text-2xl font-black text-blue-600">
                      ₺{dueSummary.upcoming_rate.amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                    </span>
                    <span className="text-[11px] text-blue-500 block mt-1">
                      {fmt(t.admin.dues.willBeValidFrom, { date: dueSummary.upcoming_rate.valid_from })}
                    </span>
                  </div>
                ) : (
                  <div>
                    <span className="text-sm font-semibold text-slate-400">{t.admin.dues.noUpcomingTitle}</span>
                    <span className="text-[11px] text-slate-400 block mt-1">{t.admin.dues.noUpcomingSub}</span>
                  </div>
                )}
              </div>

              {/* Accrual Info */}
              <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div>
                  <span className="text-xs font-semibold text-slate-700 block mb-1">{t.admin.dues.cronTitle}</span>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    {t.admin.dues.cronBody}
                  </p>
                </div>
                <div className="mt-3">
                  <button
                    onClick={() => {
                      if (window.confirm(t.admin.dues.manualAccrueConfirm)) {
                        accrueMutation.mutate();
                      }
                    }}
                    disabled={accrueMutation.isPending}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${accrueMutation.isPending ? 'animate-spin' : ''}`} />
                    <span>{t.admin.dues.manualAccrueBtn}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Admin Due Exemption Card */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <Shield className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">{t.admin.dues.exemptTitle}</h3>
                    <p className="text-xs text-slate-500">
                      {t.admin.dues.exemptDesc}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={selectedExemptAptId}
                    onChange={(e) => setSelectedExemptAptId(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-700"
                  >
                    <option value="">{t.admin.dues.exemptSelectPlaceholder}</option>
                    {apartments
                      .filter((a) => !a.is_due_exempt)
                      .map((apt) => (
                        <option key={apt.id} value={apt.id}>
                          {apt.block_name ? `${apt.block_name} - ` : ''}No: {apt.door_number}
                          {apt.tenant_full_name
                            ? ` (${apt.tenant_full_name})`
                            : apt.owner_full_name
                            ? ` (${apt.owner_full_name})`
                            : ''}
                        </option>
                      ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedExemptAptId || setDueExemptMutation.isPending}
                    onClick={() => {
                      if (selectedExemptAptId) {
                        setDueExemptMutation.mutate({ aptId: selectedExemptAptId, isDueExempt: true });
                      }
                    }}
                    className="px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {t.admin.dues.exemptAddBtn}
                  </button>
                </div>
              </div>

              {apartments.filter((a) => a.is_due_exempt).length === 0 ? (
                <div className="text-xs text-slate-400 italic py-2">
                  {t.admin.dues.exemptEmpty}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {apartments
                    .filter((a) => a.is_due_exempt)
                    .map((apt) => (
                      <div
                        key={apt.id}
                        className="flex items-center justify-between p-3.5 rounded-xl bg-amber-50/60 border border-amber-200"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center font-bold text-xs">
                            {apt.door_number}
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 text-xs block">
                              {apt.block_name ? `${apt.block_name} - No: ${apt.door_number}` : `No: ${apt.door_number}`}
                            </span>
                            <span className="text-[11px] text-amber-800 font-medium block">
                              {apt.tenant_full_name || apt.owner_full_name || t.admin.dues.unassignedResident}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDueExemptMutation.mutate({ aptId: apt.id, isDueExempt: false })
                          }
                          disabled={setDueExemptMutation.isPending}
                          className="text-[11px] font-semibold text-rose-600 hover:text-rose-800 bg-white hover:bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-lg transition-colors cursor-pointer"
                        >
                          {t.admin.dues.exemptRemoveBtn}
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>

            {/* Due History Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 text-base">{t.admin.dues.historyTitle}</h3>
                  <p className="text-xs text-slate-500">{t.admin.dues.historySub}</p>
                </div>
              </div>

              {isLoadingDues ? (
                <div className="text-center p-8 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                  <span>{t.admin.dues.historyLoading}</span>
                </div>
              ) : !dueSummary?.history || dueSummary.history.length === 0 ? (
                <div className="text-center p-8 text-slate-400">
                  <Receipt className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <span>{t.admin.dues.historyEmpty}</span>
                </div>
              ) : (
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-100 bg-slate-50/75 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                      <th className="px-5 py-3">{t.admin.dues.thAmount}</th>
                      <th className="px-5 py-3">{t.admin.dues.thValidFrom}</th>
                      <th className="px-5 py-3">{t.admin.dues.thCreatedBy}</th>
                      <th className="px-5 py-3">{t.admin.dues.thCreatedAt}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dueSummary.history.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                        <td className="px-5 py-4 font-bold text-slate-900 text-sm">
                          ₺{item.amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-5 py-4">
                          <span className="font-semibold text-slate-800">{item.valid_from}</span>
                        </td>
                        <td className="px-5 py-4 text-slate-600">
                          {item.created_by_name || t.admin.dues.defaultCreator}
                        </td>
                        <td className="px-5 py-4 text-slate-400">
                          {new Date(item.created_at).toLocaleDateString(locale)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {/* Tab 4: Debts & Accruals */}
        {activeTab === 'debts' && (
          <div className="space-y-6">
            {/* Debt Summary Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.debts.statTotal}</span>
                <span className="text-2xl font-bold text-slate-900">
                  ₺{debtData?.stats ? debtData.stats.total_amount.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">
                  {fmt(t.admin.debts.statTotalSub, { count: debtData?.stats?.total_count || 0 })}
                </span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.debts.statCollected}</span>
                <span className="text-2xl font-bold text-emerald-600">
                  ₺{debtData?.stats ? debtData.stats.total_paid.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">
                  {fmt(t.admin.debts.statCollectedSub, { count: debtData?.stats?.paid_count || 0 })}
                </span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.debts.statRemaining}</span>
                <span className="text-2xl font-bold text-rose-600">
                  ₺{debtData?.stats ? debtData.stats.total_remaining.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">
                  {fmt(t.admin.debts.statRemainingSub, {
                    open: debtData?.stats?.open_count || 0,
                    partial: debtData?.stats?.partial_count || 0,
                  })}
                </span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.debts.statRate}</span>
                <span className="text-2xl font-bold text-indigo-600">
                  {debtData?.stats && debtData.stats.total_amount > 0
                    ? `%${Math.round((debtData.stats.total_paid / debtData.stats.total_amount) * 100)}`
                    : '%0'}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">{t.admin.debts.statRateSub}</span>
              </div>
            </div>

            {/* Filters and Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Status Filter */}
                  <select
                    value={debtStatusFilter}
                    onChange={(e) => setDebtStatusFilter(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  >
                    <option value="all">{t.admin.debts.filterAllStatuses}</option>
                    <option value="open">{t.admin.debts.filterOpen}</option>
                    <option value="partial">{t.admin.debts.filterPartial}</option>
                    <option value="paid">{t.admin.debts.filterPaid}</option>
                  </select>

                  {/* Type Filter */}
                  <select
                    value={debtTypeFilter}
                    onChange={(e) => setDebtTypeFilter(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  >
                    <option value="all">{t.admin.debts.filterAllTypes}</option>
                    <option value="monthly_due">{t.admin.debts.filterMonthlyDue}</option>
                    <option value="utility">{t.admin.debts.filterUtility}</option>
                    <option value="fixture">{t.admin.debts.filterFixture}</option>
                    <option value="investment">{t.admin.debts.filterInvestment}</option>
                    <option value="other">{t.admin.debts.filterOther}</option>
                  </select>

                  {/* Apartment Filter */}
                  <select
                    value={debtAptFilter}
                    onChange={(e) => setDebtAptFilter(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium max-w-[200px]"
                  >
                    <option value="all">{t.admin.debts.filterAllApts}</option>
                    {apartments.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.block_name ? `${a.block_name} ` : ''}No: {a.door_number}
                      </option>
                    ))}
                  </select>
                </div>

                <span className="text-xs text-slate-500 font-medium">
                  {fmt(t.admin.debts.listedCount, { count: debtData?.debts?.length || 0 })}
                </span>
              </div>

              {isLoadingDebts ? (
                <div className="text-center p-8 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                  <span>{t.admin.debts.loading}</span>
                </div>
              ) : !debtData?.debts || debtData.debts.length === 0 ? (
                <div className="text-center p-8 text-slate-400">
                  <BadgeDollarSign className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <span>{t.admin.debts.empty}</span>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/75 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                        <th className="px-4 py-3">{t.admin.debts.thApt}</th>
                        <th className="px-4 py-3">{t.admin.debts.thDebtor}</th>
                        <th className="px-4 py-3">{t.admin.debts.thType}</th>
                        <th className="px-4 py-3">{t.admin.debts.thPeriodDesc}</th>
                        <th className="px-4 py-3">{t.admin.debts.thAmount}</th>
                        <th className="px-4 py-3">{t.admin.debts.thPaid}</th>
                        <th className="px-4 py-3">{t.admin.debts.thRemaining}</th>
                        <th className="px-4 py-3">{t.admin.debts.thStatus}</th>
                        <th className="px-4 py-3 text-right">{t.admin.debts.thActions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {debtData.debts.map((debt) => (
                        <tr key={debt.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 py-3.5 font-bold text-slate-900">
                            {debt.block_name ? `${debt.block_name} ` : ''}No: {debt.door_number}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="font-semibold text-slate-900 block">
                              {debt.debtor_full_name && !debt.debtor_full_name.startsWith('Sistem Sahibi')
                                ? debt.debtor_full_name
                                : 'Hakan Tatlı'}
                            </span>
                            <span className="text-[11px] text-slate-400 block">{formatPhone(debt.debtor_phone)}</span>
                          </td>
                          <td className="px-4 py-3.5">
                            {debt.type === 'monthly_due' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                {t.admin.debts.badgeMonthlyDue}
                              </span>
                            )}
                            {debt.type === 'utility' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-50 text-cyan-700 border border-cyan-200">
                                {t.admin.debts.badgeUtility}
                              </span>
                            )}
                            {debt.type === 'fixture' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                {t.admin.debts.badgeFixture}
                              </span>
                            )}
                            {debt.type === 'investment' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                {t.admin.debts.badgeInvestment}
                              </span>
                            )}
                            {debt.type === 'other' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                {t.admin.debts.badgeOther}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="font-medium text-slate-800 block">
                              {debt.due_month ? debt.due_month.substring(0, 7) : '-'}
                            </span>
                            <span className="text-[11px] text-slate-400 block truncate max-w-[200px]">
                              {debt.description || '-'}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-bold text-slate-900">
                            ₺{debt.amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-semibold text-emerald-600">
                                ₺{debt.paid_amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                / ₺{debt.amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                              </span>
                            </div>
                            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                              <div
                                className={`h-1.5 rounded-full transition-all duration-300 ${
                                  debt.status === 'paid' ? 'bg-emerald-500' : 'bg-amber-500'
                                }`}
                                style={{ width: `${Math.min(100, Math.round((debt.paid_amount / debt.amount) * 100))}%` }}
                              />
                            </div>
                          </td>
                          <td className="px-4 py-3.5 font-bold text-rose-600">
                            ₺{debt.remaining.toLocaleString(locale, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="px-4 py-3.5">
                            {debt.status === 'paid' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                {t.admin.debts.statusPaid}
                              </span>
                            )}
                            {debt.status === 'partial' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                {t.admin.debts.statusPartial}
                              </span>
                            )}
                            {debt.status === 'open' && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                {t.admin.debts.statusOpen}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              {debt.remaining > 0 && (
                                <button
                                  onClick={() => {
                                    setSelectedDebtForPayment(debt);
                                    setPaymentForm({
                                      amount: debt.remaining,
                                      payment_method: 'cash',
                                      payment_date: new Date().toISOString().split('T')[0],
                                      notes: '',
                                    });
                                    setPaymentError(null);
                                    setIsPaymentModalOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 rounded-lg text-xs font-semibold transition-colors cursor-pointer shadow-2xs"
                                  title={t.admin.debts.collectTitle}
                                >
                                  <CreditCard className="w-3.5 h-3.5" />
                                  <span>{t.admin.debts.collectBtn}</span>
                                </button>
                              )}

                              {debt.paid_amount > 0 && (
                                <button
                                  onClick={() => {
                                    setSelectedDebtForHistory(debt);
                                    setIsDebtPaymentHistoryModalOpen(true);
                                  }}
                                  className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                                  title={t.admin.debts.historyTitle}
                                >
                                  <History className="w-4 h-4" />
                                </button>
                              )}

                              {debt.paid_amount === 0 && (
                                <button
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        fmt(t.admin.debts.deleteConfirm, {
                                          door: debt.door_number,
                                          desc: debt.description || t.admin.debts.defaultDebtDesc,
                                          amount: debt.amount.toLocaleString(locale, { minimumFractionDigits: 2 }),
                                        })
                                      )
                                    ) {
                                      deleteDebtMutation.mutate(debt.id);
                                    }
                                  }}
                                  disabled={deleteDebtMutation.isPending}
                                  className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                                  title={t.admin.debts.deleteTitle}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 5: Collections / Payments */}
        {activeTab === 'payments' && (
          <div className="space-y-6">
            {/* Financial Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.payments.statTotal}</span>
                <span className="text-2xl font-bold text-emerald-600">
                  ₺{paymentStats ? paymentStats.total_collected.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">
                  {fmt(t.admin.payments.statTotalSub, { count: paymentStats?.total_count || 0 })}
                </span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.payments.statCash}</span>
                <span className="text-2xl font-bold text-slate-900">
                  ₺{paymentStats ? paymentStats.cash_total.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">{t.admin.payments.statCashSub}</span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.payments.statTransfer}</span>
                <span className="text-2xl font-bold text-blue-600">
                  ₺{paymentStats ? paymentStats.transfer_total.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">{t.admin.payments.statTransferSub}</span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.payments.statCount}</span>
                <span className="text-2xl font-bold text-indigo-600">
                  {paymentStats?.total_count || 0}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">{t.admin.payments.statCountSub}</span>
              </div>
            </div>

            {/* Filters and Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Payment Method Filter */}
                  <select
                    value={paymentMethodFilter}
                    onChange={(e) => setPaymentMethodFilter(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  >
                    <option value="all">{t.admin.payments.filterAllMethods}</option>
                    <option value="cash">{t.admin.payments.filterCash}</option>
                    <option value="transfer">{t.admin.payments.filterTransfer}</option>
                  </select>

                  {/* Apartment Filter */}
                  <select
                    value={paymentAptFilter}
                    onChange={(e) => setPaymentAptFilter(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium max-w-[200px]"
                  >
                    <option value="all">{t.admin.payments.filterAllApts}</option>
                    {apartments.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.block_name ? `${a.block_name} ` : ''}No: {a.door_number}
                      </option>
                    ))}
                  </select>

                  {/* Date Filters */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400 font-medium">{t.admin.payments.filterStart}</span>
                    <input
                      type="date"
                      value={paymentStartDate}
                      onChange={(e) => setPaymentStartDate(e.target.value)}
                      className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400 font-medium">{t.admin.payments.filterEnd}</span>
                    <input
                      type="date"
                      value={paymentEndDate}
                      onChange={(e) => setPaymentEndDate(e.target.value)}
                      className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

                  {(paymentMethodFilter !== 'all' || paymentAptFilter !== 'all' || paymentStartDate || paymentEndDate) && (
                    <button
                      onClick={() => {
                        setPaymentMethodFilter('all');
                        setPaymentAptFilter('all');
                        setPaymentStartDate('');
                        setPaymentEndDate('');
                      }}
                      className="text-xs text-rose-600 hover:text-rose-700 font-medium underline cursor-pointer"
                    >
                      {t.admin.actions.clearFilters}
                    </button>
                  )}
                </div>

                <span className="text-xs text-slate-500 font-medium">
                  {fmt(t.admin.payments.listedCount, { count: payments.length })}
                </span>
              </div>

              {isLoadingPayments ? (
                <div className="text-center p-8 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                  <span>{t.admin.payments.loading}</span>
                </div>
              ) : payments.length === 0 ? (
                <div className="text-center p-8 text-slate-400">
                  <CreditCard className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <span>{t.admin.payments.empty}</span>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/75 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                        <th className="px-4 py-3">{t.admin.payments.thDate}</th>
                        <th className="px-4 py-3">{t.admin.payments.thApt}</th>
                        <th className="px-4 py-3">{t.admin.payments.thDebtor}</th>
                        <th className="px-4 py-3">{t.admin.payments.thTypePeriod}</th>
                        <th className="px-4 py-3">{t.admin.payments.thAmount}</th>
                        <th className="px-4 py-3">{t.admin.payments.thMethod}</th>
                        <th className="px-4 py-3">{t.admin.payments.thNotes}</th>
                        <th className="px-4 py-3">{t.admin.payments.thRecordedBy}</th>
                        <th className="px-4 py-3 text-right">{t.admin.payments.thActions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {payments.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 py-3.5 font-medium text-slate-700">
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 font-mono text-[11px]">
                              <Calendar className="w-3 h-3 text-slate-400" />
                              {p.payment_date}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-bold text-slate-900">
                            {p.block_name ? `${p.block_name} ` : ''}No: {p.door_number}
                          </td>
                          <td className="px-4 py-3.5">
                            <span className="font-semibold text-slate-900 block">
                              {p.debtor_full_name && !p.debtor_full_name.startsWith('Sistem Sahibi')
                                ? p.debtor_full_name
                                : 'Hakan Tatlı'}
                            </span>
                            <span className="text-[11px] text-slate-400 block">{formatPhone(p.debtor_phone)}</span>
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex items-center gap-1.5">
                              {p.debt_type === 'monthly_due' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                  {t.admin.payments.badgeDue}{' '}
                                  {formatPeriodMonthYear(p.debt_due_month, p.debt_description, language)
                                    ? `(${formatPeriodMonthYear(p.debt_due_month, p.debt_description, language)})`
                                    : ''}
                                </span>
                              )}
                              {p.debt_type === 'utility' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-cyan-50 text-cyan-700 border border-cyan-200">
                                  {t.admin.payments.badgeUtility}{' '}
                                  {formatPeriodMonthYear(p.debt_due_month, p.debt_description, language)
                                    ? `(${formatPeriodMonthYear(p.debt_due_month, p.debt_description, language)})`
                                    : ''}
                                </span>
                              )}
                              {p.debt_type === 'fixture' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                  {t.admin.payments.badgeFixture}{' '}
                                  {formatPeriodMonthYear(p.debt_due_month, p.debt_description, language)
                                    ? `(${formatPeriodMonthYear(p.debt_due_month, p.debt_description, language)})`
                                    : ''}
                                </span>
                              )}
                              {p.debt_type === 'investment' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                  {t.admin.payments.badgeInvestment}{' '}
                                  {formatPeriodMonthYear(p.debt_due_month, p.debt_description, language)
                                    ? `(${formatPeriodMonthYear(p.debt_due_month, p.debt_description, language)})`
                                    : ''}
                                </span>
                              )}
                              {p.debt_type === 'other' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                  {t.admin.payments.badgeOther}
                                </span>
                              )}
                            </div>
                            {p.debt_description && (
                              <span className="text-[11px] text-slate-400 block truncate max-w-[180px] mt-0.5">
                                {p.debt_description}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 font-bold text-emerald-600 text-sm">
                            ₺{p.amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="px-4 py-3.5">
                            {p.payment_method === 'cash' ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <Banknote className="w-3 h-3" />
                                {t.admin.payments.methodCash}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                <CreditCard className="w-3 h-3" />
                                {t.admin.payments.methodTransfer}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-slate-600 text-[11px] max-w-[200px] truncate">
                            {p.notes || '-'}
                          </td>
                          <td className="px-4 py-3.5 text-slate-500 text-[11px]">
                            {p.recorded_by_name}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <button
                              onClick={() => {
                                if (
                                  window.confirm(
                                    fmt(t.admin.payments.deleteConfirm, {
                                      amount: p.amount.toLocaleString(locale, { minimumFractionDigits: 2 }),
                                    })
                                  )
                                ) {
                                  deletePaymentMutation.mutate(p.id);
                                }
                              }}
                              disabled={deletePaymentMutation.isPending}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                              title={t.admin.payments.deleteTitle}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 6: Expenses */}
        {activeTab === 'expenses' && (
          <div className="space-y-6">
            {/* Financial Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-slate-500">{t.admin.expenses.statTotal}</span>
                  <div className="p-1.5 rounded-lg bg-rose-50 text-rose-600">
                    <TrendingDown className="w-4 h-4" />
                  </div>
                </div>
                <span className="text-2xl font-bold text-rose-600">
                  ₺{expenseData?.stats ? expenseData.stats.total_amount.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">
                  {fmt(t.admin.expenses.statTotalSub, { count: expenseData?.stats?.total_count || 0 })}
                </span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-slate-500">{t.admin.expenses.statThisMonth}</span>
                  <div className="p-1.5 rounded-lg bg-amber-50 text-amber-600">
                    <Calendar className="w-4 h-4" />
                  </div>
                </div>
                <span className="text-2xl font-bold text-amber-600">
                  ₺{expenseData?.stats ? expenseData.stats.this_month_amount.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">{t.admin.expenses.statThisMonthSub}</span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-slate-500">{t.admin.expenses.statCount}</span>
                  <div className="p-1.5 rounded-lg bg-slate-100 text-slate-700">
                    <FileText className="w-4 h-4" />
                  </div>
                </div>
                <span className="text-2xl font-bold text-slate-900">
                  {expenseData?.stats?.total_count || 0}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">{t.admin.expenses.statCountSub}</span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-slate-500">{t.admin.expenses.statCategories}</span>
                  <div className="p-1.5 rounded-lg bg-blue-50 text-blue-600">
                    <Tag className="w-4 h-4" />
                  </div>
                </div>
                <span className="text-2xl font-bold text-blue-600">
                  {expenseCategories.length}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">{t.admin.expenses.statCategoriesSub}</span>
              </div>
            </div>

            {/* Filters and Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 mb-4 pb-4 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-3">
                  {/* Category Filter */}
                  <select
                    value={expenseCatFilter}
                    onChange={(e) => setExpenseCatFilter(e.target.value)}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  >
                    <option value="all">{t.admin.expenses.filterAllCategories}</option>
                    {allExpenseCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {!c.is_active ? t.admin.expenses.inactiveTag : ''}
                      </option>
                    ))}
                  </select>

                  {/* Date Filters */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400 font-medium">{t.admin.expenses.filterStart}</span>
                    <input
                      type="date"
                      value={expenseStartDate}
                      onChange={(e) => setExpenseStartDate(e.target.value)}
                      className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-slate-400 font-medium">{t.admin.expenses.filterEnd}</span>
                    <input
                      type="date"
                      value={expenseEndDate}
                      onChange={(e) => setExpenseEndDate(e.target.value)}
                      className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                    />
                  </div>

                  {(expenseCatFilter !== 'all' || expenseStartDate || expenseEndDate) && (
                    <button
                      onClick={() => {
                        setExpenseCatFilter('all');
                        setExpenseStartDate('');
                        setExpenseEndDate('');
                      }}
                      className="text-xs text-rose-600 hover:text-rose-700 font-medium underline cursor-pointer"
                    >
                      {t.admin.actions.clearFilters}
                    </button>
                  )}
                </div>

                <span className="text-xs text-slate-500 font-medium">
                  {fmt(t.admin.expenses.listedCount, { count: expenseData?.expenses?.length || 0 })}
                </span>
              </div>

              {isLoadingExpenses ? (
                <div className="text-center p-8 text-slate-400">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                  <span>{t.admin.expenses.loading}</span>
                </div>
              ) : !expenseData?.expenses || expenseData.expenses.length === 0 ? (
                <div className="text-center p-8 text-slate-400">
                  <TrendingDown className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <span>{t.admin.expenses.empty}</span>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/75 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                        <th className="px-4 py-3">{t.admin.expenses.thDate}</th>
                        <th className="px-4 py-3">{t.admin.expenses.thCategory}</th>
                        <th className="px-4 py-3">{t.admin.expenses.thDesc}</th>
                        <th className="px-4 py-3">{t.admin.expenses.thReceipt}</th>
                        <th className="px-4 py-3 text-center">{t.admin.expenses.thInvoice}</th>
                        <th className="px-4 py-3">{t.admin.expenses.thAmount}</th>
                        <th className="px-4 py-3">{t.admin.expenses.thRecordedBy}</th>
                        <th className="px-4 py-3 text-right">{t.admin.expenses.thActions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {expenseData.expenses.map((exp) => (
                        <tr key={exp.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 py-3.5 font-medium text-slate-700 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 font-mono text-[11px]">
                              <Calendar className="w-3 h-3 text-slate-400" />
                              {exp.expense_date}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-slate-800 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs border border-blue-100/60 font-medium">
                              <Tag className="w-3 h-3 text-blue-500" />
                              {exp.category_name}
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-slate-700 font-medium max-w-xs">
                            {exp.description}
                          </td>
                          <td className="px-4 py-3.5 text-slate-500 font-mono text-[11px]">
                            {exp.receipt_note ? (
                              <span className="bg-slate-100 px-2 py-0.5 rounded text-slate-700">
                                {exp.receipt_note}
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-center whitespace-nowrap">
                            {exp.invoice_id ? (
                              <a
                                href={expenseApi.getInvoiceUrl(exp.id, siteIdQuery)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200/60 font-semibold text-xs transition-colors cursor-pointer"
                                title={exp.invoice_file_name || t.admin.expenses.viewInvoiceTitle}
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>
                                  {exp.invoice_file_name?.toLowerCase().endsWith('.pdf')
                                    ? t.admin.expenses.pdfInvoice
                                    : t.admin.expenses.imageInvoice}
                                </span>
                                <ExternalLink className="w-3 h-3 opacity-60" />
                              </a>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 font-bold text-rose-600 text-sm whitespace-nowrap">
                            -₺{exp.amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="px-4 py-3.5 text-slate-500 whitespace-nowrap">
                            {exp.recorded_by_name || t.admin.expenses.defaultRecorder}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            <button
                              onClick={() => {
                                if (
                                  window.confirm(
                                    fmt(t.admin.expenses.deleteConfirm, {
                                      amount: exp.amount.toLocaleString(locale, { minimumFractionDigits: 2 }),
                                      desc: exp.description || '',
                                    })
                                  )
                                ) {
                                  deleteExpenseMutation.mutate(exp.id);
                                }
                              }}
                              disabled={deleteExpenseMutation.isPending}
                              className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                              title={t.admin.expenses.deleteTitle}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 7: Transparent Treasury */}
        {activeTab === 'treasury' && (
          <div className="space-y-6">
            {isLoadingTreasury ? (
              <div className="text-center p-12 bg-white rounded-2xl border border-slate-200 shadow-xs text-slate-400">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-600" />
                <span>{t.admin.treasury.loading}</span>
              </div>
            ) : (
              <>
                {/* Treasury Status Metrics */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {/* Net Balance */}
                  <div className={`p-6 rounded-2xl border shadow-xs ${
                    (treasuryData?.net_balance ?? 0) >= 0 
                      ? 'bg-emerald-500 text-white border-emerald-600' 
                      : 'bg-rose-600 text-white border-rose-700'
                  }`}>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold uppercase tracking-wider opacity-90">{t.admin.treasury.netBalance}</span>
                      <div className="p-2 rounded-xl bg-white/20 backdrop-blur-xs">
                        <Wallet className="w-5 h-5 text-white" />
                      </div>
                    </div>
                    <div className="text-3xl font-extrabold tracking-tight">
                      ₺{treasuryData ? treasuryData.net_balance.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                    </div>
                    <div className="mt-3 pt-3 border-t border-white/20 text-xs flex items-center justify-between opacity-95">
                      <span>{t.admin.treasury.thisMonthNet}</span>
                      <span className="font-bold font-mono">
                        {(treasuryData?.this_month_net ?? 0) >= 0 ? '+' : ''}₺
                        {treasuryData ? treasuryData.this_month_net.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                      </span>
                    </div>
                  </div>

                  {/* Opening / Carried-Over Balance */}
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{t.admin.treasury.initialBalance}</span>
                      <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                        <Landmark className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="text-3xl font-extrabold text-slate-900 tracking-tight">
                      ₺{treasuryData ? treasuryData.initial_balance.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 text-xs flex items-center justify-between text-slate-500">
                      <span>{t.admin.treasury.initialStatusLabel}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setInitialBalanceForm(treasuryData?.initial_balance ?? 0);
                          setInitialBalanceError(null);
                          setIsInitialBalanceModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 text-blue-600 hover:text-blue-700 font-semibold cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>{t.common.edit}</span>
                      </button>
                    </div>
                  </div>

                  {/* Total Income */}
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{t.admin.treasury.totalIncome}</span>
                      <div className="p-2 rounded-xl bg-emerald-50 text-emerald-600">
                        <TrendingUp className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="text-3xl font-extrabold text-emerald-600 tracking-tight">
                      ₺{treasuryData ? treasuryData.total_income.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 text-xs flex items-center justify-between text-slate-500">
                      <span>{t.admin.treasury.thisMonthIncome}</span>
                      <span className="font-bold text-emerald-600 font-mono">
                        +₺{treasuryData ? treasuryData.this_month_income.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                      </span>
                    </div>
                  </div>

                  {/* Total Expense */}
                  <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{t.admin.treasury.totalExpense}</span>
                      <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
                        <TrendingDown className="w-5 h-5" />
                      </div>
                    </div>
                    <div className="text-3xl font-extrabold text-rose-600 tracking-tight">
                      ₺{treasuryData ? treasuryData.total_expense.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                    </div>
                    <div className="mt-3 pt-3 border-t border-slate-100 text-xs flex items-center justify-between text-slate-500">
                      <span>{t.admin.treasury.thisMonthExpense}</span>
                      <span className="font-bold text-rose-600 font-mono">
                        -₺{treasuryData ? treasuryData.this_month_expense.toLocaleString(locale, { minimumFractionDigits: 2 }) : '0.00'}
                      </span>
                    </div>
                  </div>
                </div>

            {/* Two-Column Section: Category Breakdown and Monthly Cash Flow */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Expense Breakdown by Category (1 Column) */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 lg:col-span-1">
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-blue-600" />
                    <h4 className="font-bold text-slate-900 text-sm">{t.admin.treasury.categoryTitle}</h4>
                  </div>
                </div>

                {!treasuryData?.category_breakdown || treasuryData.category_breakdown.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-xs">
                    {t.admin.treasury.noCategories}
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
                        <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden">
                          <div
                            className="bg-blue-600 h-full rounded-full transition-all duration-500"
                            style={{ width: `${Math.min(cat.percentage, 100)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Monthly Cash Flow History Table (2 Columns) */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 lg:col-span-2">
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <History className="w-4 h-4 text-indigo-600" />
                    <h4 className="font-bold text-slate-900 text-sm">{t.admin.treasury.monthlyTitle}</h4>
                  </div>
                  <span className="text-xs text-slate-400">{t.admin.treasury.monthlyHint}</span>
                </div>

                {!treasuryData?.monthly_flow || treasuryData.monthly_flow.length === 0 ? (
                  <div className="text-center py-8 text-slate-400 text-xs">
                    {t.admin.treasury.noMonthly}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 bg-slate-50/75 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                          <th className="px-4 py-2.5">{t.admin.treasury.thPeriod}</th>
                          <th className="px-4 py-2.5">{t.admin.treasury.thIncome}</th>
                          <th className="px-4 py-2.5">{t.admin.treasury.thExpense}</th>
                          <th className="px-4 py-2.5 text-right">{t.admin.treasury.thNet}</th>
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

        {/* ========================================================================= */}
        {/* TAB 8: METER READING & BILLING */}
        {/* ========================================================================= */}
        {activeTab === 'meters' && (
          <div className="space-y-6">
            {/* Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.meters.statTotal}</span>
                <span className="text-2xl font-bold text-slate-900 font-mono">
                  ₺{meterTotalBilled.toLocaleString(locale, { minimumFractionDigits: 2 })}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">{t.admin.meters.statTotalSub}</span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.meters.statThisMonth}</span>
                <span className="text-2xl font-bold text-blue-600 font-mono">
                  ₺{meterThisMonthBilled.toLocaleString(locale, { minimumFractionDigits: 2 })}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">{t.admin.meters.statThisMonthSub}</span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.meters.statCount}</span>
                <span className="text-2xl font-bold text-indigo-600 font-mono">
                  {consumptionPeriods.length}
                </span>
                <span className="text-[11px] text-slate-400 block mt-1">{t.admin.meters.statCountSub}</span>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
                <span className="text-xs font-semibold text-slate-500 block mb-1">{t.admin.meters.statTypes}</span>
                <div className="flex items-center justify-between">
                  <span className="text-2xl font-bold text-emerald-600">{t.admin.meters.statTypesValue}</span>
                  <button
                    onClick={() => setIsMeterTypesModalOpen(true)}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer hover:underline"
                  >
                    {t.admin.meters.statTypesManage}
                  </button>
                </div>
                <span className="text-[11px] text-slate-400 block mt-1">{t.admin.meters.statTypesSub}</span>
              </div>
            </div>

            {/* Bill Distribution History Table */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-blue-50 text-blue-600">
                    <Gauge className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">{t.admin.meters.tableTitle}</h3>
                    <p className="text-xs text-slate-500">
                      {t.admin.meters.tableSub}
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setIsMeterDistModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold cursor-pointer shadow-xs transition-colors self-start sm:self-auto"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.admin.actions.newMeterReading}</span>
                </button>
              </div>

              {isLoadingPeriods ? (
                <div className="text-center py-16 text-slate-400 flex flex-col items-center justify-center gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                  <span className="text-xs">{t.admin.meters.loading}</span>
                </div>
              ) : consumptionPeriods.length === 0 ? (
                <div className="text-center py-16 text-slate-400 space-y-3">
                  <Gauge className="w-12 h-12 stroke-1 text-slate-300 mx-auto" />
                  <div>
                    <p className="font-semibold text-slate-700 text-sm">{t.admin.meters.emptyTitle}</p>
                    <p className="text-xs text-slate-400 mt-1">
                      {t.admin.meters.emptySub}
                    </p>
                  </div>
                  <button
                    onClick={() => setIsMeterDistModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold hover:bg-blue-700 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t.admin.meters.firstBtn}</span>
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/75 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                        <th className="px-4 py-3">{t.admin.meters.thPeriod}</th>
                        <th className="px-4 py-3">{t.admin.meters.thService}</th>
                        <th className="px-4 py-3">{t.admin.meters.thBillAmount}</th>
                        <th className="px-4 py-3">{t.admin.meters.thConsumption}</th>
                        <th className="px-4 py-3">{t.admin.meters.thUnitCost}</th>
                        <th className="px-4 py-3">{t.admin.meters.thCommonArea}</th>
                        <th className="px-4 py-3">{t.admin.meters.thDistributed}</th>
                        <th className="px-4 py-3 text-right">{t.admin.meters.thActions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {consumptionPeriods.map((cp) => (
                        <tr key={cp.id} className="hover:bg-slate-50/50 transition-colors">
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 font-mono text-[11px]">
                              <Calendar className="w-3 h-3 text-slate-400" />
                              {cp.period.substring(0, 7)}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                              {cp.meter_type_name}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-bold font-mono text-slate-900">
                            ₺{cp.total_bill_amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                          </td>
                          <td className="px-4 py-3 font-mono font-medium text-slate-700">
                            {cp.total_billed_consumption} {cp.meter_type_unit}
                          </td>
                          <td className="px-4 py-3 font-mono text-indigo-700 font-bold">
                            ₺{cp.unit_cost.toLocaleString(locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 })} / {cp.meter_type_unit}
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-600">
                            {cp.common_area_consumption} {cp.meter_type_unit}{' '}
                            <span className="text-[10px] text-slate-400">
                              (₺{cp.common_area_cost.toLocaleString(locale, { minimumFractionDigits: 2 })})
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-600 font-medium">
                            {fmt(t.admin.meters.unitCount, { count: cp.reading_count })}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {cp.invoice_id && (
                                <a
                                  href={meterApi.getPeriodInvoiceUrl(cp.id, siteIdQuery)}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg inline-flex items-center gap-1 transition-colors"
                                  title={cp.invoice_file_name || t.admin.meters.invoiceTitle}
                                >
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>{t.admin.meters.invoiceBtn}</span>
                                </a>
                              )}
                              <button
                                onClick={() => setSelectedPeriodForDetail(cp.id)}
                                className="px-2.5 py-1 text-[11px] font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg cursor-pointer transition-colors"
                              >
                                {t.admin.meters.detailsBtn}
                              </button>
                              <button
                                onClick={() => {
                                  if (
                                    window.confirm(
                                      fmt(t.admin.meters.deleteConfirm, {
                                        name: cp.meter_type_name,
                                        period: cp.period.substring(0, 7),
                                      })
                                    )
                                  ) {
                                    deletePeriodMutation.mutate(cp.id);
                                  }
                                }}
                                disabled={deletePeriodMutation.isPending}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 cursor-pointer transition-colors"
                                title={t.admin.meters.deleteTitle}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'announcements' && (
          <div className="space-y-6">
            {/* Metric Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    {t.admin.announcements.statTotal}
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Megaphone className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-bold text-slate-900 tracking-tight">
                  {announcements.length}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{t.admin.announcements.statTotalSub}</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    {t.admin.announcements.statUrgent}
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                    <AlertCircle className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-bold text-rose-600 tracking-tight">
                  {announcements.filter((a) => a.priority === 'urgent').length}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{t.admin.announcements.statUrgentSub}</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    {t.admin.announcements.statImportant}
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-bold text-amber-600 tracking-tight">
                  {announcements.filter((a) => a.priority === 'important').length}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{t.admin.announcements.statImportantSub}</p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    {t.admin.announcements.statLastDate}
                  </span>
                  <div className="w-8 h-8 rounded-xl bg-slate-50 text-slate-600 flex items-center justify-center">
                    <Calendar className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-base font-bold text-slate-900 tracking-tight truncate">
                  {announcements[0]
                    ? new Date(announcements[0].published_at).toLocaleDateString(locale, {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })
                    : '-'}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">{t.admin.announcements.statLastDateSub}</p>
              </div>
            </div>

            {/* Search & Actions Bar */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder={t.admin.announcements.searchPlaceholder}
                  value={announcementSearch}
                  onChange={(e) => setAnnouncementSearch(e.target.value)}
                  className="w-full pl-9 pr-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all placeholder:text-slate-400"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                <span className="text-xs text-slate-400">
                  {fmt(t.admin.announcements.totalCount, { count: filteredAnnouncements.length })}
                </span>
                <button
                  onClick={() => {
                    setSelectedAnnouncementForEdit(null);
                    setIsAnnouncementModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 transition-colors cursor-pointer shadow-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.admin.actions.newAnnouncement}</span>
                </button>
              </div>
            </div>

            {/* Announcements List */}
            {isLoadingAnnouncements ? (
              <div className="text-center py-16 text-slate-400 bg-white rounded-3xl border border-slate-200 p-8">
                <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-indigo-600" />
                <span className="text-sm font-medium">{t.admin.announcements.loading}</span>
              </div>
            ) : filteredAnnouncements.length === 0 ? (
              <div className="text-center py-16 text-slate-500 bg-white rounded-3xl border border-slate-200 p-8 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 flex items-center justify-center mx-auto text-indigo-500">
                  <Megaphone className="w-6 h-6" />
                </div>
                <h3 className="font-bold text-slate-800 text-base">{t.admin.announcements.emptyTitle}</h3>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  {announcementSearch
                    ? t.admin.announcements.emptySearch
                    : t.admin.announcements.emptyDefault}
                </p>
                {!announcementSearch && (
                  <button
                    onClick={() => {
                      setSelectedAnnouncementForEdit(null);
                      setIsAnnouncementModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t.admin.announcements.firstBtn}</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredAnnouncements.map((item) => (
                  <div
                    key={item.id}
                    className={`bg-white rounded-3xl border shadow-xs overflow-hidden transition-all hover:shadow-md ${
                      item.priority === 'urgent'
                        ? 'border-rose-200/80 hover:border-rose-300'
                        : item.priority === 'important'
                        ? 'border-amber-200/80 hover:border-amber-300'
                        : 'border-slate-200/80 hover:border-slate-300'
                    }`}
                  >
                    {/* Card Header */}
                    <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/40">
                      <div className="flex items-center gap-3">
                        {item.priority === 'urgent' ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-rose-100 text-rose-800 border border-rose-200 shrink-0 shadow-2xs">
                            <AlertCircle className="w-3.5 h-3.5" />
                            {t.admin.announcements.badgeUrgent}
                          </span>
                        ) : item.priority === 'important' ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0 shadow-2xs">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {t.admin.announcements.badgeImportant}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200 shrink-0 shadow-2xs">
                            <Info className="w-3.5 h-3.5" />
                            {t.admin.announcements.badgeNormal}
                          </span>
                        )}

                        <h4 className="font-bold text-slate-900 text-sm sm:text-base leading-snug">
                          {item.title}
                        </h4>
                      </div>

                      <div className="flex items-center gap-1.5 self-end sm:self-auto">
                        <button
                          onClick={() => {
                            setSelectedAnnouncementForEdit(item);
                            setIsAnnouncementModalOpen(true);
                          }}
                          className="p-2 text-slate-500 hover:text-indigo-600 rounded-xl hover:bg-indigo-50 cursor-pointer transition-colors"
                          title={t.admin.announcements.editTitle}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setAnnouncementToDelete(item)}
                          className="p-2 text-slate-500 hover:text-rose-600 rounded-xl hover:bg-rose-50 cursor-pointer transition-colors"
                          title={t.admin.announcements.deleteTitle}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Card Body */}
                    <div className="p-5 sm:p-6">
                      <div className="text-xs sm:text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50/60 p-4 sm:p-5 rounded-2xl border border-slate-100/80 font-sans">
                        {item.content}
                      </div>
                    </div>

                    {/* Card Footer */}
                    <div className="px-5 py-3 bg-slate-50/60 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between text-[11px] text-slate-500 gap-2">
                      <div className="flex items-center gap-2">
                        <span>{t.admin.announcements.publishedBy}</span>
                        <strong className="text-slate-800 font-semibold">
                          {item.author_name || t.admin.announcements.defaultAuthor}
                        </strong>
                      </div>
                      <div className="flex items-center gap-1.5 text-slate-400 font-mono">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>
                          {new Date(item.published_at).toLocaleString(locale, {
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

      </main>

      {/* Modal: Add New Apartment */}
      {isAptModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 my-8">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">{t.admin.modals.apt.title}</h3>
              <button onClick={() => setIsAptModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {aptError && (
              <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{aptError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleanedApt = {
                  ...newApt,
                  owner: newApt.owner ? {
                    ...newApt.owner,
                    phone: cleanPhone(newApt.owner.phone),
                    email: newApt.owner.email?.trim() || undefined,
                  } : undefined,
                  tenant: newApt.tenant ? {
                    ...newApt.tenant,
                    phone: cleanPhone(newApt.tenant.phone),
                    email: newApt.tenant.email?.trim() || undefined,
                  } : undefined,
                };
                createAptMutation.mutate(cleanedApt);
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{t.admin.modals.apt.blockLabel}</label>
                  <select
                    value={newApt.block_id || ''}
                    onChange={(e) => setNewApt({ ...newApt, block_id: e.target.value || undefined })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  >
                    <option value="">{t.admin.modals.apt.noBlock}</option>
                    {blocks.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>

                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{t.admin.modals.apt.doorLabel}</label>
                  <input
                    type="text"
                    required
                    placeholder={t.admin.modals.apt.doorPlaceholder}
                    value={newApt.door_number}
                    onChange={(e) => setNewApt({ ...newApt, door_number: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  />
                </div>

                <div className="col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">{t.admin.modals.apt.floorLabel}</label>
                  <input
                    type="number"
                    placeholder={t.admin.modals.apt.floorPlaceholder}
                    value={newApt.floor ?? ''}
                    onChange={(e) => setNewApt({ ...newApt, floor: e.target.value ? parseInt(e.target.value) : undefined })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  />
                </div>
              </div>

              <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl px-3 py-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!newApt.is_due_exempt}
                    onChange={(e) => setNewApt({ ...newApt, is_due_exempt: e.target.checked })}
                    className="mt-0.5 rounded text-amber-600 focus:ring-amber-500"
                  />
                  <div>
                    <span className="text-xs font-semibold text-amber-900 flex items-center gap-1">
                      <Shield className="w-3.5 h-3.5 text-amber-600" />
                      {t.admin.modals.apt.exemptTitle}
                    </span>
                    <p className="text-[11px] text-amber-700/80 mt-0.5">
                      {t.admin.modals.apt.exemptDesc}
                    </p>
                  </div>
                </label>
              </div>

              {/* Owner toggle */}
              <div className="pt-2 border-t border-slate-100">
                <label className="flex items-center gap-2 cursor-pointer mb-2">
                  <input
                    type="checkbox"
                    checked={hasOwnerOnCreate}
                    onChange={(e) => {
                      setHasOwnerOnCreate(e.target.checked);
                      if (!e.target.checked) setNewApt({ ...newApt, owner: undefined });
                      else setNewApt({ ...newApt, owner: { full_name: '', email: '', phone: '', password: '' } });
                    }}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-xs font-semibold text-slate-800">{t.admin.modals.apt.addOwnerToggle}</span>
                </label>

                {hasOwnerOnCreate && (
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                    <input
                      type="text"
                      required
                      placeholder={t.admin.modals.apt.ownerNamePlaceholder}
                      value={newApt.owner?.full_name || ''}
                      onChange={(e) => setNewApt({ ...newApt, owner: { ...newApt.owner!, full_name: e.target.value } })}
                      className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="tel"
                      required
                      placeholder={t.admin.modals.apt.ownerPhonePlaceholder}
                      value={newApt.owner?.phone || ''}
                      onChange={(e) => setNewApt({ ...newApt, owner: { ...newApt.owner!, phone: maskPhoneInput(e.target.value) } })}
                      className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="email"
                      placeholder={t.admin.modals.apt.ownerEmailPlaceholder}
                      value={newApt.owner?.email || ''}
                      onChange={(e) => setNewApt({ ...newApt, owner: { ...newApt.owner!, email: e.target.value || undefined } })}
                      className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="password"
                      required
                      placeholder={t.admin.modals.apt.ownerPassPlaceholder}
                      value={newApt.owner?.password || ''}
                      onChange={(e) => setNewApt({ ...newApt, owner: { ...newApt.owner!, password: e.target.value } })}
                      className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                )}
              </div>

              {/* Tenant toggle */}
              <div className="pt-2 border-t border-slate-100">
                <label className="flex items-center gap-2 cursor-pointer mb-2">
                  <input
                    type="checkbox"
                    checked={hasTenantOnCreate}
                    onChange={(e) => {
                      setHasTenantOnCreate(e.target.checked);
                      if (!e.target.checked) setNewApt({ ...newApt, tenant: undefined });
                      else setNewApt({ ...newApt, tenant: { full_name: '', phone: '', email: '', password: '' } });
                    }}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-xs font-semibold text-slate-800">{t.admin.modals.apt.addTenantToggle}</span>
                </label>

                {hasTenantOnCreate && (
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                    <input
                      type="text"
                      required
                      placeholder={t.admin.modals.apt.tenantNamePlaceholder}
                      value={newApt.tenant?.full_name || ''}
                      onChange={(e) => setNewApt({ ...newApt, tenant: { ...newApt.tenant!, full_name: e.target.value } })}
                      className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="tel"
                      required
                      placeholder={t.admin.modals.apt.tenantPhonePlaceholder}
                      value={newApt.tenant?.phone || ''}
                      onChange={(e) => setNewApt({ ...newApt, tenant: { ...newApt.tenant!, phone: maskPhoneInput(e.target.value) } })}
                      className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="email"
                      placeholder={t.admin.modals.apt.tenantEmailPlaceholder}
                      value={newApt.tenant?.email || ''}
                      onChange={(e) => setNewApt({ ...newApt, tenant: { ...newApt.tenant!, email: e.target.value || undefined } })}
                      className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                    />
                    <input
                      type="password"
                      required
                      placeholder={t.admin.modals.apt.tenantPassPlaceholder}
                      value={newApt.tenant?.password || ''}
                      onChange={(e) => setNewApt({ ...newApt, tenant: { ...newApt.tenant!, password: e.target.value } })}
                      className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAptModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={createAptMutation.isPending}
                  className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white text-xs font-semibold rounded-xl hover:bg-indigo-700 disabled:opacity-50"
                >
                  {createAptMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{t.admin.modals.apt.submit}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Add New Block */}
      {isBlockModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-100">
            <h3 className="font-bold text-slate-900 text-sm mb-3">{t.admin.modals.block.title}</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (newBlockName.trim()) createBlockMutation.mutate(newBlockName.trim());
              }}
              className="space-y-3"
            >
              <input
                type="text"
                required
                placeholder={t.admin.modals.block.placeholder}
                value={newBlockName}
                onChange={(e) => setNewBlockName(e.target.value)}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsBlockModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={createBlockMutation.isPending}
                  className="px-3 py-1.5 bg-indigo-600 text-white text-xs font-semibold rounded-lg hover:bg-indigo-700"
                >
                  {t.admin.modals.block.submit}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Assign / Edit Resident (Owner or Tenant) */}
      {residentModalMode && activeAptForAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-slate-900 text-sm">
                {editingResidentId
                  ? residentModalMode === 'owner'
                    ? t.admin.modals.resident.editOwnerTitle
                    : t.admin.modals.resident.editTenantTitle
                  : residentModalMode === 'owner'
                  ? t.admin.modals.resident.assignOwnerTitle
                  : t.admin.modals.resident.assignTenantTitle}
                {fmt(t.admin.modals.resident.doorSuffix, { door: activeAptForAction.door_number })}
              </h3>
              <button
                onClick={() => {
                  setResidentModalMode(null);
                  setEditingResidentId(null);
                  setActiveAptForAction(null);
                  setResidentForm({ full_name: '', email: '', phone: '', password: '' });
                }}
                className="text-slate-400 p-1 hover:text-slate-600 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const cleanedPhone = cleanPhone(residentForm.phone);
                const payload: ResidentInput = {
                  full_name: residentForm.full_name.trim(),
                  phone: cleanedPhone,
                  email: residentForm.email?.trim() || undefined,
                  password: residentForm.password?.trim() || undefined,
                };
                if (editingResidentId) {
                  updateResidentMutation.mutate({
                    residentId: editingResidentId,
                    res: payload,
                  });
                } else {
                  setResidentMutation.mutate({
                    aptId: activeAptForAction.id,
                    res: payload,
                    mode: residentModalMode,
                  });
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.resident.nameLabel}</label>
                <input
                  type="text"
                  required
                  placeholder={t.admin.modals.resident.namePlaceholder}
                  value={residentForm.full_name}
                  onChange={(e) => setResidentForm({ ...residentForm, full_name: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.resident.phoneLabel}</label>
                <input
                  type="tel"
                  required
                  placeholder={t.admin.modals.resident.phonePlaceholder}
                  value={residentForm.phone}
                  onChange={(e) => setResidentForm({ ...residentForm, phone: maskPhoneInput(e.target.value) })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.resident.emailLabel}</label>
                <input
                  type="email"
                  placeholder={t.admin.modals.resident.emailPlaceholder}
                  value={residentForm.email || ''}
                  onChange={(e) => setResidentForm({ ...residentForm, email: e.target.value || undefined })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {editingResidentId
                    ? t.admin.modals.resident.passEditLabel
                    : t.admin.modals.resident.passCreateLabel}
                </label>
                <input
                  type="password"
                  required={!editingResidentId}
                  placeholder={
                    editingResidentId
                      ? t.admin.modals.resident.passEditPlaceholder
                      : t.admin.modals.resident.passCreatePlaceholder
                  }
                  value={residentForm.password || ''}
                  onChange={(e) => setResidentForm({ ...residentForm, password: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
                {editingResidentId && (
                  <p className="text-[10px] text-slate-400 mt-1">
                    {t.admin.modals.resident.passEditHint}
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setResidentModalMode(null);
                    setEditingResidentId(null);
                    setActiveAptForAction(null);
                    setResidentForm({ full_name: '', email: '', phone: '', password: '' });
                  }}
                  className="px-3.5 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg font-semibold"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={setResidentMutation.isPending || updateResidentMutation.isPending}
                  className="px-3.5 py-1.5 bg-indigo-600 text-white font-semibold rounded-lg hover:bg-indigo-700"
                >
                  {setResidentMutation.isPending || updateResidentMutation.isPending
                    ? t.common.saving
                    : editingResidentId
                    ? t.admin.modals.resident.submitEdit
                    : t.admin.modals.resident.submitCreate}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Remove Tenant & Debt Handling (Rule 4) */}
      {isRemoveTenantModalOpen && activeAptForAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center font-bold">
                  <UserX className="w-4 h-4" />
                </div>
                <h3 className="font-bold text-slate-900 text-sm">
                  {fmt(t.admin.modals.removeTenant.title, { door: activeAptForAction.door_number })}
                </h3>
              </div>
              <button onClick={() => setIsRemoveTenantModalOpen(false)} className="text-slate-400 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mb-4">
              {t.admin.modals.removeTenant.descBefore}
              <strong>{activeAptForAction.tenant_full_name}</strong>
              {t.admin.modals.removeTenant.descAfter}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                removeTenantMutation.mutate({
                  aptId: activeAptForAction.id,
                  payload: removeTenantForm,
                });
              }}
              className="space-y-4 text-xs"
            >
              <div className="space-y-2">
                <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="radio"
                    name="debt_action"
                    value="keep"
                    checked={removeTenantForm.debt_action === 'keep'}
                    onChange={() => setRemoveTenantForm({ ...removeTenantForm, debt_action: 'keep' })}
                    className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block">{t.admin.modals.removeTenant.keepTitle}</span>
                    <span className="text-[11px] text-slate-500">{t.admin.modals.removeTenant.keepDesc}</span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="radio"
                    name="debt_action"
                    value="transfer"
                    checked={removeTenantForm.debt_action === 'transfer'}
                    onChange={() => setRemoveTenantForm({ ...removeTenantForm, debt_action: 'transfer' })}
                    className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="font-bold text-slate-800 block">{t.admin.modals.removeTenant.transferTitle}</span>
                    <span className="text-[11px] text-slate-500">
                      {t.admin.modals.removeTenant.transferDesc}
                    </span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="radio"
                    name="debt_action"
                    value="delete"
                    checked={removeTenantForm.debt_action === 'delete'}
                    onChange={() => setRemoveTenantForm({ ...removeTenantForm, debt_action: 'delete' })}
                    className="mt-0.5 text-indigo-600 focus:ring-indigo-500"
                  />
                  <div>
                    <span className="font-bold text-rose-700 block">{t.admin.modals.removeTenant.deleteTitle}</span>
                    <span className="text-[11px] text-slate-500">{t.admin.modals.removeTenant.deleteDesc}</span>
                  </div>
                </label>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.removeTenant.notesLabel}</label>
                <textarea
                  rows={2}
                  placeholder={t.admin.modals.removeTenant.notesPlaceholder}
                  value={removeTenantForm.notes || ''}
                  onChange={(e) => setRemoveTenantForm({ ...removeTenantForm, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl resize-none text-xs"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsRemoveTenantModalOpen(false)}
                  className="px-3.5 py-1.5 text-slate-600 hover:bg-slate-100 rounded-lg font-semibold"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={removeTenantMutation.isPending}
                  className="px-3.5 py-1.5 bg-amber-600 text-white font-semibold rounded-lg hover:bg-amber-700"
                >
                  {removeTenantMutation.isPending
                    ? t.admin.modals.removeTenant.submitting
                    : t.admin.modals.removeTenant.submit}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Tenant History */}
      {isHistoryModalOpen && activeAptForAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-slate-900 text-sm">
                  {fmt(t.admin.modals.history.title, { door: activeAptForAction.door_number })}
                </h3>
              </div>
              <button onClick={() => setIsHistoryModalOpen(false)} className="text-slate-400 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {isLoadingHistory ? (
              <div className="text-center p-8 text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                <span>{t.admin.modals.history.loading}</span>
              </div>
            ) : tenantHistory.length === 0 ? (
              <div className="text-center p-8 text-slate-400 text-xs">
                {t.admin.modals.history.empty}
              </div>
            ) : (
              <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
                {tenantHistory.map((item) => (
                  <div key={item.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs">
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-slate-900">{item.tenant_full_name}</span>
                      <span className="text-[10px] text-slate-500 font-medium">
                        {new Date(item.started_at).toLocaleDateString(locale)} —{' '}
                        {item.ended_at ? new Date(item.ended_at).toLocaleDateString(locale) : t.admin.modals.history.active}
                      </span>
                    </div>
                    <div className="text-slate-500 text-[11px] mb-1">
                      <span>{item.tenant_email}</span>
                      {item.tenant_phone && <span className="ml-2">({formatPhone(item.tenant_phone)})</span>}
                    </div>
                    {item.debt_action && (
                      <div className="mt-2 pt-2 border-t border-slate-200/60 flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">{t.admin.modals.history.debtDecisionLabel}</span>
                        <span className="font-semibold text-indigo-700 capitalize">{item.debt_action}</span>
                      </div>
                    )}
                    {item.notes && (
                      <p className="text-[11px] text-slate-600 mt-1 italic">"{item.notes}"</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Set New Due Rate */}
      {isSetDueModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Receipt className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-sm">{t.admin.modals.setDue.title}</h3>
              </div>
              <button onClick={() => setIsSetDueModalOpen(false)} className="text-slate-400 p-1">
                <X className="w-4 h-4" />
              </button>
            </div>

            {dueError && (
              <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{dueError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setDueMutation.mutate(dueForm);
              }}
              className="space-y-4 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.setDue.amountLabel}</label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  placeholder={t.admin.modals.setDue.amountPlaceholder}
                  value={dueForm.amount || ''}
                  onChange={(e) => setDueForm({ ...dueForm, amount: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-2">{t.admin.modals.setDue.effectiveLabel}</label>
                <div className="space-y-2">
                  <label className="flex items-start gap-2.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100/60">
                    <input
                      type="radio"
                      name="effective_type"
                      value="this_month"
                      checked={dueForm.effective_type === 'this_month'}
                      onChange={() => setDueForm({ ...dueForm, effective_type: 'this_month' })}
                      className="mt-0.5 text-blue-600"
                    />
                    <div>
                      <span className="font-bold text-slate-800 block">{t.admin.modals.setDue.thisMonthTitle}</span>
                      <span className="text-[11px] text-slate-500">
                        {t.admin.modals.setDue.thisMonthDesc}
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100/60">
                    <input
                      type="radio"
                      name="effective_type"
                      value="next_month"
                      checked={dueForm.effective_type === 'next_month'}
                      onChange={() => setDueForm({ ...dueForm, effective_type: 'next_month' })}
                      className="mt-0.5 text-blue-600"
                    />
                    <div>
                      <span className="font-bold text-slate-800 block">{t.admin.modals.setDue.nextMonthTitle}</span>
                      <span className="text-[11px] text-slate-500">
                        {t.admin.modals.setDue.nextMonthDesc}
                      </span>
                    </div>
                  </label>

                  <label className="flex items-start gap-2.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100/60">
                    <input
                      type="radio"
                      name="effective_type"
                      value="custom"
                      checked={dueForm.effective_type === 'custom'}
                      onChange={() => setDueForm({ ...dueForm, effective_type: 'custom' })}
                      className="mt-0.5 text-blue-600"
                    />
                    <div className="w-full">
                      <span className="font-bold text-slate-800 block mb-1">{t.admin.modals.setDue.customTitle}</span>
                      {dueForm.effective_type === 'custom' && (
                        <input
                          type="date"
                          required
                          value={dueForm.valid_from || ''}
                          onChange={(e) => setDueForm({ ...dueForm, valid_from: e.target.value })}
                          className="w-full mt-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                        />
                      )}
                    </div>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsSetDueModalOpen(false)}
                  className="px-3.5 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-semibold cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={setDueMutation.isPending}
                  className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 cursor-pointer disabled:opacity-50"
                >
                  {setDueMutation.isPending ? t.common.saving : t.admin.modals.setDue.submit}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create Manual Debt (Single or All Apartments) */}
      {isManualDebtModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <BadgeDollarSign className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-sm">{t.admin.modals.manualDebt.title}</h3>
              </div>
              <button onClick={() => setIsManualDebtModalOpen(false)} className="text-slate-400 p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Target Selection: Single or All Apartments */}
            <div className="flex bg-slate-100 p-1 rounded-xl mb-4 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setDebtTargetMode('single');
                  setManualDebtError(null);
                }}
                className={`flex-1 py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  debtTargetMode === 'single'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Home className="w-3.5 h-3.5" />
                <span>{t.admin.modals.manualDebt.singleTab}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDebtTargetMode('all');
                  setManualDebtError(null);
                }}
                className={`flex-1 py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  debtTargetMode === 'all'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>{fmt(t.admin.modals.manualDebt.allTab, { count: apartments.length })}</span>
              </button>
            </div>

            {manualDebtError && (
              <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{manualDebtError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (debtTargetMode === 'single') {
                  createDebtMutation.mutate(manualDebtForm);
                } else {
                  createBulkDebtMutation.mutate({
                    type: manualDebtForm.type,
                    amount: manualDebtForm.amount,
                    description: manualDebtForm.description,
                    debtor_target: manualDebtForm.type === 'other' ? bulkDebtorTarget : 'owner',
                  });
                }
              }}
              className="space-y-3.5 text-xs"
            >
              {debtTargetMode === 'single' ? (
                <>
                  {/* Apartment Selection */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.manualDebt.selectAptLabel}</label>
                    <select
                      required
                      value={manualDebtForm.apartment_id}
                      onChange={(e) => {
                        const aptId = e.target.value;
                        const apt = apartments.find((a) => a.id === aptId);
                        setManualDebtForm({
                          ...manualDebtForm,
                          apartment_id: aptId,
                          debtor_user_id:
                            manualDebtForm.type === 'fixture' || manualDebtForm.type === 'investment'
                              ? apt?.owner_user_id || undefined
                              : apt?.tenant_user_id || apt?.owner_user_id || undefined,
                        });
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="">{t.admin.modals.manualDebt.selectAptPlaceholder}</option>
                      {apartments.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.block_name ? `${a.block_name} ` : ''}No: {a.door_number} {a.owner_full_name ? `(${a.owner_full_name})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Debt Type */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.manualDebt.typeLabel}</label>
                    <select
                      value={manualDebtForm.type}
                      onChange={(e) => {
                        const nextType = e.target.value as DebtType;
                        const apt = apartments.find((a) => a.id === manualDebtForm.apartment_id);
                        setManualDebtForm({
                          ...manualDebtForm,
                          type: nextType,
                          debtor_user_id:
                            nextType === 'fixture' || nextType === 'investment'
                              ? apt?.owner_user_id || undefined
                              : manualDebtForm.debtor_user_id,
                        });
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="fixture">{t.admin.modals.manualDebt.typeFixtureSingle}</option>
                      <option value="investment">{t.admin.modals.manualDebt.typeInvestmentSingle}</option>
                      <option value="other">{t.admin.modals.manualDebt.typeOtherSingle}</option>
                    </select>
                  </div>

                  {/* Debtor Info & Rule Explanation */}
                  {manualDebtForm.apartment_id && (
                    <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                      {manualDebtForm.type === 'fixture' || manualDebtForm.type === 'investment' ? (
                        <div>
                          <span className="text-[11px] font-bold text-amber-800 block mb-0.5">
                            {t.admin.modals.manualDebt.ruleTitle}
                          </span>
                          <p className="text-[11px] text-slate-500 mb-2">
                            {t.admin.modals.manualDebt.ruleDesc}
                          </p>
                          {apartments.find((a) => a.id === manualDebtForm.apartment_id)?.owner_user_id ? (
                            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 bg-white p-2 rounded-lg border border-slate-200">
                              <UserCheck className="w-4 h-4 text-emerald-600" />
                              <span>
                                {fmt(t.admin.modals.manualDebt.debtorPrefix, {
                                  name: apartments.find((a) => a.id === manualDebtForm.apartment_id)?.owner_full_name || '',
                                })}
                              </span>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 text-xs text-rose-700 bg-rose-50 p-2 rounded-lg border border-rose-200">
                              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                              <span>{t.admin.modals.manualDebt.noOwnerError}</span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div>
                          <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.manualDebt.debtorLabel}</label>
                          <select
                            value={manualDebtForm.debtor_user_id || ''}
                            onChange={(e) => setManualDebtForm({ ...manualDebtForm, debtor_user_id: e.target.value })}
                            className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl"
                          >
                            {(() => {
                              const apt = apartments.find((a) => a.id === manualDebtForm.apartment_id);
                              return (
                                <>
                                  {apt?.tenant_user_id && (
                                    <option value={apt.tenant_user_id}>
                                      {fmt(t.admin.modals.manualDebt.tenantOption, { name: apt.tenant_full_name || '' })}
                                    </option>
                                  )}
                                  {apt?.owner_user_id && (
                                    <option value={apt.owner_user_id}>
                                      {fmt(t.admin.modals.manualDebt.ownerOption, { name: apt.owner_full_name || '' })}
                                    </option>
                                  )}
                                </>
                              );
                            })()}
                          </select>
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                <>
                  {/* Bulk Debt Info */}
                  <div className="p-3 bg-blue-50/70 border border-blue-100 rounded-xl text-xs space-y-1">
                    <div className="flex items-center gap-2 text-blue-900 font-semibold">
                      <Users className="w-4 h-4 text-blue-600" />
                      <span>{t.admin.modals.manualDebt.bulkBannerTitle}</span>
                    </div>
                    <p className="text-slate-600 text-[11px] leading-relaxed">
                      {fmt(t.admin.modals.manualDebt.bulkBannerBody, { count: apartments.length })}
                    </p>
                  </div>

                  {/* Debt Type */}
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.manualDebt.typeLabel}</label>
                    <select
                      value={manualDebtForm.type}
                      onChange={(e) => setManualDebtForm({ ...manualDebtForm, type: e.target.value as DebtType })}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                    >
                      <option value="fixture">{t.admin.modals.manualDebt.typeFixtureBulk}</option>
                      <option value="investment">{t.admin.modals.manualDebt.typeInvestmentBulk}</option>
                      <option value="other">{t.admin.modals.manualDebt.typeOtherBulk}</option>
                    </select>
                  </div>

                  {/* Bulk Debtor Rule */}
                  {manualDebtForm.type === 'fixture' || manualDebtForm.type === 'investment' ? (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-900">
                      <span className="font-bold block mb-0.5">{t.admin.modals.manualDebt.bulkRuleTitle}</span>
                      {t.admin.modals.manualDebt.bulkRuleDesc}
                    </div>
                  ) : (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.manualDebt.bulkDebtorLabel}</label>
                      <select
                        value={bulkDebtorTarget}
                        onChange={(e) => setBulkDebtorTarget(e.target.value as 'owner' | 'auto')}
                        className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl"
                      >
                        <option value="owner">{t.admin.modals.manualDebt.bulkOwnerOnly}</option>
                        <option value="auto">{t.admin.modals.manualDebt.bulkAuto}</option>
                      </select>
                    </div>
                  )}
                </>
              )}

              {/* Amount */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {debtTargetMode === 'all'
                    ? t.admin.modals.manualDebt.amountLabelBulk
                    : t.admin.modals.manualDebt.amountLabelSingle}
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  placeholder="0.00"
                  value={manualDebtForm.amount || ''}
                  onChange={(e) =>
                    setManualDebtForm({ ...manualDebtForm, amount: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold"
                />
              </div>

              {/* Bulk Total Summary */}
              {debtTargetMode === 'all' && manualDebtForm.amount > 0 && (
                <div className="p-3 bg-slate-900 text-white rounded-xl flex items-center justify-between">
                  <div>
                    <div className="text-[11px] text-slate-400">{t.admin.modals.manualDebt.estTotalLabel}</div>
                    <div className="text-[11px] text-blue-300">
                      {fmt(t.admin.modals.manualDebt.estTotalFormula, {
                        count: apartments.length,
                        amount: manualDebtForm.amount.toLocaleString(locale),
                      })}
                    </div>
                  </div>
                  <div className="text-base font-extrabold text-white">
                    ₺{(manualDebtForm.amount * apartments.length).toLocaleString(locale)}
                  </div>
                </div>
              )}

              {/* Description */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.manualDebt.descLabel}</label>
                <input
                  type="text"
                  required
                  placeholder={
                    debtTargetMode === 'all'
                      ? t.admin.modals.manualDebt.descPlaceholderBulk
                      : t.admin.modals.manualDebt.descPlaceholderSingle
                  }
                  value={manualDebtForm.description}
                  onChange={(e) => setManualDebtForm({ ...manualDebtForm, description: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsManualDebtModalOpen(false)}
                  className="px-3.5 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-semibold cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={
                    debtTargetMode === 'single'
                      ? createDebtMutation.isPending
                      : createBulkDebtMutation.isPending || apartments.length === 0
                  }
                  className="px-4 py-2 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 cursor-pointer disabled:opacity-50"
                >
                  {debtTargetMode === 'single'
                    ? createDebtMutation.isPending
                      ? t.admin.modals.manualDebt.submitSingleLoading
                      : t.admin.modals.manualDebt.submitSingle
                    : createBulkDebtMutation.isPending
                    ? t.admin.modals.manualDebt.submitBulkLoading
                    : fmt(t.admin.modals.manualDebt.submitBulk, { count: apartments.length })}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Record Payment */}
      {isPaymentModalOpen && selectedDebtForPayment && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 my-8">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">{t.admin.modals.payment.title}</h3>
                  <p className="text-[11px] text-slate-400">{t.admin.modals.payment.subtitle}</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsPaymentModalOpen(false);
                  setSelectedDebtForPayment(null);
                  setPaymentError(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {paymentError && (
              <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{paymentError}</span>
              </div>
            )}

            {/* Debt Summary Card */}
            <div className="mb-5 p-4 bg-slate-50 border border-slate-200/80 rounded-xl text-xs space-y-2.5">
              <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                <span className="text-slate-500 font-medium">{t.admin.modals.payment.aptLabel}</span>
                <span className="font-bold text-slate-900">
                  {selectedDebtForPayment.block_name ? `${selectedDebtForPayment.block_name} ` : ''}No: {selectedDebtForPayment.door_number}
                </span>
              </div>
              <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                <span className="text-slate-500 font-medium">{t.admin.modals.payment.debtorLabel}</span>
                <span className="font-semibold text-slate-900">
                  {selectedDebtForPayment.debtor_full_name} ({formatPhone(selectedDebtForPayment.debtor_phone)})
                </span>
              </div>
              <div className="flex justify-between items-center pb-2 border-b border-slate-200">
                <span className="text-slate-500 font-medium">{t.admin.modals.payment.typeLabel}</span>
                <span className="font-semibold text-slate-800">
                  {selectedDebtForPayment.type === 'monthly_due'
                    ? t.admin.modals.payment.typeDue
                    : selectedDebtForPayment.type === 'fixture'
                    ? t.admin.modals.payment.typeFixture
                    : t.admin.modals.payment.typeOther}
                  {selectedDebtForPayment.due_month ? ` (${selectedDebtForPayment.due_month.substring(0, 7)})` : ''}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="bg-white p-2 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block">{t.admin.modals.payment.totalAmount}</span>
                  <span className="font-bold text-slate-700">
                    ₺{selectedDebtForPayment.amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="bg-white p-2 rounded-lg border border-slate-200">
                  <span className="text-[10px] text-slate-400 block">{t.admin.modals.payment.previouslyPaid}</span>
                  <span className="font-bold text-emerald-600">
                    ₺{selectedDebtForPayment.paid_amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                  </span>
                </div>
                <div className="bg-rose-50/75 p-2 rounded-lg border border-rose-200">
                  <span className="text-[10px] text-rose-500 font-semibold block">{t.admin.modals.payment.remainingDebt}</span>
                  <span className="font-extrabold text-rose-700">
                    ₺{selectedDebtForPayment.remaining.toLocaleString(locale, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (paymentForm.amount <= 0) {
                  setPaymentError(t.admin.modals.payment.invalidAmount);
                  return;
                }
                recordPaymentMutation.mutate({
                  debt_id: selectedDebtForPayment.id,
                  amount: paymentForm.amount,
                  payment_method: paymentForm.payment_method,
                  payment_date: paymentForm.payment_date || undefined,
                  notes: paymentForm.notes ? paymentForm.notes.trim() : undefined,
                });
              }}
              className="space-y-4 text-xs"
            >
              {/* Amount */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-semibold text-slate-700">{t.admin.modals.payment.amountLabel}</label>
                  <button
                    type="button"
                    onClick={() => setPaymentForm({ ...paymentForm, amount: selectedDebtForPayment.remaining })}
                    className="text-[11px] text-blue-600 hover:text-blue-700 font-semibold cursor-pointer underline"
                  >
                    {fmt(t.admin.modals.payment.fillRemainingBtn, {
                      amount: selectedDebtForPayment.remaining.toLocaleString(locale, { minimumFractionDigits: 2 }),
                    })}
                  </button>
                </div>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={paymentForm.amount || ''}
                  onChange={(e) => {
                    setPaymentError(null);
                    setPaymentForm({ ...paymentForm, amount: parseFloat(e.target.value) || 0 });
                  }}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl font-bold text-base text-slate-900"
                />
                {paymentForm.amount > selectedDebtForPayment.remaining ? (
                  <div className="mt-2 p-2.5 bg-amber-50 border border-amber-200 text-amber-800 rounded-xl text-[11px] flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                    <div>
                      <span className="font-bold">{t.admin.modals.payment.overpayTitle}</span>
                      {fmt(t.admin.modals.payment.overpayBody, {
                        diff: (paymentForm.amount - selectedDebtForPayment.remaining).toLocaleString(locale, { minimumFractionDigits: 2 }),
                      })}
                    </div>
                  </div>
                ) : paymentForm.amount > 0 && paymentForm.amount < selectedDebtForPayment.remaining ? (
                  <div className="mt-2 p-2.5 bg-blue-50 border border-blue-200 text-blue-800 rounded-xl text-[11px] flex items-start gap-2">
                    <Info className="w-4 h-4 shrink-0 text-blue-600 mt-0.5" />
                    <div>
                      <span className="font-bold">{t.admin.modals.payment.partialTitle}</span>
                      {fmt(t.admin.modals.payment.partialBody, {
                        diff: (selectedDebtForPayment.remaining - paymentForm.amount).toLocaleString(locale, { minimumFractionDigits: 2 }),
                      })}
                    </div>
                  </div>
                ) : (
                  <span className="text-[10px] text-slate-400 mt-1 block">
                    {t.admin.modals.payment.partialHint}
                  </span>
                )}
              </div>

              {/* Payment Method */}
              <div>
                <label className="block font-semibold text-slate-700 mb-2">{t.admin.modals.payment.methodLabel}</label>
                <div className="grid grid-cols-2 gap-3">
                  <label
                    onClick={() => setPaymentForm({ ...paymentForm, payment_method: 'cash' })}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                      paymentForm.payment_method === 'cash'
                        ? 'border-emerald-500 bg-emerald-50/50 text-emerald-900 font-bold shadow-xs'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <Banknote className={`w-4 h-4 ${paymentForm.payment_method === 'cash' ? 'text-emerald-600' : 'text-slate-400'}`} />
                    <div>
                      <span className="block text-xs">{t.admin.modals.payment.cashTitle}</span>
                      <span className="block text-[10px] text-slate-400 font-normal">{t.admin.modals.payment.cashDesc}</span>
                    </div>
                  </label>

                  <label
                    onClick={() => setPaymentForm({ ...paymentForm, payment_method: 'transfer' })}
                    className={`flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition-all ${
                      paymentForm.payment_method === 'transfer'
                        ? 'border-blue-500 bg-blue-50/50 text-blue-900 font-bold shadow-xs'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-600'
                    }`}
                  >
                    <CreditCard className={`w-4 h-4 ${paymentForm.payment_method === 'transfer' ? 'text-blue-600' : 'text-slate-400'}`} />
                    <div>
                      <span className="block text-xs">{t.admin.modals.payment.transferTitle}</span>
                      <span className="block text-[10px] text-slate-400 font-normal">{t.admin.modals.payment.transferDesc}</span>
                    </div>
                  </label>
                </div>
              </div>

              {/* Payment Date */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.payment.dateLabel}</label>
                <input
                  type="date"
                  required
                  value={paymentForm.payment_date}
                  onChange={(e) => setPaymentForm({ ...paymentForm, payment_date: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              {/* Notes / Description */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.payment.notesLabel}</label>
                <input
                  type="text"
                  placeholder={t.admin.modals.payment.notesPlaceholder}
                  value={paymentForm.notes}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsPaymentModalOpen(false);
                    setSelectedDebtForPayment(null);
                    setPaymentError(null);
                  }}
                  className="px-3.5 py-2 text-slate-600 hover:bg-slate-100 rounded-xl font-semibold cursor-pointer"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={recordPaymentMutation.isPending}
                  className="flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700 cursor-pointer shadow-xs disabled:opacity-50"
                >
                  {recordPaymentMutation.isPending ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>{t.common.saving}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{t.admin.modals.payment.submit}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Debt Payment History */}
      {isDebtPaymentHistoryModalOpen && selectedDebtForHistory && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100 my-8">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                  <History className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 text-sm">{t.admin.modals.debtHistory.title}</h3>
                  <p className="text-[11px] text-slate-400">
                    {selectedDebtForHistory.block_name ? `${selectedDebtForHistory.block_name} ` : ''}No: {selectedDebtForHistory.door_number} — {selectedDebtForHistory.debtor_full_name}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsDebtPaymentHistoryModalOpen(false);
                  setSelectedDebtForHistory(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Summary */}
            <div className="mb-4 p-3 bg-slate-50 border border-slate-200 rounded-xl grid grid-cols-3 gap-2 text-center text-xs">
              <div>
                <span className="text-[10px] text-slate-400 block">{t.admin.modals.debtHistory.totalDebt}</span>
                <span className="font-bold text-slate-800">
                  ₺{selectedDebtForHistory.amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">{t.admin.modals.debtHistory.totalPaid}</span>
                <span className="font-bold text-emerald-600">
                  ₺{selectedDebtForHistory.paid_amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-slate-400 block">{t.admin.modals.debtHistory.remainingDebt}</span>
                <span className="font-bold text-rose-600">
                  ₺{selectedDebtForHistory.remaining.toLocaleString(locale, { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {isLoadingDebtPayments ? (
              <div className="text-center p-6 text-slate-400 text-xs">
                <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                <span>{t.admin.modals.debtHistory.loading}</span>
              </div>
            ) : debtPayments.length === 0 ? (
              <div className="text-center p-6 text-slate-400 text-xs">
                <span>{t.admin.modals.debtHistory.empty}</span>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                {debtPayments.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 bg-white rounded-xl border border-slate-200 text-xs flex items-center justify-between gap-3 shadow-2xs hover:border-slate-300 transition-colors"
                  >
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-bold text-emerald-600 text-sm">
                          ₺{p.amount.toLocaleString(locale, { minimumFractionDigits: 2 })}
                        </span>
                        {p.payment_method === 'cash' ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            {t.admin.payments.methodCash}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            {t.admin.payments.methodTransfer}
                          </span>
                        )}
                        <span className="text-[10px] text-slate-400 font-mono">
                          {p.payment_date}
                        </span>
                      </div>
                      {p.notes && (
                        <p className="text-[11px] text-slate-600 mt-0.5">{p.notes}</p>
                      )}
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        {fmt(t.admin.modals.debtHistory.recordedBy, { name: p.recorded_by_name })}
                      </span>
                    </div>

                    <button
                      onClick={() => {
                        if (
                          window.confirm(
                            fmt(t.admin.modals.debtHistory.deleteConfirm, {
                              amount: p.amount.toLocaleString(locale, { minimumFractionDigits: 2 }),
                            })
                          )
                        ) {
                          deletePaymentMutation.mutate(p.id);
                        }
                      }}
                      disabled={deletePaymentMutation.isPending}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                      title={t.admin.modals.debtHistory.deleteTitle}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end pt-4 mt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsDebtPaymentHistoryModalOpen(false);
                  setSelectedDebtForHistory(null);
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs cursor-pointer"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add New Expense */}
      {isExpenseModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <TrendingDown className="w-5 h-5 text-rose-600" />
                <h3 className="font-bold text-slate-900 text-sm">{t.admin.modals.expense.title}</h3>
              </div>
              <button
                onClick={() => {
                  setIsExpenseModalOpen(false);
                  resetExpenseInvoiceState();
                }}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {expenseError && (
              <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{expenseError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!expenseForm.category_id) {
                  setExpenseError(t.admin.modals.expense.selectCategoryError);
                  return;
                }
                if (expenseForm.amount <= 0) {
                  setExpenseError(t.admin.modals.expense.invalidAmountError);
                  return;
                }
                createExpenseMutation.mutate({
                  ...expenseForm,
                  invoice: expenseInvoiceFile,
                });
              }}
              className="space-y-4 text-xs"
            >
              <div className="space-y-2">
                <label className="block font-semibold text-slate-700">
                  {t.admin.modals.expense.invoiceLabel}
                </label>
                <div>
                  {!expenseInvoiceFile ? (
                    <label className="flex flex-col items-center justify-center p-3 border-2 border-dashed border-slate-200 hover:border-blue-400 rounded-xl cursor-pointer bg-slate-50/50 hover:bg-blue-50/30 transition-colors">
                      <div className="flex items-center gap-2 text-slate-600 font-medium">
                        <Paperclip className="w-4 h-4 text-slate-400" />
                        <span>{t.admin.modals.expense.uploadPrompt}</span>
                      </div>
                      <span className="text-[10px] text-slate-400 mt-0.5">{t.admin.modals.expense.uploadHint}</span>
                      <input
                        ref={expenseFileInputRef}
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp,application/pdf"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;

                          if (file.size > 2 * 1024 * 1024) {
                            setExpenseError(t.admin.modals.expense.fileTooLarge);
                            e.target.value = '';
                            return;
                          }

                          const ext = file.name.split('.').pop()?.toLowerCase() || '';
                          const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
                          const allowedExts = ['pdf', 'jpg', 'jpeg', 'png', 'webp'];
                          if (!allowedTypes.includes(file.type) && !allowedExts.includes(ext)) {
                            setExpenseError(t.admin.modals.expense.invalidFileType);
                            e.target.value = '';
                            return;
                          }

                          setExpenseError(null);
                          setExpenseInvoiceFile(file);
                          void runExpenseInvoiceParse(file);
                        }}
                      />
                    </label>
                  ) : (
                    <div className="flex items-center justify-between gap-2 p-3 bg-blue-50/60 border border-blue-200/80 rounded-xl">
                      <div className="flex items-center gap-2.5 overflow-hidden">
                        <div className="p-2 rounded-lg bg-blue-100 text-blue-700 shrink-0">
                          <FileText className="w-4 h-4" />
                        </div>
                        <div className="truncate">
                          <p className="font-semibold text-slate-900 truncate">{expenseInvoiceFile.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {(expenseInvoiceFile.size / 1024).toFixed(1)} KB &bull;{' '}
                            {expenseInvoiceFile.name.toLowerCase().endsWith('.pdf')
                              ? t.admin.modals.expense.filePdfTag
                              : t.admin.modals.expense.fileImageTag}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => void runExpenseInvoiceParse(expenseInvoiceFile)}
                          disabled={isParsingExpense}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-blue-700 bg-white hover:bg-blue-100 border border-blue-200 disabled:opacity-50 transition-colors cursor-pointer"
                          title={t.admin.modals.expense.reparseTitle}
                        >
                          {isParsingExpense ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="w-3.5 h-3.5" />
                          )}
                          <span>{t.admin.modals.expense.reparseBtn}</span>
                        </button>
                        <button
                          type="button"
                          onClick={resetExpenseInvoiceState}
                          className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-white rounded-lg transition-colors cursor-pointer"
                          title={t.admin.modals.expense.removeFileTitle}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {isParsingExpense && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>{t.admin.modals.expense.parsingStatus}</span>
                  </div>
                )}

                {!isParsingExpense && expenseParseMessage && (
                  <div
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-[11px] font-medium ${
                      expenseParseMessage.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {expenseParseMessage.type === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                    )}
                    <span>{expenseParseMessage.text}</span>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.expense.categoryLabel}</label>
                <select
                  required
                  value={expenseForm.category_id}
                  onChange={(e) => setExpenseForm({ ...expenseForm, category_id: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                >
                  <option value="">{t.admin.modals.expense.categoryPlaceholder}</option>
                  {expenseCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {expenseCategories.length === 0 && (
                  <p className="text-[11px] text-amber-600 mt-1">
                    {t.admin.modals.expense.noCategoriesHint}
                  </p>
                )}
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.expense.amountLabel}</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  placeholder={t.admin.modals.expense.amountPlaceholder}
                  value={expenseForm.amount || ''}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: parseFloat(e.target.value) || 0 })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.expense.dateLabel}</label>
                <input
                  type="date"
                  required
                  value={expenseForm.expense_date}
                  onChange={(e) => setExpenseForm({ ...expenseForm, expense_date: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.expense.descLabel}</label>
                <input
                  type="text"
                  required
                  placeholder={t.admin.modals.expense.descPlaceholder}
                  value={expenseForm.description}
                  onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">{t.admin.modals.expense.receiptLabel}</label>
                <input
                  type="text"
                  placeholder={t.admin.modals.expense.receiptPlaceholder}
                  value={expenseForm.receipt_note || ''}
                  onChange={(e) => setExpenseForm({ ...expenseForm, receipt_note: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => {
                    setIsExpenseModalOpen(false);
                    resetExpenseInvoiceState();
                  }}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
                >
                  {t.admin.modals.expense.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={createExpenseMutation.isPending}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {createExpenseMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{t.admin.modals.expense.submit}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Expense Categories Management */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-sm">{t.admin.modals.categories.title}</h3>
              </div>
              <button
                onClick={() => {
                  setIsCategoryModalOpen(false);
                  setEditingCategory(null);
                  setCategoryError(null);
                }}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {categoryError && (
              <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{categoryError}</span>
              </div>
            )}

            {/* Add New Category Form */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newCategoryName.trim()) return;
                createCategoryMutation.mutate(newCategoryName.trim());
              }}
              className="flex items-center gap-2 mb-4"
            >
              <input
                type="text"
                required
                placeholder={t.admin.modals.categories.newPlaceholder}
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs"
              />
              <button
                type="submit"
                disabled={createCategoryMutation.isPending || !newCategoryName.trim()}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                {createCategoryMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Plus className="w-3.5 h-3.5" />
                )}
                <span>{t.admin.modals.categories.addBtn}</span>
              </button>
            </form>

            {/* Category List */}
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider px-1">
                {fmt(t.admin.modals.categories.listTitle, { count: allExpenseCategories.length })}
              </div>

              {allExpenseCategories.length === 0 ? (
                <div className="text-center py-6 text-slate-400 text-xs">
                  {t.admin.modals.categories.empty}
                </div>
              ) : (
                allExpenseCategories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between p-2.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 transition-colors"
                  >
                    {editingCategory?.id === cat.id ? (
                      <div className="flex items-center gap-2 flex-1 mr-2">
                        <input
                          type="text"
                          value={editingCategory.name}
                          onChange={(e) =>
                            setEditingCategory({ ...editingCategory, name: e.target.value })
                          }
                          className="flex-1 px-2.5 py-1 bg-white border border-blue-400 rounded-lg text-xs"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!editingCategory.name.trim()) return;
                            updateCategoryMutation.mutate({
                              id: editingCategory.id,
                              name: editingCategory.name.trim(),
                              is_active: editingCategory.is_active,
                            });
                          }}
                          disabled={updateCategoryMutation.isPending}
                          className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-700 cursor-pointer"
                        >
                          {t.common.save}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCategory(null)}
                          className="px-2.5 py-1 bg-slate-200 text-slate-700 rounded-lg text-xs hover:bg-slate-300 cursor-pointer"
                        >
                          {t.common.cancel}
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-semibold text-xs ${
                              cat.is_active ? 'text-slate-800' : 'text-slate-400 line-through'
                            }`}
                          >
                            {cat.name}
                          </span>
                          {!cat.is_active && (
                            <span className="px-1.5 py-0.5 bg-slate-200 text-slate-600 rounded text-[10px] font-semibold">
                              {t.admin.modals.categories.passiveBadge}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          {/* Active/Inactive Toggle Button */}
                          <button
                            type="button"
                            onClick={() =>
                              updateCategoryMutation.mutate({
                                id: cat.id,
                                name: cat.name,
                                is_active: !cat.is_active,
                              })
                            }
                            className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                              cat.is_active
                                ? 'bg-amber-50 text-amber-700 hover:bg-amber-100'
                                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                            title={
                              cat.is_active
                                ? t.admin.modals.categories.deactivateTitle
                                : t.admin.modals.categories.activateTitle
                            }
                          >
                            {cat.is_active
                              ? t.admin.modals.categories.deactivateBtn
                              : t.admin.modals.categories.activateBtn}
                          </button>

                          {/* Edit Button */}
                          <button
                            type="button"
                            onClick={() => setEditingCategory(cat)}
                            className="p-1.5 text-slate-500 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                            title={t.admin.modals.categories.editTitle}
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>

                          {/* Delete Button */}
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  fmt(t.admin.modals.categories.deleteConfirm, { name: cat.name })
                                )
                              ) {
                                deleteCategoryMutation.mutate(cat.id);
                              }
                            }}
                            disabled={deleteCategoryMutation.isPending}
                            className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                            title={t.admin.modals.categories.deleteTitle}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end pt-4 mt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setIsCategoryModalOpen(false);
                  setEditingCategory(null);
                  setCategoryError(null);
                }}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold text-xs cursor-pointer"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Set Opening / Carried-Over Balance */}
      {isInitialBalanceModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Landmark className="w-5 h-5 text-blue-600" />
                <h3 className="font-bold text-slate-900 text-sm">{t.admin.modals.initialBalance.title}</h3>
              </div>
              <button
                onClick={() => setIsInitialBalanceModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-500 mb-4 leading-relaxed">
              {t.admin.modals.initialBalance.desc}
            </p>

            {initialBalanceError && (
              <div className="mb-4 bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>{initialBalanceError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateInitialBalanceMutation.mutate(initialBalanceForm);
              }}
              className="space-y-4 text-xs"
            >
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {t.admin.modals.initialBalance.label}
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder={t.admin.modals.initialBalance.placeholder}
                  value={isNaN(initialBalanceForm) ? '' : initialBalanceForm}
                  onChange={(e) => setInitialBalanceForm(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                />
                <span className="text-[11px] text-slate-400 mt-1 block">
                  {t.admin.modals.initialBalance.hint}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsInitialBalanceModalOpen(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-semibold cursor-pointer"
                >
                  {t.admin.modals.initialBalance.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={updateInitialBalanceMutation.isPending}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {updateInitialBalanceMutation.isPending && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>{t.admin.modals.initialBalance.submit}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Monthly Report Modal */}
      <MonthlyReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        defaultType={reportModalType}
        siteName={currentSiteName}
        siteId={siteIdQuery}
      />

      {/* Meter Modals */}
      <MeterTypesModal
        isOpen={isMeterTypesModalOpen}
        onClose={() => setIsMeterTypesModalOpen(false)}
        siteId={siteIdQuery}
      />

      <MeterDistributionModal
        isOpen={isMeterDistModalOpen}
        onClose={() => setIsMeterDistModalOpen(false)}
        siteId={siteIdQuery}
      />

      <MeterDistributionDetailModal
        periodId={selectedPeriodForDetail}
        onClose={() => setSelectedPeriodForDetail(null)}
        siteId={siteIdQuery}
        siteName={currentSiteName}
      />

      {/* Announcement Modal */}
      <AnnouncementModal
        isOpen={isAnnouncementModalOpen}
        onClose={() => {
          setIsAnnouncementModalOpen(false);
          setSelectedAnnouncementForEdit(null);
        }}
        siteId={siteIdQuery}
        initialData={selectedAnnouncementForEdit}
      />

      {/* Delete Announcement Modal */}
      {announcementToDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto mb-4">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900 text-center mb-1">
              {t.admin.modals.deleteAnnouncement.title}
            </h3>
            <p className="text-xs text-slate-500 text-center mb-6 leading-relaxed">
              {t.admin.modals.deleteAnnouncement.bodyBefore}
              <strong className="text-slate-700">{announcementToDelete.title}</strong>
              {t.admin.modals.deleteAnnouncement.bodyAfter}
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setAnnouncementToDelete(null)}
                className="flex-1 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                {t.admin.modals.deleteAnnouncement.cancelBtn}
              </button>
              <button
                type="button"
                disabled={deleteAnnouncementMutation.isPending}
                onClick={() => deleteAnnouncementMutation.mutate(announcementToDelete.id)}
                className="flex-1 py-2.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {deleteAnnouncementMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{t.admin.modals.deleteAnnouncement.submit}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Site Modal */}
      {isCreateSiteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
                  <Building className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900 leading-tight">{t.admin.modals.createSite.title}</h3>
                  <p className="text-xs text-slate-500">{t.admin.modals.createSite.subtitle}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsCreateSiteModalOpen(false);
                  setNewSiteForm({ name: '', address: '' });
                  setCreateSiteError(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-indigo-50/60 border border-indigo-100 rounded-2xl p-3.5 mb-5 flex items-start gap-2.5">
              <Info className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
              <p className="text-xs text-indigo-900 leading-relaxed">
                {t.admin.modals.createSite.freeBanner}
              </p>
            </div>

            {createSiteError && (
              <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{createSiteError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newSiteForm.name.trim()) {
                  setCreateSiteError(t.admin.modals.createSite.nameRequired);
                  return;
                }
                setCreateSiteError(null);
                createSiteMutation.mutate({
                  name: newSiteForm.name.trim(),
                  address: newSiteForm.address.trim() || undefined,
                });
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.admin.modals.createSite.nameLabel}<span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newSiteForm.name}
                  onChange={(e) => setNewSiteForm({ ...newSiteForm, name: e.target.value })}
                  placeholder={t.admin.modals.createSite.namePlaceholder}
                  className="w-full text-xs px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.admin.modals.createSite.addressLabel}
                </label>
                <textarea
                  rows={2}
                  value={newSiteForm.address}
                  onChange={(e) => setNewSiteForm({ ...newSiteForm, address: e.target.value })}
                  placeholder={t.admin.modals.createSite.addressPlaceholder}
                  className="w-full text-xs px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500 focus:border-transparent transition-all resize-none"
                />
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsCreateSiteModalOpen(false);
                    setNewSiteForm({ name: '', address: '' });
                    setCreateSiteError(null);
                  }}
                  className="flex-1 py-2.5 text-xs font-semibold text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                >
                  {t.admin.modals.createSite.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={createSiteMutation.isPending}
                  className="flex-1 py-2.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50 shadow-xs"
                >
                  {createSiteMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{t.admin.modals.createSite.submit}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      <ChangePasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
      />
    </div>
  );
}


