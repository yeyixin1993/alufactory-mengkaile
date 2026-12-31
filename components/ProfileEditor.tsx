import { notice } from '../utils/notices';
import { PROFILE_MACHINING_RATES, DANGER_FEE_THRESHOLD_MM, DANGER_FEE_PER_PIECE } from '../data/profilePricing';
import { DraftNumberInput, NumericActionButton } from './DraftNumberInput';
import {aiText} from '../utils/aiLocale';

// Add missing React import to fix namespace errors
import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import ProfileSurfaceSelector, { useColorProcessCatalog } from './ProfileSurfaceSelector';
import { validateSurfaceSelection, getSurfaceMaxLength, selectProfileSurfaceForLength, type SurfaceProcess } from '../data/profileColorProcesses';
import { DrillHole, ProfileConfig, ProfileSide, TappingConfig, Language, HoleType, ProfileFinish, CartItem, Product, MiterCutConfig, MiterCutDirection, MiterCutSide, User, ThreadSize } from '../types';
import { TRANSLATIONS, PROFILE_VARIANTS, PROFILE_COLORS, COLOR_ONLY_COLORED_SECTION_IDS, getColorSwatchPhotoSrc } from '../constants';
import { profileSnapshotColorLabel, profileSnapshotFinishLabel } from '../utils/profileSurfaceSnapshot';
import { normalizeMembershipLevel } from '../utils/membership';
import { displayGrooveToPhysical, getProfileGrooveCount, getProfileTapPortCount } from '../utils/profileMachining';
import { customHoleError, describeCustomHole, hasHoleDimensions, holeFaceDimensions } from '../utils/customHole';
import { Plus, Trash2, List, ShoppingCart, Pencil, X, Hammer, Settings2, Copy } from 'lucide-react';
import ProfileVisualizer from './ProfileVisualizer';
import ProfileSectionGuide from './ProfileSectionGuide';
import APillarMillingControl from './APillarMillingControl';
import { getAPillarMillingSpec, getAPillarMillingSpecs, normalizeAPillarMillingConfig, type APillarMillingConfig } from '../data/aPillarMilling';
import { ApiService } from '../services/apiService';
import { SHOW_STOREFRONT_INVENTORY } from '../utils/storefrontFeatures';
import { getProfilePricePerMeter, roundProfilePrice } from '../utils/profileMaterialPricing';
import { useProfileMaterialPricing } from './useProfileMaterialPricing';
import { getCurrency } from '../utils/currency';

interface ProfileEditorProps {
  onSaveConfiguration?: (item: CartItem) => void;
  onCancelConfiguration?: () => void;
  saving?: boolean;
  language: Language;
  product: Product;
  user?: User | null;
  initialItem?: CartItem;
  returnCartPath?: string;
  onAddBatchToCart: (items: CartItem[]) => void;
  onUpdateItem: (item: CartItem) => void;
  draftProfiles: CartItem[];
  setDraftProfiles: React.Dispatch<React.SetStateAction<CartItem[]>>;
}

const PRICE_HOLE_THROUGH = PROFILE_MACHINING_RATES.through_hole_count;
const PRICE_HOLE_COUNTERSUNK = PROFILE_MACHINING_RATES.countersunk_count;
const PRICE_TAPPING_PER_END = PROFILE_MACHINING_RATES.end_tapping;
const PRICE_MITER_CUT = PROFILE_MACHINING_RATES.miter45_count;
const MIN_PROFILE_LENGTH_MM = 20;
const MAX_PROFILE_LENGTH_MM = 3150;

const prepareHolePositions = (holes: DrillHole[] = []) => holes.map((hole) => ({
  ...hole,
  positionMm: hasHoleDimensions(hole) ? Number(hole.positionMm) : Math.round(Number(hole.positionMm || 0)),
}));

const normalizeTappingForVariant = (
  variantId: string,
  tapping?: TappingConfig,
): TappingConfig => {
  const portCount = getProfileTapPortCount(variantId);
  return {
    left: Array.from({ length: portCount }, (_, index) => !!tapping?.left?.[index]),
    right: Array.from({ length: portCount }, (_, index) => !!tapping?.right?.[index]),
  };
};

