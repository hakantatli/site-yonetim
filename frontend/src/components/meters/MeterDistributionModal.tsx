import { useState, useEffect, useMemo, useRef } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { meterApi } from '../../api/meter';
import { adminApi } from '../../api/admin';
import type { CreateConsumptionPeriodPayload, ParsedBillData, ReadingInput } from '../../types/meter';
import { useI18n } from '../../i18n';
import {
  X,
  Gauge,
  AlertTriangle,
  CheckCircle2,
  Building,
  Loader2,
  Upload,
  FileText,
  Image as ImageIcon,
  Trash2,
  RotateCcw,
} from 'lucide-react';

interface MeterDistributionModalProps {
  isOpen: boolean;
  onClose: () => void;
  siteId?: string;
}

interface AptRowState {
  apartmentId: string;
  doorNumber: string;
  blockName?: string | null;
  debtorName: string;
  previousReading: number;
  currentReading: number;
  previousDebt: number;
  notes?: string;
}

export function MeterDistributionModal({ isOpen, onClose, siteId }: MeterDistributionModalProps) {
  const queryClient = useQueryClient();
  const { t, locale, fmt } = useI18n();

  // Period state (default current month)
  const [period, setPeriod] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  });

  // Meter type state
  const [meterTypeId, setMeterTypeId] = useState<string>('');

  // Main meter & bill fields
  const [mainMeterPrevious, setMainMeterPrevious] = useState<number>(0);
  const [mainMeterCurrent, setMainMeterCurrent] = useState<number>(0);
  const [totalBillAmount, setTotalBillAmount] = useState<number>(0);
  const [billDate, setBillDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [billNo, setBillNo] = useState<string>('');
  const [description, setDescription] = useState<string>('');
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);
  const [invoicePreviewUrl, setInvoicePreviewUrl] = useState<string | null>(null);
  const [isParsingInvoice, setIsParsingInvoice] = useState<boolean>(false);
  const [parseMessage, setParseMessage] = useState<{ type: 'success' | 'warning'; text: string } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const parsedMainMeterPrevRef = useRef<number | null>(null);

  // Apartment readings state
  const [aptRows, setAptRows] = useState<AptRowState[]>([]);

  // 1. Fetch active meter types
  const { data: meterTypes = [] } = useQuery({
    queryKey: ['admin', 'meter-types', siteId],
    queryFn: () => meterApi.listMeterTypes(false, siteId),
    enabled: isOpen,
  });

  // Default select first meter type
  useEffect(() => {
    if (meterTypes.length > 0 && !meterTypeId) {
      setMeterTypeId(meterTypes[0].id);
    }
  }, [meterTypes, meterTypeId]);

  const selectedMeterType = useMemo(() => {
    return meterTypes.find((t) => t.id === meterTypeId);
  }, [meterTypes, meterTypeId]);

  const unit = selectedMeterType?.unit || 'm³';

  // 2. Fetch active apartments
  const { data: apartments = [] } = useQuery({
    queryKey: ['admin', 'apartments', siteId],
    queryFn: () => adminApi.listApartments(siteId),
    enabled: isOpen,
  });

  // 3. Fetch previous readings for selected meter type
  const { data: prevData } = useQuery({
    queryKey: ['admin', 'meter-previous-readings', siteId, meterTypeId],
    queryFn: () => meterApi.getPreviousReadings(meterTypeId, siteId),
    enabled: isOpen && !!meterTypeId,
  });

  // Initialize or update apartment rows when apartments or prevData change
  useEffect(() => {
    if (!isOpen || apartments.length === 0) return;

    // Preserve AI-extracted previous reading when switching meter type triggers a prevData refetch.
    if (prevData?.main_meter_previous !== undefined && parsedMainMeterPrevRef.current === null) {
      setMainMeterPrevious(prevData.main_meter_previous);
    }

    const prevMap = new Map<string, { lastReading: number; previousDebt: number }>();
    if (prevData?.apartments) {
      for (const p of prevData.apartments) {
        prevMap.set(p.apartment_id, {
          lastReading: p.last_reading,
          previousDebt: p.previous_debt ?? 0,
        });
      }
    }

    const initialRows: AptRowState[] = apartments
      .filter((apt) => apt.is_active)
      .sort((a, b) => {
        const blockCompare = (a.block_name || '').localeCompare(b.block_name || '', 'tr', { numeric: true });
        if (blockCompare !== 0) return blockCompare;
        return a.door_number.localeCompare(b.door_number, 'tr', { numeric: true });
      })
      .map((apt) => {
        const prevInfo = prevMap.get(apt.id);
        const lastReading = prevInfo?.lastReading ?? 0;
        const previousDebt = prevInfo?.previousDebt ?? 0;
        let debtor = t.meters.modal.undefinedDebtor;
        if (apt.tenant_full_name) {
          debtor = fmt(t.meters.modal.tenantTag, { name: apt.tenant_full_name });
        } else if (apt.owner_full_name) {
          debtor = fmt(t.meters.modal.ownerTag, { name: apt.owner_full_name });
        }

        return {
          apartmentId: apt.id,
          doorNumber: apt.door_number,
          blockName: apt.block_name,
          debtorName: debtor,
          previousReading: lastReading,
          currentReading: lastReading, // default current = previous (0 consumption initially)
          previousDebt,
          notes: '',
        };
      });

    setAptRows(initialRows);
  }, [isOpen, apartments, prevData, t, fmt]);

  // Calculations
  const totalBilledConsumption = useMemo(() => {
    return Math.max(0, Math.round((mainMeterCurrent - mainMeterPrevious) * 1000) / 1000);
  }, [mainMeterCurrent, mainMeterPrevious]);

  const unitCost = useMemo(() => {
    if (totalBilledConsumption <= 0 || totalBillAmount <= 0) return 0;
    return totalBillAmount / totalBilledConsumption;
  }, [totalBilledConsumption, totalBillAmount]);

  const totalApartmentsConsumption = useMemo(() => {
    return aptRows.reduce((sum, r) => {
      const c = Math.max(0, r.currentReading - r.previousReading);
      return sum + c;
    }, 0);
  }, [aptRows]);

  const commonAreaConsumption = useMemo(() => {
    return Math.max(0, Math.round((totalBilledConsumption - totalApartmentsConsumption) * 1000) / 1000);
  }, [totalBilledConsumption, totalApartmentsConsumption]);

  const totalApartmentsAmount = useMemo(() => {
    return aptRows.reduce((sum, r) => {
      const consumption = Math.max(0, Math.round((r.currentReading - r.previousReading) * 1000) / 1000);
      const indAmount = Math.round(consumption * unitCost);
      return sum + indAmount;
    }, 0);
  }, [aptRows, unitCost]);

  const commonAreaCost = useMemo(() => {
    if (totalBillAmount <= 0) return 0;
    const diff = Math.round((totalBillAmount - totalApartmentsAmount) * 100) / 100;
    return Math.max(0, diff);
  }, [totalBillAmount, totalApartmentsAmount]);

  const isExceeding = totalApartmentsConsumption > totalBilledConsumption;

  // Handle apartment reading change
  const handleCurrentReadingChange = (index: number, val: number) => {
    setAptRows((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], currentReading: val };
      return next;
    });
  };

  const handlePreviousReadingChange = (index: number, val: number) => {
    setAptRows((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], previousReading: val };
      return next;
    });
  };

  const clearInvoiceFile = () => {
    if (invoicePreviewUrl) {
      URL.revokeObjectURL(invoicePreviewUrl);
    }
    parsedMainMeterPrevRef.current = null;
    setInvoiceFile(null);
    setInvoicePreviewUrl(null);
    setParseMessage(null);
    setIsParsingInvoice(false);
  };

  const applyParsedBill = (parsed: ParsedBillData) => {
    const filledFields: string[] = [];

    if (parsed.meter_type_hint && meterTypes.length > 0) {
      const hint = parsed.meter_type_hint.toLowerCase();
      const matched = meterTypes.find((t) => {
        const name = t.name.toLocaleLowerCase('tr-TR');
        if (hint === 'su') return name.includes('su');
        if (hint === 'elektrik') return name.includes('elektrik');
        if (hint === 'dogalgaz') return name.includes('gaz');
        if (hint === 'isitma') return name.includes('ısı') || name.includes('isi') || name.includes('kalorimetre');
        return false;
      });
      if (matched) {
        setMeterTypeId(matched.id);
        filledFields.push(t.meters.modal.fieldMeterType);
      }
    }

    if (parsed.period) {
      setPeriod(parsed.period);
      filledFields.push(t.meters.modal.fieldPeriod);
    }
    if (parsed.bill_date) {
      setBillDate(parsed.bill_date);
      filledFields.push(t.meters.modal.fieldBillDate);
    }
    if (parsed.bill_no) {
      setBillNo(parsed.bill_no);
      filledFields.push(t.meters.modal.fieldBillNo);
    }
    if (typeof parsed.total_bill_amount === 'number' && parsed.total_bill_amount > 0) {
      setTotalBillAmount(parsed.total_bill_amount);
      filledFields.push(t.meters.modal.fieldAmount);
    }
    if (typeof parsed.main_meter_previous === 'number') {
      parsedMainMeterPrevRef.current = parsed.main_meter_previous;
      setMainMeterPrevious(parsed.main_meter_previous);
      filledFields.push(t.meters.modal.fieldPrevReading);
    }
    if (typeof parsed.main_meter_current === 'number') {
      setMainMeterCurrent(parsed.main_meter_current);
      filledFields.push(t.meters.modal.fieldCurrReading);
    }
    if (parsed.description) {
      setDescription(parsed.description);
      filledFields.push(t.meters.modal.fieldDescription);
    }

    if (filledFields.length > 0) {
      setParseMessage({
        type: 'success',
        text: fmt(t.meters.modal.parseSuccess, { fields: filledFields.join(', ') }),
      });
    } else {
      setParseMessage({
        type: 'warning',
        text: t.meters.modal.parseNoFields,
      });
    }
  };

  const runInvoiceParse = async (file: File) => {
    setIsParsingInvoice(true);
    setParseMessage(null);
    try {
      const parsed = await meterApi.parseMeterInvoice(file, siteId);
      applyParsedBill(parsed);
    } catch (err: any) {
      setParseMessage({
        type: 'warning',
        text: err.response?.data?.error || t.meters.modal.parseFailed,
      });
    } finally {
      setIsParsingInvoice(false);
    }
  };

  const handleInvoiceFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const maxBytes = 2 * 1024 * 1024;
    if (file.size > maxBytes) {
      setFormError(t.meters.modal.fileTooLarge);
      e.target.value = '';
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    const allowedExts = ['jpg', 'jpeg', 'png', 'webp', 'pdf'];
    if (!allowedTypes.includes(file.type) && !allowedExts.includes(ext)) {
      setFormError(t.meters.modal.invalidFileType);
      e.target.value = '';
      return;
    }

    setFormError(null);
    setParseMessage(null);
    parsedMainMeterPrevRef.current = null;
    if (invoicePreviewUrl) {
      URL.revokeObjectURL(invoicePreviewUrl);
    }
    setInvoiceFile(file);
    const isPdf = file.type === 'application/pdf' || ext === 'pdf';
    if (!isPdf && (file.type.startsWith('image/') || ['jpg', 'jpeg', 'png', 'webp'].includes(ext))) {
      setInvoicePreviewUrl(URL.createObjectURL(file));
    } else {
      setInvoicePreviewUrl(null);
    }
    e.target.value = '';

    void runInvoiceParse(file);
  };

  const createMutation = useMutation({
    mutationFn: (payload: CreateConsumptionPeriodPayload) =>
      meterApi.createConsumptionPeriod(payload, siteId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'consumption-periods', siteId] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'debts', siteId] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'meter-previous-readings', siteId] });
      clearInvoiceFile();
      onClose();
    },
    onError: (err: any) => {
      setFormError(err.response?.data?.error || t.meters.modal.submitError);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!meterTypeId) {
      setFormError(t.meters.modal.validationMeterType);
      return;
    }
    if (totalBillAmount <= 0) {
      setFormError(t.meters.modal.validationAmount);
      return;
    }
    if (totalBilledConsumption <= 0) {
      setFormError(t.meters.modal.validationConsumption);
      return;
    }
    if (isExceeding) {
      setFormError(t.meters.modal.validationExceeding);
      return;
    }

    const readings: ReadingInput[] = aptRows.map((r) => ({
      apartment_id: r.apartmentId,
      previous_reading: r.previousReading,
      current_reading: r.currentReading,
      notes: r.notes || undefined,
    }));

    const payload: CreateConsumptionPeriodPayload = {
      meter_type_id: meterTypeId,
      period,
      main_meter_previous: mainMeterPrevious,
      main_meter_current: mainMeterCurrent,
      total_bill_amount: totalBillAmount,
      bill_date: billDate || undefined,
      bill_no: billNo.trim() || undefined,
      description: description.trim() || undefined,
      readings,
      invoice: invoiceFile || undefined,
    };

    const individualTotal = totalApartmentsAmount;
    if (
      window.confirm(
        fmt(t.meters.modal.confirmDistribution, {
          bill: totalBillAmount.toLocaleString(locale, { minimumFractionDigits: 2 }),
          individual: individualTotal.toLocaleString(locale, { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
          count: aptRows.length,
          common: commonAreaCost.toLocaleString(locale, { minimumFractionDigits: 2 }),
        })
      )
    ) {
      createMutation.mutate(payload);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-5xl w-full p-5 sm:p-6 shadow-2xl border border-slate-100 my-4 flex flex-col max-h-[94vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-600 text-white shadow-xs">
              <Gauge className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                {t.meters.modal.title}
              </h3>
              <p className="text-[11px] text-slate-500">
                {t.meters.modal.subtitle}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {formError && (
          <div className="mt-3 bg-rose-50 border border-rose-200 text-rose-700 p-3 rounded-xl text-xs flex items-center gap-2 shrink-0">
            <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{formError}</span>
          </div>
        )}

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto space-y-5 pt-4 pr-1">
          {/* Section 1: Meter & Bill Header Fields */}
          <div className="bg-slate-50/80 p-4 rounded-2xl border border-slate-200/80 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.meters.modal.meterTypeLabel}
                </label>
                <select
                  value={meterTypeId}
                  onChange={(e) => setMeterTypeId(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
                >
                  {meterTypes.map((mt) => (
                    <option key={mt.id} value={mt.id}>
                      {mt.name} ({mt.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.meters.modal.periodLabel}
                </label>
                <input
                  type="month"
                  required
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.meters.modal.billAmountLabel}
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder={t.meters.modal.billAmountPlaceholder}
                  value={totalBillAmount || ''}
                  onChange={(e) => setTotalBillAmount(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-900"
                />
              </div>
            </div>

            {/* Main Meter Readings & Details */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-200/60">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {fmt(t.meters.modal.mainPrevLabel, { unit })}
                </label>
                <input
                  type="number"
                  step="0.001"
                  required
                  value={mainMeterPrevious || 0}
                  onChange={(e) => setMainMeterPrevious(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {fmt(t.meters.modal.mainCurrLabel, { unit })}
                </label>
                <input
                  type="number"
                  step="0.001"
                  required
                  placeholder={t.meters.modal.mainCurrPlaceholder}
                  value={mainMeterCurrent || ''}
                  onChange={(e) => setMainMeterCurrent(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs font-mono font-bold text-blue-700"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {t.meters.modal.billNoLabel}
                </label>
                <input
                  type="text"
                  placeholder={t.meters.modal.billNoPlaceholder}
                  value={billNo}
                  onChange={(e) => setBillNo(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {t.meters.modal.billDateLabel}
                </label>
                <input
                  type="date"
                  value={billDate}
                  onChange={(e) => setBillDate(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  {t.meters.modal.descLabel}
                </label>
                <input
                  type="text"
                  placeholder={t.meters.modal.descPlaceholder}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div className="sm:col-span-4 space-y-2">
                <label className="block text-[11px] font-semibold text-slate-600">
                  {t.meters.modal.invoiceLabel}
                </label>
                {invoiceFile ? (
                  <div className="flex items-center justify-between gap-3 bg-white border border-blue-200 rounded-xl px-3 py-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {invoicePreviewUrl ? (
                        <img
                          src={invoicePreviewUrl}
                          alt={t.meters.modal.invoicePreviewAlt}
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-800 truncate">{invoiceFile.name}</p>
                        <p className="text-[10px] text-slate-500">
                          {(invoiceFile.size / 1024).toFixed(0)} KB
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void runInvoiceParse(invoiceFile)}
                        disabled={isParsingInvoice}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-50 transition-colors cursor-pointer"
                        title={t.meters.modal.reparseTitle}
                      >
                        {isParsingInvoice ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        <span>{t.meters.modal.reparseBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={clearInvoiceFile}
                        className="text-rose-500 hover:text-rose-700 p-1.5 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                        title={t.meters.modal.removeFileTitle}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="flex items-center justify-center gap-2 w-full px-3 py-2.5 bg-white border border-dashed border-slate-300 hover:border-blue-400 hover:bg-blue-50/40 rounded-xl text-xs text-slate-600 cursor-pointer transition-colors">
                    <Upload className="w-4 h-4 text-blue-600 shrink-0" />
                    <span className="font-medium">{t.meters.modal.uploadPrompt}</span>
                    <ImageIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf"
                      onChange={handleInvoiceFileChange}
                      className="hidden"
                    />
                  </label>
                )}

                {isParsingInvoice && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-medium">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>{t.meters.modal.parsingStatus}</span>
                  </div>
                )}

                {!isParsingInvoice && parseMessage && (
                  <div
                    className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-[11px] font-medium ${
                      parseMessage.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : 'bg-amber-50 border-amber-200 text-amber-800'
                    }`}
                  >
                    {parseMessage.type === 'success' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                    )}
                    <span>{parseMessage.text}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Live Calculation Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 text-xs">
              <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                <span className="text-[10px] text-slate-500 font-medium block">{t.meters.modal.summaryBilled}</span>
                <span className="text-sm font-bold text-slate-900 font-mono">
                  {totalBilledConsumption.toLocaleString(locale, { minimumFractionDigits: 2 })} {unit}
                </span>
              </div>

              <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                <span className="text-[10px] text-slate-500 font-medium block">{t.meters.modal.summaryUnitCost}</span>
                <span className="text-sm font-bold text-indigo-600 font-mono">
                  ₺{unitCost.toLocaleString(locale, { minimumFractionDigits: 4, maximumFractionDigits: 4 })} / {unit}
                </span>
              </div>

              <div className="bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                <span className="text-[10px] text-slate-500 font-medium block">{t.meters.modal.summaryApartments}</span>
                <span className="text-sm font-bold text-emerald-600 font-mono">
                  {totalApartmentsConsumption.toLocaleString(locale, { minimumFractionDigits: 2 })} {unit}
                </span>
              </div>

              <div
                className={`p-2.5 rounded-xl border shadow-2xs ${
                  isExceeding
                    ? 'bg-rose-50 border-rose-200 text-rose-800'
                    : 'bg-white border-slate-200/80 text-slate-900'
                }`}
              >
                <span className="text-[10px] text-slate-500 font-medium block">{t.meters.modal.summaryCommon}</span>
                <span className="text-sm font-bold font-mono">
                  {commonAreaConsumption.toLocaleString(locale, { minimumFractionDigits: 2 })} {unit}
                </span>
                <span className="text-[10px] text-amber-600 font-medium block">
                  {fmt(t.meters.modal.summaryCommonCost, {
                    amount: commonAreaCost.toLocaleString(locale, { minimumFractionDigits: 2 }),
                  })}
                </span>
              </div>
            </div>

            {isExceeding && (
              <div className="bg-rose-50 border border-rose-200 text-rose-700 p-2.5 rounded-xl text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                <span>
                  <strong>{t.meters.modal.exceedingPrefix}</strong>{' '}
                  {fmt(t.meters.modal.exceedingBody, {
                    apartments: totalApartmentsConsumption,
                    billed: totalBilledConsumption,
                    unit,
                  })}
                </span>
              </div>
            )}
          </div>

          {/* Section 2: Apartment Meter Readings Table */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Building className="w-4 h-4 text-slate-500" />
                <span>{fmt(t.meters.modal.readingsTitle, { count: aptRows.length })}</span>
              </h4>
              <span className="text-[11px] text-slate-500">
                {t.meters.modal.readingsHint}
              </span>
            </div>

            <div className="border border-slate-200 rounded-xl overflow-hidden shadow-2xs">
              <div className="max-h-72 overflow-y-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="bg-slate-50 sticky top-0 z-10 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase">
                    <tr>
                      <th className="py-2.5 px-3">{t.meters.modal.thDoor}</th>
                      <th className="py-2.5 px-3">{t.meters.modal.thResident}</th>
                      <th className="py-2.5 px-3 w-28">{fmt(t.meters.modal.thPrev, { unit })}</th>
                      <th className="py-2.5 px-3 w-32">{fmt(t.meters.modal.thCurr, { unit })}</th>
                      <th className="py-2.5 px-3 text-right">{t.meters.modal.thConsumption}</th>
                      <th className="py-2.5 px-3 text-right">{t.meters.modal.thCharge}</th>
                      <th className="py-2.5 px-3 text-right">{t.meters.modal.thPrevDebt}</th>
                      <th className="py-2.5 px-3 text-right">{t.meters.modal.thTotalDebt}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {aptRows.map((row, idx) => {
                      const consumption = Math.max(0, Math.round((row.currentReading - row.previousReading) * 1000) / 1000);
                      const individualAmount = Math.round(consumption * unitCost);
                      const previousDebt = row.previousDebt || 0;
                      const totalDebt = individualAmount + previousDebt;

                      return (
                        <tr key={row.apartmentId} className="hover:bg-slate-50/60 transition-colors">
                          <td className="py-2 px-3 font-bold text-slate-900">
                            {row.blockName ? `${row.blockName} ` : ''}
                            {fmt(t.meters.detail.doorPrefix, { door: row.doorNumber })}
                          </td>
                          <td className="py-2 px-3 text-slate-600 truncate max-w-[150px]">
                            {row.debtorName}
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              step="0.001"
                              value={row.previousReading}
                              onChange={(e) =>
                                handlePreviousReadingChange(idx, parseFloat(e.target.value) || 0)
                              }
                              className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-mono"
                            />
                          </td>
                          <td className="py-2 px-3">
                            <input
                              type="number"
                              step="0.001"
                              placeholder={t.meters.modal.currPlaceholder}
                              value={row.currentReading}
                              onChange={(e) =>
                                handleCurrentReadingChange(idx, parseFloat(e.target.value) || 0)
                              }
                              className={`w-full px-2 py-1 border rounded text-xs font-mono font-bold ${
                                row.currentReading < row.previousReading
                                  ? 'bg-rose-50 border-rose-300 text-rose-700'
                                  : 'bg-white border-blue-200 text-blue-900 focus:border-blue-500'
                              }`}
                            />
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-slate-800">
                            {consumption.toLocaleString(locale, { minimumFractionDigits: 2 })} {unit}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-800">
                            ₺{individualAmount.toLocaleString(locale, { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-amber-700">
                            {previousDebt > 0 ? `₺${previousDebt.toLocaleString(locale, { minimumFractionDigits: 2 })}` : '-'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">
                            ₺{totalDebt.toLocaleString(locale, { minimumFractionDigits: totalDebt % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Modal Footer Controls */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100 shrink-0">
            <div className="text-xs text-slate-600">
              <span className="font-semibold text-slate-800">{t.meters.modal.balanceLabel}</span>{' '}
              {totalBillAmount > 0 && !isExceeding && totalBilledConsumption > 0 ? (
                <span className="text-emerald-700 font-semibold inline-flex items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {fmt(t.meters.modal.balanceFormula, {
                    apartments: totalApartmentsAmount.toLocaleString(locale, { minimumFractionDigits: 0, maximumFractionDigits: 0 }),
                    common: commonAreaCost.toLocaleString(locale, { minimumFractionDigits: 2 }),
                    total: totalBillAmount.toLocaleString(locale, { minimumFractionDigits: 2 }),
                  })}
                </span>
              ) : (
                <span className="text-slate-400 italic">{t.meters.modal.balancePending}</span>
              )}
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                {t.meters.modal.cancelBtn}
              </button>
              <button
                type="submit"
                disabled={createMutation.isPending || isExceeding || totalBillAmount <= 0 || totalBilledConsumption <= 0}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-xs transition-colors"
              >
                {createMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{t.meters.modal.submitBtn}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
