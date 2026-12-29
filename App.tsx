import { notice } from './utils/notices';
import InvoiceInfoForm from './components/InvoiceInfoForm';
import { calculateInvoice, invoiceLabel, normalizeInvoiceType } from './utils/invoice';
import { profileSnapshotColorLabel, profileSnapshotFinishLabel, productSnapshotProcessLabel } from './utils/profileSurfaceSnapshot';
import type { InvoiceInfo, InvoiceType } from './types';
import { repriceMetalBoards } from './utils/metalBoardPricing';
import { cartPegboardSpec, ironBoardShippingWeightKg, isMarineBoardItem, isPegboardDoor, isPegboardPart, marineBoardShippingWeightKg, pegboardMaterialLabel, pegMountLabel } from './utils/cartBoards';
import { orderPegboards, type ReviewedOrder } from './utils/pegboardOrder';
import PegboardOrderReview from './components/PegboardOrderReview';
import CartBoardDiagram, { pegboardHoleLabel } from './components/CartBoardDiagram';
import { useDeleteConfirmation } from './components/useDeleteConfirmation';
import { prepareCartAdditions, reconcileCartItems, restoreCartSnapshot, finishCartHydration, preserveCartEntryMetadata } from './utils/cartState';
import { readCachedArray, writeCachedArray, removeCachedArray, acceptCachedArray } from './utils/cartCache';
import { scaleAccessoryKitConfig, getAccessoryKit } from './utils/accessoryKit';
import {
  getAccessoryCartDisplayTitle,
  getAccessoryMainLines,
  getAccessorySurfaceKindForRow,
  normalizeAccessoryCartItems,
  repriceAccessoryCartItem,
  resolveAccessoryCatalogRow,
} from './utils/accessoryCart';
import ProductSurfaceSelector from './components/ProductSurfaceSelector';
import { DraftNumberInput, NumericActionButton } from './components/DraftNumberInput';
import { frameTypeName } from './utils/framePricing';
import FrameSimulationDetails from './components/FrameSimulationDetails';

import React, { useState, useEffect, useRef } from 'react';
import AIChatBar from './components/AIChatBar';
import { HashRouter, Routes, Route, Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ShoppingCart, User as UserIcon, LogOut, Menu, X, Globe, Home, Package, History, Settings, FileDown, Eye, Truck, MapPin, Plus, Trash2, Edit2, CheckCircle, ArrowLeft, Lock, Save, UserCheck, Key, Info, Pencil, ChevronRight, Download, ExternalLink, BookOpen } from 'lucide-react';
import { Language, User, CartItem, Product, ProductType, ProfileConfig, Order, ProfileSide, DrillHole, Address, ProfileVariant, ColorDef } from './types';
import { TRANSLATIONS, INITIAL_PRODUCTS, PROFILE_COLORS, PROFILE_VARIANTS, PROFILE_WEIGHTS, billableShippingKg, SHIPPING_RATES, SHIPPING_RATES_EXPRESS, SHIPPING_RATES_SF, SHIPPING_RATES_AN, SHIPPING_METHOD_NAMES, getMarineBoardOrderColorName, getColorSwatchPhotoSrc } from './constants';
import type { ShippingMethod } from './constants';
import { ApiService } from './services/apiService';
import { setProfileMaterialPricing } from './data/profileMaterialPricing';
const FrameQuoteEditor = React.lazy(() => import('./components/FrameQuoteEditor'));
const ProfileEditor = React.lazy(() => import('./components/ProfileEditor'));
const BoardQuoteEditor = React.lazy(() => import('./components/BoardQuoteEditor'));
const AccessoryQuoteEditor = React.lazy(() => import('./components/AccessoryQuoteEditor'));
const FurnitureConfigurator = React.lazy(() => import('./components/FurnitureConfigurator'));
import ProfileVisualizer from './components/ProfileVisualizer';
import { openFactorySheetPreview } from './components/FactorySheetPreview';
const FactorySheet = React.lazy(() => import('./components/FactorySheet'));
import ExportOverlay from './components/ExportOverlay';
import { buildOrderPdfFilename, formatEast8Date, formatEast8DateTime } from './utils/orderFormatting';
import { getAccessoryShippingWeightKg, normalizeMembershipLevel } from './utils/membership';
import { calculateScrewPlan, inferInclude304ScrewsByTotal } from './utils/screwCalculator';
import { preloadImages } from './utils/imagePreload';
import { exportElementToPdf } from './utils/pdfExport';
import { diyScrewFulfillmentRows, diyScrewPackingSummary } from './utils/cartAccessories';
import CartProject from './components/CartProject';
import { describeCustomHole, hasHoleDimensions } from './utils/customHole';
import { describeHolePassage } from './utils/profileMachining';
import { cartProjectName, groupCartItems, replaceCartProject, detachOrderProjects, type CartGroup } from './utils/cartProjects';
import { partitionCartBySelection, reconcileCartSelection, toggleCartIdsSelection } from './utils/cartSelection';
import { isValidShippingPhone, normalizeShippingPhone } from './utils/shippingPhone';
import { shippingAddressError } from './utils/shippingAddress';
import { getDesignSourceLabel, normalizeDesignSourceInfo } from './utils/designSource';
import {
  expandFinishedFurnitureCartItems,
  isFinishedFurnitureCartItem,
} from './utils/finishedFurnitureCart';
import {
  CALLIGRAPHY_BASKET_DEPTH_MM,
  CALLIGRAPHY_BASKET_WIDTH_MM,
  isCalligraphyLongOpening,
} from './utils/parametricFurniture';

import { ChevronDown } from 'lucide-react';
import { applySiteTheme } from './config/siteTheme';
import HomePage, { HOME_CATEGORY_SECTIONS, scrollToHomeSection } from './components/HomePage';
const PegboardCad = React.lazy(() => import('./components/PegboardCad'));
const DIYDesigner = React.lazy(() => import('./components/DIYDesigner'));
const ColorProcessPreview = React.lazy(() => import('./components/ColorProcessPreview'));
const FactorySheetPreviewPage = React.lazy(() => import('./components/FactorySheetPreviewPage'));
const PrintableCatalog = React.lazy(() => import('./components/PrintableCatalog'));
const QuickQuote = React.lazy(() => import('./components/QuickQuote'));
import {
  StorefrontSectionCards,
  StorefrontSectionPage,
  StorefrontSkuEditor,
  buildStorefrontProduct,
} from './components/StorefrontSections';
import { findStorefrontItem } from './data/storefrontSections';
import { APillarMillingCard, APillarMillingPage } from './components/APillarMillingSection';
import { describeAPillarMilling } from './data/aPillarMilling';
import { getCurrency } from './utils/currency';

const PRODUCT_TYPE_BADGES: Record<ProductType, Record<Language, string>> = {
  [ProductType.PROFILE]: { cn: '铝型材定制', en: 'Aluminum Profile', jp: 'アルミ形材' },
  [ProductType.PEGBOARD]: { cn: '洞洞板定制', en: 'Custom Pegboard', jp: 'ペグボード' },
  [ProductType.CABINET_DOOR]: { cn: '金属柜门', en: 'Cabinet Door', jp: '金属扉' },
  [ProductType.FRAME]: { cn: '相框定制', en: 'Custom Frame', jp: 'フレーム' },
  [ProductType.ALUMINUM_PLATE]: { cn: '金属平板', en: 'Metal Plate', jp: '金属プレート' },
  [ProductType.MARINE_BOARD]: { cn: '进口海洋板', en: 'Marine Board', jp: 'マリンボード' },
  [ProductType.CALLIGRAPHY_CABINET]: { cn: '参数化成品', en: 'Parametric Cabinet', jp: 'パラメトリック家具' },
  [ProductType.WARDROBE]: { cn: '参数化成品', en: 'Parametric Wardrobe', jp: 'パラメトリック収納' },
  [ProductType.DISPLAY_RACK_3_0]: { cn: '参数化成品', en: 'Parametric Rack', jp: 'パラメトリック展示棚' },
  [ProductType.ACCESSORY]: { cn: '型材配件', en: 'Profile Hardware', jp: '専用パーツ' },
  [ProductType.STOREFRONT_SKU]: { cn: '精选商品', en: 'Featured Item', jp: 'セレクト商品' },
};

const CART_CACHE_PREFIX = 'mengkaile_cart_cache_v1';
const DRAFT_CACHE_PREFIX = 'mengkaile_profile_draft_cache_v1';
const GUEST_CACHE_SCOPE = 'guest';

const ACCESSORY_PRODUCT: Product = {
  id: 'accessory',
  type: ProductType.ACCESSORY,
  name: {
    en: 'Aluminum Profile Accessories',
    cn: '铝型材配件',
    jp: 'アルミプロファイルアクセサリー',
  },
  description: {
    en: 'Select profile size and accessory quantities with automatic bulk pricing.',
    cn: '按型材规格选择配件并填写数量，系统自动按批量规则计价。',
    jp: 'プロファイルサイズと数量を選択し、数量割引を自動計算します。',
  },
  basePrice: 0,
  imageUrl: '/images/accessory/accessory_codes.jpg',
};

const getCacheKey = (prefix: string, userId?: string | null) => {
  const scope = userId?.trim() || GUEST_CACHE_SCOPE;
  return `${prefix}:${scope}`;
};



const LanguageSwitcher: React.FC<{ current: Language, onChange: (l: Language) => void }> = ({ current, onChange }) => (
  <select 
    value={current} 
    onChange={(e) => onChange(e.target.value as Language)}
    aria-label="Language"
    className="max-w-[64px] sm:max-w-none px-1.5 sm:px-2.5 py-1.5 bg-transparent hover:bg-slate-100 border border-transparent hover:border-slate-200 rounded-lg text-[11px] sm:text-xs font-black text-[#14211D] transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-600"
  >
    <option value="en">EN</option>
    <option value="cn">中文</option>
    <option value="jp">日本語</option>
  </select>
);

const exportToPDF = exportElementToPdf;


// --- Auth Component ---
const Auth: React.FC<{ language: Language, onLogin: (user: User) => void }> = ({ language, onLogin }) => {
  const t = TRANSLATIONS[language];
  const [isRegister, setIsRegister] = useState(false);
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const location = useLocation();
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      if (isRegister) {
        await ApiService.register(phone, password, name);
      }
      const user = await ApiService.login(phone, password);
      onLogin(user);
      if (location.state?.returnToDesigner) {
        navigate('/diy-designer', { replace: true, state: { importGuestDraft: true } });
        return;
      }
      
      const redirectTo = new URLSearchParams(location.search).get('redirect') || '/';
      navigate(redirectTo);
    } catch (err: any) {
      const status = err?.status;
      const rawMsg = String(err?.message || '').toLowerCase();
      if (status === 401 || rawMsg.includes('invalid phone or password')) {
        setError(language === 'cn' ? '手机号或密码错误，请重新核对。' : language === 'jp' ? '電話番号またはパスワードが正しくありません。' : 'Incorrect phone number or password.');
      } else if (status === 409) {
        setError(rawMsg.includes('phone')
          ? (language === 'cn' ? '该手机号已注册，请直接登录。' : language === 'jp' ? 'この電話番号は登録済みです。ログインしてください。' : 'This phone number is already registered.')
          : (language === 'cn' ? '该用户名已被占用，请更换其他名称。' : language === 'jp' ? 'このユーザー名は既に使用されています。' : 'This username is already taken.'));
      } else if (status === 403) {
        setError(language === 'cn' ? '当前账号已停用，请联系客服。' : language === 'jp' ? 'このアカウントは無効です。' : 'This account is inactive.');
      } else {
        setError(notice(language, 'failed'));
      }
    }
  };

  return (
    <div className="max-w-md mx-auto my-20 p-8 bg-white rounded-3xl shadow-2xl border border-slate-100">
      <h2 className="text-3xl font-black text-slate-900 mb-6 text-center">{isRegister ? t.register : t.login}</h2>
      {error && <div className="bg-red-50 text-red-600 p-3 rounded-xl text-sm mb-4 font-bold border border-red-100">{error}</div>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t.phone}</label>
          <input type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} className="w-full border rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500" required />
        </div>
        {isRegister && (
          <div>
            <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t.customer}</label>
            <input type="text" value={name} onChange={e => setName(e.target.value)} className="w-full border rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500" required />
          </div>
        )}
        <div>
          <label className="block text-xs font-bold text-slate-400 uppercase mb-1">{t.password}</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} className="w-full border rounded-xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500" required />
          {!isRegister && (
            <p className="mt-2 text-xs text-slate-400">
              {language === 'cn' ? '忘记密码？请联系微信客服 19821200413 核实手机号重置。' : language === 'jp' ? 'パスワードをお忘れの場合は WeChat (19821200413) までご連絡ください。' : 'Forgot password? Contact WeChat support 19821200413 to reset.'}
            </p>
          )}
        </div>
        <button type="submit" className="w-full bg-brand-600 text-white py-4 rounded-xl font-black hover:bg-brand-700 transition-all shadow-xl shadow-brand-600/15">
          {isRegister ? t.register : t.login}
        </button>
      </form>
      <button onClick={() => { setIsRegister(!isRegister); setError(''); }} className="w-full mt-6 text-sm text-blue-600 font-bold hover:underline">
        {isRegister ? t.alreadyRegistered : t.newCustomer}
      </button>
    </div>
  );
};

// --- Profile & History Page ---
const RouteHashSync: React.FC<{ onChange: (hash: string) => void; language: Language }> = ({ onChange, language }) => {
  const location = useLocation();
  useEffect(() => {
    applySiteTheme();
    onChange(`#${location.pathname}${location.search}`);
    const hasHomeSectionTarget = location.pathname === '/' && new URLSearchParams(location.search).has('section');
    if (!hasHomeSectionTarget) {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, location.search, onChange]);
  useEffect(() => {
    document.documentElement.lang = language === 'cn' ? 'zh-CN' : language === 'jp' ? 'ja' : 'en';
    if (language === 'jp' && !window.matchMedia('(max-width: 768px), (pointer: coarse)').matches) {
      void import('@fontsource-variable/noto-sans-jp');
    }
    const brand = language === 'cn' ? '萌开了家居' : language === 'jp' ? '萌开了家居 (Mengkaile)' : 'Mengkaile';
    const path = location.pathname;
    const productId = path.startsWith('/product/') ? path.slice('/product/'.length) : '';
    const matchedProduct = productId
      ? (INITIAL_PRODUCTS.find(p => p.id === productId) || (productId === ACCESSORY_PRODUCT.id ? ACCESSORY_PRODUCT : undefined))
      : undefined;
    let pageTitle = brand;
    const defaultDescription = language === 'cn'
      ? '萌开了家居源头工厂直营：1515–4080全系17色彩色铝型材按毫米切割打孔攻丝、铝制/镀锌/俄罗斯桦木海洋板洞洞板、八百库与3.0展示架3D在线轻定制、实时透明算价直发车间。'
      : language === 'jp'
        ? '萌开了家居（Mengkaile）工場直販：1515–4080全17色アルミ形材のミリ単位切断・穴あけ・タップ加工、ペグボード・ロシアンバーチ海洋板、3Dモジュール家具オンライン見積・注文。'
        : 'Mengkaile factory-direct custom aluminum profiles (1515–4080, 17 anodized & water-based colors), pegboards, Russian birch marine boards, and 3D parametric modular furniture.';
    let pageDescription = defaultDescription;
    if (matchedProduct) {
      pageTitle = `${matchedProduct.name[language]} · ${brand}`;
      pageDescription = `${matchedProduct.name[language]}：${matchedProduct.description[language]}`;
    } else if (path === '/') {
      pageTitle = language === 'cn'
        ? '萌开了家居 · 源头铝型材、洞洞板与模块化家居定制工厂'
        : language === 'jp'
          ? '萌开了家居 · アルミ形材・ペグボード・モジュール家具カスタム工場直販'
          : 'Mengkaile · Custom Aluminum Profiles, Pegboards & Modular Furniture';
    } else if (path === '/quick-quote') {
      pageTitle = `${TRANSLATIONS[language].quickQuote} · ${brand}`;
      pageDescription = language === 'cn'
        ? '萌开了快速报价表：支持铝型材、洞洞板、铝板、俄罗斯海洋板、相框与连接件批量填表，30秒实时算出含省份运费到手总价。'
        : language === 'jp'
          ? 'アルミ形材・ペグボード・海洋板・額縁・金具の寸法を一括入力し、送料込み総額をリアルタイム試算。'
          : 'Batch quick-quote calculator for custom aluminum profiles, pegboards, marine plywood, picture frames, and hardware with instant province shipping rates.';
    } else if (path === '/catalog') {
      pageTitle = language === 'cn' ? `2026 产品与价格画册 · ${brand}` : language === 'jp' ? `2026 製品・価格カタログ · ${brand}` : `2026 Product & Price Catalog · ${brand}`;
      pageDescription = language === 'cn'
        ? '浏览与下载萌开了家居 2026 全系公开产品与价格图册：25种铝型材截面、17色表面工艺、加工费标准、板材与配件透明单价。'
        : defaultDescription;
    } else if (path === '/diy-designer') {
      pageTitle = language === 'cn' ? `3D DIY 设计器 · ${brand}` : language === 'jp' ? `3D DIY デザイナー · ${brand}` : `3D DIY Designer · ${brand}`;
      pageDescription = language === 'cn'
        ? '萌开了在线 3D 铝型材与模块化家具设计器：支持轻定制滑块调尺寸配色与专业 CAD 打孔攻丝、导入导出 STEP/MayCAD/JSON，一键生成生产清单下单。'
        : defaultDescription;
    } else if (path === '/pegboard-cad') {
      pageTitle = language === 'cn' ? `洞洞板加工出图 · ${brand}` : language === 'jp' ? `ペグボード CAD 図面作成 · ${brand}` : `Pegboard CAD Drawings · ${brand}`;
      pageDescription = language === 'cn'
        ? '在线定制金属与海洋板洞洞板孔位排布、安装孔与背框，实时预览并导出 DWG / PDF 生产加工图纸。'
        : defaultDescription;
    } else if (path === '/cart') {
      pageTitle = `${TRANSLATIONS[language].cart} · ${brand}`;
    } else if (path === '/history') {
      pageTitle = `${TRANSLATIONS[language].history} · ${brand}`;
    } else if (path === '/login') {
      pageTitle = `${TRANSLATIONS[language].login} · ${brand}`;
    } else if (path === '/section/a-pillar-milling') {
      pageTitle = language === 'cn' ? `铝型材铣型 A 柱定制 · ${brand}` : language === 'jp' ? `Aピラーフライス加工カスタム · ${brand}` : `A-Pillar Milling · ${brand}`;
      pageDescription = language === 'cn'
        ? '萌开了铝型材 A 柱铣槽加工定制：窄面/加宽单双排铣型，支持 17 色阳极氧化与高定水性漆，在线快速报价直发车间。'
        : defaultDescription;
    }
    document.title = pageTitle;
    const upsertMeta = (selector: string, attrName: 'name' | 'property', attrValue: string, content: string) => {
      let el = document.querySelector(selector);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attrName, attrValue);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };
    upsertMeta('meta[name="description"]', 'name', 'description', pageDescription);
    upsertMeta('meta[property="og:title"]', 'property', 'og:title', pageTitle);
    upsertMeta('meta[property="og:description"]', 'property', 'og:description', pageDescription);
    upsertMeta('meta[property="og:locale"]', 'property', 'og:locale', language === 'cn' ? 'zh_CN' : language === 'jp' ? 'ja_JP' : 'en_US');
  }, [location.pathname, language]);
  return null;
};

// Keep separate complete-product quotes separate when reopening a mixed order.
const DesignerOrderLinks: React.FC<{ items: CartItem[]; language: Language; catalogOnly?: boolean }> = ({ items, language, catalogOnly }) => {
  const navigate = useNavigate();
  const groups = groupCartItems(items, true).filter(group => !catalogOnly || !group.project);
  return <>{groups.map(group => <button key={group.key}
    onClick={() => navigate('/diy-designer', { state: { designerCartRows: group.rows } })}
    className="max-w-full bg-blue-50 text-blue-700 px-3 py-2 rounded-xl text-xs font-black [overflow-wrap:anywhere]">
    {language === 'cn' ? '在设计器里查看 / 再次设计' : language === 'jp' ? 'デザイナーで開く' : 'Open in designer'}{group.project ? ' · ' + cartProjectName(group, language) : ''}
  </button>)}</>;
};

const shippingRequestError = (error: unknown, language: Language): string => {
  const failure = error as { status?: number; payload?: { reason?: string; error?: string } } | null;
  if (failure?.status !== 400) return '';
  const reason = failure.payload?.reason;
  if (reason !== 'shipping_address' && reason !== 'shipping_fee') return '';
  if (language === 'cn' && failure.payload?.error) return failure.payload.error;
  return reason === 'shipping_address'
    ? { cn: '请核对收货省市和详细地址。', en: 'Please check your shipping province and street address.', jp: '配送先の省・市と住所の詳細をご確認ください。' }[language]
    : { cn: '请核对配送方式和运费后重新提交订单。', en: 'Check the shipping method and fee, then resubmit the order.', jp: '配送方法と送料を確認し、注文を再送信してください。' }[language];
};