const ProfileEditor: React.FC<ProfileEditorProps> = ({ onSaveConfiguration, onCancelConfiguration, saving=false, language, product, user, initialItem, returnCartPath = '/cart', onAddBatchToCart, onUpdateItem, draftProfiles, setDraftProfiles }) => {
  const tr=(text:string)=>aiText(language,text);
  const t = TRANSLATIONS[language];
  const currency = getCurrency(language);
  const navigate = useNavigate();
  const membershipLevel = normalizeMembershipLevel(user?.membershipLevel);
  useProfileMaterialPricing();
  
  const initialConfig = initialItem?.config as ProfileConfig | undefined;
  const [searchParams] = useSearchParams();
  const { catalog: processCatalog } = useColorProcessCatalog();
  const urlModelParam = !initialConfig ? searchParams.get('model') : null;
  const urlLengthParam = !initialConfig ? Number(searchParams.get('length')) : NaN;
  const urlColorParam = !initialConfig ? searchParams.get('color') : null;
  const urlTapParam = !initialConfig ? searchParams.get('tap') : null;
  const urlQtyParam = !initialConfig ? Number(searchParams.get('qty')) : NaN;
  const resolvedInitBatchQty =
    Number.isFinite(urlQtyParam) && urlQtyParam >= 1 && urlQtyParam <= 999
      ? Math.round(urlQtyParam)
      : 1;
  const resolvedInitModel =
    initialConfig?.variantId ||
    (urlModelParam && PROFILE_VARIANTS.some((v) => v.id === urlModelParam) ? urlModelParam : '2020');
  const resolvedInitLength =
    initialConfig?.length ||
    (Number.isFinite(urlLengthParam) && urlLengthParam > 20 && urlLengthParam <= 3150
      ? Math.round(urlLengthParam)
      : 1000);
  const resolvedUrlSurface =
    !initialConfig && urlColorParam
      ? selectProfileSurfaceForLength(urlColorParam, resolvedInitLength, undefined, undefined, false, processCatalog)
      : null;

  const processPreview = searchParams.get('colorProcessPreview') === '1' || !!initialConfig?.surfaceProcess || !!resolvedUrlSurface?.surfaceProcess;
  const [surfaceProcess, setSurfaceProcess] = useState<SurfaceProcess | undefined>(initialConfig?.surfaceProcess || resolvedUrlSurface?.surfaceProcess);
  const [surfaceCutEnd, setSurfaceCutEnd] = useState<'natural' | 'colored' | undefined>(initialConfig?.surfaceCutEnd || resolvedUrlSurface?.surfaceCutEnd);
  const [surfaceProcessName, setSurfaceProcessName] = useState(initialConfig?.surfaceProcessName || resolvedUrlSurface?.surfaceProcessName);
  const [colorNames, setColorNames] = useState(initialConfig?.colorNames || resolvedUrlSurface?.colorNames);
  const [colorHex, setColorHex] = useState(initialConfig?.colorHex || resolvedUrlSurface?.colorHex);
  const [colorImageUrl, setColorImageUrl] = useState(initialConfig?.colorImageUrl || resolvedUrlSurface?.colorImageUrl);
  const [anodizedFinish, setAnodizedFinish] = useState<'matte' | 'gloss' | undefined>(initialConfig?.anodizedFinish || resolvedUrlSurface?.anodizedFinish);
  const [manualProcessLocked, setManualProcessLocked] = useState(false);

  const [variantId, setVariantId] = useState<string>(resolvedInitModel);
  const [finish, setFinish] = useState<ProfileFinish>(initialConfig?.finish || resolvedUrlSurface?.finish || 'oxidized');
  const [colorId, setColorId] = useState<string>(initialConfig?.colorId || resolvedUrlSurface?.colorId || 'natural');
  const [length, setLength] = useState<number>(resolvedInitLength);
  const [batchQty, setBatchQty] = useState<number>(resolvedInitBatchQty);
  const [tapping, setTapping] = useState<TappingConfig>(() => {
    if (!initialConfig && urlTapParam === 'both') {
      const portCount = getProfileTapPortCount(resolvedInitModel);
      return {
        left: Array.from({ length: portCount }, () => true),
        right: Array.from({ length: portCount }, () => true),
      };
    }
    return normalizeTappingForVariant(resolvedInitModel, initialConfig?.tapping);
  });
  const [holes, setHoles] = useState<DrillHole[]>(() => prepareHolePositions(initialConfig?.holes || []));
  const [miterCut, setMiterCut] = useState<MiterCutConfig>(initialConfig?.miterCut || { left: { enabled: false, direction: 'up', side: 'AC' }, right: { enabled: false, direction: 'up', side: 'AC' } });
  const [showMiterCut, setShowMiterCut] = useState<boolean>(!!(initialConfig?.miterCut?.left?.enabled || initialConfig?.miterCut?.right?.enabled));
  const [remark, setRemark] = useState<string>(String(initialConfig?.remark || ''));
  const [aPillarMilling, setAPillar] = useState<APillarMillingConfig | undefined>(() =>
    normalizeAPillarMillingConfig(initialConfig?.variantId || '2020', initialConfig?.aPillarMilling));
  
  const [selectedSide, setSelectedSide] = useState<ProfileSide>(aPillarMilling?.face || 'A');
  const [newHolePos, setNewHolePos] = useState<string>('');
  const [newHoleType, setNewHoleType] = useState<HoleType>('through');
  const [threadSize, setThreadSize] = useState<ThreadSize>('M3');
  const [batchHolePositions, setBatchHolePositions] = useState<string[]>(Array.from({ length: 10 }, () => ''));
  const [selectedGrooveIndex, setSelectedGrooveIndex] = useState<number>(0);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [profileImgError, setProfileImgError] = useState(false);
  const [colorImgError, setColorImgError] = useState(false);
  const [hasChosenColor, setHasChosenColor] = useState(Boolean(initialConfig?.colorId && initialConfig.colorId !== 'natural'));
  const [inventoryMeters, setInventoryMeters] = useState<number | null>(null);
  const [inventoryLoaded, setInventoryLoaded] = useState(false);

  const selectedVariant = PROFILE_VARIANTS.find(v => v.id === variantId) || PROFILE_VARIANTS[0];
  const selectedColor = { id: colorId, name: colorNames || PROFILE_COLORS.find(c => c.id === colorId)?.name || { cn: colorId, en: colorId, jp: colorId }, maxLength: getSurfaceMaxLength({ surfaceProcess, colorId }, processCatalog) };
  const selectedColorPhotoSrc = colorImageUrl || getColorSwatchPhotoSrc(colorId, anodizedFinish);
  const effectiveAPillar = normalizeAPillarMillingConfig(variantId, aPillarMilling);
  const colorOnlyColoredSection = !surfaceProcess && (Boolean(effectiveAPillar) || COLOR_ONLY_COLORED_SECTION_IDS.includes(colorId as any));
  const effectiveFinish = colorOnlyColoredSection && finish === 'electrophoretic' ? 'powder' : finish;
  useEffect(() => {
    if (effectiveAPillar?.face) setSelectedSide(effectiveAPillar.face);
  }, [effectiveAPillar?.face]);
  const isTooShort = length <= MIN_PROFILE_LENGTH_MM;
  const isDangerous = membershipLevel !== 'vip_plus' && length > MIN_PROFILE_LENGTH_MM && length <= DANGER_FEE_THRESHOLD_MM;
  const isTooLong = length > selectedColor.maxLength;

  useEffect(() => {
    setHoles(prevHoles => prevHoles.filter(hole => hole.positionMm < length));
  }, [length]);

  useEffect(() => {
    if (variantId !== '6630R' && variantId.endsWith('R') && (selectedSide === 'C' || selectedSide === 'D')) setSelectedSide('A');
    setSelectedGrooveIndex(0);
    setProfileImgError(false);
  }, [variantId, selectedSide]);

  useEffect(() => {
    setTapping((current) => normalizeTappingForVariant(variantId, current));
    setAPillar((current) => normalizeAPillarMillingConfig(variantId, current));
  }, [variantId]);

  useEffect(() => {
    setColorImgError(false);
  }, [colorId]);

  useEffect(() => {
    let active = true;
    if (!SHOW_STOREFRONT_INVENTORY) return;
    setInventoryLoaded(false);
    ApiService.getProfileInventory()
      .then((rows) => {
        if (!active) return;
        const matched = rows.find((row) => row.variantId === variantId && row.colorId === colorId);
        setInventoryMeters(matched ? matched.totalMeters : 0);
        setInventoryLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        setInventoryMeters(null);
        setInventoryLoaded(false);
      });
    return () => { active = false; };
  }, [variantId, colorId]);

  useEffect(() => {
    if (surfaceProcess) return;
    if (finish === 'oxidized') {
      setColorId('natural');
    } else if (colorId === 'natural') {
      setColorId('black');
    }
  }, [finish, surfaceProcess]);

  useEffect(() => {
    if (colorOnlyColoredSection && finish === 'electrophoretic') {
      setFinish('powder');
    }
  }, [colorOnlyColoredSection, finish]);

  const calculateItemUnitPrice = (len: number, currentHoles: DrillHole[], currentTapping: TappingConfig, currentMiterCut?: MiterCutConfig) => {
    const effectivePricePerMeter = getProfilePricePerMeter(selectedVariant.id, effectiveFinish, membershipLevel);
    const materialPrice = (len / 1000) * effectivePricePerMeter;
    const aPillarFee = (len / 1000) * (getAPillarMillingSpec(variantId, effectiveAPillar?.specId)?.feePerMeter || 0);
    let holeFee = currentHoles.reduce(
      (acc, h) => acc + (h.type === 'threaded' ? PROFILE_MACHINING_RATES.threaded_hole_count : h.type === 'countersunk' ? PRICE_HOLE_COUNTERSUNK : PRICE_HOLE_THROUGH),
      0
    );
    let tappingFee = (currentTapping.left.filter(Boolean).length + currentTapping.right.filter(Boolean).length) * PRICE_TAPPING_PER_END;
    let miterFee = 0;
    if (currentMiterCut) {
      if (currentMiterCut.left.enabled) miterFee += PRICE_MITER_CUT;
      if (currentMiterCut.right.enabled) miterFee += PRICE_MITER_CUT;
    }
    // Danger fee for short profiles (20mm < length <= 100mm)
    const dangerFee = (membershipLevel !== 'vip_plus' && len > MIN_PROFILE_LENGTH_MM && len <= DANGER_FEE_THRESHOLD_MM) ? DANGER_FEE_PER_PIECE : 0;
    return roundProfilePrice(materialPrice + aPillarFee + holeFee + tappingFee + miterFee + dangerFee);
  };

  const addHole = () => {
    const pos = Math.round(parseFloat(newHolePos));
    if (!isNaN(pos) && pos >= 0 && pos < length) {
      setHoles([
        ...holes,
        {
          id: Math.random().toString(36).substr(2, 9),
          side: selectedSide,
          positionMm: pos,
          type: newHoleType,
          threadSize: newHoleType === 'threaded' ? threadSize : undefined,
          grooveIndex: selectedGrooveIndex,
          physicalGrooveIndex: displayGrooveToPhysical(
            selectedSide,
            selectedGrooveIndex,
            Math.max(1, getProfileGrooveCount(selectedVariant.id, selectedSide)),
          ),
        }
      ]);
      setNewHolePos('');
    } else if (pos >= length) {
      alert(t.position + " " + t.maxLengthExceeded);
    }
  };

  const addBatchHoles = () => {
    const validPositions = batchHolePositions
      .slice(0, 10)
      .map((raw) => raw.trim())
      .filter((raw) => raw !== '')
      .map((raw) => Math.round(Number(raw)))
      .filter((num) => Number.isFinite(num) && num >= 0 && num < length);

    if (validPositions.length === 0) {
      return;
    }

    const newItems: DrillHole[] = validPositions.map((pos) => ({
      id: Math.random().toString(36).substr(2, 9),
      side: selectedSide,
      positionMm: pos,
      type: newHoleType,
      threadSize: newHoleType === 'threaded' ? threadSize : undefined,
      grooveIndex: selectedGrooveIndex,
      physicalGrooveIndex: displayGrooveToPhysical(
        selectedSide,
        selectedGrooveIndex,
        Math.max(1, getProfileGrooveCount(selectedVariant.id, selectedSide)),
      ),
    }));

    setHoles((prev) => [...prev, ...newItems]);
    setBatchHolePositions(Array.from({ length: 10 }, () => ''));
  };

  const getThreadSizeOptions = (vId: string): ThreadSize[] => {
    const largeProfiles = ['3030', '3060', '4040', '4080'];
    if (largeProfiles.some((x) => vId.startsWith(x))) {
      return ['M3', 'M4', 'M5', 'M6', 'M8'];
    }
    return ['M3', 'M4', 'M5', 'M6'];
  };

  const threadSizeOptions = getThreadSizeOptions(variantId);

  useEffect(() => {
    if (!threadSizeOptions.includes(threadSize)) {
      setThreadSize(threadSizeOptions[0]);
    }
  }, [variantId]);

  const defaultMiterCut: MiterCutConfig = { left: { enabled: false, direction: 'up', side: 'AC' }, right: { enabled: false, direction: 'up', side: 'AC' } };

  const addToBatch = () => {
    if (processCatalog.enabled && !surfaceProcess) { alert(notice(language, 'pickSurface')); return; }
    if (!validateSurfaceSelection({ surfaceProcess, surfaceCutEnd, length, colorId, finish: effectiveFinish }, !!effectiveAPillar, processCatalog)) { alert(notice(language, 'invalidSurface')); return; }
    if (length <= MIN_PROFILE_LENGTH_MM) { alert(t.minLengthDangerous); return; }
    if (length > selectedColor.maxLength) { alert(t.maxLengthExceeded); return; }
    for (const hole of holes.filter(hasHoleDimensions)) {
      const { span, thickness } = holeFaceDimensions(variantId, hole.side);
      const error = customHoleError(hole, length, span, thickness);
      if (error) { alert(error); return; }
    }
    const sortedHoles = prepareHolePositions(holes)
      .sort((a, b) => a.side.localeCompare(b.side) || a.positionMm - b.positionMm);
    // If miter cut toggle is off, pass no miter cut
    const effectiveMiterCut = showMiterCut ? miterCut : defaultMiterCut;
    const unitPrice = calculateItemUnitPrice(length, sortedHoles, tapping, effectiveMiterCut);
    
    // Rebuild the edited manufacturing config: carrying the old designerSnapshot
    // would reopen the pre-edit design and silently overwrite the updated row.
    const config: ProfileConfig = {
      length,
      tapping: JSON.parse(JSON.stringify(tapping)),
      holes: sortedHoles,
      variantId,
      finish: effectiveFinish,
      surfaceProcess,
      surfaceProcessName,
      surfaceCutEnd,
      anodizedFinish,
      colorNames,
      colorHex,
      colorImageUrl,
      colorId,
      aPillarMilling: effectiveAPillar ? { ...effectiveAPillar } : undefined,
      unitPrice,
      miterCut: JSON.parse(JSON.stringify(effectiveMiterCut)),
      remark: remark.trim(),
    };
    
    if (initialItem && onSaveConfiguration) {
      onSaveConfiguration({ ...initialItem, config, totalPrice: parseFloat((unitPrice * initialItem.quantity).toFixed(1)) });
      return;
    }
    if (initialItem) {
      onUpdateItem({ ...initialItem, config, totalPrice: parseFloat((unitPrice * initialItem.quantity).toFixed(1)) });
      navigate(returnCartPath);
    } else if (editingId) {
      setDraftProfiles(draftProfiles.map(item => item.id === editingId ? { ...item, config, totalPrice: parseFloat((unitPrice * item.quantity).toFixed(1)) } : item));
      setEditingId(null);
      setHoles([]);
      setTapping(normalizeTappingForVariant(variantId));
      setMiterCut({ ...defaultMiterCut });
      setShowMiterCut(false);
      setAPillar(undefined);
    } else {
      const existingIdx = draftProfiles.findIndex(item => {
        const c = item.config as ProfileConfig;
        return c.surfaceProcess === config.surfaceProcess && c.surfaceCutEnd === config.surfaceCutEnd && c.length === config.length && c.variantId === config.variantId && c.finish === config.finish && c.colorId === config.colorId && JSON.stringify(c.tapping) === JSON.stringify(config.tapping) && JSON.stringify(c.holes) === JSON.stringify(config.holes) && JSON.stringify(c.miterCut) === JSON.stringify(config.miterCut) && JSON.stringify(c.aPillarMilling) === JSON.stringify(config.aPillarMilling);
      });

      const addQty = Math.max(1, Math.min(999, Math.round(batchQty || 1)));
      if (existingIdx > -1) {
        const newList = [...draftProfiles];
        newList[existingIdx].quantity += addQty;
        newList[existingIdx].totalPrice = parseFloat((newList[existingIdx].config.unitPrice! * newList[existingIdx].quantity).toFixed(1));
        setDraftProfiles(newList);
      } else {
        setDraftProfiles([
          ...draftProfiles,
          {
            id: Math.random().toString(36).substr(2, 9),
            product,
            quantity: addQty,
            config,
            totalPrice: parseFloat((unitPrice * addQty).toFixed(1)),
          },
        ]);
      }
      setHoles([]);
      setTapping(normalizeTappingForVariant(variantId));
      setMiterCut({ ...defaultMiterCut });
      setShowMiterCut(false);
      setAPillar(undefined);
      setRemark('');
      setRemark('');
    }
  };

  const handleBatchConfirm = () => {
    if (draftProfiles.some(item => { const c = item.config as ProfileConfig; return (processCatalog.enabled && !c.surfaceProcess) || (c.surfaceProcess && !validateSurfaceSelection({ surfaceProcess: c.surfaceProcess, surfaceCutEnd: c.surfaceCutEnd, length: c.length, colorId: c.colorId || 'natural', finish: c.finish || 'oxidized' }, !!c.aPillarMilling, processCatalog)); })) { alert(notice(language, 'draftSurface')); return; }

    const hasTooShortProfile = draftProfiles.some(item => {
      const cfg = item.config as ProfileConfig;
      return cfg.length <= MIN_PROFILE_LENGTH_MM;
    });

    if (hasTooShortProfile) {
      alert(t.minLengthDangerous);
      return;
    }

    onAddBatchToCart(draftProfiles);
    setDraftProfiles([]);
    navigate(returnCartPath);
  };

  const duplicateDraftItem = (item: CartItem) => {
    const clonedConfig = JSON.parse(JSON.stringify(item.config)) as ProfileConfig;
    const duplicated: CartItem = {
      ...item,
      id: Math.random().toString(36).substr(2, 9),
      config: clonedConfig,
      totalPrice: parseFloat(((clonedConfig.unitPrice || 0) * item.quantity).toFixed(1)),
    };
    setDraftProfiles(prev => [...prev, duplicated]);
  };

  const currentUnitPrice = calculateItemUnitPrice(length, holes, tapping, miterCut);
  const grooveCount = getProfileGrooveCount(selectedVariant.id, selectedSide);

  return (
    <div data-numeric-scope className="space-y-8">
      <div className={`bg-white p-4 sm:p-6 rounded-3xl shadow-xl border ${initialItem || editingId ? 'border-blue-400 ring-4 ring-blue-50' : 'border-slate-100'}`}>
        <div className="flex justify-between items-center mb-6">
          <h3 className="text-2xl font-black text-slate-800 flex items-center gap-3">
            <Settings2 className="w-6 h-6 text-blue-600" />
            {onSaveConfiguration
              ? tr("编辑型材加工")
              : initialItem
                ? (language === 'cn' ? '更新配置' : language === 'jp' ? '構成を更新' : 'Update Configuration')
                : (editingId
                    ? (language === 'cn' ? '编辑清单项' : language === 'jp' ? '項目を編集' : 'Edit Item')
                    : t.configure)}
          </h3>
          {(editingId || initialItem) && (
            <button onClick={() => { if(onCancelConfiguration){onCancelConfiguration();return;} setEditingId(null); if (initialItem) navigate(returnCartPath); }} className="text-sm text-red-500 hover:text-red-700 font-bold flex items-center gap-1"><X className="w-4 h-4" /> {t.cancelEdit}</button>
          )}
        </div>

        {(processCatalog.enabled || processPreview || surfaceProcess) && <div className="mb-6"><ProfileSurfaceSelector language={language} preferWaterBased={length > 1500} value={{ surfaceProcess, surfaceProcessName, surfaceCutEnd, colorNames, colorHex, colorImageUrl, colorId, finish: effectiveFinish, anodizedFinish, length }} milled={!!effectiveAPillar} onChange={(value, meta) => { setManualProcessLocked(Boolean(meta?.manualProcess)); setSurfaceProcess(value.surfaceProcess); setSurfaceCutEnd(value.surfaceCutEnd); setSurfaceProcessName(value.surfaceProcessName); setColorNames(value.colorNames); setColorHex(value.colorHex); setColorImageUrl(value.colorImageUrl); setColorId(value.colorId); setFinish(value.finish); setAnodizedFinish(value.anodizedFinish); }} /></div>}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <div>
            <label className="block text-xs font-black text-slate-400 uppercase mb-2">{t.model}</label>
            <select value={variantId} onChange={(e) => setVariantId(e.target.value)} className="w-full border border-slate-200 rounded-xl px-4 py-3 outline-none bg-slate-50 font-black text-slate-700">
              {PROFILE_VARIANTS.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
            </select>
          </div>
          {!processCatalog.enabled && !surfaceProcess && <div>
            <div className="flex items-center justify-between text-xs font-black text-slate-400 uppercase mb-2"><span>{t.finish}</span><ProfileSectionGuide language={language} compact showPalette={!processCatalog.enabled && !hasChosenColor}/></div>
            <select disabled={processCatalog.enabled || !!surfaceProcess} value={effectiveFinish} onChange={(e) => setFinish(e.target.value as ProfileFinish)} className="w-full border border-slate-200 rounded-xl px-4 py-3 outline-none bg-slate-50 font-black text-slate-700">
              <option value="oxidized">{t.finishOxidized}</option>
              <option value="electrophoretic" disabled={colorOnlyColoredSection} className={colorOnlyColoredSection ? 'text-slate-400' : ''}>{t.finishElectrophoretic}</option>
              <option value="powder">{t.finishPowder}</option>
            </select>
          </div>}
        </div>

        {getAPillarMillingSpecs(variantId).length > 0 && (
          <div className="mb-8">
            <APillarMillingControl model={variantId} length={length} value={effectiveAPillar} language={language} onChange={setAPillar} />
          </div>
        )}

        {SHOW_STOREFRONT_INVENTORY && inventoryLoaded && inventoryMeters !== null && (
          <div
            data-testid="profile-inventory-meters"
            className={`mb-8 rounded-2xl border px-4 py-3 text-sm font-black ${inventoryMeters > 0 ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-800'}`}
          >
            {language === 'cn' ? '当前库存' : language === 'jp' ? '現在庫' : 'Stock available'}：{inventoryMeters.toFixed(2)} m
          </div>
        )}


        {!processCatalog.enabled && !surfaceProcess && (finish === 'powder' || finish === 'electrophoretic') && (
        <div className="mb-8">
            <label className="block text-xs font-black text-slate-400 uppercase mb-2">{t.color}</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
              {PROFILE_COLORS.filter(c => c.id !== 'natural').map(color => (
                <button
                  key={color.id}
                  onClick={() => {
                    setColorId(color.id);
                    setHasChosenColor(true);
                  }}
                  className={`px-3 py-3 rounded-xl border-2 text-[10px] font-black transition-all uppercase tracking-tighter text-center flex flex-col items-center justify-center gap-1 ${
                    colorId === color.id 
                      ? 'border-blue-500 bg-blue-50 text-blue-700 shadow-md' 
                      : 'border-slate-100 hover:border-slate-200 text-slate-500 bg-white'
                  }`}
                >
                  <span>{color.name[language]}</span>
                  <span className="block opacity-60 text-[8px] font-normal lowercase tracking-normal">max: {color.maxLength}mm</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mb-8">
            <label className="block text-xs font-black text-slate-400 uppercase mb-2">{t.length} </label>
            <div className="relative">
              <DraftNumberInput
                type="number"
                min={MIN_PROFILE_LENGTH_MM + 1}
                max={selectedColor.maxLength}
                publishInvalid
                value={length}
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value);
                  const nextLen = surfaceProcess
                    ? Math.max(0, Number.isFinite(parsed) ? parsed : 0)
                    : Math.min(MAX_PROFILE_LENGTH_MM, Math.max(0, Number.isFinite(parsed) ? parsed : 0));
                  setLength(nextLen);
                  if (!manualProcessLocked && surfaceProcess && nextLen > getSurfaceMaxLength({ colorId, surfaceProcess }, processCatalog)) {
                    const upgraded = selectProfileSurfaceForLength(
                      colorId,
                      nextLen,
                      surfaceProcess,
                      { surfaceProcess, surfaceProcessName, surfaceCutEnd, colorNames, colorHex, colorImageUrl, colorId, finish: effectiveFinish, anodizedFinish },
                      !!effectiveAPillar,
                      processCatalog,
                    );
                    if (upgraded && upgraded.surfaceProcess !== surfaceProcess && getSurfaceMaxLength(upgraded, processCatalog) >= nextLen) {
                      setSurfaceProcess(upgraded.surfaceProcess);
                      setSurfaceCutEnd(upgraded.surfaceCutEnd);
                      setSurfaceProcessName(upgraded.surfaceProcessName);
                      setFinish(upgraded.finish);
                      setAnodizedFinish(upgraded.anodizedFinish);
                    }
                  }
                }}
                className={`w-full border rounded-xl pl-4 pr-14 py-3 outline-none font-black text-xl [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none ${isTooLong || isTooShort ? 'border-red-300 text-red-600 bg-red-50' : isDangerous ? 'border-amber-300 text-amber-700 bg-amber-50' : 'border-slate-200 bg-slate-50'}`}
              />
              <div className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 text-sm font-black">MM</div>
            </div>
            {isTooShort && <div className="text-red-600 text-xs mt-2 font-black">{t.minLengthDangerous} (&gt;{MIN_PROFILE_LENGTH_MM}mm)</div>}
            {isDangerous && <div className="text-amber-600 text-xs mt-2 font-black flex items-center gap-1">⚠️ {t.dangerFeeSurcharge}</div>}
            {isTooLong && <div className="text-red-500 text-xs mt-2 font-bold">{t.maxLengthExceeded} ({selectedColor.maxLength}mm)</div>}
            {!initialItem && !editingId && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5">
                <span className="text-xs font-black uppercase text-slate-500">
                  {language === 'cn' ? '本次加入根数' : language === 'jp' ? '今回追加する本数' : 'Bars to Add'}
                </span>
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white">
                  <button
                    type="button"
                    onClick={() => setBatchQty((q) => Math.max(1, (q || 1) - 1))}
                    className="px-3 py-1.5 text-sm font-black text-slate-600 hover:text-brand-600"
                  >
                    −
                  </button>
                  <DraftNumberInput
                    type="number"
                    min={1}
                    max={999}
                    value={batchQty}
                    onChange={(e) => setBatchQty(Math.max(1, Math.min(999, Math.round(Number(e.target.value) || 1))))}
                    className="w-16 bg-transparent text-center text-sm font-black text-slate-900 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setBatchQty((q) => Math.min(999, (q || 1) + 1))}
                    className="px-3 py-1.5 text-sm font-black text-slate-600 hover:text-brand-600"
                  >
                    +
                  </button>
                </div>
              </div>
            )}
        </div>

        <details className="mb-4 rounded-xl border border-slate-200 p-3">
          <summary className="cursor-pointer text-sm font-bold text-slate-600">{language==='cn'?'查看型材截面与颜色图片':language==='jp'?'断面・色の写真':'View profile and color photos'}</summary>
        {/* Profile Cross-Section Image + Color Swatch */}
        <div className="mb-8 flex justify-center gap-4 flex-wrap">
          {/* Cross-section diagram */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 inline-flex flex-col items-center gap-2">
            {!profileImgError && (
              <div className="relative inline-block">
                <img
                  src={`/images/profile_${variantId}.png`}
                  alt={`${selectedVariant.name} cross-section`}
                  className="block max-h-32 object-contain md:max-h-48"
                  onError={() => setProfileImgError(true)}
                />
                {variantId === '2047' && [43.6, 57.7, 71.8].map((left, index) => (
                  <span
                    key={`2047-tap-port-${index}`}
                    className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-red-500 bg-red-100/35 shadow-[0_0_0_2px_rgba(255,255,255,0.8)]"
                    style={{ left: `${left}%`, top: '54%' }}
                    aria-hidden="true"
                  />
                ))}
              </div>
            )}
            {profileImgError && (
              <div className="text-slate-400 text-xs font-bold text-center p-4 md:p-8">
                📐 {selectedVariant.name} 截面图<br/>
                <span className="text-[10px] text-slate-300">(images/profile_{variantId}.png)</span>
              </div>
            )}
            <span className="text-[10px] text-slate-400 font-bold">{selectedVariant.name} 截面图</span>
            {variantId === '2047' && !profileImgError && (
              <span className="rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-black text-red-600">
                {language === 'cn' ? 'B/D面端面攻丝位 ×3' : language === 'jp' ? 'B/D面の端面タップ位置 ×3' : 'B/D face end-tap ports ×3'}
              </span>
            )}
          </div>
          {/* Color swatch */}
          {finish !== 'oxidized' && (
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 inline-flex flex-col items-center gap-2">
              {selectedColorPhotoSrc && !colorImgError && (
                <img
                  src={selectedColorPhotoSrc}
                  alt={`${selectedColor.name[language]}`}
                  className="max-h-32 md:max-h-48 object-contain"
                  loading="lazy"
                  decoding="async"
                  onError={() => setColorImgError(true)}
                />
              )}
              {(!selectedColorPhotoSrc || colorImgError) && (
                <div className="text-slate-400 text-xs font-bold text-center p-4">
                  🎨 {selectedColor.name[language]}<br/>
                  <span className="text-[10px] text-slate-300">({language === 'cn' ? '暂无新色板照片' : language === 'jp' ? '新しい色見本画像は未登録' : 'No new swatch photo'})</span>
                </div>
              )}
              <span className="text-[10px] text-slate-400 font-bold">{selectedColor.name[language]}</span>
            </div>
          )}
        </div>

        </details>



        <div className="mb-8">
          <label className="block text-xs font-black text-slate-400 uppercase mb-2">{tr("客户备注")}</label>
          <input
            type="text"
            value={remark}
            onChange={(e) => setRemark(e.target.value)}
            placeholder={tr("例如：客厅左侧立柱 / 玄关右上横梁")}
            maxLength={100}
            className="w-full border border-slate-200 rounded-xl px-4 py-3 outline-none bg-slate-50 font-bold text-slate-700"
          />
        </div>

        <div className="mb-8 bg-slate-50 p-6 rounded-2xl border border-slate-100">
           <h4 className="text-xs font-black text-slate-400 uppercase mb-4 flex items-center gap-2 tracking-widest"><Hammer className="w-4 h-4 text-blue-500"/> {t.holes}</h4>
           <div className="grid grid-cols-2 md:grid-cols-4 gap-4 items-end">
              <div className="col-span-1">
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">{t.position}</label>
                <input type="number" value={newHolePos} onChange={e => setNewHolePos(e.target.value)} className="w-full border rounded-xl px-3 py-2 text-sm font-black" />
              </div>
              <div className="col-span-1">
                <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">{t.holeType}</label>
                <select value={newHoleType} onChange={e => setNewHoleType(e.target.value as HoleType)} className="w-full border rounded-xl px-3 py-2 text-sm bg-white font-black">
                  <option value="through">{t.typeThrough}</option>
                  <option value="countersunk">{t.typeCountersunk}</option>
                  <option value="threaded">{t.typeThreaded || tr("螺纹孔")}</option>
                </select>
              </div>
              {newHoleType === 'threaded' && (
                <div className="col-span-1">
                  <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">{language === 'cn' ? '螺纹规格' : language === 'jp' ? 'ねじサイズ' : 'Thread size'}</label>
                  <select value={threadSize} onChange={e => setThreadSize(e.target.value as ThreadSize)} className="w-full border rounded-xl px-3 py-2 text-sm bg-white font-black">
                    {threadSizeOptions.map((size) => (
                      <option key={size} value={size}>{size}</option>
                    ))}
                  </select>
                </div>
              )}
              
              <NumericActionButton onClick={addHole} className="bg-brand-600 text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-brand-700 transition-all h-[42px] uppercase shadow-sm">{t.addHole}</NumericActionButton>
           </div>

           <div className="mt-4 border-t border-slate-200 pt-4">
              <label className="block text-[10px] font-black text-slate-400 uppercase mb-2">{language==='cn'?'批量位置 (mm) · 最多10个（空白会自动忽略）':language==='en'?'Batch positions (mm) · Up to 10; blank fields are ignored':'一括位置 (mm) · 最大10個・空欄は無視されます'}</label>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-3">
                {batchHolePositions.map((value, idx) => (
                  <input
                    key={idx}
                    type="number"
                    value={value}
                    onChange={(e) => {
                      const next = [...batchHolePositions];
                      next[idx] = e.target.value;
                      setBatchHolePositions(next);
                    }}
                    placeholder={`${idx + 1}`}
                    className="w-full border rounded-xl px-2 py-1.5 text-xs font-black"
                  />
                ))}
              </div>
              <NumericActionButton onClick={addBatchHoles} className="bg-blue-600 text-white px-4 py-2 rounded-xl text-xs font-black hover:bg-blue-700 transition-all uppercase">{language==='cn'?'批量添加打孔':language==='en'?'Add batch holes':'穴を一括追加'}</NumericActionButton>
           </div>
        </div>
        {grooveCount >= 2 && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">{t.groove}</label>
                  <select value={selectedGrooveIndex} onChange={e => setSelectedGrooveIndex(parseInt(e.target.value))} className="w-full border rounded px-2 py-1.5 text-sm bg-white">
                    {Array.from({ length: grooveCount }, (_, i) => {
                      const cnOrdinals = ['第一槽', '第二槽', '第三槽', '第四槽', '第五槽'];
                      const jpOrdinals = ['第一溝', '第二溝', '第三溝', '第四溝', '第五溝'];
                      const label = language === 'cn' ? (cnOrdinals[i] || `第${i+1}槽`) : language === 'jp' ? (jpOrdinals[i] || `第${i+1}溝`) : `Groove ${i + 1}`;
                      return <option key={i} value={i}>{label}</option>;
                    })}
                  </select>
                </div>
              )}
        {/* Miter Cut 45° Toggle */}
        <div className="mb-4">
          <label className="flex items-center gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showMiterCut}
              onChange={(e) => {
                setShowMiterCut(e.target.checked);
                if (!e.target.checked) {
                  setMiterCut({ left: { enabled: false, direction: 'up', side: 'AC' }, right: { enabled: false, direction: 'up', side: 'AC' } });
                }
              }}
              className="w-5 h-5 rounded border-slate-300 text-amber-500 focus:ring-amber-400"
            />
            <span className="text-xs font-black text-slate-500 uppercase tracking-widest flex items-center gap-2">
              <span className="text-amber-500 text-lg">◿</span> {t.miterCutToggle}
            </span>
          </label>
        </div>

        {/* Miter Cut 45° Section - conditionally shown */}
        {showMiterCut && (
        <div className="mb-8 bg-amber-50 p-6 rounded-2xl border border-amber-100">
           <h4 className="text-xs font-black text-slate-400 uppercase mb-4 flex items-center gap-2 tracking-widest">
             <span className="text-amber-500 text-lg">◿</span> {t.miterCut} <span className="text-[10px] font-normal text-amber-600 ml-2">({t.miterCutPrice})</span>
           </h4>
           <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Left End */}
              <div className="bg-white p-4 rounded-xl border border-amber-200">
                <div className="flex items-center justify-between mb-3">
                  <label className="text-[10px] font-black text-slate-500 uppercase">{t.miterCutLeft}</label>
                  <button
                    onClick={() => setMiterCut(prev => ({ ...prev, left: { ...prev.left, enabled: !prev.left.enabled } }))}
                    className={`w-10 h-6 rounded-full transition-colors ${miterCut.left.enabled ? 'bg-amber-500' : 'bg-slate-200'} relative`}
                  >
                    <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${miterCut.left.enabled ? 'translate-x-4' : 'translate-x-0.5'}`}></span>
                  </button>
                </div>
                {miterCut.left.enabled && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">{t.miterCutSide}</label>
                      <select
                        value={miterCut.left.side || 'AC'}
                        onChange={e => setMiterCut(prev => ({ ...prev, left: { ...prev.left, side: e.target.value as MiterCutSide } }))}
                        className="w-full border rounded-xl px-3 py-2 text-sm bg-white font-black"
                      >
                        <option value="AC">{t.miterCutSideAC}</option>
                        <option value="BD">{t.miterCutSideBD}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">{t.miterCutDirection}</label>
                      <select
                        value={miterCut.left.direction}
                        onChange={e => setMiterCut(prev => ({ ...prev, left: { ...prev.left, direction: e.target.value as MiterCutDirection } }))}
                        className="w-full border rounded-xl px-3 py-2 text-sm bg-white font-black"
                      >
                        <option value="up">{t.miterCutUp} ◸</option>
                        <option value="down">{t.miterCutDown} ◺</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
              {/* Right End */}
              <div className="bg-white p-4 rounded-xl border border-amber-200">
                <div className="flex items-center justify-between mb-3">
                  <label className="text-[10px] font-black text-slate-500 uppercase">{t.miterCutRight}</label>
                  <button
                    onClick={() => setMiterCut(prev => ({ ...prev, right: { ...prev.right, enabled: !prev.right.enabled } }))}
                    className={`w-10 h-6 rounded-full transition-colors ${miterCut.right.enabled ? 'bg-amber-500' : 'bg-slate-200'} relative`}
                  >
                    <span className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${miterCut.right.enabled ? 'translate-x-4' : 'translate-x-0.5'}`}></span>
                  </button>
                </div>
                {miterCut.right.enabled && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">{t.miterCutSide}</label>
                      <select
                        value={miterCut.right.side || 'AC'}
                        onChange={e => setMiterCut(prev => ({ ...prev, right: { ...prev.right, side: e.target.value as MiterCutSide } }))}
                        className="w-full border rounded-xl px-3 py-2 text-sm bg-white font-black"
                      >
                        <option value="AC">{t.miterCutSideAC}</option>
                        <option value="BD">{t.miterCutSideBD}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-slate-400 uppercase mb-1">{t.miterCutDirection}</label>
                      <select
                        value={miterCut.right.direction}
                        onChange={e => setMiterCut(prev => ({ ...prev, right: { ...prev.right, direction: e.target.value as MiterCutDirection } }))}
                        className="w-full border rounded-xl px-3 py-2 text-sm bg-white font-black"
                      >
                        <option value="up">{t.miterCutUp} ◹</option>
                        <option value="down">{t.miterCutDown} ◿</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>
           </div>
        </div>
        )}

        <div className="mb-8">
          <div className="flex justify-between items-center mb-4">
             <span className="text-xs font-black text-slate-400 uppercase tracking-widest">{t.previewAndTapping}</span>
             <div className="text-lg font-black text-blue-600">{currency}{currentUnitPrice.toFixed(1)} / pc</div>
          </div>
          <div className="bg-slate-50 p-4 rounded-3xl border border-slate-100">
            <ProfileVisualizer language={language} config={{ length, variantId, holes, tapping, finish: effectiveFinish, colorId, miterCut, aPillarMilling: effectiveAPillar }} selectedSide={selectedSide} onSideChange={setSelectedSide} interactive={true} tapLabel={t.tapAction} onTapToggle={(s, i) => setTapping(prev => { const n = [...prev[s]]; while (n.length <= i) n.push(false); n[i] = !n[i]; return {...prev, [s]: n}; })} onHoleClick={(id) => setHoles(holes.filter(h => h.id !== id))} onBarClick={(e, l, r) => { const mm = Math.round(((e.clientX - r.left) / r.width) * l); if (grooveCount >= 2) { const relY = (e.clientY - r.top) / r.height; setSelectedGrooveIndex(Math.min(Math.floor(relY * grooveCount), grooveCount - 1)); } if (mm >= 0 && mm < l) setNewHolePos(mm.toString()); }} />
          </div>
        </div>

        {onSaveConfiguration&&holes.length>0&&<div className="my-4 space-y-3">
          <h4 className="font-bold text-slate-700">{holes.some(hasHoleDimensions)
            ? {cn: '孔位明细 · 导入尺寸只读', en: 'Hole details · Imported dimensions are read-only', jp: '穴の詳細 · 取込寸法は読み取り専用です'}[language]
            : tr("孔位明细 · 可直接修改或删除")}</h4>
          {holes.map((hole,i)=>hasHoleDimensions(hole) ? <div key={hole.id} className="flex items-center gap-2 rounded-xl bg-slate-50 p-3 text-sm">
            <span className="flex-1">{i+1}. {hole.side} · {hole.positionMm} mm · {describeCustomHole(hole, language)}</span>
            <button type="button" aria-label={language==='cn'?`删除孔${i+1}`:language==='en'?`Delete hole ${i+1}`:`穴${i+1}を削除`} onClick={()=>setHoles(prev=>prev.filter(h=>h.id!==hole.id))} className="rounded-lg p-2 text-red-500"><Trash2 size={16}/></button>
          </div> : <div key={hole.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 p-3">
            <span className="text-sm">{i+1}.</span>
            <select aria-label={language==='cn'?`孔${i+1}加工面`:language==='en'?`Hole ${i+1} face`:`穴${i+1} 加工面`} value={hole.side} onChange={e=>setHoles(prev=>prev.map(h=>h.id===hole.id?{...h,side:e.target.value as ProfileSide,physicalGrooveIndex:0}:h))} className="rounded-lg border p-2">{(['A','B','C','D'] as const).map(s=><option key={s} value={s}>{s} {language==='en'?'face':'面'}</option>)}</select>
            <DraftNumberInput aria-label={language==='cn'?`孔${i+1}位置毫米`:language==='en'?`Hole ${i+1} position in millimeters`:`穴${i+1} 位置（mm）`} type="number" step="1" min="5" max={length-5} value={hole.positionMm} onChange={e=>setHoles(prev=>prev.map(h=>h.id===hole.id?{...h,positionMm:Math.round(Number(e.target.value))}:h))} className="w-24 rounded-lg border p-2"/><span className="text-xs">mm</span>
            <select aria-label={language==='cn'?`孔${i+1}类型`:language==='en'?`Hole ${i+1} type`:`穴${i+1} 種類`} value={hole.type} onChange={e=>setHoles(prev=>prev.map(h=>h.id===hole.id?{...h,type:e.target.value as HoleType,threadSize:e.target.value==='threaded'?(h.threadSize||'M3'):undefined}:h))} className="rounded-lg border p-2"><option value="through">{tr("通孔")}</option><option value="countersunk">{tr("沉头孔")}</option><option value="threaded">{tr("螺纹孔")}</option></select>
            {hole.type==='threaded'&&<select aria-label={language==='cn'?`孔${i+1}螺纹规格`:language==='en'?`Hole ${i+1} thread size`:`穴${i+1} ねじサイズ`} value={hole.threadSize||'M3'} onChange={e=>setHoles(prev=>prev.map(h=>h.id===hole.id?{...h,threadSize:e.target.value as ThreadSize}:h))} className="rounded-lg border p-2">{['M3','M4','M5','M6',...(variantId.startsWith('30')||variantId.startsWith('40')?['M8']:[])].map(v=><option key={v}>{v}</option>)}</select>}
            {getProfileGrooveCount(variantId,hole.side)>1&&<select aria-label={language==='cn'?`孔${i+1}槽位`:language==='en'?`Hole ${i+1} groove`:`穴${i+1} 溝`} value={hole.physicalGrooveIndex||0} onChange={e=>setHoles(prev=>prev.map(h=>h.id===hole.id?{...h,physicalGrooveIndex:Number(e.target.value)}:h))} className="rounded-lg border p-2">{Array.from({length:getProfileGrooveCount(variantId,hole.side)},(_,n)=><option key={n} value={n}>{language==='cn'?`第${n+1}槽`:language==='en'?`Groove ${n+1}`:`溝${n+1}`}</option>)}</select>}
            <button type="button" aria-label={language==='cn'?`删除孔${i+1}`:language==='en'?`Delete hole ${i+1}`:`穴${i+1}を削除`} onClick={()=>setHoles(prev=>prev.filter(h=>h.id!==hole.id))} className="rounded-lg p-2 text-red-500"><Trash2 size={16}/></button>
          </div>)}
        </div>}
        <NumericActionButton onClick={addToBatch} disabled={saving || isTooLong || isTooShort} className={`w-full py-5 font-black rounded-2xl shadow-xl transition-all flex items-center justify-center gap-3 uppercase tracking-widest ${isTooLong || isTooShort ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none' : 'bg-brand-600 hover:bg-brand-700 text-white shadow-brand-600/20'}`}>
          {saving ? tr("正在保存…") : onSaveConfiguration ? tr("保存加工配置") : initialItem ? 'Save Updates' : (editingId ? t.updateBatchItem : t.addToBatch)}
        </NumericActionButton>
      </div>

      {!initialItem && (
        <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-100">
          <h3 className="text-2xl font-black text-slate-800 mb-6">{t.batchList}</h3>
          <div className="overflow-x-auto mb-6">
            <table className="w-full text-left">
              <thead className="text-[10px] font-black text-slate-400 uppercase border-b border-slate-50">
                <tr>
                  <th className="py-4 px-4">{t.model} / {t.length}</th>
                  <th className="px-4">{t.color}</th>
                  <th className="px-4">{t.specs}</th>
                  <th className="px-4 text-center">{t.quantity}</th>
                  <th className="px-4">{t.total}</th>
                  <th className="px-4"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {draftProfiles.length === 0 && <tr><td colSpan={6} className="py-12 text-center text-slate-300 italic font-black">{t.emptyProfileList}</td></tr>}
                {draftProfiles.map((item) => {
                    return (
                      <tr key={item.id} className={`group ${item.id === editingId ? 'bg-blue-50/50' : 'hover:bg-slate-50/50'} transition-colors`}>
                        <td className="py-5 px-4">
                          <div className="font-black text-slate-800">{item.config.variantId}</div>
                          <div className="text-[10px] text-slate-400 font-black">{item.config.length}mm</div>
                          {!!item.config.remark && <div className="text-[10px] text-slate-500 mt-1">备注：{item.config.remark}</div>}
                        </td>
                        <td className="px-4">
                           <div className="flex items-center gap-2">
                             <span className="w-3 h-3 rounded-full border border-slate-200" style={{ background: item.config.colorHex || (item.config.finish === 'oxidized' ? '#e2e8f0' : '#475569') }}></span>
                             <span className="text-[10px] font-black text-slate-600 uppercase">{profileSnapshotColorLabel(item.config, language)}</span>
                           </div>
                           {item.config.surfaceProcess && <div className="mt-1 text-[10px] text-slate-500">{profileSnapshotFinishLabel(item.config, language)}</div>}
                        </td>
                        <td className="px-4">
                          <div className="flex flex-wrap gap-1">
                            <span className="text-[10px] font-black px-2 py-0.5 bg-blue-100 text-blue-700 rounded-full">{item.config.holes.length}H</span>
                            {item.config.aPillarMilling && <span className="text-[10px] font-black px-2 py-0.5 bg-cyan-100 text-cyan-800 rounded-full">A柱 · {getAPillarMillingSpec(item.config.variantId, item.config.aPillarMilling.specId)?.name[language]} · {item.config.aPillarMilling.face}</span>}
                            {item.config.tapping.left.some((b:boolean)=>b) && <span className="text-[10px] font-black px-2 py-0.5 bg-red-100 text-red-600 rounded-full">L-TAP</span>}
                            {item.config.tapping.right.some((b:boolean)=>b) && <span className="text-[10px] font-black px-2 py-0.5 bg-red-100 text-red-600 rounded-full">R-TAP</span>}
                            {item.config.miterCut?.left?.enabled && <span className="text-[10px] font-black px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full">L-45°({item.config.miterCut.left.side || 'AC'})</span>}
                            {item.config.miterCut?.right?.enabled && <span className="text-[10px] font-black px-2 py-0.5 bg-amber-100 text-amber-700 rounded-full">R-45°({item.config.miterCut.right.side || 'AC'})</span>}
                          </div>
                        </td>
                        <td className="px-4 text-center">
                          <DraftNumberInput type="number" min="1" value={item.quantity} onChange={(e) => { const q = parseInt(e.target.value) || 1; setDraftProfiles(draftProfiles.map(x => x.id === item.id ? {...x, quantity: q, totalPrice: parseFloat((x.config.unitPrice * q).toFixed(1))} : x)); }} className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg text-center font-black" />
                        </td>
                        <td className="px-4 font-black text-blue-600">{currency}{item.totalPrice.toFixed(1)}</td>
                        <td className="px-4 text-right">
                          <div className="flex gap-1 justify-end opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            <button onClick={() => duplicateDraftItem(item)} title={t.copy} className="p-2 text-slate-400 hover:text-emerald-600 hover:bg-white rounded-xl transition-all"><Copy className="w-4 h-4"/></button>
                            <button onClick={() => { setEditingId(item.id); setSurfaceProcess(item.config.surfaceProcess); setSurfaceCutEnd(item.config.surfaceCutEnd); setSurfaceProcessName(item.config.surfaceProcessName); setColorNames(item.config.colorNames); setColorHex(item.config.colorHex); setColorImageUrl(item.config.colorImageUrl); setVariantId(item.config.variantId); setLength(item.config.length); setHoles(prepareHolePositions(item.config.holes)); setTapping(normalizeTappingForVariant(item.config.variantId, item.config.tapping)); setFinish(item.config.finish); setColorId(item.config.colorId); setAPillar(normalizeAPillarMillingConfig(item.config.variantId, item.config.aPillarMilling)); setRemark(item.config.remark || ''); const mc = item.config.miterCut || { left: { enabled: false, direction: 'up', side: 'AC' }, right: { enabled: false, direction: 'up', side: 'AC' } }; setMiterCut(mc); setShowMiterCut(!!(mc.left?.enabled || mc.right?.enabled)); }} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-white rounded-xl transition-all"><Pencil className="w-4 h-4"/></button>
                            <button onClick={() => setDraftProfiles(draftProfiles.filter(x => x.id !== item.id))} className="p-2 text-slate-400 hover:text-red-500 hover:bg-white rounded-xl transition-all"><Trash2 className="w-4 h-4"/></button>
                          </div>
                        </td>
                      </tr>
                    );
                })}
              </tbody>
            </table>
          </div>
          <NumericActionButton onClick={handleBatchConfirm} disabled={draftProfiles.length === 0 || !!editingId} className={`w-full py-5 rounded-2xl font-black flex items-center justify-center gap-3 transition-all uppercase tracking-widest ${draftProfiles.length > 0 && !editingId ? 'bg-blue-600 text-white shadow-xl shadow-blue-600/20' : 'bg-slate-100 text-slate-300 cursor-not-allowed'}`}>
            <ShoppingCart className="w-6 h-6" /> {t.addBatchToCart}
          </NumericActionButton>
        </div>
      )}
    </div>
  );
};

export default ProfileEditor;