const UserProfile: React.FC<{
  user: User, 
  language: Language, 
  setUser: (u: User) => void, 
  onEditOrder: (o: Order) => void,
  onGoToPayment: (o: Order) => void,
}> = ({ user, language, setUser, onEditOrder, onGoToPayment }) => {
  const t = TRANSLATIONS[language];
  const [orders, setOrders] = useState<Order[]>([]);
  const [isEditingAddress, setIsEditingAddress] = useState<Address | null | 'new'>(null);
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [isGenerating, setIsGenerating] = useState<string | null>(null);
  const adminPrintRef = useRef<HTMLDivElement>(null);
  const [printOrder, setPrintOrder] = useState<Order | null>(null);
  const [printWithPrice, setPrintWithPrice] = useState(true);

  useEffect(() => {
    ApiService.getOrders(user.id).then(setOrders);
  }, [user.id]);

  const saveAddress = (addr: Address) => {
    if (!addr.recipient_name || !addr.phone || !addr.province || !addr.detail) {
      alert(notice(language, 'fillFields'));
      return;
    }
    if (isEditingAddress === 'new' && user.addresses.length >= 10) return alert(notice(language, 'addressLimit'));
    
    ApiService.saveUserAddress(user.id, addr)
      .then(({ user }) => {
        setUser(user);
        setIsEditingAddress(null);
      })
      .catch(err => {
        console.error("Failed to update address", err);
        alert(shippingRequestError(err, language) || notice(language, 'addressSave'));
      });
  };

  const deleteAddress = async (address: Address) => {
    const prompt = language === 'cn'
      ? `确定删除收货地址“${address.recipient_name} · ${address.phone}”吗？`
      : language === 'jp'
        ? `配送先「${address.recipient_name} · ${address.phone}」を削除しますか？`
        : `Delete shipping address “${address.recipient_name} · ${address.phone}”?`;
    if (!window.confirm(prompt)) return;
    try {
      const updatedUser = await ApiService.deleteAddress(address.id);
      if (updatedUser) setUser(updatedUser);
    } catch (error) {
      alert(notice(language, 'failed'));
    }
  };

  const deleteOrder = async (order: Order) => {
    if (order.status !== 'pending' && order.status !== 'cancelled') return;
    const prompt = language === 'cn'
      ? `确定永久删除订单“${order.orderNumber || order.id}”吗？此操作无法撤销。`
      : language === 'jp'
        ? `注文「${order.orderNumber || order.id}」を完全に削除しますか？元に戻せません。`
        : `Permanently delete order “${order.orderNumber || order.id}”? This cannot be undone.`;
    if (!window.confirm(prompt)) return;
    try {
      await ApiService.deleteOrder(order.id);
      setOrders((current) => current.filter((entry) => entry.id !== order.id));
    } catch (error) {
      alert(notice(language, 'failed'));
    }
  };

  const updatePass = () => {
    if (!oldPass || !newPass) {
      alert(language === 'cn' ? '请同时填写当前密码与新密码。' : language === 'jp' ? '現在のパスワードと新しいパスワードを入力してください。' : 'Please enter both your current password and new password.');
      return;
    }
    if (newPass.trim().length < 6) {
      alert(language === 'cn' ? '新密码长度至少为 6 位。' : language === 'jp' ? '新しいパスワードは6文字以上で入力してください。' : 'New password must be at least 6 characters.');
      return;
    }
    ApiService.changePassword(oldPass, newPass)
      .then(() => {
        alert(notice(language, 'passwordSaved'));
        setOldPass('');
        setNewPass('');
      })
      .catch((err: any) => {
        if (err?.status === 401) {
          alert(language === 'cn' ? '当前密码输入不正确，请重试。' : language === 'jp' ? '現在のパスワードが正しくありません。' : 'Current password is incorrect.');
        } else {
          alert(err?.message || notice(language, 'failed'));
        }
      });
  };

  const getOrderTotal = (order: Order) => {
    if (typeof order.total === 'number' && Number.isFinite(order.total)) {
      return order.total;
    }
    if (Array.isArray(order.items)) {
      return order.items.reduce((sum, item) => {
        const itemTotal = typeof item.totalPrice === 'number' && Number.isFinite(item.totalPrice) ? item.totalPrice : 0;
        return sum + itemTotal;
      }, 0);
    }
    return 0;
  };

  const downloadOrderPDF = async (o: Order, withPrice: boolean) => {
    setIsGenerating(o.id + (withPrice ? '_p' : '_np'));
    setPrintOrder(o);
    setPrintWithPrice(withPrice);
    await new Promise(r => setTimeout(r, 600));
    await exportToPDF(adminPrintRef.current, buildOrderPdfFilename({
      createdAt: o.date,
      userName: o.address?.recipient_name || user.name || user.id,
      amount: getOrderTotal(o),
      orderRef: o.orderNumber || o.id,
      withPrice,
    }));
    setIsGenerating(null);
  };

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-12">
      <ExportOverlay visible={!!isGenerating} message={t.exportOverlayMessage} warning={t.exportOverlayWarning} />
      <div style={{ position: 'absolute', top: -9999, left: -9999 }}>
        <div ref={adminPrintRef} className="w-[210mm]">
          {printOrder && (
            <FactorySheet 
              cart={printOrder.items || []} 
              user={user} 
              language={language} 
              orderRef={printOrder.orderNumber || printOrder.id} 
              dateStr={formatEast8Date(printOrder.date)} 
              showPrice={printWithPrice}
              address={printOrder.address}
              shippingMethod={printOrder.shippingMethod}
              shippingFee={printOrder.shippingFee}
              invoiceType={printOrder.invoiceType}
              invoiceFee={printOrder.invoiceFee}
              invoiceInfo={printOrder.invoiceInfo}
              include304Screws={
                typeof printOrder.include304Screws === 'boolean'
                  ? printOrder.include304Screws
                  : inferInclude304ScrewsByTotal(printOrder.items, printOrder.shippingFee || 0, getOrderTotal(printOrder) - (printOrder.invoiceFee || 0))
              }
              includeLabelService={!!printOrder.includeLabelService}
              labelFee={printOrder.labelFee}
              overlengthFee={printOrder.overlengthFee}
            />
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <h2 className="text-4xl font-black text-slate-900">
          {language === 'cn' ? `${user.name} 的个人中心` : language === 'jp' ? `${user.name} のマイページ` : `${user.name}'s Dashboard`}
        </h2>
        <div className="flex flex-wrap gap-2 bg-slate-100 p-2 rounded-2xl w-full sm:w-auto">
           <input type="password" placeholder={language === 'cn' ? '当前密码' : language === 'jp' ? '現在のパスワード' : 'Current password'} value={oldPass} onChange={e => setOldPass(e.target.value)} className="bg-white rounded-xl border border-slate-200 outline-none px-3 py-1.5 text-sm flex-1 sm:w-32 text-slate-700" />
           <input type="password" placeholder={t.newPassword} value={newPass} onChange={e => setNewPass(e.target.value)} className="bg-white rounded-xl border border-slate-200 outline-none px-3 py-1.5 text-sm flex-1 sm:w-32 text-slate-700" />
           <button onClick={updatePass} className="bg-slate-900 text-white px-4 py-1.5 rounded-xl text-xs font-black shadow-sm">{t.update}</button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-1 space-y-6">
           <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-100">
              <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-black text-slate-800 flex items-center gap-2"><MapPin className="w-5 h-5 text-blue-600"/> {t.shippingAddress}</h3>
                <button onClick={() => setIsEditingAddress('new')} className="text-blue-600 hover:underline text-xs font-bold">{t.addNew}</button>
              </div>
              <div className="space-y-4">
                 {user.addresses.map(a => (
                   <div key={a.id} className="p-5 border rounded-3xl bg-slate-50 relative group border-slate-200">
                      <div className="font-bold text-slate-800">{a.name}</div>
                      <div className="text-xs text-slate-500 mt-1">{a.phone}</div>
                      <div className="text-xs text-slate-500">{a.province} {a.detail}</div>
                      <div className="flex gap-4 mt-3">
                        <button onClick={() => setIsEditingAddress(a)} className="text-blue-600 text-[10px] font-black uppercase tracking-wider">{t.edit}</button>
                        <button onClick={() => deleteAddress(a)} className="text-red-500 text-[10px] font-black uppercase tracking-wider">{t.remove}</button>
                      </div>
                   </div>
                 ))}
                 {user.addresses.length === 0 && <p className="text-slate-400 text-sm italic py-4">{t.noAddress}</p>}
              </div>
           </div>
            <div id="invoice-section"><InvoiceInfoForm user={user} language={language} onSaved={setUser} /></div>
        </div>

        <div className="lg:col-span-2 space-y-6">
           <div className="bg-white p-8 rounded-3xl shadow-xl border border-slate-100">
              <h3 className="text-xl font-black text-slate-800 mb-6 flex items-center gap-2"><History className="w-5 h-5 text-blue-600"/> {t.orderHistory}</h3>
              <div className="space-y-4">
                 {orders.sort((a,b) => new Date(b.date).getTime() - new Date(a.date).getTime()).map(o => {
                   const statusMap: Record<string, { label: string, color: string, bg: string, border: string }> = {
                     pending: { label: t.statusPending, color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200' },
                     confirmed: { label: t.statusConfirmed, color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200' },
                     shipped: { label: t.statusShipped, color: 'text-purple-700', bg: 'bg-purple-50', border: 'border-purple-200' },
                     delivered: { label: t.statusDelivered, color: 'text-green-700', bg: 'bg-green-50', border: 'border-green-200' },
                     cancelled: { label: t.statusCancelled, color: 'text-red-700', bg: 'bg-red-50', border: 'border-red-200' },
                   };
                   const statusStyle = statusMap[o.status] || statusMap.pending;
                   const rawApiUrl = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
                   const isLocalApi = rawApiUrl && /^https?:\/\/(localhost|127\.0\.0\.1)/.test(rawApiUrl);
                   const isRemoteHost = window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1';
                   const apiBaseUrl = (isLocalApi && isRemoteHost) ? `${window.location.origin}/api` : (rawApiUrl || `${window.location.origin}/api`);
                   const pdfUrl = `${apiBaseUrl}/orders/${o.id}/pdf`;
                   
                   return (
                   <div key={o.id} className="p-6 border rounded-3xl hover:border-blue-200 transition-colors border-slate-100 bg-white">
                      <div className="flex flex-col justify-between gap-4">
                        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center">
                          <div>
                            <div className="text-xs text-slate-400 mb-1">{formatEast8DateTime(o.date)}</div>
                            <div className="font-black text-slate-800">Order #{o.orderNumber || o.id}</div>
                            <div className="text-lg font-black text-blue-600 mt-1">{getCurrency(language)}{getOrderTotal(o).toFixed(2)}</div>
                            {o.invoiceType && o.invoiceType !== 'none' && <div className="text-xs text-slate-500 mt-1">{invoiceLabel(o.invoiceType, language)} · +{getCurrency(language)}{(o.invoiceFee || 0).toFixed(2)}</div>}
                            <span className={`inline-block mt-2 text-[11px] font-black px-3 py-1 rounded-full border ${statusStyle.bg} ${statusStyle.color} ${statusStyle.border}`}>{statusStyle.label}</span>
                          </div>
                          <div className="flex flex-wrap gap-2 mt-4 sm:mt-0">
                             {user.role === 'admin' && (
                               <>
                                 <button disabled={!!isGenerating} onClick={() => downloadOrderPDF(o, true)} className="flex items-center gap-2 bg-blue-50 text-blue-600 px-3 py-2 rounded-xl text-xs font-black hover:bg-blue-100 transition-all border border-blue-100">
                                   <FileDown className="w-3 h-3"/> {isGenerating === o.id + '_p' ? '...' : t.downloadPdf}
                                 </button>
                                 <button disabled={!!isGenerating} onClick={() => downloadOrderPDF(o, false)} className="flex items-center gap-2 bg-orange-50 text-orange-600 px-3 py-2 rounded-xl text-xs font-black hover:bg-orange-100 transition-all border border-orange-100">
                                   <FileDown className="w-3 h-3"/> {isGenerating === o.id + '_np' ? '...' : t.downloadNoPrice}
                                 </button>
                               </>
                             )}
                             {/*<a href={pdfUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 bg-green-50 text-green-600 px-3 py-2 rounded-xl text-xs font-black hover:bg-green-100 transition-all border border-green-100">
                               <Eye className="w-3 h-3"/> {t.viewPdf}
                             </a>*/}
                             {o.status === 'pending' && (
                               <button
                                 onClick={() => onGoToPayment(o)}
                                 className="flex items-center gap-2 bg-emerald-50 text-emerald-700 px-3 py-2 rounded-xl text-xs font-black hover:bg-emerald-100 transition-all border border-emerald-200"
                               >
                                 {language === 'cn' ? '去支付' : language === 'jp' ? '支払いへ' : 'Pay Now'}
                               </button>
                             )}
                             <DesignerOrderLinks items={o.items} language={language} />
                             <button onClick={() => onEditOrder(o)} className="p-2.5 bg-slate-50 hover:bg-slate-100 text-slate-600 rounded-xl transition-colors border border-slate-200"><Edit2 className="w-4 h-4"/></button>
                             {(o.status === 'pending' || o.status === 'cancelled') && (
                               <button
                                 type="button"
                                 title={language === 'cn' ? '删除订单' : language === 'jp' ? '注文を削除' : 'Delete order'}
                                 onClick={() => deleteOrder(o)}
                                 className="p-2.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-xl transition-colors border border-red-200"
                               >
                                 <Trash2 className="w-4 h-4"/>
                               </button>
                             )}
                          </div>
                        </div>
                        
                        {/* Order Update Info - read-only status section */}
                        <div className="p-4 bg-gradient-to-r from-indigo-50 to-blue-50 rounded-2xl border border-indigo-100">
                           <h4 className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-3 flex items-center gap-1.5"><Info className="w-3 h-3"/> {t.orderUpdateInfo}</h4>
                           <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                             <div>
                               <span className="text-[10px] font-black text-slate-400 uppercase">{t.trackingNumber}</span>
                               <div className="text-sm font-bold text-slate-800 mt-0.5">
                                 {o.trackingNumber ? (
                                   <span className="bg-white px-3 py-1 rounded-lg border border-slate-200 inline-block">{o.trackingNumber}</span>
                                 ) : (
                                   <span className="text-slate-400 italic text-xs">{t.noTrackingYet}</span>
                                 )}
                               </div>
                             </div>
                             <div>
                               <span className="text-[10px] font-black text-slate-400 uppercase">{t.orderUpdatedAt}</span>
                               <div className="text-xs font-bold text-slate-600 mt-0.5">
                                 {o.updatedAt ? formatEast8DateTime(o.updatedAt) : '-'}
                               </div>
                             </div>
                             {o.adminMemo && (
                               <div className="sm:col-span-2">
                                 <span className="text-[10px] font-black text-slate-400 uppercase">{t.adminNote}</span>
                                 <div className="text-sm font-bold text-slate-700 mt-0.5 bg-white p-3 rounded-xl border border-slate-200 whitespace-pre-wrap">{o.adminMemo}</div>
                               </div>
                             )}
                           </div>
                        </div>

                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                           <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">{t.shippingAddress}</h4>
                           <div className="text-xs font-bold text-slate-700">
                             {o.address ? (
                               <>
                                 <div className="mb-1">{o.address.recipient_name} · {o.address.phone}</div>
                                 <div className="text-slate-500">{o.address.province} {o.address.detail}</div>
                               </>
                             ) : (
                               <div className="text-slate-400 italic">{language === 'cn' ? '未填写收货地址' : language === 'jp' ? '配送先未登録' : 'No address provided'}</div>
                             )}
                           </div>
                        </div>
                      </div>
                   </div>
                   );
                 })}
                 {orders.length === 0 && <p className="text-center py-20 text-slate-300 italic font-black">{t.noTransaction}</p>}
              </div>
           </div>
        </div>
      </div>

      {isEditingAddress && (
        <AddressModal 
          language={language} 
          address={isEditingAddress === 'new' ? undefined : isEditingAddress} 
          onClose={() => setIsEditingAddress(null)} 
          onSave={saveAddress} 
        />
      )}
    </div>
  );
};

// --- Catalog Component ---
const Catalog: React.FC<{ language: Language; user?: User | null }> = ({ language, user }) => {
  const t = TRANSLATIONS[language];
  const accessoryProduct = ACCESSORY_PRODUCT;
  return (
    <div className="max-w-7xl mx-auto px-6 py-12">
      <div className="mb-10 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* 产品与价格画册（左侧醒目入口） */}
        <Link
          to="/catalog"
          className="group relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 p-6 text-white shadow-2xl shadow-emerald-900/20 transition-all hover:-translate-y-1 hover:shadow-emerald-800/30 sm:p-8"
        >
          <div className="absolute -left-16 -top-20 h-64 w-64 rounded-full bg-emerald-400/20 blur-3xl transition group-hover:bg-emerald-300/30" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 shadow-inner">
                <BookOpen className="h-7 w-7 text-emerald-300" />
              </span>
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.28em] text-emerald-300">Product &amp; Price Catalog 2026</div>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                  {language === 'cn' ? '浏览 2026 产品与价格画册' : language === 'jp' ? '2026 製品・価格カタログを見る' : 'Browse the 2026 Product & Price Catalog'}
                </h2>
                <p className="mt-2 max-w-2xl text-sm font-medium leading-relaxed text-slate-300">
                  {language === 'cn'
                    ? '铝型材、洞洞板、铝板、海洋板与配件全系列产品与价格，可打印或保存为 PDF，也可下载离线 HTML。'
                    : language === 'jp'
                      ? 'プロファイル・ペグボード・アルミ板・マリンボード・金具の全製品と価格。PDF印刷・保存やオフラインHTMLのダウンロードも可能。'
                      : 'Full product line & prices for profiles, pegboards, aluminum plates, marine boards and hardware. Print or save as PDF, or download the offline HTML.'}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-2xl bg-emerald-600 px-5 py-3 text-sm font-black shadow-xl shadow-emerald-600/30 transition group-hover:bg-emerald-500 sm:self-center">
              {language === 'cn' ? '打开画册' : language === 'jp' ? 'カタログを開く' : 'Open catalog'}
              <ChevronRight className="h-4 w-4" />
            </span>
          </div>
        </Link>
        {/* 3D DIY 设计器（右侧醒目入口） */}
        <Link
          to="/diy-designer"
          target="_blank"
          rel="noopener noreferrer"
          className="group relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-6 text-white shadow-2xl shadow-slate-900/20 transition-all hover:-translate-y-1 hover:shadow-blue-900/30 sm:p-8"
        >
          <div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-blue-500/20 blur-3xl transition group-hover:bg-blue-400/30" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10 shadow-inner">
                <Settings className="h-7 w-7 text-blue-300" />
              </span>
              <div>
                <div className="text-[10px] font-black uppercase tracking-[0.28em] text-blue-300">Mengkaile 3D Workspace</div>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
                  {language === 'cn' ? '进入 3D DIY 设计器' : language === 'jp' ? '3D DIY デザイナーを開く' : 'Open the 3D DIY Designer'}
                </h2>
                <p className="mt-2 max-w-2xl text-sm font-medium leading-relaxed text-slate-300">
                  {language === 'cn'
                    ? '拖入铝型材、洞洞板、铝板、海洋板和配件，实时调整尺寸、孔位与颜色。'
                    : language === 'jp'
                      ? 'プロファイル、ペグボード、アルミ板、マリンボード、金具を3Dで組み立てます。'
                      : 'Build with profiles, pegboards, aluminum plates, marine boards and hardware in an interactive 3D workspace.'}
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-2xl bg-blue-600 px-5 py-3 text-sm font-black shadow-xl shadow-blue-600/30 transition group-hover:bg-blue-500 sm:self-center">
              {language === 'cn' ? '新窗口开始设计' : language === 'jp' ? '新しい画面で開く' : 'Open in new window'}
              <ExternalLink className="h-4 w-4" />
            </span>
          </div>
        </Link>
      </div>
      {/*<h2 className="text-5xl font-black text-slate-900 mb-12 tracking-tight">{t.catalog}</h2>*/}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
        {INITIAL_PRODUCTS.map(product => (
          <div key={product.id} id={product.id === 'p2' ? 'profile-products' : undefined} className="scroll-mt-28 flex flex-col bg-white rounded-[2.5rem] overflow-hidden shadow-xl border border-slate-100 hover:shadow-2xl transition-all duration-300 group">
            <div className="h-64 shrink-0 overflow-hidden relative">
              <img src={product.imageUrl || undefined} alt={product.name[language]} loading="lazy" decoding="async" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
              <div className="absolute top-6 left-6 bg-white/95 backdrop-blur px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest text-slate-800 shadow-xl">{PRODUCT_TYPE_BADGES[product.type]?.[language] || product.type}</div>
            </div>
            <div className="p-8 flex flex-1 flex-col">
              <h3 className="text-2xl font-semibold text-slate-900 mb-3">{product.name[language]}</h3>
              <p className="text-slate-500 text-sm mb-10 line-clamp-2 leading-relaxed">{product.description[language]}</p>
              <Link to={`/product/${product.id}`} className="mt-auto w-full bg-slate-900 text-white py-5 rounded-3xl font-black flex items-center justify-center gap-3 hover:bg-blue-600 transition-all shadow-xl shadow-slate-900/20 group-hover:-translate-y-1">
                {t.addToCart} <ChevronRight className="w-5 h-5" />
              </Link>
            </div>
          </div>
        ))}

        <div className="flex flex-col bg-white rounded-[2.5rem] overflow-hidden shadow-xl border border-slate-100 hover:shadow-2xl transition-all duration-300 group">
          <div className="h-64 shrink-0 overflow-hidden relative">
            <img src={accessoryProduct.imageUrl} alt={accessoryProduct.name[language]} loading="lazy" decoding="async" className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-1000" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
            <div className="absolute top-6 left-6 bg-white/95 backdrop-blur px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest text-slate-800 shadow-xl">{PRODUCT_TYPE_BADGES[ProductType.ACCESSORY][language]}</div>
          </div>
          <div className="p-8 flex flex-1 flex-col">
            <h3 className="text-2xl font-semibold text-slate-900 mb-3">{accessoryProduct.name[language]}</h3>
            <p className="text-slate-500 text-sm mb-10 line-clamp-2 leading-relaxed">{accessoryProduct.description[language]}</p>
            <Link to={`/product/${accessoryProduct.id}`} className="mt-auto w-full bg-slate-900 text-white py-5 rounded-3xl font-black flex items-center justify-center gap-3 hover:bg-blue-600 transition-all shadow-xl shadow-slate-900/20 group-hover:-translate-y-1">
              {t.addToCart} <ChevronRight className="w-5 h-5" />
            </Link>
          </div>
        </div>
        <APillarMillingCard language={language} user={user} />
        <StorefrontSectionCards language={language} />
      </div>


      {/* 快速报价（首页最底部） */}
      <Link to="/quick-quote" className="mt-12 group flex flex-col items-center justify-between gap-4 rounded-[2rem] border-2 border-dashed border-blue-200 ai-soft-surface px-6 py-8 text-center text-blue-700 shadow-lg shadow-blue-600/5 transition-all hover:-translate-y-1 hover:border-blue-400 hover:bg-blue-50 sm:flex-row sm:text-left">
        <div className="flex items-center gap-4">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-xl shadow-blue-600/25 transition group-hover:scale-105"><ChevronRight className="h-6 w-6" /></span>
          <div>
            <div className="text-[10px] uppercase tracking-widest text-blue-600">Fast pricing</div>
            <div className="mt-1 text-2xl font-black text-slate-900">{t.quickQuote}</div>
            <div className="mt-1 text-sm text-slate-600">{language === 'cn' ? '不进入设计器，直接按尺寸与数量估算价格' : language === 'jp' ? 'デザイナーを使わず、サイズと数量だけで価格を見積もる' : 'Estimate prices by dimensions & quantity without opening the designer'}</div>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-blue-600 text-white px-6 py-3 text-sm font-black shadow-xl shadow-blue-600/30 transition group-hover:bg-blue-500">
          {language === 'cn' ? '开始快速报价' : language === 'jp' ? '見積もりを開始' : 'Start quick quote'}
        </span>
      </Link>
    </div>
  );
};

//const AddressModal: React.FC<{
//  language: Language,
//  address?: Address,
//  onClose: () => void,
//  onSave: (addr: Address) => void
//}> = ({ language, address, onClose, onSave }) => {
//  const t = TRANSLATIONS[language];
//  const [formData, setFormData] = useState<Omit<Address, 'id'>>(
//    address ? { ...address } : { name: '', phone: '', province: '', detail: '', isDefault: false }
//  );
//
//  return (
//    <div className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
//      <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-md overflow-hidden border border-slate-200">
//        <div className="bg-slate-900 text-white p-6 flex justify-between items-center">
//          <h3 className="font-black text-xl">{address ? t.edit : t.addNew}</h3>
//          <button onClick={onClose} className="p-2 hover:bg-white/20 rounded-xl transition-colors"><X className="w-6 h-6" /></button>
//        </div>
//        <div className="p-10 space-y-6">
//           <div><label className="block text-xs font-black text-slate-400 uppercase mb-2 tracking-widest">{t.recipientName}</label><input type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} className="w-full border rounded-2xl px-4 py-4 outline-none focus:ring-4 focus:ring-blue-100 border-slate-200 bg-slate-50/50 font-bold text-slate-700" /></div>
//           <div><label className="block text-xs font-black text-slate-400 uppercase mb-2 tracking-widest">{t.phoneNumber}</label><input type="text" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} className="w-full border rounded-2xl px-4 py-4 outline-none focus:ring-4 focus:ring-blue-100 border-slate-200 bg-slate-50/50 font-bold text-slate-700" /></div>
//           <div><label className="block text-xs font-black text-slate-400 uppercase mb-2 tracking-widest">{t.provinceCity}</label><select value={formData.province} onChange={e => setFormData({...formData, province: e.target.value})} className="w-full border rounded-2xl px-4 py-4 outline-none bg-slate-50/50 focus:ring-4 focus:ring-blue-100 border-slate-200 font-bold cursor-pointer text-slate-700"><option value="">{t.selectProvince}</option>{Object.keys(SHIPPING_RATES).sort().map(p => <option key={p} value={p}>{p}</option>)}</select></div>
//           <div><label className="block text-xs font-black text-slate-400 uppercase mb-2 tracking-widest">{t.addressDetail}</label><textarea value={formData.detail} onChange={e => setFormData({...formData, detail: e.target.value})} rows={2} className="w-full border rounded-2xl px-4 py-4 outline-none focus:ring-4 focus:ring-blue-100 border-slate-200 bg-slate-50/50 font-bold text-slate-700" /></div>
//           <button onClick={() => onSave({ ...formData, id: address?.id || Math.random().toString(36).substr(2, 9) })} className="w-full bg-blue-600 text-white py-5 rounded-2xl font-black shadow-2xl shadow-blue-600/30 hover:bg-blue-700 transition-all uppercase tracking-widest">
//             {address ? t.edit : t.addNew}
//           </button>
//        </div>
//      </div>
//    </div>
//  );
//};

const AddressModal: React.FC<{
  language: Language,
  address?: Address,
  onClose: () => void,
  onSave: (addr: Address) => void
}> = ({ language, address, onClose, onSave }) => {
  const t = TRANSLATIONS[language];
  const [formData, setFormData] = useState<Omit<Address, 'id'>>(
    address ? { ...address } : { recipient_name: '', phone: '', province: '', detail: '', isDefault: false }
  );
  const [errors, setErrors] = useState<Partial<Record<keyof Omit<Address, 'id'>, string>>>({});
  const addressConflict = formData.province && formData.detail.trim() ? shippingAddressError(formData, language) : '';
  const detailError = addressConflict || errors.detail;

  const validateForm = (data = formData): boolean => {
    const newErrors: Partial<Record<keyof Omit<Address, 'id'>, string>> = {};

    if (!data.recipient_name.trim()) {
      newErrors.recipient_name = { cn: '请填写收件人姓名。', en: 'Enter the recipient’s name.', jp: '受取人のお名前を入力してください。' }[language];
    }
    
    if (!data.phone.trim()) {
      newErrors.phone = t.phoneRequired || '手机号码不能为空';
    } else if (!isValidShippingPhone(data.phone)) {
      newErrors.phone = t.phoneInvalid || '请输入11位手机号，虚拟号可选（例：13800138000-1234）';
    }
    
    if (!data.province) {
      newErrors.province = t.selectProvince;
    } else if (!data.detail.trim()) {
      newErrors.detail = shippingAddressError(data, language);
    }
    
    setErrors(newErrors);
    return !addressConflict && Object.keys(newErrors).length === 0;
  };

  const handleSave = () => {
    const normalizedData = {
      ...formData,
      phone: normalizeShippingPhone(formData.phone),
      detail: formData.detail.trim(),
    };
    setFormData(normalizedData);

    if (!validateForm(normalizedData)) {
      return; // 验证失败，不保存
    }
    
    onSave({ 
      ...normalizedData,
      id: address?.id || ''
    });
  };

  const handleInputChange = (field: keyof Omit<Address, 'id'>, value: string) => {
    setFormData({ ...formData, [field]: value });
    // 清除该字段的错误信息
    if (errors[field]) {
      setErrors({ ...errors, [field]: undefined });
    }
  };

  return (
    <div className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-md max-h-full overflow-y-auto overscroll-contain border border-slate-200">
        <div className="bg-slate-900 text-white p-6 flex justify-between items-center">
          <h3 className="font-black text-xl">{address ? t.edit : t.addNew}</h3>
          <button onClick={onClose} className="p-2 hover:bg-white/20 rounded-xl transition-colors"><X className="w-6 h-6" /></button>
        </div>
        <div className="p-6 space-y-5 sm:p-10 sm:space-y-6">
          {/* 收件人姓名 */}
          <div>
            <label className="block text-xs font-black text-slate-400 uppercase mb-2 tracking-widest">
              {t.recipientName}
              <span className="text-red-500 ml-1">*</span>
            </label>
            <input 
              type="text" 
              value={formData.recipient_name} 
              onChange={e => handleInputChange('recipient_name', e.target.value)} 
              className={`w-full border rounded-2xl px-4 py-4 outline-none focus:ring-4 focus:ring-blue-100 bg-slate-50/50 font-bold text-slate-700 ${
                errors.recipient_name ? 'border-red-300' : 'border-slate-200'
              }`}
            />
            {errors.recipient_name && <p className="text-red-500 text-xs mt-1">{errors.recipient_name}</p>}
          </div>
          
          {/* 手机号码 */}
          <div>
            <label className="block text-xs font-black text-slate-400 uppercase mb-2 tracking-widest">
              {t.phoneNumber}
              <span className="text-red-500 ml-1">*</span>
            </label>
            <input 
              type="tel" 
              inputMode="tel"
              autoComplete="tel"
              maxLength={16}
              placeholder={t.phonePlaceholder || '13800138000-1234'}
              value={formData.phone} 
              onChange={e => handleInputChange('phone', e.target.value)} 
              onBlur={() => handleInputChange('phone', normalizeShippingPhone(formData.phone))}
              className={`w-full border rounded-2xl px-4 py-4 outline-none focus:ring-4 focus:ring-blue-100 bg-slate-50/50 font-bold text-slate-700 ${
                errors.phone ? 'border-red-300' : 'border-slate-200'
              }`}
            />
            {errors.phone && <p className="text-red-500 text-xs mt-1">{errors.phone}</p>}
            {!errors.phone && <p className="text-slate-400 text-xs mt-2">{t.phoneFormatHint}</p>}
          </div>
          
          {/* 省份/城市 */}
          <div>
            <label className="block text-xs font-black text-slate-400 uppercase mb-2 tracking-widest">
              {t.provinceCity}
              <span className="text-red-500 ml-1">*</span>
            </label>
            <select 
              aria-label={t.provinceCity}
              value={formData.province} 
              onChange={e => handleInputChange('province', e.target.value)} 
              className={`w-full border rounded-2xl px-4 py-4 outline-none bg-slate-50/50 focus:ring-4 focus:ring-blue-100 font-bold cursor-pointer text-slate-700 ${
                errors.province ? 'border-red-300' : 'border-slate-200'
              }`}
            >
              <option value="">{t.selectProvince}</option>
              {Object.keys(SHIPPING_RATES).sort().map(p => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
            {errors.province && <p className="text-red-500 text-xs mt-1">{errors.province}</p>}
          </div>
          
          {/* 详细地址 */}
          <div>
            <label className="block text-xs font-black text-slate-400 uppercase mb-2 tracking-widest">
              {t.addressDetail}
              <span className="text-red-500 ml-1">*</span>
            </label>
            <textarea 
              aria-label={t.addressDetail}
              placeholder={{ cn: '请填写市、区县、街道和门牌号', en: 'City, district, street and building number', jp: '市、区・県、通り、番地を入力' }[language]}
              aria-invalid={!!detailError}
              aria-describedby={detailError ? 'shipping-detail-error' : undefined}
              value={formData.detail} 
              onChange={e => handleInputChange('detail', e.target.value)} 
              rows={2} 
              className={`w-full border rounded-2xl px-4 py-4 outline-none focus:ring-4 focus:ring-blue-100 bg-slate-50/50 font-bold text-slate-700 ${
                detailError ? 'border-red-300' : 'border-slate-200'
              }`}
            />
            {detailError && <p id="shipping-detail-error" role="alert" className="text-red-600 text-sm mt-1">{detailError}</p>}
          </div>
          
          {/* 默认地址选项（如果支持） */}
          {!address && (
            <div className="flex items-center">
              <input
                type="checkbox"
                id="defaultAddress"
                checked={formData.isDefault}
                onChange={e => setFormData({ ...formData, isDefault: e.target.checked })}
                className="w-5 h-5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <label htmlFor="defaultAddress" className="ml-2 text-sm font-medium text-slate-700">
                {{ cn: '设为默认地址', en: 'Set as default address', jp: '既定の配送先に設定' }[language]}
              </label>
            </div>
          )}
          
          {/* 保存按钮 */}
          <button 
            onClick={handleSave}
            disabled={!!addressConflict}
            className="w-full bg-blue-600 text-white py-5 rounded-2xl font-black shadow-2xl shadow-blue-600/30 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all uppercase tracking-widest"
          >
            {address ? t.edit : t.addNew}
          </button>
        </div>
      </div>
    </div>
  );
};

const getFinishedFurnitureParameterRows = (item: CartItem, language: Language) => {
  if (!isFinishedFurnitureCartItem(item)) return [];
  const config = (item.config || {}) as any;
  const summary = config.parametricSummary && typeof config.parametricSummary === 'object'
    ? config.parametricSummary
    : {};
  const source = String(config.finishedFurnitureSource || '');
  const text = {
    size: language === 'cn' ? '成品尺寸' : language === 'jp' ? '完成寸法' : 'Overall size',
    baseHeight: language === 'cn' ? '地柜高度' : language === 'jp' ? '下台高さ' : 'Base height',
    columns: language === 'cn' ? '列数' : language === 'jp' ? '列数' : 'Columns',
    layers: language === 'cn' ? '层数' : language === 'jp' ? '段数' : 'Layers',
    shelves: language === 'cn' ? '展示层板' : language === 'jp' ? '展示棚板' : 'Display shelves',
    drawers: language === 'cn' ? '抽屉' : language === 'jp' ? '引出し' : 'Drawers',
    opening: language === 'cn' ? '开口方向' : language === 'jp' ? '開口方向' : 'Opening face',
    openingShort: language === 'cn' ? '短边朝前' : language === 'jp' ? '短辺が前面' : 'Short side front',
    openingLong: language === 'cn' ? '长边朝前' : language === 'jp' ? '長辺が前面' : 'Long side front',
    profileColor: language === 'cn' ? '型材颜色' : language === 'jp' ? '形材カラー' : 'Profile color',
    boardColor: language === 'cn' ? '海洋板颜色' : language === 'jp' ? 'マリンボードカラー' : 'Marine-board color',
  };
  const rows: Array<{ label: string; value: string }> = [];
  const dimensionValues = source === 'display_rack_3_0'
    ? [summary.widthMm, summary.depthMm, summary.heightMm]
    : source === 'wardrobe'
      ? [summary.lengthMm, summary.widthMm, summary.heightMm]
      : [summary.lengthMm, summary.depthMm, summary.heightMm];
  if (dimensionValues.every((value) => Number.isFinite(Number(value)))) {
    rows.push({ label: text.size, value: `${dimensionValues.map((value) => Number(value)).join(' × ')}mm` });
  }
  if (Number.isFinite(Number(summary.baseCabinetHeightMm))) rows.push({ label: text.baseHeight, value: `${Number(summary.baseCabinetHeightMm)}mm` });
  if (summary.openingSide || Number.isFinite(Number(summary.openingWidthMm))) {
    const isLongOpening = isCalligraphyLongOpening(summary.openingSide, summary.openingWidthMm);
    const openingWidth = Number.isFinite(Number(summary.openingWidthMm))
      ? Number(summary.openingWidthMm)
      : (isLongOpening ? CALLIGRAPHY_BASKET_DEPTH_MM : CALLIGRAPHY_BASKET_WIDTH_MM);
    rows.push({
      label: text.opening,
      value: `${isLongOpening ? text.openingLong : text.openingShort} · ${openingWidth}mm`,
    });
  }
  if (source === 'wardrobe' && summary.frameOption) {
    if (summary.layout === 'corner') {
      const right = summary.returnSide === 'right';
      const bays = { cn: '列', en: 'bays', jp: '列' }[language];
      rows.push(
        { label: { cn: 'L 型主柜', en: 'L-shaped main unit', jp: 'L型主棚' }[language], value: `${summary.lengthMm} × ${summary.mainDepthMm} mm · ${summary.mainColumns} ${bays}` },
        { label: { cn: right ? '右转角柜' : '左转角柜', en: right ? 'Right return' : 'Left return', jp: right ? '右側棚' : '左側棚' }[language], value: `${summary.returnLengthMm} × ${summary.returnDepthMm} mm · ${summary.returnColumns} ${bays}` },
        summary.cornerConnection === 'shared'
          ? { label: { cn: '转角连接', en: 'Corner joint', jp: 'コーナー接合' }[language], value: { cn: '共用横梁和立柱', en: 'Shared rail and post', jp: '横桟と支柱を共用' }[language] }
          : { label: { cn: '装配缝', en: 'Assembly gap', jp: '隙間' }[language], value: `${summary.jointGapMm} mm` },
      );
      if (summary.shelfTopsMm) rows.push({ label: { cn: '中间层板高度', en: 'Shelf heights', jp: '中間棚板の高さ' }[language], value: summary.shelfTopsMm + ' mm' });
    }
    rows.push({ label: language === 'cn' ? '框架方案' : language === 'jp' ? 'フレーム構成' : 'Frame', value: String(summary.frameOption).replace('_', ' + ') });
    if (summary.edgeOption) rows.push({ label: language === 'cn' ? '前后封边' : language === 'jp' ? '前後の溝なし面' : 'Front/rear faces', value: summary.edgeOption === 'sealed' ? (language === 'cn' ? '封边' : language === 'jp' ? '溝なし' : 'Sealed') : (language === 'cn' ? '不封边' : language === 'jp' ? '溝あり' : 'Open grooves') });
    if (Number(summary.footCount) > 0) rows.push({ label: language === 'cn' ? '调整脚' : language === 'jp' ? '調整脚' : 'Feet', value: `M8 × ${summary.footCount}` });
    if (Number(summary.casterCount) > 0) rows.push({ label: language === 'cn' ? '轮子' : language === 'jp' ? 'キャスター' : 'Casters', value: `M8 × ${summary.casterCount}` });
    if ((summary.heightBasis === 'cabinet_without_casters' || summary.heightBasis === 'cabinet_without_base_accessories') && (Number(summary.casterCount) > 0 || Number(summary.footCount) > 0)) rows.push({ label: text.size, value: language === 'cn' ? '柜体尺寸不含底部配件高度' : language === 'jp' ? '底部パーツの高さを除く' : 'Dimensions exclude base accessories' });
  }
  if (Number.isFinite(Number(summary.columns))) rows.push({ label: text.columns, value: String(Number(summary.columns)) });
  if (Number.isFinite(Number(summary.layers))) rows.push({ label: text.layers, value: String(Number(summary.layers)) });
  if (Number.isFinite(Number(summary.storageLayers))) rows.push({ label: text.layers, value: String(Number(summary.storageLayers)) });
  if (Number.isFinite(Number(summary.upperLevels))) rows.push({ label: text.shelves, value: String(Number(summary.upperLevels)) });
  if (Number.isFinite(Number(summary.lowerLevels))) rows.push({ label: text.drawers, value: String(Number(summary.lowerLevels)) });
  if (summary.profileColorId) {
    rows.push({
      label: text.profileColor,
      value: String(summary[language === 'cn' ? 'profileColorNameCn' : language === 'en' ? 'profileColorNameEn' : 'profileColorNameJp'] || summary.profileColorNameCn || PROFILE_COLORS.find((color) => color.id === summary.profileColorId)?.name?.[language] || summary.profileColorId),
    });
    if (summary.surfaceProcess) rows.push({ label: language === 'cn' ? '上色工艺' : language === 'en' ? 'Surface process' : '表面処理', value: profileSnapshotFinishLabel({ surfaceProcess: String(summary.surfaceProcess), surfaceProcessName: String(summary.surfaceProcessName || ''), surfaceCutEnd: summary.surfaceCutEnd === 'colored' ? 'colored' : 'natural' }, language) });
  }
  if (summary.marineBoardColorId) {
    rows.push({
      label: text.boardColor,
      value: getMarineBoardOrderColorName(String(summary.marineBoardColorId), language),
    });
  }
  return rows;
};

const Cart: React.FC<{ 
  cart: CartItem[], 
  language: Language, 
  setCart: React.Dispatch<React.SetStateAction<CartItem[]>>,
  cartReady: boolean,
  user: User | null,
  updateUser: (u: User) => void,
  onSaveCartSuccess: (remainingItems?: CartItem[]) => void
}> = ({ cart, language, setCart, cartReady, user, updateUser, onSaveCartSuccess }) => {
  const t = TRANSLATIONS[language];
  const currency = getCurrency(language);
  const navigate = useNavigate();
  const location = useLocation();
  // showPreview state no longer needed — preview opens in new window
  const [isExporting, setIsExporting] = useState(false);
  const [pdfIncludePrice, setPdfIncludePrice] = useState(true);
  // The archived order PDF must carry the real order number, not a placeholder:
  // this ref is rendered into the offscreen sheet right before capture.
  const [pdfOrderRef, setPdfOrderRef] = useState('PREVIEW');
  const [pdfOrderItems, setPdfOrderItems] = useState<CartItem[]>();
  const [drawingReview, setDrawingReview] = useState<{ action: 'checkout' | 'save'; cart: CartItem[] }>();
  const [isSavingCart, setIsSavingCart] = useState(false);
  const [saveCartStatus, setSaveCartStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  
  // Read addressId from URL query params (set when editing an existing order)
  const searchParams = new URLSearchParams(location.search);
  const initialAddressId = searchParams.get('addressId');
  const editingOrderId = searchParams.get('editOrderId');

  // Partial item selection for checkout (newly added cart rows default to selected;
  // unchecked rows stay in the cart after partial checkout).
  const seenCartIdsRef = useRef<Set<string>>(new Set(cart.map((item) => item.id)));
  const [selectedCartIds, setSelectedCartIds] = useState<Set<string>>(
    () => new Set(cart.map((item) => item.id)),
  );
  const selectAllCheckboxRef = useRef<HTMLInputElement>(null);
  const currentCartIds = React.useMemo(() => cart.map((item) => item.id), [cart]);
  const reconciledSelection = React.useMemo(
    () => reconcileCartSelection(currentCartIds, selectedCartIds, seenCartIdsRef.current),
    [currentCartIds, selectedCartIds],
  );
  const effectiveSelectedIds = React.useMemo(
    () => (editingOrderId ? new Set(currentCartIds) : reconciledSelection.selectedIds),
    [editingOrderId, currentCartIds, reconciledSelection.selectedIds],
  );
  useEffect(() => {
    seenCartIdsRef.current = reconciledSelection.seenIds;
    if (reconciledSelection.changed) {
      setSelectedCartIds(reconciledSelection.selectedIds);
    }
  }, [reconciledSelection]);

  const { selectedCart: rawSelectedCart, remainingCart: rawRemainingCart } = React.useMemo(
    () => partitionCartBySelection(cart, effectiveSelectedIds),
    [cart, effectiveSelectedIds],
  );
  // Re-evaluate metal-board minimum-area pooling independently on the checked subset
  // and on the unchecked remainder so partial checkout cannot bypass 0.2m² / 0.3m² minimums.
  const selectedCart = React.useMemo(
    () => repriceMetalBoards(rawSelectedCart),
    [rawSelectedCart],
  );
  const remainingCart = React.useMemo(
    () => repriceMetalBoards(rawRemainingCart),
    [rawRemainingCart],
  );
  const repricedDisplayById = React.useMemo(() => {
    const map = new Map<string, CartItem>();
    for (const entry of selectedCart) map.set(entry.id, entry);
    for (const entry of remainingCart) map.set(entry.id, entry);
    return map;
  }, [selectedCart, remainingCart]);
  const allCartSelected = cart.length > 0 && selectedCart.length === cart.length;
  const partiallyCartSelected = selectedCart.length > 0 && selectedCart.length < cart.length;
  const selectedPieceCount = React.useMemo(
    () => selectedCart.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
    [selectedCart],
  );
  useEffect(() => {
    if (selectAllCheckboxRef.current) {
      selectAllCheckboxRef.current.indeterminate = partiallyCartSelected;
    }
  }, [partiallyCartSelected]);

  const toggleCartSelection = (targetIds: readonly string[], forceSelected?: boolean) => {
    if (editingOrderId) return;
    setSelectedCartIds((prev) => {
      const base = reconcileCartSelection(currentCartIds, prev, seenCartIdsRef.current).selectedIds;
      return toggleCartIdsSelection(base, targetIds, forceSelected);
    });
  };

  const boards = React.useMemo(() => orderPegboards(selectedCart), [selectedCart]);
  useEffect(() => {
    setDrawingReview(undefined);
  }, [selectedCart]);
  
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    initialAddressId || user?.addresses?.[0]?.id || null
  );
  const [isEditingAddress, setIsEditingAddress] = useState<Address | null | 'new'>(null);
  const [selectedCourier, setSelectedCourier] = useState<ShippingMethod | 'auto'>('auto');
  const { confirm: confirmDeletion, dialog: deletionDialog } = useDeleteConfirmation(language, cart);
  const [deletingAddressId, setDeletingAddressId] = useState<string | null>(null);
  const [addressDeleteError, setAddressDeleteError] = useState('');
  const [include304Screws, setInclude304Screws] = useState(false);
  const [includeLabelService, setIncludeLabelService] = useState(false);
  const invoiceDraftKey = 'mengkaile-invoice:' + (user?.id || 'guest') + ':' + (editingOrderId || 'cart');
  const readInvoiceDraft = (): InvoiceType => {
    try { return normalizeInvoiceType(sessionStorage.getItem(invoiceDraftKey) || searchParams.get('invoiceType')); }
    catch { return 'none'; }
  };
  const [invoiceType, setInvoiceType] = useState<InvoiceType>(readInvoiceDraft);
  const chooseInvoiceType = (type: InvoiceType) => {
    setInvoiceType(type);
    try { sessionStorage.setItem(invoiceDraftKey, type); } catch { /* This cart still retains the selection in memory. */ }
  };
  const clearInvoiceDraft = () => { try { sessionStorage.removeItem(invoiceDraftKey); } catch {} };
  const [orderInvoiceInfo, setOrderInvoiceInfo] = useState<InvoiceInfo | undefined>();
  const [invoiceLoading, setInvoiceLoading] = useState(!!editingOrderId);
  const [invoiceLoadError, setInvoiceLoadError] = useState('');
  useEffect(() => {
    let cancelled = false;
    setInvoiceType(readInvoiceDraft());
    setOrderInvoiceInfo(undefined);
    setInvoiceLoadError('');
    setInvoiceLoading(!!editingOrderId);
    if (editingOrderId) ApiService.getOrderById(editingOrderId).then(order => {
      if (!cancelled) {
        let draft: string | null = null;
        try { draft = sessionStorage.getItem(invoiceDraftKey); } catch {}
        setInvoiceType(draft ? normalizeInvoiceType(draft) : order.invoiceType || 'none');
        setOrderInvoiceInfo(order.invoiceInfo);
        setIncludeLabelService(!!order.includeLabelService);
        setInclude304Screws(typeof order.include304Screws === 'boolean' ? order.include304Screws
          : inferInclude304ScrewsByTotal(order.items, order.shippingFee || 0, order.total - (order.invoiceFee || 0) - (order.labelFee || 0)));
        const method = (Object.keys(SHIPPING_METHOD_NAMES) as ShippingMethod[])
          .find(key => Object.values(SHIPPING_METHOD_NAMES[key]).includes(order.shippingMethod || ''));
        if (method) setSelectedCourier(method);
      }
    }).catch(error => { if (!cancelled) setInvoiceLoadError(String(error.message || error)); })
      .finally(() => { if (!cancelled) setInvoiceLoading(false); });
    return () => { cancelled = true; };
  }, [editingOrderId, user?.id]);
  const invoiceInfo = orderInvoiceInfo ?? user?.invoiceInfo;
  const productionCart = React.useMemo(() => expandFinishedFurnitureCartItems(selectedCart), [selectedCart]);

  const printRef = useRef<HTMLDivElement>(null);
  const addresses = user?.addresses || [];
  const selectedAddress = addresses.find(a => a.id === selectedAddressId) || null;
  const selectedAddressError = selectedAddress ? shippingAddressError(selectedAddress, language) : '';

  useEffect(() => {
    if (!addresses.some(address => address.id === selectedAddressId)) {
      setSelectedAddressId(addresses.find(address => address.isDefault)?.id || addresses[0]?.id || null);
    }
  }, [addresses, selectedAddressId]);

  const handleDeleteAddress = async (address: Address) => {
    if (!user || deletingAddressId || !addresses.some(entry => entry.id === address.id)) return;
    const prompt = language === 'cn'
      ? `确定删除收货地址“${address.recipient_name} · ${address.phone}”吗？已生成订单中的地址不会改变。`
      : language === 'jp'
        ? `配送先「${address.recipient_name} · ${address.phone}」を削除しますか？作成済み注文の住所は変更されません。`
        : `Delete shipping address “${address.recipient_name} · ${address.phone}”? Existing orders will keep their address.`;
    if (!await confirmDeletion(prompt)) return;
    setDeletingAddressId(address.id);
    setAddressDeleteError('');
    try {
      const updatedUser = await ApiService.deleteAddress(address.id);
      // DELETE has succeeded even if the subsequent profile refresh is unavailable.
      updateUser(updatedUser || { ...user, addresses: addresses.filter(entry => entry.id !== address.id) });
      setIsEditingAddress(current => current && current !== 'new' && current.id === address.id ? null : current);
    } catch (error) {
      setAddressDeleteError(language === 'cn'
        ? '地址删除失败，请重试。'
        : language === 'jp' ? '住所を削除できませんでした。もう一度お試しください。' : 'Could not delete this address. Please try again.');
      console.error('Failed to delete cart address:', error);
    } finally {
      setDeletingAddressId(null);
    }
  };

  // Check if any profile item exceeds 1.4m (1500mm)
  const hasOverlength = productionCart.some(item => {
    if (item.product.type === ProductType.PROFILE) {
      const cfg = item.config as ProfileConfig;
      return cfg.length > 1500;
    }
    return false;
  });

  // Calculate total profile weight
  const totalProfileWeightKg = React.useMemo(() => {
    let w = 0;
    productionCart.forEach(item => {
      if (item.product.type === ProductType.PROFILE) {
        const cfg = item.config as ProfileConfig;
        const weightPerM = PROFILE_WEIGHTS[cfg.variantId!] || 0.6;
        w += weightPerM * (cfg.length / 1000) * item.quantity;
      }
    });
    return w;
  }, [productionCart]);

  const totalMarineBoardWeightKg = React.useMemo(
    () => productionCart.reduce((sum, item) => sum + marineBoardShippingWeightKg(item), 0),
    [productionCart]
  );

  const totalIronBoardWeightKg = React.useMemo(
    () => productionCart.reduce((sum, item) => sum + ironBoardShippingWeightKg(item), 0),
    [productionCart]
  );

  const totalItemAmount = React.useMemo(
    () => selectedCart.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0),
    [selectedCart]
  );

  const accessoryShippingWeightKg = React.useMemo(() => {
    const hasAccessory = productionCart.some(item => item.product.type === ProductType.ACCESSORY);
    return getAccessoryShippingWeightKg(user, hasAccessory, totalItemAmount);
  }, [productionCart, totalItemAmount, user]);

  const totalWeightKg = totalProfileWeightKg + totalMarineBoardWeightKg + totalIronBoardWeightKg + accessoryShippingWeightKg;

  // Calculate shipping fee for a given courier method
  const calcShippingForMethod = (method: ShippingMethod, province: string): { fee: number, overlength: number } => {
    // 到付: 运费为0，由收件人支付
    if (method === 'sf_collect') {
      return { fee: 0, overlength: 0 };
    }

    if (totalWeightKg <= 0) {
      return { fee: 0, overlength: 0 };
    }

    const roundedWeight = billableShippingKg(totalWeightKg);
    const overlength = (method === 'express' || method === 'standard' || method === 'sf') && hasOverlength ? 20 : 0;
    
    if (method === 'anneng') {
      // 安能: 15kg以内是首重价, 15kg以上每kg续重
      const rate = SHIPPING_RATES_AN[province] || { first: 50, next: 3 };
      if (roundedWeight <= 15) {
        return { fee: rate.first, overlength: 0 };
      } else {
        const extraKg = roundedWeight - 15;
        return { fee: rate.first + extraKg * rate.next, overlength: 0 };
      }
    } else if (method === 'sf') {
      // 顺丰: 首重1kg, 续重每kg
      const rate = SHIPPING_RATES_SF[province] || { first: 18, next: 5 };
      return { fee: rate.first + (roundedWeight - 1) * rate.next + overlength, overlength };
    } else if (method === 'express') {
      // 普通快递: 首重1kg, 续重每kg
      const rate = SHIPPING_RATES_EXPRESS[province] || { first: 8.4, next: 4 };
      return { fee: rate.first + (roundedWeight - 1) * rate.next + overlength, overlength };
    } else {
      // 德邦快递: 首重1kg, 续重每kg
      const rate = SHIPPING_RATES[province] || { first: 12, next: 5 };
      return { fee: rate.first + (roundedWeight - 1) * rate.next + overlength, overlength };
    }
  };

  const [estimateProvince, setEstimateProvince] = useState('上海');
  const effectiveShippingProvince = selectedAddress?.province || estimateProvince;

  // Calculate all shipping fees (from selected address or guest province preview)
  const shippingOptions = React.useMemo(() => {
    if (!effectiveShippingProvince) return { express: { fee: 0, overlength: 0 }, standard: { fee: 0, overlength: 0 }, sf: { fee: 0, overlength: 0 }, anneng: { fee: 0, overlength: 0 }, sf_collect: { fee: 0, overlength: 0 }, cheapest: 'express' as ShippingMethod };
    const province = effectiveShippingProvince;
    const exp = calcShippingForMethod('express', province);
    const std = calcShippingForMethod('standard', province);
    const sf = calcShippingForMethod('sf', province);
    const an = calcShippingForMethod('anneng', province);
    const sfc = calcShippingForMethod('sf_collect', province);
    const cheapest: ShippingMethod = exp.fee <= std.fee && exp.fee <= sf.fee && exp.fee <= an.fee ? 'express' : std.fee <= sf.fee && std.fee <= an.fee ? 'standard' : sf.fee <= an.fee ? 'sf' : 'anneng';
    return { express: exp, standard: std, sf, anneng: an, sf_collect: sfc, cheapest };
  }, [effectiveShippingProvince, totalWeightKg, hasOverlength]);

  const activeCourier: ShippingMethod = selectedCourier === 'auto' ? shippingOptions.cheapest : selectedCourier;
  const activeShipping = shippingOptions[activeCourier];
  const diyScrewCartRows = React.useMemo(() => diyScrewFulfillmentRows(productionCart), [productionCart]);
  const hasDiyScrewCartRows = diyScrewCartRows.length > 0;
  const { purchased: diyScrewPurchaseCount, note: screwPackingNote } = diyScrewPackingSummary(diyScrewCartRows, language);
  useEffect(() => {
    if (hasDiyScrewCartRows && include304Screws) setInclude304Screws(false);
  }, [hasDiyScrewCartRows, include304Screws]);
  const screwPlan = React.useMemo(
    () => calculateScrewPlan(productionCart, include304Screws && !hasDiyScrewCartRows),
    [productionCart, include304Screws, hasDiyScrewCartRows],
  );
  const screwFee = screwPlan.totalFee;
  const labelProfileCount = React.useMemo(
    () => productionCart.reduce((sum, item) => sum + (item.product.type === ProductType.PROFILE ? (Number(item.quantity) || 0) : 0), 0),
    [productionCart]
  );
  const labelFee = includeLabelService ? labelProfileCount : 0;

  const calculateTotal = () => {
    if (selectedCart.length === 0) {
      return { base: 0, ship: 0, overlength: 0, total: 0, invoiceFee: 0, invoiceRate: 0 };
    }
    const base = selectedCart.reduce((acc, i) => acc + i.totalPrice, 0);
    return { base, ship: activeShipping.fee, overlength: activeShipping.overlength, ...calculateInvoice(base + activeShipping.fee + screwFee + labelFee, invoiceType) };
  };

  const { base: baseTotal, ship: shippingFee, overlength: overlengthFee, total: finalTotal, invoiceFee, invoiceRate } = calculateTotal();

  const submitOrder = (reviewed?: ReviewedOrder, remainingCartItems?: CartItem[]) => {
    if (!user?.id || !selectedAddress) throw new Error(notice(language, 'selectAddress'));
    const orderItems = reviewed?.items ?? selectedCart;
    if (!orderItems.length) {
      throw new Error(language === 'cn' ? '请先勾选要结算的商品。' : language === 'jp' ? '決済する商品を選択してください。' : 'Please select at least one item to checkout.');
    }
    const pendingOrder: Order = {
      id: editingOrderId || Math.random().toString(36).substr(2, 6).toUpperCase(),
      date: new Date().toISOString(),
      items: orderItems.map(item => item.product.type === ProductType.PROFILE
        ? { ...item, config: { ...item.config, labelService: includeLabelService } }
        : item),
      total: finalTotal,
      shippingFee,
      invoiceType, invoiceFee, invoiceRate, invoiceInfo,
      screwFee,
      include304Screws,
      labelFee,
      includeLabelService,
      overlengthFee,
      shippingMethod: SHIPPING_METHOD_NAMES[activeCourier][language],
      status: 'pending',
      userId: user.id,
      address: selectedAddress,
    };

    return editingOrderId
      ? ApiService.updatePendingOrder(editingOrderId, pendingOrder, reviewed?.drawings)
      : ApiService.createOrder(pendingOrder, reviewed?.drawings, remainingCartItems);
  };

  const handleSaveCart = async (reviewed?: ReviewedOrder) => {
    if (!selectedCart.length) return;
    if (!user?.id) {
      alert(language === 'cn'
        ? '请先登录后再保存购物车。'
        : language === 'jp'
          ? 'カートを保存するにはログインしてください。'
          : 'Please login before saving your cart.');
      navigate('/login?redirect=/cart');
      return;
    }

    if (!selectedAddress) return alert(notice(language, 'selectAddress'));
    if (selectedAddressError) return setIsEditingAddress(selectedAddress);
    if (boards.length && !reviewed) {
      setDrawingReview({ action: 'save', cart: selectedCart });
      return;
    }
    const checkedOutIds = new Set((reviewed?.items ?? selectedCart).map((item) => item.id));
    const nextRemainingCart = editingOrderId
      ? []
      : repriceMetalBoards(cart.filter((item) => !checkedOutIds.has(item.id)));
    setIsSavingCart(true);
    setSaveCartStatus('idle');
    try {
      await submitOrder(reviewed, editingOrderId ? undefined : nextRemainingCart);
      // Once saved, a failed cart cleanup must not prompt a duplicate order.
      try {
        await ApiService.syncCart(nextRemainingCart);
        onSaveCartSuccess(nextRemainingCart);
      } catch (syncError) {
        console.warn('Retrying cart update after saving order:', syncError);
        setCart(nextRemainingCart);
      }
      clearInvoiceDraft();
      setSaveCartStatus('saved');
    } catch (error) {
      console.error('Manual cart save failed:', error);
      const message = String((error as any)?.message || '');
      const shippingError = shippingRequestError(error, language);
      if (shippingError) alert(shippingError);
      else if (reviewed && (error as any)?.status === 400 && message) alert(message);
      setSaveCartStatus('error');
    } finally {
      setIsSavingCart(false);
    }
  };

  const handleGeneratePDF = async (includePrice: boolean = true, returnBase64: boolean = false, orderRefOverride?: string) => {
    if (!returnBase64) setIsExporting(true);
    try {
      const resolvedOrderRef = orderRefOverride
        || Math.random().toString(36).substr(2, 6).toUpperCase();
      setPdfIncludePrice(includePrice);
      setPdfOrderRef(resolvedOrderRef);
      await new Promise(r => setTimeout(r, 600));
      const filename = buildOrderPdfFilename({
        createdAt: new Date(),
        userName: selectedAddress?.recipient_name || user?.name || user?.id,
        amount: finalTotal,
        orderRef: resolvedOrderRef,
        withPrice: includePrice,
      });
      const pdfBase64 = await exportToPDF(printRef.current, filename, { returnBase64 });
      return { pdfBase64, filename };
    } catch (error) {
      if (returnBase64) throw error;
      console.error('PDF export failed', error);
      alert(notice(language, 'pdfFailed'));
    } finally {
      if (!returnBase64) setIsExporting(false);
    }
  };

  const handleCheckout = async (reviewed?: ReviewedOrder) => {
    if (!selectedCart.length) {
      return alert(language === 'cn' ? '请先勾选要结算的商品。' : language === 'jp' ? '決済する商品を選択してください。' : 'Please select at least one item to checkout.');
    }
    if (!user) {
      alert(notice(language, 'loginCheckout'));
      return navigate('/login?redirect=/cart');
    }
    if (!selectedAddress) return alert(notice(language, 'selectAddress'));
    if (selectedAddressError) return setIsEditingAddress(selectedAddress);
    if (boards.length && !reviewed) {
      setDrawingReview({ action: 'checkout', cart: selectedCart });
      return;
    }
    const checkedOutIds = new Set((reviewed?.items ?? selectedCart).map((item) => item.id));
    const nextRemainingCart = editingOrderId
      ? []
      : repriceMetalBoards(cart.filter((item) => !checkedOutIds.has(item.id)));
    
    setIsExporting(true);
    try {
      const createdOrder = await submitOrder(reviewed, editingOrderId ? undefined : nextRemainingCart);
      // Immediately persist the remaining unchecked items locally before slow PDF rendering
      // so closing/refreshing the tab during PDF export never loses remaining cart items.
      if (nextRemainingCart.length > 0) {
        writeCachedArray(getCacheKey(CART_CACHE_PREFIX, user.id), nextRemainingCart);
      }
      setPdfOrderItems(createdOrder.items);
      clearInvoiceDraft();
      const orderRefForPdf = createdOrder?.orderNumber || createdOrder?.id;
      try {
        const withPricePdf = await handleGeneratePDF(true, true, orderRefForPdf);
        const noPricePdf = await handleGeneratePDF(false, true, orderRefForPdf);
        if (createdOrder?.id) {
          if (withPricePdf?.pdfBase64) {
            await ApiService.uploadOrderPdf(createdOrder.id, withPricePdf.pdfBase64, withPricePdf.filename, 'with_price');
          }
          if (noPricePdf?.pdfBase64) {
            await ApiService.uploadOrderPdf(createdOrder.id, noPricePdf.pdfBase64, noPricePdf.filename, 'without_price');
          }
        }
      } catch (pdfError) {
        // The order (including its DWG/PDF pairs) was already committed.
        console.error('Order sheet upload failed after checkout:', pdfError);
        alert({
          cn: '订单已保存，但订单汇总 PDF 上传失败。请勿重复下单，可在订单历史中重新下载。',
          en: 'Order saved. The summary PDF upload failed. Download it from order history instead of placing a duplicate order.',
          jp: '注文は保存されました。注文明細 PDF の送信に失敗しました。再注文せず、注文履歴からダウンロードしてください。',
        }[language]);
      }

      if (nextRemainingCart.length === 0) {
        try {
          await ApiService.clearCart();
          await ApiService.syncCart([]);
          onSaveCartSuccess([]);
          removeCachedArray(getCacheKey(CART_CACHE_PREFIX, user.id));
          removeCachedArray(getCacheKey(DRAFT_CACHE_PREFIX, user.id));
        } catch (syncErr) {
          console.warn('Cart clear sync failed after checkout:', syncErr);
          onSaveCartSuccess([]);
          removeCachedArray(getCacheKey(CART_CACHE_PREFIX, user.id));
          removeCachedArray(getCacheKey(DRAFT_CACHE_PREFIX, user.id));
        }
      } else {
        try {
          await ApiService.syncCart(nextRemainingCart);
          onSaveCartSuccess(nextRemainingCart);
        } catch (syncErr) {
          console.warn('Partial cart sync failed after checkout:', syncErr);
          // Server already received remaining_cart_items atomically in createOrder,
          // but mark local cart pending so any transient failure retries cleanly.
          setCart(nextRemainingCart);
        }
      }
      navigate(`/payment/${createdOrder.id}`, { state: { order: createdOrder } });
    } catch (e) {
      console.error(e);
      alert(shippingRequestError(e, language) ||
        (reviewed && (e as any)?.status === 400 && e instanceof Error ? e.message : notice(language, 'checkoutFailed')));
    } finally {
      setPdfOrderItems(undefined);
      setIsExporting(false);
    }
  };

  const handleAddNewAddress = () => {
    if (!user) {
       alert(notice(language, 'registerAddress'));
       return navigate('/login?redirect=/cart');
    }
    setIsEditingAddress('new');
  };

  const clearCartLabel = { cn: '清空购物车', en: 'Clear cart', jp: 'カートを空にする' }[language];
  const clearDisabled = !cartReady || isSavingCart || isExporting || Boolean(drawingReview);
  const handleClearCart = async () => {
    if (clearDisabled || !cart.length) return;
    const quantity = cart.reduce((sum, item) => sum + Number(item.quantity), 0);
    const message = {
      cn: `将移除全部 ${cart.length} 项商品，共 ${quantity} 件。清空后无法撤销。\n已保存的订单和设计草稿不受影响。`,
      en: `This will remove ${cart.length} cart ${cart.length === 1 ? 'entry' : 'entries'} (${quantity} ${quantity === 1 ? 'item' : 'items'} in total). You cannot undo this.\nSaved orders and design drafts will be kept.`,
      jp: `カート内の全 ${cart.length} 項目（合計 ${quantity} 点）を削除します。この操作は取り消せません。\n保存済みの注文とデザインの下書きは残ります。`,
    }[language];
    const confirmed = await confirmDeletion(message, {
      title: { cn: '清空购物车？', en: 'Clear cart?', jp: 'カートを空にしますか？' }[language],
      action: { cn: '确认清空', en: 'Clear cart', jp: '空にする' }[language],
    });
    if (!confirmed) return;

    // Use the same local cache and ordered cloud sync as individual removals.
    setSaveCartStatus('idle');
    setCart(current => current === cart ? [] : current);
    if (editingOrderId) navigate('/cart', { replace: true });
  };

  const removeProject = async (group: CartGroup) => {
    if (clearDisabled) return;
    const name = cartProjectName(group, language);
    if (!await confirmDeletion({
      cn: `从购物车移除“${name}”的全部 ${group.rows.length} 项明细？已保存的设计项目不会被删除。`,
      en: `Remove all ${group.rows.length} lines for “${name}” from your cart? Your saved project will be kept.`,
      jp: `「${name}」の全 ${group.rows.length} 項目をカートから削除しますか？保存済みのデザインは残ります。`,
    }[language], {
      title: { cn: '移出购物车？', en: 'Remove from cart?', jp: 'カートから削除しますか？' }[language],
      action: { cn: '确认移出', en: 'Remove', jp: '削除' }[language],
    })) return;
    const removing = new Set(group.rows);
    setSaveCartStatus('idle');
    setCart(current => current === cart ? current.filter(row => !removing.has(row)) : current);
    if (editingOrderId && removing.size === cart.length) navigate('/cart', { replace: true });
  };

  const updateCartItemQuantity = (itemId: string, newQty: number) => {
    setCart(cart.map(item => {
      if (item.id === itemId) {
        const qty = Math.max(1, newQty);
        if (item.product.type === ProductType.ACCESSORY) {
          return repriceAccessoryCartItem(item, qty, language, user?.membershipLevel);
        }
        const unitPrice = item.config?.unitPrice || (item.totalPrice / item.quantity);
        return {
          ...item,
          quantity: qty,
          config: scaleAccessoryKitConfig(item.config, qty / item.quantity),
          totalPrice: parseFloat((unitPrice * qty).toFixed(2))
        };
      }
      return item;
    }));
  };

  const updateAccessoryItemOptions = (
    itemId: string,
    options: Parameters<typeof repriceAccessoryCartItem>[4],
  ) => {
    setCart(cart.map(item => (
      item.id === itemId
        ? repriceAccessoryCartItem(item, item.quantity, language, user?.membershipLevel, options)
        : item
    )));
  };

  if (cart.length === 0) return (
    <div className="max-w-4xl mx-auto p-20 text-center my-20 bg-white rounded-[3rem] border border-slate-100 shadow-2xl">
      <div className="w-24 h-24 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-8">
        <ShoppingCart className="w-12 h-12 text-slate-200" />
      </div>
      <h2 className="text-4xl font-black text-slate-800 mb-3">{t.emptyCart}</h2>
      <p className="text-slate-500 mb-12 text-lg">{t.buildProject}</p>

      {saveCartStatus === 'saved' && (
        <p className="text-sm text-emerald-600 font-black mb-5">{t.cartSaved}</p>
      )}
      <div className="flex flex-wrap gap-3 justify-center">
        <Link to="/" className="bg-slate-900 text-white px-8 py-4 rounded-3xl font-black hover:bg-blue-600 transition-all inline-flex items-center gap-3 shadow-xl shadow-slate-900/10">
          {t.startShopping} <ArrowLeft className="w-5 h-5 rotate-180" />
        </Link>
      </div>
    </div>
  );

  return (
    <div data-numeric-scope className="max-w-6xl mx-auto p-6 relative">
      <ExportOverlay visible={isExporting} message={t.exportOverlayMessage} warning={t.exportOverlayWarning} />
      {drawingReview && <PegboardOrderReview cart={drawingReview.cart} boards={boards} language={language}
        action={drawingReview.action} onCancel={() => setDrawingReview(undefined)}
        onConfirm={reviewed => {
          setDrawingReview(undefined);
          if (drawingReview.action === 'save') void handleSaveCart(reviewed);
          else void handleCheckout(reviewed);
        }} />}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 sm:mb-10">
        <h2 className="text-3xl font-black text-slate-900 tracking-tight sm:text-5xl">{t.cart}</h2>
        <button type="button" data-testid="clear-cart" disabled={clearDisabled} onClick={handleClearCart}
          title={!cartReady ? { cn: '同步购物车后可清空', en: 'Available after cart sync', jp: 'カート同期後に操作できます' }[language] : undefined}
          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-bold text-red-600 transition-colors hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50">
          <Trash2 className="h-4 w-4" aria-hidden="true" />{clearCartLabel}
        </button>
      </div>
      
      <div style={{ position: 'absolute', top: -9999, left: -9999, pointerEvents: 'none' }}>
        <div ref={printRef} className="w-[210mm] bg-white">
          <FactorySheet 
            cart={pdfOrderItems ?? selectedCart}
            user={user} 
            language={language} 
            orderRef={pdfOrderRef} 
            dateStr={formatEast8Date(new Date())} 
            showPrice={pdfIncludePrice}
            address={selectedAddress || undefined}
            shippingMethod={SHIPPING_METHOD_NAMES[activeCourier][language]}
            shippingFee={shippingFee}
            invoiceType={invoiceType}
            invoiceFee={invoiceFee}
            invoiceInfo={invoiceInfo}
            include304Screws={include304Screws}
            includeLabelService={includeLabelService}
            labelFee={labelFee}
            overlengthFee={overlengthFee}
          />
        </div>
      </div>

      {deletionDialog}
      {/* Preview now opens in a new window via openFactorySheetPreview */}
      
      {isEditingAddress && (
        <AddressModal 
          language={language} 
          address={isEditingAddress === 'new' ? undefined : isEditingAddress} 
          onClose={() => setIsEditingAddress(null)} 
          onSave={(a) => {
            if (!user) return alert(notice(language, 'registerAddress'));
            ApiService.saveUserAddress(user.id, a)
              .then(({ user, addressId }) => {
                updateUser(user);
                setSelectedAddressId(addressId);
                setIsEditingAddress(null);
              })
              .catch(err => {
                console.error("Failed to update address in Cart", err);
                alert(shippingRequestError(err, language) || notice(language, 'addressSave'));
              });
          }} 
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-10">
        <div className="lg:col-span-2 space-y-8">
          <div className="flex justify-between items-center bg-white p-5 rounded-[2rem] shadow-xl border border-slate-100">
            <Link to="/" className="flex items-center gap-2 text-blue-600 font-black px-5 py-3 rounded-2xl hover:bg-blue-50 transition-all text-sm"><ArrowLeft className="w-4 h-4"/> {language === 'cn' ? '返回添加其他材料' : language === 'jp' ? '戻って他の材料を追加' : 'Back to add other materials'}</Link>
            <div className="flex gap-2">
              <NumericActionButton disabled={selectedCart.length === 0} onClick={() => openFactorySheetPreview({ cart: selectedCart, user, language, showPrice: true, address: selectedAddress || undefined, shippingMethod: SHIPPING_METHOD_NAMES[activeCourier][language], shippingFee, invoiceType, invoiceFee, invoiceInfo, include304Screws, includeLabelService, labelFee, overlengthFee })} className="flex items-center gap-2 text-slate-700 font-bold px-5 py-3 rounded-2xl border border-slate-200 hover:bg-slate-50 transition-all text-sm disabled:cursor-not-allowed disabled:opacity-50"><Eye className="w-4 h-4"/> {t.preview}</NumericActionButton>
              {user?.role === 'admin' && (
                <NumericActionButton disabled={isExporting || selectedCart.length === 0} onClick={() => handleGeneratePDF(false)} className="flex items-center gap-2 text-orange-600 font-bold px-5 py-3 rounded-2xl border border-orange-100 bg-orange-50 hover:bg-orange-100 transition-all text-sm disabled:cursor-not-allowed disabled:opacity-50"><FileDown className="w-4 h-4"/> {t.downloadNoPrice}</NumericActionButton>
              )}
            </div>
          </div>

          <div className="bg-white p-10 rounded-[2.5rem] border border-slate-100 shadow-2xl">
             <div className="flex justify-between items-center mb-8">
               <h3 className="text-2xl font-black flex items-center gap-3 text-slate-800"><MapPin className="w-7 h-7 text-blue-600"/>{t.shippingAddress}</h3>
               <button onClick={handleAddNewAddress} disabled={Boolean(deletingAddressId)} className="bg-blue-50 text-blue-600 px-4 py-2 rounded-xl text-sm font-black hover:bg-blue-100 transition-all disabled:opacity-50">{t.addNew}</button>
             </div>
             {addressDeleteError && <p role="alert" className="mb-4 text-sm font-bold text-red-600">{addressDeleteError}</p>}
             <div className="space-y-4">
               {addresses.map(addr => (
                 <div key={addr.id} onClick={() => setSelectedAddressId(addr.id)} className={`p-6 rounded-[2rem] border-2 cursor-pointer relative group transition-all duration-300 ${selectedAddressId === addr.id ? 'border-blue-500 bg-blue-50/50 shadow-lg shadow-blue-500/10' : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50'}`}>
                   {selectedAddressId === addr.id && <div className="absolute top-6 right-6 bg-blue-600 p-1.5 rounded-full text-white shadow-xl animate-in zoom-in"><CheckCircle className="w-5 h-5"/></div>}
                   <div className="font-black text-slate-900 text-xl mb-1">{addr.recipient_name} · {addr.phone}</div>
                   <div className="text-sm text-slate-500 leading-relaxed">{addr.province} {addr.detail}</div>
                   {selectedAddressId === addr.id && selectedAddressError && (
                     <p role="alert" className="mt-2 text-sm font-bold text-red-700">{selectedAddressError}</p>
                   )}
                   <div className="mt-4 flex flex-wrap gap-2">
                     <button type="button" disabled={Boolean(deletingAddressId)} onClick={(e) => { e.stopPropagation(); setIsEditingAddress(addr); }} className="flex items-center gap-1.5 text-xs font-black text-blue-600 bg-white border border-blue-100 px-3 py-1.5 rounded-xl hover:bg-blue-600 hover:text-white transition-all disabled:opacity-50"><Pencil className="w-3 h-3"/>{t.edit}</button>
                     <button type="button" data-testid={`cart-delete-address-${addr.id}`} disabled={Boolean(deletingAddressId)} aria-busy={deletingAddressId === addr.id} onClick={(e) => { e.stopPropagation(); void handleDeleteAddress(addr); }} className="flex items-center gap-1.5 text-xs font-black text-red-600 bg-white border border-red-100 px-3 py-1.5 rounded-xl hover:bg-red-600 hover:text-white transition-all disabled:cursor-wait disabled:opacity-50"><Trash2 className="w-3 h-3"/>{t.remove}</button>
                   </div>
                 </div>
               ))}
               {addresses.length === 0 && <p className="text-slate-400 italic text-sm text-center py-6 bg-slate-50 rounded-3xl">{t.noAddress}{language === 'cn' ? '，' : '. '}{t.addNewAddress}</p>}
             </div>
          </div>

          <div className="space-y-6">
            {!editingOrderId && (
              <div
                data-testid="cart-selection-bar"
                className="flex flex-wrap items-center justify-between gap-3 rounded-[2rem] border border-slate-200 bg-white px-6 py-4 shadow-lg"
              >
                <label className="inline-flex cursor-pointer items-center gap-3 text-sm font-black text-slate-900">
                  <input
                    ref={selectAllCheckboxRef}
                    type="checkbox"
                    data-testid="cart-select-all"
                    checked={allCartSelected}
                    disabled={clearDisabled}
                    onChange={(e) => toggleCartSelection(currentCartIds, e.target.checked)}
                    className="h-5 w-5 cursor-pointer rounded border-slate-300 text-blue-600 focus:ring-blue-500 disabled:cursor-not-allowed"
                  />
                  <span>
                    {language === 'cn'
                      ? `全选（已选 ${selectedCart.length} / ${cart.length} 项，共 ${selectedPieceCount} 件）`
                      : language === 'jp'
                        ? `すべて選択（${selectedCart.length} / ${cart.length} 項目・計 ${selectedPieceCount} 点選択中）`
                        : `Select all (${selectedCart.length} / ${cart.length} selected, ${selectedPieceCount} pcs)`}
                  </span>
                </label>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  {remainingCart.length > 0 && (
                    <span className="rounded-full bg-amber-50 px-3 py-1 font-black text-amber-800 border border-amber-200">
                      {language === 'cn'
                        ? `其余 ${remainingCart.length} 项未勾选，结算后继续保留在购物车`
                        : language === 'jp'
                          ? `未選択の ${remainingCart.length} 項目は決済後もカートに残ります`
                          : `${remainingCart.length} unselected item(s) will stay in your cart`}
                    </span>
                  )}
                  <span className="text-slate-600">
                    {language === 'cn' ? '已选材料小计：' : language === 'jp' ? '選択分小計：' : 'Selected subtotal: '}
                    <strong className="text-sm font-black text-blue-600">{currency}{baseTotal.toFixed(1)}</strong>
                  </span>
                </div>
              </div>
            )}
            <DesignerOrderLinks items={selectedCart} language={language} catalogOnly />
            {groupCartItems(cart).map(group => {
              const renderRow = (rawItem: CartItem) => {
              const item = repricedDisplayById.get(rawItem.id) ?? rawItem;
              const isItemSelected = effectiveSelectedIds.has(item.id);
              const marineBoard = isMarineBoardItem(item);
              const profileConfig = item.config as ProfileConfig;
              const profileColorLabel = profileSnapshotColorLabel(profileConfig || {}, language);
              const designSource = normalizeDesignSourceInfo((item.config as any)?.designSource);
              const isFinishedFurniture = isFinishedFurnitureCartItem(item);
              const finishedFurnitureParameters = getFinishedFurnitureParameterRows(item, language);
              const displayTitle = item.product.type === ProductType.ACCESSORY
                ? getAccessoryCartDisplayTitle(item, language)
                : item.product.name[language];

              return (
                <div
                  key={item.id}
                  data-selected={isItemSelected ? 'true' : 'false'}
                  className={
                    group.project
                      ? `rounded-2xl border p-3 transition-all sm:p-5 ${
                          isItemSelected ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50/80 opacity-75'
                        }`
                      : `p-8 rounded-[2.5rem] shadow-2xl border flex flex-col group transition-all ${
                          isItemSelected
                            ? 'bg-white border-slate-100 hover:border-blue-200'
                            : 'bg-slate-50/80 border-slate-200 opacity-75 hover:border-slate-300'
                        }`
                  }
                >
                  <div className="flex flex-wrap justify-between items-start gap-3">
                    <div className="flex min-w-0 flex-1 items-start gap-3.5">
                      {!editingOrderId && (
                        <input
                          type="checkbox"
                          data-testid={`cart-select-item-${item.id}`}
                          aria-label={
                            language === 'cn'
                              ? `选择 ${displayTitle}`
                              : language === 'jp'
                                ? `${displayTitle} を選択`
                                : `Select ${displayTitle}`
                          }
                          checked={isItemSelected}
                          disabled={clearDisabled}
                          onChange={() => toggleCartSelection([item.id])}
                          className={`${group.project ? 'mt-1 h-4 w-4' : 'mt-1.5 h-5 w-5'} shrink-0 cursor-pointer rounded border-slate-300 text-blue-600 focus:ring-blue-500 disabled:cursor-not-allowed`}
                        />
                      )}
                      <div className="min-w-0 flex-1">
                      {item.product.type === ProductType.ACCESSORY && displayTitle !== item.product.name[language] && (
                        <div className="mb-1 inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-black text-slate-600">
                          {PRODUCT_TYPE_BADGES[ProductType.ACCESSORY][language]}
                        </div>
                      )}
                      <h4 className={group.project ? 'font-black text-slate-800 text-base mb-1' : 'font-black text-slate-800 text-2xl mb-1'}>{displayTitle}</h4>
                      {!group.project && <div className="mb-2 text-xs text-slate-500" data-testid="cart-added-at">
                        {language === 'cn' ? '加入时间（北京时间）' : language === 'jp' ? '追加日時（UTC+8）' : 'Added (UTC+8)'}：
                        {item.config?.cartAddedAt && Number.isFinite(Date.parse(item.config.cartAddedAt))
                          ? <time dateTime={item.config.cartAddedAt}>{formatEast8DateTime(item.config.cartAddedAt)}</time>
                          : (language === 'cn' ? '历史条目，时间未记录' : language === 'jp' ? '過去の項目・日時未記録' : 'Legacy item, time not recorded')}
                      </div>}
                      {item.product.type !== ProductType.PROFILE && (item.config as any)?.surfaceProcess && <p className="text-sm text-indigo-700">{profileSnapshotColorLabel(item.config as any, language)} · {productSnapshotProcessLabel(item.config as any, language, (item.config as any)?.frameType === 'aluminum')}</p>}
                      {item.product.type === ProductType.FRAME && <FrameSimulationDetails config={item.config} language={language}/>}
                      {designSource && (
                        <div className="mb-2 inline-flex max-w-full items-center gap-1.5 rounded-full border border-emerald-100 bg-emerald-50 px-2.5 py-1 text-[10px] font-black text-emerald-700">
                          <span>{language === 'cn' ? '来源' : language === 'jp' ? '出所' : 'Source'}:</span>
                          <span className="truncate">{getDesignSourceLabel(designSource, language)}</span>
                          {designSource.modelName && <span className="truncate text-emerald-600/70">· {designSource.modelName}</span>}
                        </div>
                      )}
                      <div className="mt-1 flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-500 uppercase">{t.quantity}:</span>
                        {group.project ? <span className="text-sm font-bold">{item.quantity}</span> : <DraftNumberInput
                          type="number" 
                          min="1" 
                          value={item.quantity} 
                          onChange={(e) => updateCartItemQuantity(item.id, parseInt(e.target.value) || 1)}
                          className="w-16 px-2 py-0.5 border rounded text-center text-sm font-bold bg-blue-50 border-blue-200 focus:ring-2 focus:ring-blue-500 outline-none"
                        />}
                      </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className={group.project ? 'text-lg font-black text-slate-900' : 'text-3xl font-black text-slate-900 mb-4'}>{currency}{item.totalPrice.toFixed(group.project ? 2 : 1)}</div>
                      {!group.project && <div className="flex flex-wrap gap-2 justify-end">
                        <button onClick={() => navigate('/diy-designer', { state: { designerCartRows: [item] } })} className="bg-indigo-50 text-indigo-700 px-4 py-2 rounded-xl text-xs font-black">{language === 'cn' ? '在设计器里查看' : language === 'jp' ? 'デザイナーで開く' : 'Open in designer'}</button>
                        <button onClick={() => navigate(`/product/${item.product.id}`, { state: { editItem: item, returnCartSearch: location.search } })} className="bg-blue-50 text-blue-600 px-4 py-2 rounded-xl text-xs font-black hover:bg-blue-600 hover:text-white transition-all flex items-center gap-2"><Pencil className="w-4 h-4"/>{t.edit}</button>
                        <button onClick={async () => {
                          const name = displayTitle;
                          const addedAt = item.config?.cartAddedAt;
                          const time = addedAt && Number.isFinite(Date.parse(addedAt)) ? `\n${formatEast8DateTime(addedAt)} (UTC+8)` : '';
                          const message = language === 'cn'
                            ? `确定从购物车移除「${name}」× ${item.quantity} 吗？${time}\n取消可保留此商品。`
                            : language === 'jp'
                              ? `「${name}」× ${item.quantity} をカートから削除しますか？${time}\nキャンセルすると商品は残ります。`
                              : `Remove “${name}” × ${item.quantity} from your cart?${time}\nCancel to keep this item.`;
                          if (await confirmDeletion(message)) setCart(previous => previous.filter(x => x.id !== item.id));
                        }} className="bg-red-50 text-red-500 px-4 py-2 rounded-xl text-xs font-black hover:bg-red-600 hover:text-white transition-all flex items-center gap-2"><Trash2 className="w-4 h-4"/>{t.remove}</button>
                      </div>}
                    </div>
                  </div>
                  {isFinishedFurniture && (
                    <div className="mt-8 border-t border-slate-100 pt-8">
                      <div className="mb-3 text-xs font-black uppercase tracking-widest text-slate-400">
                        {language === 'cn' ? '三维参数' : language === 'jp' ? '3Dパラメータ' : '3D parameters'}
                      </div>
                      <div className="grid grid-cols-1 gap-2 text-xs font-bold sm:grid-cols-2 lg:grid-cols-3">
                        {finishedFurnitureParameters.map((parameter) => (
                          <div key={`${parameter.label}:${parameter.value}`} className="rounded-xl bg-slate-50 px-3 py-2.5 text-slate-700">
                            <span className="text-slate-400">{parameter.label}：</span>
                            <span className="font-black text-slate-900">{parameter.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {item.product.type === ProductType.PROFILE && (
                    <div className="mt-8 pt-8 border-t border-slate-100">
                      <div className="flex flex-wrap gap-2 mb-6">
                        <span className="text-[10px] font-black px-3 py-1 bg-slate-100 rounded-full text-slate-500 uppercase">{profileConfig.variantId}</span>
                        <span className="text-[10px] font-black px-3 py-1 bg-blue-50 rounded-full text-blue-600 uppercase">{profileConfig.length}mm</span>
                        {profileConfig.colorId && <span className="text-[10px] font-black px-3 py-1 bg-orange-50 rounded-full text-orange-600 uppercase">{profileColorLabel}</span>}
                        {profileConfig.surfaceProcess && <span className="text-[10px] font-black px-3 py-1 bg-indigo-50 rounded-full text-indigo-700">{profileSnapshotFinishLabel(profileConfig, language)}</span>}
                        {profileConfig.miterCut?.left?.enabled && <span className="text-[10px] font-black px-3 py-1 bg-amber-100 rounded-full text-amber-700 uppercase">L-45°({profileConfig.miterCut.left.side || 'AC'})</span>}
                        {profileConfig.miterCut?.right?.enabled && <span className="text-[10px] font-black px-3 py-1 bg-amber-100 rounded-full text-amber-700 uppercase">R-45°({profileConfig.miterCut.right.side || 'AC'})</span>}
                      </div>
                      <div className="h-28 w-full max-w-lg bg-slate-50/50 rounded-[2rem] p-4">
                        {Array.isArray(profileConfig.holes) && Array.isArray(profileConfig.tapping?.left) && Array.isArray(profileConfig.tapping?.right)
                          ? <ProfileVisualizer language={language} config={profileConfig} selectedSide={profileConfig.aPillarMilling?.face || profileConfig.holes.find(hasHoleDimensions)?.side || 'A'} onSideChange={() => {}} interactive={false} tapLabel={t.tapAction} showSideSelector={false} />
                          : <p className="text-sm text-amber-800">{{ cn: '加工数据不完整，暂时无法预览。', en: 'Machining details are incomplete. Preview unavailable.', jp: '加工情報が不足しているため、プレビューを表示できません。' }[language]}</p>}
                      </div>
                      {Array.isArray(profileConfig.holes) && profileConfig.holes.filter(hasHoleDimensions).map(hole => (
                        <p key={hole.id} className="mt-3 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-bold leading-relaxed text-blue-800">
                          {describeHolePassage(hole, profileConfig.variantId || '2020', language)} · {{ cn: '距左端', en: 'From left', jp: '左端から' }[language]} {hole.positionMm} mm · {describeCustomHole(hole, language)}
                        </p>
                      ))}
                      {profileConfig.aPillarMilling && <p className="mt-3 rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-bold text-blue-800">
                        {describeAPillarMilling(profileConfig.variantId || '2020', profileConfig.length, profileConfig.aPillarMilling, language)}
                      </p>}
                      {!!profileConfig?.remark && (
                        <div className="mt-3 text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                          备注：{profileConfig.remark}
                        </div>
                      )}
                    </div>
                  )}
                  {item.product.type === ProductType.ACCESSORY && (
                    <div className="mt-8 pt-8 border-t border-slate-100">
                      {(() => {
                        const cfg: any = item.config || {};
                        const lines = Array.isArray(cfg?.lines) ? cfg.lines : [];
                        const selectedLines = lines.filter((line: any) => Number(line?.quantity || 0) > 0);
                        const mainLines = getAccessoryMainLines(cfg);
                        const primaryLine = mainLines[0];
                        const kitLines = selectedLines.filter((line: any) => line?.kitRole);
                        const catalogRow = mainLines.length <= 1 ? resolveAccessoryCatalogRow(cfg, primaryLine) : undefined;
                        const canInlineEdit = !group.project && Boolean(
                          catalogRow && !catalogRow.designerInternalOnly && !cfg?.importedSourcePart && !cfg?.hideComponentPrice,
                        );
                        const hasKitSupport = Boolean(catalogRow && getAccessoryKit(catalogRow.defId, catalogRow.series));
                        const kitChecked = catalogRow
                          ? (cfg?.kitEnabled?.[catalogRow.key] !== false && cfg?.installationKit !== false)
                          : false;
                        const sizeText = cfg?.profileSize || cfg?.size || cfg?.variantId || '-';
                        const rawColorMode = String(cfg?.colorMode || '').toLowerCase();
                        const selectedAccessoryColorName = cfg?.colorNames?.[language] || (cfg?.colorId ? PROFILE_COLORS.find(c => c.id === cfg.colorId)?.name?.[language] : '') || cfg?.colorName;
                        const colorModeText = (catalogRow?.naturalOnly || rawColorMode === 'natural' || cfg?.colorId === 'natural')
                          ? (language === 'cn' ? '银白（本色）' : language === 'jp' ? 'シルバーホワイト（素地）' : 'Silver White (Natural)')
                          : rawColorMode === 'colored'
                            ? (selectedAccessoryColorName || (language === 'cn' ? '彩色' : language === 'jp' ? 'カラー' : 'Colored'))
                            : (cfg?.colorMode || '-');
                        const showAccessorySwatch = !catalogRow?.naturalOnly && rawColorMode === 'colored' && !!cfg?.colorId && cfg?.colorId !== 'natural';
                        const accessorySwatchSrc = showAccessorySwatch ? cfg.colorImageUrl || getColorSwatchPhotoSrc(String(cfg.colorId), cfg.anodizedFinish) : '';
                        const mainQty = mainLines.reduce((sum: number, l: any) => sum + Number(l?.quantity || 0), 0) || item.quantity;
                        const kitQty = kitLines.reduce((sum: number, l: any) => sum + Number(l?.quantity || 0), 0);
                        const accessoryUnitTotal = Number(cfg?.unitTotal || item.totalPrice || 0);
                        const primaryUnitPrice = primaryLine ? Number(primaryLine.unitPrice || 0) : Number((accessoryUnitTotal / Math.max(1, mainQty)).toFixed(2));
                        const accessoryImageByCode: Record<string, string> = {
                          '1': '/images/accessory/1.jpg',
                          '2': '/images/accessory/2.jpg',
                          '3': '/images/accessory/3.jpg',
                          '5': '/images/accessory/5.jpg',
                          '7': '/images/accessory/7L.jpg',
                          '7L': '/images/accessory/7L.jpg',
                          '7T': '/images/accessory/7T.jpg',
                          '8': '/images/accessory/8.jpg',
                          '9': '/images/accessory/9.jpg',
                          '10': '/images/accessory/10.jpg',
                          '10_1515_m4x6_cap': '/images/accessory/10_1515_m4x6_cap.jpg',
                          '10_1515_m4x10_cs': '/images/accessory/10_1515_m4x10_cs.jpg',
                          '10_1515_m4x12_cap': '/images/accessory/10_1515_m4x12_cap.jpg',
                          '10_1515_m4_tnut': '/images/accessory/10_1515_m4_tnut.jpg',
                          '10_2020_m5x14_cap': '/images/accessory/10_2020_m5x14_cap.jpg',
                          '10_2020_m5x8_cap': '/images/accessory/10_2020_m5x8_cap.jpg',
                          '10_2020_m6x20_cs': '/images/accessory/10_2020_m6x20_cs.jpg',
                          '10_2020_m5_tnut': '/images/accessory/10_2020_m5_tnut.jpg',
                          '10_3030_m6x18_cap': '/images/accessory/10_3030_m6x18_cap.jpg',
                          '10_3030_m6x12_cap': '/images/accessory/10_3030_m6x12_cap.jpg',
                          '10_3030_m8x20_cs': '/images/accessory/10_3030_m8x20_cs.jpg',
                          '10_3030_m6_tnut': '/images/accessory/10_3030_m6_tnut.jpg',
                        };

                        return (
                          <>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs font-bold mb-4">
                              <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">{language === 'cn' ? '适配型号' : language === 'jp' ? '適合型番' : 'Fit Model'}: {sizeText}</span>
                              <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">{language === 'cn' ? '颜色' : language === 'jp' ? '色' : 'Color'}: {colorModeText}</span>
                              <span className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700">
                                {language === 'cn' ? '配件单价' : language === 'jp' ? '単価' : 'Unit'}: {currency}{primaryUnitPrice.toFixed(2)}
                                {primaryLine?.isBulk ? (language === 'cn' ? '（批量价）' : ' (Bulk)') : ''}
                              </span>
                              <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700">
                                {language === 'cn'
                                  ? `配件 ${mainQty} 件${kitQty > 0 ? `（另配螺丝螺母 ${kitQty} 件）` : ''}`
                                  : language === 'jp'
                                    ? `部品 ${mainQty} 個${kitQty > 0 ? `（取付金具 ${kitQty} 個）` : ''}`
                                    : `${mainQty} pcs${kitQty > 0 ? ` (+${kitQty} kit parts)` : ''}`}
                              </span>
                            </div>

                            {canInlineEdit && catalogRow && (
                              <div className="mb-4 space-y-3">
                                {catalogRow.naturalOnly || cfg?.colorModeFixed === 'natural' ? (
                                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-600">
                                    {language === 'cn' ? '颜色说明：该配件为原色专供规格，不支持额外上色。' : language === 'jp' ? '原色専用部品のため着色はできません。' : 'Natural finish only for this hardware SKU.'}
                                  </div>
                                ) : (
                                  <ProductSurfaceSelector
                                    kind={getAccessorySurfaceKindForRow(catalogRow)}
                                    language={language}
                                    initializeLegacy={false}
                                    allowUnpainted={true}
                                    title={language === 'cn' ? '在此直接切换颜色与工艺' : language === 'jp' ? '色・表面処理を変更' : 'Change color & surface finish'}
                                    value={{
                                      colorId: showAccessorySwatch ? String(cfg.colorId) : 'natural',
                                      surfaceProcess: showAccessorySwatch ? cfg.surfaceProcess : undefined,
                                      surfaceProcessName: showAccessorySwatch ? cfg.surfaceProcessName : undefined,
                                      colorNames: showAccessorySwatch ? cfg.colorNames : undefined,
                                      colorHex: showAccessorySwatch ? cfg.colorHex : undefined,
                                      colorImageUrl: showAccessorySwatch ? cfg.colorImageUrl : undefined,
                                      anodizedFinish: showAccessorySwatch ? cfg.anodizedFinish : undefined,
                                    }}
                                    onChange={(nextSurface) =>
                                      updateAccessoryItemOptions(item.id, {
                                        colorMode: nextSurface.colorId && nextSurface.colorId !== 'natural' ? 'colored' : 'natural',
                                        surface: nextSurface,
                                      })
                                    }
                                  />
                                )}
                                <div className="flex flex-wrap items-center gap-4">
                                  {hasKitSupport && (
                                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700">
                                      <input
                                        type="checkbox"
                                        checked={kitChecked}
                                        onChange={(e) => updateAccessoryItemOptions(item.id, { kitEnabled: e.target.checked })}
                                        className="h-4 w-4 rounded border-slate-300 text-blue-600"
                                      />
                                      <span>
                                        {language === 'cn'
                                          ? (['1', '3'].includes(catalogRow.defId) ? '附带原装螺丝螺母（已含配发，不另收费）' : '配齐安装螺丝螺母（套装 5 折）')
                                          : language === 'jp'
                                            ? '取付ねじ・ナットを同梱する'
                                            : 'Include mounting screws & T-nuts'}
                                      </span>
                                    </label>
                                  )}
                                  {catalogRow.lengthPriced && (
                                    <label className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700">
                                      <span>{language === 'cn' ? '光轴长度' : language === 'jp' ? 'シャフト長' : 'Shaft length'}:</span>
                                      <DraftNumberInput
                                        type="number"
                                        min={1}
                                        max={3000}
                                        value={Number(cfg.shaftLengthMm) || 500}
                                        onChange={(e) => updateAccessoryItemOptions(item.id, { shaftLengthMm: Math.max(1, Math.min(3000, Math.round(Number(e.target.value) || 500))) })}
                                        className="w-20 rounded border border-slate-300 bg-white px-2 py-1 text-center font-black"
                                      />
                                      <span>mm</span>
                                    </label>
                                  )}
                                </div>
                              </div>
                            )}

                            {showAccessorySwatch && (
                              <div className="mb-4 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                                <div className="text-xs font-black text-slate-700 mb-2">{language === 'cn' ? '色板图' : language === 'jp' ? 'カラースウォッチ' : 'Color Swatch'}</div>
                                <div className="w-36 h-24 rounded-xl border border-slate-200 bg-white overflow-hidden relative">
                                  <img
                                    src={accessorySwatchSrc || undefined}
                                    alt={String(selectedAccessoryColorName || cfg?.colorId || 'swatch')}
                                    className="w-full h-full object-contain"
                                    onError={(e) => {
                                      e.currentTarget.style.display = 'none';
                                      const placeholder = e.currentTarget.nextElementSibling as HTMLElement | null;
                                      if (placeholder) placeholder.style.display = 'flex';
                                    }}
                                  />
                                  <div className="absolute inset-0 hidden items-center justify-center text-[11px] font-bold text-slate-400 bg-slate-50">
                                    {language === 'cn' ? '色板缺失' : language === 'jp' ? '色見本なし' : 'No Swatch'}
                                  </div>
                                </div>
                              </div>
                            )}

                            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 text-xs">
                              <div className="font-black text-slate-700 mb-2">{language === 'cn' ? '配件明细' : language === 'jp' ? '部品明細' : 'Accessory Details'}</div>
                              {selectedLines.length === 0 ? (
                                <div className="text-slate-500">-</div>
                              ) : (
                                <div className="space-y-1">
                                  {selectedLines.map((line: any, idx: number) => (
                                    <div key={`${line?.code || idx}-${idx}`} className="flex items-center justify-between gap-3">
                                      <span className="text-slate-700">{line?.name || `#${line?.code || idx + 1}`}</span>
                                      <span className="text-slate-500">x{Number(line?.quantity || 0)}</span>
                                      <span className="text-slate-800 font-black">{currency}{Number(line?.subtotal || 0).toFixed(2)}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="mt-3 text-xs font-black text-slate-700">
                              {language === 'cn' ? '配件小计' : language === 'jp' ? '部品小計' : 'Accessory Subtotal'}: {currency}{accessoryUnitTotal.toFixed(2)}
                            </div>

                            <div className="mt-4">
                              {selectedLines.length > 0 && (
                                <>
                                  <div className="text-xs font-black text-slate-700 mb-2">
                                    {language === 'cn' ? '已选配件示意图' : language === 'jp' ? '選択済み部品イメージ' : 'Selected Accessory Images'}
                                  </div>
                                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                    {selectedLines.map((line: any, idx: number) => {
                                      const code = String(line?.code || '');
                                      const imageKey = String(line?.imageKey || line?.id || code || '');
                                      const imgSrc = accessoryImageByCode[imageKey] || accessoryImageByCode[code] || '';
                                      const lineName = line?.name || `#${code || idx + 1}`;
                                      const qty = Number(line?.quantity || 0);
                                      return (
                                        <div key={`acc-sel-${imageKey || code}-${idx}`} className="rounded-2xl border border-slate-300 bg-slate-50 p-3">
                                          <div className="h-20 rounded-xl bg-white border border-slate-200 relative overflow-hidden">
                                            <img
                                              src={imgSrc || undefined}
                                              alt={lineName}
                                              className="w-full h-full object-contain"
                                              onError={(e) => {
                                                e.currentTarget.style.display = 'none';
                                                const placeholder = e.currentTarget.nextElementSibling as HTMLElement | null;
                                                if (placeholder) placeholder.style.display = 'flex';
                                              }}
                                            />
                                            <div className="absolute inset-0 hidden items-center justify-center text-[11px] font-bold text-slate-400 bg-slate-50">
                                              IMG #{imageKey || code || idx + 1}
                                            </div>
                                          </div>
                                          <div className="mt-2 text-[11px] font-bold text-slate-700 truncate" title={lineName}>{lineName}</div>
                                          <div className="text-[11px] text-slate-500">{language === 'cn' ? '数量' : language === 'jp' ? '数量' : 'Qty'}: {qty}</div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </>
                              )}
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  )}
                  {item.product.type === ProductType.STOREFRONT_SKU && (
                    <div className="mt-8 pt-8 border-t border-slate-100">
                      {(() => {
                        const cfg: any = item.config || {};
                        const labels = Array.isArray(cfg.optionLabels) ? cfg.optionLabels : [];
                        const specText = labels.map((label: any) => label?.[language]).filter(Boolean).join(' / ')
                          || (cfg.specText ? cfg.specText[language] : '');
                        const unitPrice = Number(cfg.unitPrice || (item.totalPrice / Math.max(1, item.quantity)));
                        return (
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs font-bold">
                            <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">{language === 'cn' ? '规格' : language === 'jp' ? '仕様' : 'Option'}: {specText || '-'}</span>
                            <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">{language === 'cn' ? '单价' : language === 'jp' ? '単価' : 'Unit'}: {currency}{unitPrice.toFixed(2)}</span>
                            <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">{language === 'cn' ? '数量' : language === 'jp' ? '数量' : 'Qty'}: {item.quantity}</span>
                            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700">{language === 'cn' ? '小计' : language === 'jp' ? '小計' : 'Subtotal'}: {currency}{item.totalPrice.toFixed(2)}</span>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                  {!isFinishedFurniture && item.product.type !== ProductType.PROFILE && item.product.type !== ProductType.ACCESSORY && item.product.type !== ProductType.STOREFRONT_SKU && (
                    <div className="mt-8 pt-8 border-t border-slate-100">
                      {(() => {
                        const cfg: any = item.config || {};
                        const showSwatch = !!cfg?.colorId && (marineBoard || String(cfg.colorId) !== 'natural');
                        const swatchSrc = showSwatch
                          ? cfg.colorImageUrl || (String(cfg.colorId) === 'wood_natural' || (marineBoard && String(cfg.colorId) === 'natural')
                            ? '/images/color_wood_natural.svg'
                            : getColorSwatchPhotoSrc(String(cfg.colorId), cfg.anodizedFinish))
                          : '';
                        return showSwatch ? (
                          <div className="mb-4 rounded-2xl border border-slate-200 bg-slate-50 p-3">
                            <div className="text-xs font-black text-slate-700 mb-2">{language === 'cn' ? '色板图' : language === 'jp' ? 'カラースウォッチ' : 'Color Swatch'}</div>
                            <div className="w-36 h-24 rounded-xl border border-slate-200 bg-white overflow-hidden relative">
                              <img
                                src={swatchSrc || undefined}
                                alt={String(cfg?.colorName || cfg?.colorId || 'swatch')}
                                className="w-full h-full object-contain"
                                onError={(e) => {
                                  e.currentTarget.style.display = 'none';
                                  const placeholder = e.currentTarget.nextElementSibling as HTMLElement | null;
                                  if (placeholder) placeholder.style.display = 'flex';
                                }}
                              />
                              <div className="absolute inset-0 hidden items-center justify-center text-[11px] font-bold text-slate-400 bg-slate-50">
                                {language === 'cn' ? '色板缺失' : language === 'jp' ? '色見本なし' : 'No Swatch'}
                              </div>
                            </div>
                          </div>
                        ) : null;
                      })()}
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-2 text-xs font-bold">
                        {item.product.type === ProductType.FRAME && <span className="col-span-2 text-blue-700">{(item.config as any)?.dimensionBasis === 'outer' ? (language === 'cn' ? '以下宽高为外径尺寸' : language === 'jp' ? '以下は外寸です' : 'Width and height are outer dimensions') : (language === 'cn' ? '以下宽高为内径尺寸' : language === 'jp' ? '以下は内寸です' : 'Width and height are inner dimensions')}</span>}
                        <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">{item.product.type === ProductType.FRAME ? frameTypeName((item.config as any)?.frameType, language) : <>{language === 'cn' ? '厚度' : language === 'jp' ? '厚さ' : 'Thickness'}: {(item.config as any)?.thickness ?? '-'}mm</>}</span>
                        <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">{language === 'cn' ? '宽' : language === 'jp' ? '幅' : 'Width'}: {(item.config as any)?.width ?? '-'}mm</span>
                        <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">{language === 'cn' ? '高' : language === 'jp' ? '高さ' : 'Height'}: {(item.config as any)?.height ?? '-'}mm</span>
                        <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">
                          {language === 'cn' ? '颜色' : language === 'jp' ? '色' : 'Color'}:{' '}
                          {marineBoard
                            ? getMarineBoardOrderColorName(String((item.config as any)?.colorId || 'natural'), language)
                            : (((item.config as any)?.colorId && PROFILE_COLORS.find(c => c.id === (item.config as any).colorId)?.name?.[language]) || (item.config as any)?.colorName || '-')}
                        </span>
                        {isPegboardPart(item) && <>
                          <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">{language === 'cn' ? '材质' : language === 'jp' ? '材質' : 'Material'}: {pegboardMaterialLabel(item, language)}</span>
                          <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">{language === 'cn' ? '孔型' : language === 'jp' ? '穴形状' : 'Hole pattern'}: {pegboardHoleLabel(item, language)}</span>
                          {item.config?.pegMount && <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">{pegMountLabel(cartPegboardSpec(item).mount, language)}</span>}
                        </>}
                        {marineBoard && (
                          <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700">{language === 'cn' ? '海洋板规格' : language === 'jp' ? '海洋板仕様' : 'Marine Spec'}: {((item.config as any)?.marineSpecName || ((item.config as any)?.marineSpecId === 'marine_bbb_plain'
                            ? (language === 'cn' ? 'BBB素板' : language === 'jp' ? 'BBB素板' : 'BBB plain board')
                            : (language === 'cn' ? 'BBB两面UV清漆+覆膜' : language === 'jp' ? 'BBB両面UVクリア+フィルム' : 'BBB double-side UV varnish + film')))}</span>
                        )}
                        <span className="px-3 py-1.5 rounded-xl bg-blue-50 text-blue-700">{language === 'cn' ? '单价' : language === 'jp' ? '単価' : 'Unit'}: {currency}{Number((item.config as any)?.unitPrice || (item.totalPrice / Math.max(1, item.quantity))).toFixed(1)}</span>
                        {item.product.type !== ProductType.FRAME && <span className="px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700">{language === 'cn' ? '面积' : language === 'jp' ? '面積' : 'Area'}: {Number((item.config as any)?.areaSqm || 0).toFixed(3)}㎡</span>}
                        {(item.config as any)?.openingSide && (
                          <span className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-700">{language === 'cn' ? '开门方向' : language === 'jp' ? '開閉方向' : 'Opening'}: {(item.config as any).openingSide === 'left' ? (language === 'cn' ? '左开' : language === 'jp' ? '左開き' : 'Left Open') : (language === 'cn' ? '右开' : language === 'jp' ? '右開き' : 'Right Open')}</span>
                        )}
                      </div>
                      {(item.config as any)?.openingSide && (
                        <div className="mt-3 text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                          {language === 'cn' ? '备注' : language === 'jp' ? '備考' : 'Note'}：
                          {language === 'cn'
                            ? `铰链数量 ${(item.config as any).hingeCount || (Array.isArray((item.config as any).hingePositions) ? (item.config as any).hingePositions.length : 0)} 个。上铰链离上端 ${Number((item.config as any).topHingeOffset ?? 100).toFixed(0)}mm，下铰链离下端 ${Number((item.config as any).bottomHingeOffset ?? 100).toFixed(0)}mm；铰链间距：${Array.isArray((item.config as any).hingeGaps) && (item.config as any).hingeGaps.length ? (item.config as any).hingeGaps.map((x: number) => `${Number(x).toFixed(0)}mm`).join(' / ') : '-'}。`
                            : language === 'jp'
                              ? `ヒンジ数 ${(item.config as any).hingeCount || (Array.isArray((item.config as any).hingePositions) ? (item.config as any).hingePositions.length : 0)}。上端距離 ${Number((item.config as any).topHingeOffset ?? 100).toFixed(0)}mm、下端距離 ${Number((item.config as any).bottomHingeOffset ?? 100).toFixed(0)}mm；間隔: ${Array.isArray((item.config as any).hingeGaps) && (item.config as any).hingeGaps.length ? (item.config as any).hingeGaps.map((x: number) => `${Number(x).toFixed(0)}mm`).join(' / ') : '-'}`
                              : `Hinges: ${(item.config as any).hingeCount || (Array.isArray((item.config as any).hingePositions) ? (item.config as any).hingePositions.length : 0)}. Top offset ${Number((item.config as any).topHingeOffset ?? 100).toFixed(0)}mm, bottom offset ${Number((item.config as any).bottomHingeOffset ?? 100).toFixed(0)}mm; spacing: ${Array.isArray((item.config as any).hingeGaps) && (item.config as any).hingeGaps.length ? (item.config as any).hingeGaps.map((x: number) => `${Number(x).toFixed(0)}mm`).join(' / ') : '-'}.`}
                        </div>
                      )}
                      <div className="mt-4 bg-slate-50 border border-slate-200 rounded-2xl p-3">
                        <CartBoardDiagram item={item} language={language} />
                      </div>
                    </div>
                  )}
                </div>
              );
              };
              if (!group.project) return renderRow(group.rows[0]);
              return <CartProject
                key={group.key}
                group={group}
                language={language}
                currency={currency}
                disabled={clearDisabled}
                selectedIds={effectiveSelectedIds}
                onToggleSelectGroup={!editingOrderId ? () => toggleCartSelection(group.rows.map((r) => r.id)) : undefined}
                onOpen={() => navigate('/diy-designer', { state: { designerCartRows: group.rows, designerFromCart: true } })}
                onRemove={() => void removeProject(group)}>
                {renderRow}
              </CartProject>;
            })}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-slate-900 text-white p-10 rounded-[3rem] sticky top-24 shadow-2xl border border-slate-800">
            <h3 className="text-2xl font-black mb-3 border-b border-slate-800 pb-6 flex items-center gap-3"><ShoppingCart className="w-6 h-6 text-blue-500"/> {language === 'cn' ? '订单汇总' : language === 'jp' ? '注文概要' : 'Order Summary'}</h3>
            {user && (
              <p className="mb-7 text-xs font-bold text-emerald-400">
                {language === 'cn' ? '✓ 购物车已自动云端保存' : language === 'jp' ? '✓ カートはクラウドに自動保存されています' : '✓ Cart is automatically saved to your account'}
              </p>
            )}
            {!user && <div className="mb-7" />}
            <div className="space-y-6 mb-8">
              <div className="flex justify-between items-baseline text-slate-400 font-bold">
                <span>
                  {language === 'cn' ? '已选材料小计' : language === 'jp' ? '選択商品小計' : 'Selected Subtotal'}
                  <span className="ml-1.5 text-xs text-slate-500">
                    ({selectedCart.length}/{cart.length})
                  </span>
                </span>
                <span className="text-white font-black text-lg">{currency}{baseTotal.toFixed(1)}</span>
              </div>
              {remainingCart.length > 0 && (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs font-bold text-amber-300">
                  {language === 'cn'
                    ? `本次仅结算勾选的 ${selectedCart.length} 项；未勾选的 ${remainingCart.length} 项将保留在购物车中。`
                    : language === 'jp'
                      ? `選択中の ${selectedCart.length} 項目のみ決済します。未選択の ${remainingCart.length} 項目はカートに残ります。`
                      : `Checking out ${selectedCart.length} selected item(s); ${remainingCart.length} unselected item(s) remain in your cart.`}
                </div>
              )}
              
              {/* Guest / No-Address Province Shipping Estimator */}
              {!selectedAddress && (
                <div>
                  <label className="block text-slate-400 font-bold mb-2 text-xs">
                    {language === 'cn' ? '配送省份（免登录试算运费）' : language === 'jp' ? '配送先の省（送料試算）' : 'Destination Province (Shipping Estimate)'}
                  </label>
                  <select
                    value={estimateProvince}
                    onChange={e => setEstimateProvince(e.target.value)}
                    className="w-full bg-slate-800 text-white border border-slate-700 rounded-2xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                  >
                    <option value="">{t.selectProvince}</option>
                    {Object.keys(SHIPPING_RATES).sort().map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                </div>
              )}

              {/* Courier Selector */}
              <div>
                <div className="flex justify-between items-center text-slate-400 font-bold mb-3">
                  <span className="flex items-center gap-2"><Truck className="w-4 h-4"/>{t.courierSelect}</span>
                </div>
                <select 
                  value={selectedCourier} 
                  onChange={e => setSelectedCourier(e.target.value as ShippingMethod | 'auto')} 
                  className="w-full bg-slate-800 text-white border border-slate-700 rounded-2xl px-4 py-3 text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="auto">🏷️ {language === 'cn' ? '自动最便宜' : language === 'jp' ? '自動最安' : 'Auto (Cheapest)'}</option>
                  <option value="express">📦 {SHIPPING_METHOD_NAMES.express[language]} — {currency}{shippingOptions.express.fee.toFixed(1)}</option>
                  <option value="standard">🚚 {SHIPPING_METHOD_NAMES.standard[language]} — {currency}{shippingOptions.standard.fee.toFixed(1)}</option>
                  <option value="sf">🚀 {SHIPPING_METHOD_NAMES.sf[language]} — {currency}{shippingOptions.sf.fee.toFixed(1)}</option>
                  <option value="anneng">🚛 {SHIPPING_METHOD_NAMES.anneng[language]} — {currency}{shippingOptions.anneng.fee.toFixed(1)}</option>
                  <option value="sf_collect">📮 {SHIPPING_METHOD_NAMES.sf_collect[language]} — {currency}0</option>
                </select>
                <div className="mt-2 text-xs text-slate-500">
                  {selectedCourier === 'auto' && <span>✅ {SHIPPING_METHOD_NAMES[shippingOptions.cheapest][language]}</span>}
                </div>
              </div>

              <div className="flex justify-between text-slate-400 font-bold">
                <span>{t.shippingFee} ({SHIPPING_METHOD_NAMES[activeCourier][language]})</span>
                <span className="text-white font-black text-lg">{currency}{shippingFee.toFixed(1)}</span>
              </div>
              <div className="bg-slate-800/70 border border-slate-700 rounded-2xl px-4 py-3 space-y-2">
                <label className="flex items-start gap-3 text-sm font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasDiyScrewCartRows || include304Screws}
                    disabled={hasDiyScrewCartRows}
                    onChange={(e) => setInclude304Screws(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded border-slate-500 text-blue-500 focus:ring-blue-500 disabled:cursor-not-allowed"
                  />
                  <span>
                    {hasDiyScrewCartRows
                      ? (language === 'cn' ? `3D设计器已选螺丝 ${diyScrewPurchaseCount} 颗` : language === 'jp' ? `3Dデザイナー選択ねじ ${diyScrewPurchaseCount} 本` : `3D Designer screws selected: ${diyScrewPurchaseCount}`)
                      : (language === 'cn' ? '需要配304螺丝（沉头孔=圆柱头；通孔=半圆头螺丝+弹性配件）' : language === 'jp' ? '304ステンレスねじを追加（皿穴＝円筒頭、貫通穴＝丸頭＋バネナット）' : 'Add 304 stainless screws (countersunk = socket cap; through = button head + spring nut)')}
                  </span>
                </label>
                {hasDiyScrewCartRows ? (
                  <div className="text-[11px] text-slate-400 leading-relaxed">
                    {{ cn: '螺丝已按规格和颜色计入配件价格。', jp: 'ねじは仕様と色に応じて部品価格に含まれています。',
                      en: 'Hardware prices include screws by specification and color. ' }[language]}
                    {screwPackingNote}
                  </div>
                ) : include304Screws && (
                  <>
                    <div className="flex justify-between text-slate-300 text-sm">
                      <span>{language === 'cn' ? '304螺丝及弹性配件费（总孔数 × ¥0.5）' : language === 'jp' ? '304ねじ・バネ部品代（総穴数 × ¥0.5）' : '304 screws & spring nuts (total holes × ¥0.5)'}</span>
                      <span className="font-black text-white">{currency}{screwFee.toFixed(1)}</span>
                    </div>
                    <div className="text-[11px] text-slate-400 leading-relaxed">
                      {screwPlan.models.length > 0
                        ? screwPlan.models
                            .map((m) => language === 'cn'
                              ? `${m.model}: 总孔${m.totalHoles}（沉头${m.countersunkHoles}，通孔${m.throughHoles}），配件${m.recommendedScrewCount}`
                              : `${m.model}: ${m.totalHoles} holes (${m.countersunkHoles} CSK, ${m.throughHoles} thru), ${m.recommendedScrewCount} pcs`)
                            .join('；')
                        : (language === 'cn' ? '当前购物车没有可统计孔位的型材打孔项' : language === 'jp' ? '穴加工のあるプロファイル項目はありません' : 'No drilled profile items in cart')}
                    </div>
                  </>
                )}
              </div>
              <div className="bg-slate-800/70 border border-slate-700 rounded-2xl px-4 py-3 space-y-2">
                <label className="flex items-start gap-3 text-sm font-bold text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeLabelService}
                    onChange={(e) => setIncludeLabelService(e.target.checked)}
                    className="w-4 h-4 mt-0.5 rounded border-slate-500 text-blue-500 focus:ring-blue-500"
                  />
                  <span>{language === 'cn' ? '需要贴标签服务（¥1/根型材）' : language === 'jp' ? 'ラベル貼付サービス（¥1 / 本）' : 'Profile labeling service (¥1 / piece)'}</span>
                </label>
                {includeLabelService && (
                  <div className="flex justify-between text-slate-300 text-sm">
                    <span>{language === 'cn' ? `贴标签服务费（${labelProfileCount} 根 × ¥1）` : language === 'jp' ? `ラベル貼付料金（${labelProfileCount} 本 × ¥1）` : `Labeling fee (${labelProfileCount} pcs × ¥1)`}</span>
                    <span className="font-black text-white">{currency}{labelFee.toFixed(1)}</span>
                  </div>
                )}
              </div>
              <div className="space-y-3">
                <label htmlFor="invoice-type" className="block text-slate-300 font-bold">{language === 'cn' ? '开票选项' : language === 'jp' ? '発票の選択' : 'Invoice option'}</label>
                <select id="invoice-type" value={invoiceType} disabled={invoiceLoading} onChange={e => chooseInvoiceType(e.target.value as InvoiceType)} className="w-full bg-slate-800 text-white border border-slate-700 rounded-2xl px-4 py-3 text-sm font-bold">
                  {(['none', 'ordinary', 'vat'] as const).map(type => <option key={type} value={type}>{invoiceLabel(type, language)}</option>)}
                </select>
                {invoiceType !== 'none' && <>
                  <div className="flex justify-between text-sm text-slate-300"><span>{language === 'cn' ? '开票加收（含运费）' : language === 'jp' ? '発票加算（送料を含む）' : 'Invoice surcharge (incl. freight)'}</span><span className="font-bold text-white">{currency}{invoiceFee.toFixed(2)}</span></div>
                  <p className="text-xs text-slate-400">
                    {invoiceInfo?.title || (language === 'cn' ? '开票信息可稍后补充，不影响下单。' : language === 'jp' ? '発票情報は後から追加できます。' : 'Invoice details may be provided later.')}{' '}
                    <Link to={user ? '/history' : '/login?redirect=/cart'} className="text-blue-300 underline">
                      {user
                        ? (language === 'cn' ? '管理开票信息' : language === 'jp' ? '発票情報を編集' : 'Manage invoice details')
                        : (language === 'cn' ? '登录后填写开票抬头' : language === 'jp' ? 'ログインして発票情報を登録' : 'Sign in to add invoice details')}
                    </Link>
                  </p>
                </>}
                {invoiceLoadError && <p role="alert" className="text-rose-300 text-xs">{invoiceLoadError}</p>}
              </div>
              {overlengthFee > 0 && (
                <div className="flex justify-between text-amber-400 font-bold text-sm">
                  <span>{t.overlengthNote}</span>
                  <span className="font-black">{language === 'cn' ? '(含)' : language === 'jp' ? '(込)' : '(incl.)'}</span>
                </div>
              )}
              <div className="text-xs text-slate-500 font-bold">{t.totalWeight}: {totalWeightKg.toFixed(2)} kg</div>
            </div>
            <div className="flex justify-between text-4xl font-black mb-12 text-blue-400">
              <span className="text-white text-2xl">{t.total}</span>
              <span>{currency}{finalTotal.toFixed(2)}</span>
            </div>
            <div className="space-y-3">
              {selectedAddress && selectedAddressError && (
                <div className="rounded-xl bg-red-50 p-4 text-sm font-bold text-red-800">
                  {selectedAddressError}{' '}
                  <button type="button" className="underline" disabled={!!deletingAddressId} onClick={() => setIsEditingAddress(selectedAddress)}>
                    {language === 'cn' ? '编辑收货地址' : language === 'jp' ? '配送先を編集' : 'Edit shipping address'}
                  </button>
                </div>
              )}
              <NumericActionButton
                onClick={() => handleCheckout()}
                disabled={selectedCart.length === 0 || !!selectedAddressError || isExporting || isSavingCart || invoiceLoading || !!invoiceLoadError}
                className="w-full bg-blue-600 py-6 rounded-3xl font-black hover:bg-blue-500 transition-all shadow-2xl shadow-blue-600/30 disabled:bg-slate-800 disabled:text-slate-500 uppercase tracking-widest text-lg flex items-center justify-center gap-3"
              >
                {isExporting ? (
                  <div className="w-6 h-6 border-4 border-white/30 border-t-white rounded-full animate-spin" />
                ) : selectedCart.length === 0 ? (
                  <span>
                    {language === 'cn' ? '请先勾选要结算的商品' : language === 'jp' ? '決済する商品を選択' : 'Select items to checkout'}
                  </span>
                ) : (
                  <>
                    <Download className="w-6 h-6" />
                    <span>
                      {remainingCart.length > 0
                        ? (language === 'cn'
                            ? `${t.checkout}（已选 ${selectedCart.length} 项）`
                            : language === 'jp'
                              ? `${t.checkout}（${selectedCart.length}件）`
                              : `${t.checkout} (${selectedCart.length})`)
                        : t.checkout}
                    </span>
                  </>
                )}
              </NumericActionButton>
            </div>
            <p className="mt-5 text-xs text-slate-400 leading-relaxed">
              {language === 'cn'
                ? '提交订单后将跳转到独立支付页（支付宝 / 微信支付），支付成功后订单状态会更新为“已付款”。'
                : language === 'jp'
                  ? '注文送信後、専用の支払いページ（Alipay / WeChat Pay）に移動します。支払い完了後は注文状態が「支払い済み」に更新されます。'
                  : 'After order submission, you will be redirected to a dedicated payment page (Alipay / WeChat Pay). Successful payment updates order status to Paid.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

const PaymentPage: React.FC<{ language: Language; user: User | null }> = ({ language, user }) => {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const defaultPaymentConfig = React.useMemo(() => ({
    merchant_display_name: 'Mengkaile',
    wechat_contact: '',
    methods: {
      alipay: { qr_image_url: 'images/alipay-qr.jpg' },
      wechat_pay: { qr_image_url: 'images/wechatpay-qr.png' },
    },
  }), []);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [payingAlipay, setPayingAlipay] = useState(false);
  const [error, setError] = useState('');
  const [shippingFailure, setShippingFailure] = useState<unknown>(null);
  const stateOrder = React.useMemo(() => {
    const candidate = (location.state as any)?.order as Order | undefined;
    if (!candidate || !orderId) return null;
    return candidate.id === orderId ? candidate : null;
  }, [location.state, orderId]);
  const [order, setOrder] = useState<Order | null>(stateOrder);
  const [paymentConfig, setPaymentConfig] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState<'alipay' | 'wechat_pay'>('alipay');
  const [transactionNo, setTransactionNo] = useState('');
  const alipayPollRef = useRef<number | null>(null);

  useEffect(() => {
    if (!orderId) return;
    if (!user?.id) {
      navigate(`/login?redirect=/payment/${orderId}`);
      return;
    }

    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError('');
      setShippingFailure(null);
      try {
        const loadedOrder = await ApiService.getOrderById(orderId);
        if (cancelled) return;
        setOrder(loadedOrder);

        try {
          const cfg = await ApiService.getPaymentConfig();
          if (cancelled) return;
          setPaymentConfig(cfg);
        } catch (cfgErr) {
          console.warn('Payment config endpoint unavailable, using default payment config.', cfgErr);
          if (!cancelled) setPaymentConfig(defaultPaymentConfig);
        }
      } catch (e: any) {
        if (!cancelled) {
          if (shippingRequestError(e, language)) setShippingFailure(e);
          if (stateOrder) {
            setOrder((prev) => prev || stateOrder);
            setError(notice(language, 'failed'));
          } else {
            setError(notice(language, 'failed'));
          }
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, [orderId, user?.id, navigate, defaultPaymentConfig, stateOrder]);

  useEffect(() => {
    return () => {
      if (alipayPollRef.current) {
        window.clearInterval(alipayPollRef.current);
        alipayPollRef.current = null;
      }
    };
  }, []);

  const amount = order?.total || 0;
  const isPaid = order?.status === 'confirmed' || order?.status === 'shipped' || order?.status === 'delivered';

  const handleConfirmPayment = async () => {
    if (!orderId) return;
    setSubmitting(true);
    setError('');
    try {
      const updated = await ApiService.processOrderPayment(orderId, paymentMethod, transactionNo);
      setOrder((prev) => ({ ...(prev || ({} as Order)), ...updated }));
    } catch (e: any) {
      if (shippingRequestError(e, language)) setShippingFailure(e);
      else setError(notice(language, 'failed'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartAlipay = async () => {
    if (!orderId || !order) return;
    if (payingAlipay) return;

    setError('');
    setPayingAlipay(true);

    let popup: Window | null = null;
    try {
      popup = window.open('about:blank', '_blank', 'noopener,noreferrer,width=520,height=760');
      const data = await ApiService.createAlipayPagePayment(orderId);
      const payUrl = data?.pay_url;
      if (!payUrl) {
        throw new Error(language === 'cn' ? '未获取到支付宝支付链接' : language === 'jp' ? 'Alipayの支払いリンクを取得できませんでした。' : 'Failed to get Alipay payment URL');
      }

      if (popup) {
        popup.location.href = payUrl;
      } else {
        window.location.href = payUrl;
      }

      const maxPoll = 120;
      let pollCount = 0;

      if (alipayPollRef.current) {
        window.clearInterval(alipayPollRef.current);
      }

      alipayPollRef.current = window.setInterval(async () => {
        pollCount += 1;
        try {
          const latest = await ApiService.getOrderById(orderId);
          setOrder(latest);

          const paid = latest.status === 'confirmed' || latest.status === 'shipped' || latest.status === 'delivered';
          if (paid) {
            if (alipayPollRef.current) {
              window.clearInterval(alipayPollRef.current);
              alipayPollRef.current = null;
            }
            try {
              if (popup && !popup.closed) popup.close();
            } catch {}
            alert(language === 'cn' ? '支付成功，订单已更新为已付款。' : language === 'jp' ? '支払いが完了しました。注文を支払い済みに更新しました。' : 'Payment successful. Order marked as paid.');
            setPayingAlipay(false);
            navigate('/history');
            return;
          }

          const popupClosed = !!popup && popup.closed;
          if (popupClosed && pollCount >= 2) {
            if (alipayPollRef.current) {
              window.clearInterval(alipayPollRef.current);
              alipayPollRef.current = null;
            }
            setPayingAlipay(false);
            alert(language === 'cn' ? '支付未成功，请在当前页面重试。' : language === 'jp' ? '支払いが完了していません。このページで再試行してください。' : 'Payment was not successful. Please retry on this page.');
            return;
          }

          if (pollCount >= maxPoll) {
            if (alipayPollRef.current) {
              window.clearInterval(alipayPollRef.current);
              alipayPollRef.current = null;
            }
            setPayingAlipay(false);
            alert(language === 'cn' ? '支付结果未确认，请稍后在订单记录查看。' : language === 'jp' ? '支払い状況を確認できませんでした。後ほど注文履歴をご確認ください。' : 'Payment status not confirmed yet. Please check order history later.');
          }
        } catch (pollErr: any) {
          if (alipayPollRef.current) {
            window.clearInterval(alipayPollRef.current);
            alipayPollRef.current = null;
          }
          setPayingAlipay(false);
          setError(notice(language, 'failed'));
        }
      }, 2500);
    } catch (e: any) {
      try {
        if (popup && !popup.closed) popup.close();
      } catch {}
      setPayingAlipay(false);
      if (shippingRequestError(e, language)) return setShippingFailure(e);
      setError(notice(language, 'failed'));
      alert(language === 'cn' ? '支付未成功，请在当前页面重试。' : language === 'jp' ? '支払いが完了していません。このページで再試行してください。' : 'Payment was not successful. Please retry on this page.');
    }
  };

  if (loading) {
    return <div className="max-w-3xl mx-auto p-10 text-center text-slate-500">Loading payment page...</div>;
  }

  const shippingIssue = shippingRequestError(shippingFailure, language) || (order?.status === 'pending'
    ? (order.address ? shippingAddressError(order.address, language) : notice(language, 'selectAddress'))
    : '');
  if (shippingIssue) {
    return (
      <div className="mx-auto max-w-xl px-6 py-10">
        <div className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-lg font-black text-slate-900">{language === 'cn' ? '订单' : language === 'jp' ? '注文' : 'Order'} #{order?.orderNumber || orderId}</h2>
          <p role="alert" className="font-bold text-red-700">{shippingIssue}</p>
          <p className="text-sm text-slate-600">
            {language === 'cn' ? '请在「我的订单」中编辑这笔订单，核对收货地址和运费后再支付。'
              : language === 'jp' ? '注文履歴からこの注文を編集し、配送先と送料を確認してからお支払いください。'
              : 'Edit this order in My Orders and check the shipping address and fee before paying.'}
          </p>
          <Link to="/history" className="inline-block rounded-2xl bg-blue-600 px-5 py-3 font-bold text-white hover:bg-blue-500">
            {language === 'cn' ? '前往我的订单' : language === 'jp' ? '注文履歴へ' : 'Go to My Orders'}
          </Link>
        </div>
      </div>
    );
  }

  if (!order) {
    return <div className="max-w-3xl mx-auto p-10 text-center text-red-500">{error || 'Order not found.'}</div>;
  }

  const alipayQr = paymentConfig?.methods?.alipay?.qr_image_url || 'images/alipay-qr.jpg';
  const wechatQr = paymentConfig?.methods?.wechat_pay?.qr_image_url || 'images/wechatpay-qr.png';

  return (
    <div className="max-w-5xl mx-auto p-6">
      <div className="bg-white rounded-3xl border border-slate-100 shadow-xl p-8 mb-6">
        <div className="flex flex-col sm:flex-row justify-between gap-4">
          <div>
            <h2 className="text-3xl font-black text-slate-900">
              {language === 'cn' ? '支付页面' : language === 'jp' ? 'お支払いページ' : 'Payment Page'}
            </h2>
            <p className="text-slate-500 mt-2">
              {language === 'cn' ? `订单号：${order.orderNumber || order.id}` : `Order: ${order.orderNumber || order.id}`}
            </p>
          </div>
          <div className="text-right">
            <div className="text-slate-500 text-sm">{language === 'cn' ? '应付金额' : 'Amount'}</div>
            <div className="text-3xl font-black text-blue-600">{getCurrency(language)}{amount.toFixed(2)}</div>
            <div className={`mt-2 inline-block text-xs font-black px-3 py-1 rounded-full ${isPaid ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
              {isPaid ? (language === 'cn' ? '已付款' : language === 'jp' ? '支払い済み' : 'Paid') : (language === 'cn' ? '待支付' : language === 'jp' ? '未払い' : 'Pending Payment')}
            </div>
          </div>
        </div>
      </div>

      {error && <div className="mb-4 p-3 rounded-xl border border-red-200 bg-red-50 text-red-700 text-sm font-bold">{error}</div>}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <button
          onClick={() => setPaymentMethod('alipay')}
          className={`text-left p-6 rounded-3xl border-2 transition-all ${paymentMethod === 'alipay' ? 'border-sky-500 bg-sky-50' : 'border-slate-200 bg-white'}`}
        >
          <div className="font-black text-slate-900 text-lg">Alipay</div>
          <div className="text-xs text-slate-500 mt-1">{paymentConfig?.merchant_display_name || 'Merchant'}</div>
          <div className="mt-4 bg-white border border-slate-200 rounded-2xl p-4 flex justify-center">
            <img src={alipayQr} alt="Alipay QR" className="w-40 h-40 rounded-lg" />
          </div>
        </button>

        <button
          onClick={() => setPaymentMethod('wechat_pay')}
          className={`text-left p-6 rounded-3xl border-2 transition-all ${paymentMethod === 'wechat_pay' ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 bg-white'}`}
        >
          <div className="font-black text-slate-900 text-lg">WeChat Pay</div>
          <div className="text-xs text-slate-500 mt-1">{paymentConfig?.wechat_contact || ''}</div>
          <div className="mt-4 bg-white border border-slate-200 rounded-2xl p-4 flex justify-center">
            <img src={wechatQr} alt="WeChat QR" className="w-40 h-40 rounded-lg" />
          </div>
        </button>
      </div>

      <div className="mt-6 bg-white rounded-3xl border border-slate-100 p-6 shadow-xl">
        <label className="block text-xs font-black text-slate-500 uppercase mb-2">
          {language === 'cn' ? '交易号（可选）' : language === 'jp' ? '取引番号（任意）' : 'Transaction No. (optional)'}
        </label>
        <input
          value={transactionNo}
          onChange={(e) => setTransactionNo(e.target.value)}
          placeholder={language === 'cn' ? '粘贴支付宝/微信流水号（可选）' : 'Paste transaction number (optional)'}
          className="w-full border border-slate-200 rounded-2xl px-4 py-3 outline-none focus:ring-2 focus:ring-blue-500"
        />

        <div className="mt-5 flex flex-wrap gap-3">
          {!isPaid && (
            <button
              onClick={paymentMethod === 'alipay' ? handleStartAlipay : handleConfirmPayment}
              disabled={submitting || payingAlipay}
              className="bg-blue-600 text-white px-6 py-3 rounded-2xl font-black hover:bg-blue-500 transition-all disabled:bg-slate-300"
            >
              {paymentMethod === 'alipay'
                ? (payingAlipay
                    ? (language === 'cn' ? '支付中，等待回调...' : 'Paying, waiting callback...')
                    : (language === 'cn' ? '前往支付宝支付（实时）' : language === 'jp' ? 'Alipayで支払う（リアルタイム）' : 'Pay with Alipay (real-time)'))
                : (submitting
                    ? (language === 'cn' ? '处理中...' : 'Processing...')
                    : (language === 'cn' ? '我已支付，确认并更新订单状态' : language === 'jp' ? '支払い完了・注文状態を更新' : 'I have paid, update order status'))}
            </button>
          )}
          <button onClick={() => navigate('/history')} className="bg-slate-100 text-slate-700 px-6 py-3 rounded-2xl font-black hover:bg-slate-200 transition-all">
            {language === 'cn' ? '返回订单记录' : language === 'jp' ? '注文履歴へ戻る' : 'Back to Orders'}
          </button>
        </div>
      </div>
    </div>
  );
};

const ProductDetail: React.FC<{
  language: Language,
  user: User | null,
  onAddToCart: (item: CartItem) => void,
  onAddBatchToCart: (items: CartItem[]) => void,
  onReplaceCartItemWithBatch?: (oldId: string, items: CartItem[]) => void,
  onUpdateCartItem: (item: CartItem) => void,
  draftProfiles: CartItem[],
  setDraftProfiles: React.Dispatch<React.SetStateAction<CartItem[]>>
}> = ({ language, user, onAddToCart, onAddBatchToCart, onReplaceCartItemWithBatch, onUpdateCartItem, draftProfiles, setDraftProfiles }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const storefrontItem = findStorefrontItem(id);
  const product = INITIAL_PRODUCTS.find(p => p.id === id)
    || (id === ACCESSORY_PRODUCT.id ? ACCESSORY_PRODUCT : undefined)
    || (storefrontItem ? buildStorefrontProduct(storefrontItem) : undefined);
  const t = TRANSLATIONS[language];

  const editItem = location.state?.editItem as CartItem | undefined;
  const returnCartSearch = typeof location.state?.returnCartSearch === 'string' ? location.state.returnCartSearch : '';
  const returnCartPath = `/cart${returnCartSearch}`;
  const isBoardLikeProduct = [
    ProductType.PEGBOARD,
    ProductType.ALUMINUM_PLATE,
    ProductType.MARINE_BOARD,
    ProductType.CABINET_DOOR,
  ].includes(product?.type as ProductType);

  if (!product) return <div className="p-20 text-center font-bold">Product Not Found</div>;

  return (
    <div className="max-w-7xl mx-auto p-6">
      <div className="mb-10">
        <Link to="/" className="inline-flex items-center gap-2 text-sm font-black text-slate-400 hover:text-slate-900 transition-colors uppercase tracking-widest">
          <ArrowLeft className="w-4 h-4" /> {t.home}
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-12">
        {product.type !== ProductType.FRAME && <div className="lg:col-span-1">
           <div className="bg-white p-8 rounded-[3rem] shadow-2xl border border-slate-100 overflow-hidden sticky top-24">
             <img src={product.imageUrl || undefined} alt={product.name[language]} className="w-full h-56 object-cover rounded-3xl mb-8 shadow-md" />
             <h2 className="text-3xl font-black text-slate-900 mb-4">{product.name[language]}</h2>
             <p className="text-slate-500 text-sm leading-relaxed mb-8">{product.description[language]}</p>
             <div className="flex items-center gap-2 text-blue-600 font-black text-xs uppercase bg-blue-50 px-3 py-1.5 rounded-full w-fit">
               <Package className="w-4 h-4" /> {PRODUCT_TYPE_BADGES[product.type]?.[language] || product.type}
             </div>
           </div>
        </div>}
        <div className={product.type === ProductType.FRAME ? 'lg:col-span-4' : 'lg:col-span-3'}>
          {product.type === ProductType.PROFILE ? (
            <ProfileEditor 
              language={language} 
              product={product} 
              user={user}
              initialItem={editItem}
              returnCartPath={returnCartPath}
              onAddBatchToCart={onAddBatchToCart}
              onUpdateItem={onUpdateCartItem}
              draftProfiles={draftProfiles}
              setDraftProfiles={setDraftProfiles}
            />
          ) : isBoardLikeProduct ? (
            <BoardQuoteEditor
              key={`${product.id}-${editItem?.id || 'new'}`}
              language={language}
              product={product}
              user={user}
              initialItem={editItem}
              returnCartPath={returnCartPath}
              onAddToCart={onAddToCart}
              onUpdateItem={onUpdateCartItem}
            />
          ) : product.type === ProductType.FRAME ? (
            <FrameQuoteEditor language={language} product={product} initialItem={editItem} onSave={item=>{if(editItem)onUpdateCartItem(item);else onAddToCart(item);navigate(returnCartPath);}} />
          ) : product.type === ProductType.ACCESSORY ? (
            <AccessoryQuoteEditor
              language={language}
              product={product}
              user={user}
              initialItem={editItem}
              returnCartPath={returnCartPath}
              onAddToCart={onAddToCart}
              onAddBatchToCart={onAddBatchToCart}
              onReplaceItemWithBatch={onReplaceCartItemWithBatch}
              onUpdateItem={onUpdateCartItem}
            />
          ) : product.type === ProductType.STOREFRONT_SKU ? (
            <StorefrontSkuEditor
              language={language}
              itemId={(editItem?.config as any)?.itemId || product.id}
              initialItem={editItem}
              onSave={item => {
                if (editItem) onUpdateCartItem(item); else onAddToCart(item);
                navigate(returnCartPath);
              }}
            />
          ) : product.type === ProductType.CALLIGRAPHY_CABINET
            || product.type === ProductType.WARDROBE
            || product.type === ProductType.DISPLAY_RACK_3_0 ? (
            <FurnitureConfigurator
              language={language}
              type={product.type}
              user={user}
              initialCorner={new URLSearchParams(location.search).get('layout') === 'corner'}
            />
          ) : (
            <div className="p-20 text-center bg-white rounded-[3rem] border-4 border-dashed border-slate-100 flex flex-col items-center">
               <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mb-6">
                 <Package className="w-10 h-10 text-slate-200" />
               </div>
               <p className="font-black text-slate-400 text-xl max-w-xs">{t.framePlaceholder}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const StorefrontNavbar: React.FC<{
  language: Language;
  setLanguage: (lang: Language) => void;
  user: User | null;
  setUser: (user: User | null) => void;
  userMembership: string;
  userStatusLabel: string;
  cartCount: number;
}> = ({ language, setLanguage, user, setUser, userMembership, userStatusLabel, cartCount }) => {
  const t = TRANSLATIONS[language];
  const location = useLocation();
  const navigate = useNavigate();
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const L = (cn: string, en: string, jp: string) => (language === 'cn' ? cn : language === 'jp' ? jp : en);

  useEffect(() => {
    setCategoryOpen(false);
    setMobileMenuOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setCategoryOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCategoryOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  const isHome = location.pathname === '/';
  const isQuickQuote = location.pathname === '/quick-quote';

  const handleSectionJump = (sectionId: string) => {
    setCategoryOpen(false);
    setMobileMenuOpen(false);
    scrollToHomeSection(sectionId, location.pathname, navigate);
  };

  return (
    <nav className="sticky top-0 z-40 border-b border-[#E4E7E0] bg-white/95 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:h-20 sm:px-6 lg:px-8">
        {/* Left Brand */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E2E6DF] text-[#14211D] hover:bg-[#F4F5F1] lg:hidden"
            aria-label={L('打开导航菜单', 'Toggle menu', 'メニュー')}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>

          <Link
            to="/"
            onClick={() => {
              if (isHome) window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="group flex min-w-0 items-center gap-2.5 sm:gap-3"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-600 text-lg font-black text-white shadow-md shadow-brand-600/20 transition group-hover:bg-brand-700 sm:h-11 sm:w-11 sm:rounded-2xl sm:text-2xl">
              M
            </div>
            <div className="flex min-w-0 items-center gap-2">
              <div className="min-w-0 leading-tight">
                <span className="block truncate text-sm font-black tracking-tight text-[#14211D] sm:text-xl">
                  {language === 'cn' ? '萌开了家居' : t.title}
                </span>
                <span className="block truncate text-[9px] font-bold tracking-[0.22em] text-[#687670] sm:text-[10px]">
                  MENGKAILE
                </span>
              </div>
              {user && (
                <span
                  className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[10px] font-black tracking-wider shadow-sm ${
                    userMembership === 'vip_plus'
                      ? 'border-amber-300 bg-gradient-to-r from-amber-400 to-yellow-300 text-amber-900'
                      : userMembership === 'vip'
                        ? 'border-amber-200 bg-amber-100 text-amber-800'
                        : 'border-[#DCE1D9] bg-[#F4F5F1] text-[#37453F]'
                  }`}
                >
                  {userStatusLabel}
                </span>
              )}
            </div>
          </Link>
        </div>

        {/* Center Navigation Links (Desktop) */}
        <div className="hidden items-center gap-7 lg:flex">
          <button
            type="button"
            onClick={() => handleSectionJump('home-top')}
            className={`relative py-2 text-sm font-black transition ${
              isHome ? 'text-brand-600' : 'text-[#2B3833] hover:text-brand-600'
            }`}
          >
            <span>{L('首页', 'Home', 'ホーム')}</span>
            {isHome && <span className="absolute inset-x-0 -bottom-[22px] h-[3px] rounded-full bg-brand-600" />}
          </button>

          {/* 选购品类 ▾ Smooth-Scroll Category Dropdown */}
          <div ref={dropdownRef} className="relative">
            <button
              type="button"
              onClick={() => setCategoryOpen((v) => !v)}
              aria-expanded={categoryOpen}
              className="inline-flex items-center gap-1 py-2 text-sm font-black text-[#2B3833] transition hover:text-brand-600"
            >
              <span>{L('选购品类', 'Categories', 'カテゴリー')}</span>
              <ChevronDown className={`h-4 w-4 transition-transform ${categoryOpen ? 'rotate-180 text-brand-600' : ''}`} />
            </button>

            {categoryOpen && (
              <div className="absolute left-1/2 top-full z-50 mt-3 w-[340px] -translate-x-1/2 rounded-3xl border border-[#DCE1D9] bg-white p-2.5 shadow-2xl shadow-[#14211D]/12">
                <div className="px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-[#7A8781]">
                  {L('下滑或直达各品类专区', 'Jump to Category Section', '各カテゴリーへ移動')}
                </div>
                <div className="space-y-1">
                  {HOME_CATEGORY_SECTIONS.map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => handleSectionJump(sec.id)}
                      className="flex w-full flex-col rounded-2xl px-3.5 py-2.5 text-left transition hover:bg-brand-50"
                    >
                      <span className="text-sm font-black text-[#14211D]">{sec.title[language]}</span>
                      <span className="mt-0.5 text-[11px] font-medium text-[#64726C]">{sec.subtitle[language]}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-2 border-t border-[#ECEFEA] pt-2 px-2 flex items-center justify-between text-xs font-black text-brand-600">
                  <Link to="/catalog" className="py-1 hover:underline">
                    {L('2026 完整价格图册 →', '2026 Price Catalog →', '2026 価格カタログ →')}
                  </Link>
                  <Link to="/ai-chat" className="py-1 hover:underline">
                    {L('✨ 问 AI 顾问', '✨ Ask AI', '✨ AI相談')}
                  </Link>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => handleSectionJump('home-furniture')}
            className="py-2 text-sm font-black text-[#2B3833] transition hover:text-brand-600"
          >
            {L('模块化家具', 'Modular Furniture', 'モジュール家具')}
          </button>

          <Link
            to="/diy-designer"
            target="_blank"
            rel="noopener noreferrer"
            className="py-2 text-sm font-black text-[#2B3833] transition hover:text-brand-600"
          >
            {L('3D 自由搭建', '3D Designer', '3D自由設計')}
          </Link>

          <Link
            to="/quick-quote"
            className={`relative py-2 text-sm font-black transition ${
              isQuickQuote ? 'text-brand-600' : 'text-[#2B3833] hover:text-brand-600'
            }`}
          >
            <span>{L('快速报价', 'Quick Quote', 'クイック見積')}</span>
            {isQuickQuote && <span className="absolute inset-x-0 -bottom-[22px] h-[3px] rounded-full bg-brand-600" />}
          </Link>
        </div>

        {/* Right Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
          <LanguageSwitcher current={language} onChange={setLanguage} />

          <Link
            to="/history"
            className="inline-flex items-center gap-1.5 rounded-xl px-2 py-2 text-xs font-black text-[#2B3833] transition hover:bg-[#F2F4F0] hover:text-brand-600 sm:px-3"
            aria-label={t.history}
          >
            <History className="h-4 w-4" />
            <span className="hidden sm:inline">{L('我的订单', 'Orders', '注文履歴')}</span>
          </Link>

          {user ? (
            <div className="flex items-center gap-1.5">
              <Link
                to="/history"
                className="hidden xl:flex items-center gap-2 rounded-xl border border-[#E2E6DF] bg-[#FAFBF9] px-3 py-1.5 text-xs font-black text-[#14211D] hover:border-brand-600"
              >
                <UserIcon className="h-3.5 w-3.5 text-brand-600" />
                <span className="max-w-[96px] truncate">{user.name}</span>
              </Link>
              <button
                type="button"
                onClick={() => ApiService.logout().then(() => setUser(null))}
                className="rounded-xl p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600"
                aria-label={L('退出登录', 'Log out', 'ログアウト')}
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="rounded-xl border border-[#D8DDD5] bg-white px-2.5 py-1.5 text-[11px] font-black text-[#14211D] transition hover:border-brand-600 hover:text-brand-600 sm:px-3.5 sm:py-2 sm:text-xs"
            >
              {t.login}
            </Link>
          )}

          <Link
            to="/cart"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE1D9] bg-[#FAFBF9] px-3 py-1.5 text-xs font-black text-[#14211D] transition hover:border-brand-600 sm:px-4 sm:py-2"
            aria-label={L('购物车', 'Cart', 'カート')}
          >
            <ShoppingCart className="h-4 w-4 text-brand-600" />
            <span className="hidden sm:inline">{L('购物车', 'Cart', 'カート')}</span>
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] font-black text-white">
              {cartCount}
            </span>
          </Link>
        </div>
      </div>

      {/* Mobile Slide-Down Category Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-[#E6E8E2] bg-white px-4 py-4 shadow-xl lg:hidden">
          <div className="grid grid-cols-1 gap-1.5">
            {HOME_CATEGORY_SECTIONS.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => handleSectionJump(sec.id)}
                className="flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-left hover:bg-brand-50"
              >
                <div>
                  <div className="text-sm font-black text-[#14211D]">{sec.title[language]}</div>
                  <div className="text-[11px] font-medium text-[#64726C]">{sec.subtitle[language]}</div>
                </div>
                <ChevronRight className="h-4 w-4 text-brand-600" />
              </button>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#ECEFEA] pt-3 text-center text-xs font-black">
            <Link
              to="/diy-designer"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-xl bg-brand-600 py-2.5 text-white"
            >
              {L('3D 设计器', '3D Designer', '3D設計')}
            </Link>
            <Link to="/quick-quote" className="rounded-xl border border-[#DCE1D9] bg-[#FAFBF9] py-2.5 text-[#14211D]">
              {L('快速报价', 'Quick Quote', '一括見積')}
            </Link>
            <Link to="/catalog" className="rounded-xl border border-[#DCE1D9] bg-[#FAFBF9] py-2.5 text-[#14211D]">
              {L('价格图册', 'Catalog', 'カタログ')}
            </Link>
          </div>
        </div>
      )}
    </nav>
  );
};

const App: React.FC = () => {
  useEffect(() => {
    let active = true;
    let loading = false;
    const refresh = async () => {
      if (loading || document.visibilityState === 'hidden') return;
      loading = true;
      try {
        const pricing = await ApiService.getProfilePricing();
        if (active) setProfileMaterialPricing(pricing);
      } catch (error) {
        console.warn('Profile pricing refresh failed; retaining the last available tariff.', error);
      } finally { loading = false; }
    };
    void refresh();
    const timer = window.setInterval(refresh, 5 * 60 * 1000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const [language, setLanguage] = useState<Language>(()=>{try{const saved=localStorage.getItem('mengkaile-language');return saved==='en'||saved==='jp'?saved:'cn';}catch{return 'cn';}});
  useEffect(()=>{document.documentElement.lang=language==='cn'?'zh-CN':language==='jp'?'ja':'en';try{localStorage.setItem('mengkaile-language',language);}catch{}},[language]);
  const [showWeChatBrowserNotice, setShowWeChatBrowserNotice] = useState(() => (
    typeof navigator !== 'undefined' && /MicroMessenger/i.test(navigator.userAgent)
  ));
  const [cacheUnavailable, setCacheUnavailable] = useState(false);
  useEffect(() => {
    const warn = () => setCacheUnavailable(true);
    window.addEventListener('cart-cache-unavailable', warn);
    return () => window.removeEventListener('cart-cache-unavailable', warn);
  }, []);
  const [cart, setCart] = useState<CartItem[]>(() => normalizeAccessoryCartItems(readCachedArray<CartItem>(getCacheKey(CART_CACHE_PREFIX))));
  const [draftProfiles, setDraftProfiles] = useState<CartItem[]>(() => readCachedArray<CartItem>(getCacheKey(DRAFT_CACHE_PREFIX)));
  const [user, setUser] = useState<User | null>(null);
  const [checkingDesignerOwner, setCheckingDesignerOwner] = useState(() => ApiService.isAuthenticated());
  const [currentHash, setCurrentHash] = useState(() => window.location.hash);
  const t = TRANSLATIONS[language];
  const userMembership = normalizeMembershipLevel(user?.membershipLevel);
  const userStatusLabel = userMembership === 'vip_plus' ? 'VIP+' : userMembership === 'vip' ? 'VIP' : 'standard';
  const skipNextCartPersistRef = useRef(false);
  const cartDirtyRef = useRef(false);
  const cartRevisionRef = useRef(0);
  const [cartSyncError, setCartSyncError] = useState<'read' | 'write' | null>(null);
  const [cartRetry, setCartRetry] = useState(0);
  const [loadedCartScope, setLoadedCartScope] = useState<string | null>(null);
  const [readyCartScope, setReadyCartScope] = useState<string | null>(null);
  const activeCartScopeRef = useRef<string | null>(null);
  activeCartScopeRef.current = user?.id || null;
  const skipNextServerSyncRef = useRef(false);

  useEffect(() => {
    const syncTabCart = (event: StorageEvent) => {
      const pendingKey = `${getCacheKey(CART_CACHE_PREFIX, user?.id)}:pending`;
      if (event.key === pendingKey) {
        try { acceptCachedArray<boolean>(pendingKey, event.newValue); } catch { /* Invalid cache. */ }
        return;
      }
      if (event.key !== getCacheKey(CART_CACHE_PREFIX, user?.id)) return;
      try {
        const next = acceptCachedArray<CartItem>(event.key!, event.newValue);
        if (!Array.isArray(next)) return;
        cartRevisionRef.current += 1;
        cartDirtyRef.current = false;
        setCartSyncError(previous => previous === 'write' ? null : previous);
        skipNextCartPersistRef.current = true;
        skipNextServerSyncRef.current = true;
        setCart(normalizeAccessoryCartItems(next));
      } catch { /* Retain the current cart if another tab writes invalid data. */ }
    };
    window.addEventListener('storage', syncTabCart);
    return () => window.removeEventListener('storage', syncTabCart);
  }, [user?.id]);


  useEffect(() => {
    const handleHashChange = () => setCurrentHash(window.location.hash);
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const scopeUserId = user?.id || null;
    const hydrateForScope = async () => {
      setReadyCartScope(null);
      setCartSyncError(null);
      if (scopeUserId) {
        const guestCartKey = getCacheKey(CART_CACHE_PREFIX, null);
        const userCartKey = getCacheKey(CART_CACHE_PREFIX, scopeUserId);
        const guestDraftKey = getCacheKey(DRAFT_CACHE_PREFIX, null);
        const userDraftKey = getCacheKey(DRAFT_CACHE_PREFIX, scopeUserId);
        const pendingKey = `${userCartKey}:pending`;
        const hadPendingEdits = readCachedArray<boolean>(pendingKey)[0] === true;
        cartDirtyRef.current = hadPendingEdits;
        const recoveryKey = `${userCartKey}:hydration`;
        const recovery = readCachedArray<{ local: CartItem[]; guest: CartItem[]; baseline: CartItem[]; pending: boolean }>(recoveryKey)[0];
        const localCart = readCachedArray<CartItem>(userCartKey);
        const guestCart = readCachedArray<CartItem>(guestCartKey);
        // These are saved snapshots of the same cart, not fresh purchase actions.
        const mergedLocalCart = normalizeAccessoryCartItems(reconcileCartItems(
          localCart, guestCart,
        ));
        const mergedDrafts = reconcileCartItems(
          readCachedArray<CartItem>(userDraftKey), readCachedArray<CartItem>(guestDraftKey),
        );
        const plan = recovery || { local: localCart, guest: guestCart, baseline: mergedLocalCart, pending: hadPendingEdits };
        writeCachedArray(recoveryKey, [plan]);
        writeCachedArray(userCartKey, mergedLocalCart);
        removeCachedArray(guestCartKey);
        writeCachedArray(userDraftKey, mergedDrafts);
        removeCachedArray(guestDraftKey);
        setCart(mergedLocalCart);
        setDraftProfiles(mergedDrafts);
        setLoadedCartScope(scopeUserId);
        try {
          const remoteCart = await ApiService.getCart();
          if (cancelled || activeCartScopeRef.current !== scopeUserId) return;
          const restored = restoreCartSnapshot(plan.local, plan.guest, remoteCart.items, plan.pending);
          cartDirtyRef.current = true;
          setCart(current => normalizeAccessoryCartItems(finishCartHydration(plan.baseline, current, restored)));
          removeCachedArray(guestCartKey);
          setReadyCartScope(scopeUserId);
        } catch (error) {
          // Preserve local changes, but never overwrite an unread server cart.
          if (cancelled || activeCartScopeRef.current !== scopeUserId) return;
          setCartSyncError('read');
          console.warn('Cart server hydration skipped; local cart retained:', error);
        }
      } else {
        cartDirtyRef.current = false;
        setCart(normalizeAccessoryCartItems(readCachedArray<CartItem>(getCacheKey(CART_CACHE_PREFIX, null))));
        setDraftProfiles(readCachedArray<CartItem>(getCacheKey(DRAFT_CACHE_PREFIX, null)));
        setLoadedCartScope(null);
      }
    };

    hydrateForScope();

    return () => {
      cancelled = true;
    };
  }, [user?.id, cartRetry]);

  useEffect(() => {
    if (loadedCartScope !== (user?.id || null)) return;
    if (skipNextCartPersistRef.current) {
      skipNextCartPersistRef.current = false;
      return;
    }
    writeCachedArray(getCacheKey(CART_CACHE_PREFIX, user?.id), cart);
    if (user?.id && cartDirtyRef.current) writeCachedArray(`${getCacheKey(CART_CACHE_PREFIX, user.id)}:pending`, [true]);
    if (user?.id && readyCartScope === user.id) removeCachedArray(`${getCacheKey(CART_CACHE_PREFIX, user.id)}:hydration`);
  }, [cart, user?.id, loadedCartScope, readyCartScope]);

  useEffect(() => {
    if (loadedCartScope !== (user?.id || null)) return;
    writeCachedArray(getCacheKey(DRAFT_CACHE_PREFIX, user?.id), draftProfiles);
  }, [draftProfiles, user?.id, loadedCartScope]);

  useEffect(() => {
    if (!user?.id || readyCartScope !== user.id) return;

    if (skipNextServerSyncRef.current) {
      skipNextServerSyncRef.current = false;
      return;
    }

    const syncingScope = user.id;
    const syncingRevision = cartRevisionRef.current;
    const syncTimer = window.setTimeout(() => {
      ApiService.syncCart(cart).then(() => {
        if (activeCartScopeRef.current === syncingScope && cartRevisionRef.current === syncingRevision) {
          cartDirtyRef.current = false;
          setCartSyncError(null);
          writeCachedArray(`${getCacheKey(CART_CACHE_PREFIX, syncingScope)}:pending`, []);
        }
      }).catch((error) => {
        if (activeCartScopeRef.current === syncingScope && cartRevisionRef.current === syncingRevision) {
          setCartSyncError('write');
        }
        console.warn('Background cart sync failed:', error);
      });
    }, cart.length ? 700 : 0);

    return () => {
      window.clearTimeout(syncTimer);
    };
  }, [cart, user?.id, readyCartScope]);

  useEffect(() => {
    let mounted = true;

    const syncCurrentUser = async () => {
      // If there is no token, keep frontend user logged out.
      if (!ApiService.isAuthenticated()) {
        if (mounted) setUser(null);
        return;
      }

      const requestedToken = ApiService.getToken();
      const latest = await ApiService.getCurrentUser();
      if (!mounted || requestedToken !== ApiService.getToken() || requestedToken !== localStorage.getItem('authToken')) return;

      // Always adopt latest backend user snapshot (including membershipLevel).
      if (latest || !ApiService.isAuthenticated()) setUser(latest);
    };

    // Initial load
    syncCurrentUser().finally(() => { if (mounted) setCheckingDesignerOwner(false); });

    // Keep VIP/membership status in sync with backend changes.
    const pollId = window.setInterval(syncCurrentUser, 60_000);

    // Refresh immediately when user returns to the page.
    const handleFocus = () => {
      syncCurrentUser();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        syncCurrentUser();
      }
    };

    // A session change in another tab must re-initialize both the API client
    // and the per-account cart/draft scopes before the next project action.
    const refreshSession = (event: StorageEvent) => {
      if ((event.key === 'authToken' || event.key === null) && ApiService.getToken() !== localStorage.getItem('authToken')) {
        window.location.reload();
      }
    };
    window.addEventListener('storage', refreshSession);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      mounted = false;
      window.clearInterval(pollId);
      window.removeEventListener('storage', refreshSession);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  const updateCart: React.Dispatch<React.SetStateAction<CartItem[]>> = (value) => {
    cartDirtyRef.current = true;
    cartRevisionRef.current += 1;
    setCart(previous => repriceMetalBoards(normalizeAccessoryCartItems(typeof value === 'function' ? value(previous) : value)));
  };

  const replaceCartItemWithBatch = (oldId: string, replacements: CartItem[]) => {
    if (!replacements.length) return;
    updateCart(previous => {
      const targetIndex = previous.findIndex(entry => entry.id === oldId);
      if (targetIndex < 0) return [...previous, ...prepareCartAdditions(replacements)];
      const existing = previous[targetIndex];
      const first = preserveCartEntryMetadata(existing, replacements[0]);
      const extras = prepareCartAdditions(replacements.slice(1).map(row => preserveCartEntryMetadata(existing, row)));
      return [
        ...previous.slice(0, targetIndex),
        first,
        ...extras,
        ...previous.slice(targetIndex + 1),
      ];
    });
  };

  const addCartItems = (items: CartItem[], mode: 'append' | 'replace' | 'replace-project' = 'append') => {
    const added = prepareCartAdditions(items);
    updateCart(previous => mode === 'replace' ? added
      : mode === 'replace-project' ? replaceCartProject(previous, added) : [...previous, ...added]);
  };

  const addConfirmedAIItems = (items: CartItem[], mode: 'append' | 'replace' = 'append') => {
    // Replaying one confirmed AI response must remain idempotent, including
    // after server sync. Ordinary explicit purchases still get separate rows.
    const added = prepareCartAdditions(items).map((item, index) => ({
      ...item, id: items[index].id, config: { ...item.config, cartEntryId: items[index].id },
    }));
    updateCart(previous => mode === 'replace' ? added : [...previous, ...added.filter(item => !previous.some(existing => existing.id === item.id))]);
  };

  // Product editing rebuilds config. Keep a metal board's chosen mounting holes
  // until review, where the customer can check them against the new dimensions.
  const updateCartItem = (item: CartItem) => updateCart(previous => previous.map(existing => {
    if (existing.id !== item.id) return existing;
    const updated = preserveCartEntryMetadata(existing, item);
    const mount = existing.config?.pegMount;
    if (mount && mount.type !== 'panel' && isPegboardPart(item) && !isMarineBoardItem(item) && !isPegboardDoor(item)) {
      updated.config.pegMount = mount;
    }
    return updated;
  }));

  const onEditOrder = (o: Order) => {
    updateCart(detachOrderProjects(prepareCartAdditions(o.items)));
    // Navigate with the order's address info so the cart pre-selects the correct address
    window.location.hash = `/cart?addressId=${encodeURIComponent(o.addressId || o.address?.id || '')}&editOrderId=${encodeURIComponent(o.id)}`;
  };

  const onGoToPayment = (o: Order) => {
    window.location.hash = `/payment/${encodeURIComponent(o.id)}`;
  };

  const onSaveCartSuccess = (remainingItems: CartItem[] = []) => {
    const normalizedRemaining = repriceMetalBoards(normalizeAccessoryCartItems(remainingItems));
    skipNextServerSyncRef.current = true;
    cartRevisionRef.current += 1;
    cartDirtyRef.current = false;
    setCartSyncError(null);
    writeCachedArray(`${getCacheKey(CART_CACHE_PREFIX, user?.id)}:pending`, []);
    setCart(normalizedRemaining);
    writeCachedArray(getCacheKey(CART_CACHE_PREFIX, user?.id), normalizedRemaining);
  };

  const isPreviewRoute = currentHash.startsWith('#/preview');
  const isAIChatRoute = currentHash.startsWith('#/ai-chat');
  const isDesignerRoute = currentHash.startsWith('#/diy-designer') || currentHash.startsWith('#/pegboard-cad');
  const isHomeRoute = currentHash === '' || currentHash === '#' || currentHash === '#/' || /^#\/\?/.test(currentHash);
  const weChatNotice = {
    cn: {
      title: '请使用手机浏览器打开',
      body: '微信内置浏览器可能无法下载客户 PDF，也可能导致订单 PDF 未上传到后台。',
      action: '请点击右上角「···」，选择「在浏览器打开」。',
      continue: '仍在微信中继续浏览',
    },
    en: {
      title: 'Please open in your browser',
      body: 'WeChat\'s built-in browser may block customer PDF downloads and order PDF uploads.',
      action: 'Tap “···” in the top-right corner, then choose “Open in Browser”.',
      continue: 'Continue in WeChat',
    },
    jp: {
      title: 'ブラウザで開いてください',
      body: 'WeChat内ブラウザでは、PDFのダウンロードや注文PDFのアップロードに失敗する場合があります。',
      action: '右上の「···」をタップし、「ブラウザで開く」を選択してください。',
      continue: 'WeChat内で続ける',
    },
  }[language];

  return (
    <HashRouter>
      <RouteHashSync onChange={setCurrentHash} language={language} />
      <div className={`min-h-screen font-sans text-slate-900 selection:bg-brand-100 selection:text-brand-950 ${isPreviewRoute || isDesignerRoute || isAIChatRoute || isHomeRoute ? '' : 'bg-slate-50 pb-20'}`}>
        {cartSyncError && <div role="alert" className="print:hidden bg-amber-50 p-3 text-sm text-amber-900">
          {cartSyncError === 'read'
            ? { cn: '云端购物车暂时未能读取，当前修改保存在本机，尚未同步。', en: 'Could not load your cart. Local changes have not synced.', jp: 'カートを読み込めませんでした。この端末の変更は未同期です。' }[language]
            : { cn: '购物车已在本机更新，暂未同步到云端。', en: 'Cart updated locally. Changes have not synced to your account.', jp: 'カートはこの端末で更新されましたが、まだ同期されていません。' }[language]}
          <button type="button" className="ml-3 underline" onClick={() => setCartRetry(value => value + 1)}>
            {{ cn: '重试同步', en: 'Retry sync', jp: '再同期' }[language]}
          </button>
        </div>}
        {cacheUnavailable && <div role="alert" className="print:hidden fixed bottom-4 left-4 right-4 z-[10001] rounded-xl bg-amber-100 p-4 text-amber-950 shadow-lg">浏览器存储空间不足，购物车仍可继续使用，但刷新或关闭页面可能丢失本次更改。请先保存设计或完成订单。<button className="ml-4 underline" onClick={() => setCacheUnavailable(false)}>知道了</button></div>}
        {showWeChatBrowserNotice && !/^#\/catalog\/?(?:\?|$)/i.test(currentHash) && (
          <div className="fixed inset-0 z-[10000] flex items-start justify-center bg-slate-950/65 px-4 pt-16 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="wechat-browser-title">
            <div className="relative w-full max-w-md rounded-[2rem] border border-amber-200 bg-white p-6 shadow-2xl">
              <button
                type="button"
                onClick={() => setShowWeChatBrowserNotice(false)}
                className="absolute right-4 top-4 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label={weChatNotice.continue}
              >
                <X className="h-5 w-5" />
              </button>
              <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-2xl font-black text-amber-700">···</div>
              <h2 id="wechat-browser-title" className="pr-10 text-2xl font-black text-slate-900">{weChatNotice.title}</h2>
              <p className="mt-3 text-sm font-bold leading-6 text-slate-600">{weChatNotice.body}</p>
              <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm font-black leading-6 text-amber-900">
                {weChatNotice.action}
              </div>
              <button
                type="button"
                onClick={() => setShowWeChatBrowserNotice(false)}
                className="mt-5 w-full rounded-2xl bg-slate-100 px-4 py-3 text-sm font-black text-slate-600 hover:bg-slate-200"
              >
                {weChatNotice.continue}
              </button>
            </div>
          </div>
        )}
        {!isPreviewRoute && !isDesignerRoute && !isAIChatRoute && (
          <StorefrontNavbar
            language={language}
            setLanguage={setLanguage}
            user={user}
            setUser={setUser}
            userMembership={userMembership}
            userStatusLabel={userStatusLabel}
            cartCount={cart.length}
          />
        )}

        {!isPreviewRoute && !isDesignerRoute && !isHomeRoute && <AIChatBar language={language} onLanguageChange={setLanguage} key={user?.id || 'guest'} user={user} cart={cart} onAddToCart={addConfirmedAIItems} />}
        <React.Suspense fallback={<div role="status" className="p-12 text-center">{language === 'cn' ? '加载中…' : language === 'jp' ? '読み込み中…' : 'Loading…'}</div>}>
        <Routes>
          <Route path="/ai-chat" element={null} />
          <Route path="/" element={<HomePage language={language} user={user} />} />
          <Route path="/catalog" element={<React.Suspense fallback={<div className="p-12 text-center">正在加载画册…</div>}><PrintableCatalog user={user} language={language} /></React.Suspense>} />
          <Route path="/color-process-preview" element={<React.Suspense fallback={<div className="p-12">正在加载试验预览…</div>}><ColorProcessPreview language={language} /></React.Suspense>} />
          <Route path="/pegboard-cad" element={<React.Suspense fallback={<div className="p-12">正在加载洞洞板图纸…</div>}><PegboardCad language={language} /></React.Suspense>} />
          <Route path="/diy-designer" element={(
            <React.Suspense fallback={<div className="min-h-[70vh] flex items-center justify-center text-slate-400 font-black">{language === 'cn' ? '正在加载 3D 设计器…' : language === 'jp' ? '3D デザイナーを読み込み中…' : 'Loading 3D designer…'}</div>}>
              {!checkingDesignerOwner && <DIYDesigner key={user?.id ?? 'guest'}
                language={language}
                onLanguageChange={setLanguage}
                user={user}
                cartItemCount={cart.length}
                cartItems={cart}
                onAddBatchToCart={addCartItems}
              />}
            </React.Suspense>
          )} />
          <Route path="/quick-quote" element={(
            <React.Suspense fallback={<div className="min-h-[70vh] flex items-center justify-center text-slate-400 font-black">Loading…</div>}>
              <QuickQuote language={language} user={user} />
            </React.Suspense>
          )} />
          <Route path="/login" element={<Auth language={language} onLogin={(u) => { setUser(u); }} />} />
          <Route path="/history" element={user ? <UserProfile user={user} language={language} setUser={setUser} onEditOrder={onEditOrder} onGoToPayment={onGoToPayment} /> : (
            <div className="max-w-md mx-auto my-24 p-10 bg-white rounded-3xl shadow-xl border border-slate-100 text-center flex flex-col items-center">
              <UserIcon className="w-16 h-16 text-slate-200 mb-5"/>
              <p className="font-black text-slate-800 text-xl mb-2">{language === 'cn' ? '登录后查看订单与账户信息' : language === 'jp' ? '注文履歴を確認するにはログインしてください' : 'Please sign in to view your orders'}</p>
              <p className="text-sm text-slate-500 mb-6">{language === 'cn' ? '可下载历史生产单 PDF、管理收货地址与开票抬头。' : language === 'jp' ? '生産明細PDFのダウンロードや配送先・発票情報の管理が可能です。' : 'Download production PDFs and manage shipping addresses and invoice details.'}</p>
              <Link to="/login?redirect=/history" className="inline-flex items-center gap-2 bg-brand-600 text-white px-8 py-3.5 rounded-2xl font-black hover:bg-brand-700 transition-all shadow-lg">
                {t.login} <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          )} />
          <Route path="/section/a-pillar-milling" element={<APillarMillingPage language={language} user={user} />} />
          <Route path="/section/:sectionId" element={<StorefrontSectionPage language={language} onAddToCart={(item) => addCartItems([item])} />} />
          <Route path="/product/:id" element={<ProductDetail language={language} user={user} onAddToCart={(item) => addCartItems([item])} onAddBatchToCart={addCartItems} onReplaceCartItemWithBatch={replaceCartItemWithBatch} onUpdateCartItem={updateCartItem} draftProfiles={draftProfiles} setDraftProfiles={setDraftProfiles} />} />
          <Route path="/cart" element={<Cart cart={cart} language={language} setCart={updateCart} user={user} updateUser={setUser}
            cartReady={loadedCartScope === (user?.id || null) && (user?.id ? readyCartScope === user.id : !ApiService.isAuthenticated())}
            onSaveCartSuccess={onSaveCartSuccess} />} />
          <Route path="/payment/:orderId" element={<PaymentPage language={language} user={user} />} />
          <Route path="/preview" element={(
            <React.Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-100 text-slate-400 font-black">Loading…</div>}>
              <FactorySheetPreviewPage />
            </React.Suspense>
          )} />
        </Routes>
        </React.Suspense>
      </div>
    </HashRouter>
  );
};

export default App;
