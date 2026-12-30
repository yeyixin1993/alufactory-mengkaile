// Real API Service connecting to Flask backend
export type { OrderPdfStatus } from '../types';
import { Order, type OrderPdfStatus, type Language, User, Address, CartItem, ProductType, InvoiceInfo } from '../types';
import { normalizeMembershipLevel } from '../utils/membership';
import { PayloadSecurity } from './payloadSecurity';
import { compactOrderPayload } from '../utils/orderTransport';
import { INITIAL_PRODUCTS, PROFILE_VARIANTS } from '../constants';
import { isValidShippingPhone, normalizeShippingPhone } from '../utils/shippingPhone';
import type { ProfileMaterialPricing } from '../data/profileMaterialPricing';
import type { PegboardUpload } from '../utils/pegboardOrder';
import type { StepResult, StepSolid } from '../utils/stepGeometry';

const normalizeBaseUrl = (url: string) => url.replace(/\/+$/, '');

const prepareShippingPhone = (value: string) => {
  const phone = normalizeShippingPhone(value);
  if (!isValidShippingPhone(phone)) {
    throw new Error('Shipping phone must be 11 digits, optionally followed by "-" and a 4-digit virtual number');
  }
  return phone;
};

/** 检测 URL 是否指向 localhost */
const isLocalhostUrl = (url: string) => {
  try {
    const u = new URL(url);
    return u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  } catch {
    return false;
  }
};

/** 检测当前页面是否运行在非 localhost 环境 */
const isRunningRemotely = () => {
  if (typeof window === 'undefined') return false;
  const host = window.location?.hostname;
  return !!host && host !== 'localhost' && host !== '127.0.0.1';
};

const isBrowserLocalhost = () => {
  if (typeof window === 'undefined') return false;
  const host = window.location?.hostname;
  return host === 'localhost' || host === '127.0.0.1';
};

const resolveApiBaseUrl = () => {
  const envUrl = (import.meta.env.VITE_API_URL || '').trim();
  if (envUrl) {
    const normalized = normalizeBaseUrl(envUrl);
    // 防止部署到远程服务器后仍然调用 localhost
    if (isLocalhostUrl(normalized) && isRunningRemotely()) {
      console.warn(
        `[apiService] VITE_API_URL 指向 localhost (${normalized})，但页面运行在 ${window.location.origin}，自动切换为当前域名`
      );
      return `${normalizeBaseUrl(window.location.origin)}/api`;
    }
    return normalized;
  }

  if (typeof window !== 'undefined') {
    const runtimeUrl = (window as any).__API_BASE_URL__;
    if (typeof runtimeUrl === 'string' && runtimeUrl.trim()) {
      return normalizeBaseUrl(runtimeUrl.trim());
    }

    // Local dev fallback: if frontend runs on Vite (localhost:3000), call Flask backend directly on port 5001.
    if (isBrowserLocalhost()) {
      return 'http://127.0.0.1:5001/api';
    }

    if (window.location?.origin) {
      return `${normalizeBaseUrl(window.location.origin)}/api`;
    }
  }

  return 'https://mengkaile.top/api'; // Default fallback
};

export type DesignerProject = {
  id: string; name: string; revision: number; itemCount: number; createdAt: string; updatedAt: string;
};

class ApiServiceClass {
  designerProjects = {
    list: (): Promise<{ projects: DesignerProject[]; limit: number }> =>
      this.request('GET', '/designer/projects'),
    open: (id: string): Promise<{ project: DesignerProject; document: unknown }> =>
      this.request('GET', '/designer/projects/' + encodeURIComponent(id)),
    create: (name: string, document: object): Promise<{ project: DesignerProject }> =>
      this.request('POST', '/designer/projects', { name, document }),
    update: (id: string, revision: number, changes: { name?: string; document?: object }): Promise<{ project: DesignerProject }> =>
      this.request('PUT', '/designer/projects/' + encodeURIComponent(id), { revision, ...changes }),
    remove: (id: string, revision: number): Promise<{ success: boolean }> =>
      this.request('DELETE', '/designer/projects/' + encodeURIComponent(id), { revision }),
  };
  private async stepExchange(operation: 'import' | 'export', body: BodyInit, signal?: AbortSignal) {
    const response = await fetch(`${this.getApiBaseUrl()}/designer/step/${operation}`, {
      method: 'POST', signal, body,
      headers: { 'Content-Type': operation === 'export' ? 'application/json' : 'model/step' },
    });
    const type = response.headers.get('content-type') || '';
    if (!response.ok || !type.includes(operation === 'import' ? 'application/json' : 'model/step')) {
      const error = await response.json().catch(() => null);
      throw new Error(error?.error || (response.status === 413 ? '文件过大，请拆分装配。' : 'STEP 转换服务暂不可用，请稍后重试。'));
    }
    return response;
  }

  async importStep(file: File, signal?: AbortSignal): Promise<StepResult> {
    if (!/\.(stp|step)$/i.test(file.name) || !file.size || file.size > 20 * 1024 * 1024) {
      throw new Error('请选择不超过 20 MB 的 .step 或 .stp 文件。');
    }
    return (await this.stepExchange('import', file, signal)).json();
  }

  async exportStep(parts: StepSolid[], signal?: AbortSignal): Promise<Blob> {
    return (await this.stepExchange('export', JSON.stringify({ parts }), signal)).blob();
  }

  async getProfileColorProcesses() {
    return this.request('GET', '/profiles/color-processes');
  }
  async aiRequest(endpoint: string, data?: unknown) {
    return this.request(data === undefined ? 'GET' : 'POST', `/ai${endpoint}`, data);
  }
  private authToken: string | null = localStorage.getItem('authToken');
  private apiBaseUrl: string | null = null;
  private hasLoggedApiBase = false;
  private payloadSecurity = new PayloadSecurity(() => this.getApiBaseUrl());
  private hasLoggedEncryptionFallback = false;
  // A cart PUT replaces the complete snapshot. Never let an older, slower
  // request finish after a newer one and restore deleted quantities/items.
  private cartSyncQueue: Promise<unknown> = Promise.resolve();

  private shouldEncryptPayload(method: string, endpoint: string): boolean {
    const normalizedMethod = method.toUpperCase();

    if (normalizedMethod === 'POST' && endpoint === '/auth/register') return true;
    if (normalizedMethod === 'POST' && endpoint === '/auth/login') return true;
    if (normalizedMethod === 'POST' && endpoint === '/auth/change-password') return true;
    if (normalizedMethod === 'POST' && /\/users\/[^/]+\/addresses$/.test(endpoint)) return true;
    if (normalizedMethod === 'PUT' && /\/users\/addresses\/[^/]+$/.test(endpoint)) return true;
    if (normalizedMethod === 'PUT' && /\/users\/[^/]+$/.test(endpoint)) return true;
    if (normalizedMethod === 'POST' && endpoint === '/orders') return true;

    return false;
  }

  private extractMembershipLevel(source: any): string {
    return normalizeMembershipLevel(
      source?.membership_level ??
      source?.membershipLevel ??
      source?.membership ??
      source?.level
    );
  }

  private getApiBaseUrl(): string {
    if (!this.apiBaseUrl) {
      this.apiBaseUrl = resolveApiBaseUrl();
    }
    if (!this.hasLoggedApiBase) {
      this.hasLoggedApiBase = true;
      console.info(`[apiService] Using API base URL: ${this.apiBaseUrl}`);
    }
    return this.apiBaseUrl;
  }

  private async request(method: string, endpoint: string, data?: any, signal?: AbortSignal) {
    const API_BASE_URL = this.getApiBaseUrl();
    const requestToken = this.authToken;
    const checkProjectSession = () => {
      if (endpoint.startsWith('/designer/projects') && (!requestToken ||
        requestToken !== this.authToken || requestToken !== localStorage.getItem('authToken'))) {
        throw new Error('登录账号已切换，请重新打开设计器。');
      }
    };
    const originalData = data;
    let requestData = data;
    let encryptedAttempted = false;

    if (requestData && this.shouldEncryptPayload(method, endpoint)) {
      try {
        requestData = await this.payloadSecurity.encryptObject(requestData);
        encryptedAttempted = true;
      } catch (error) {
        // Backward compatibility: old backend may not provide /auth/public-key yet.
        if (!this.hasLoggedEncryptionFallback) {
          this.hasLoggedEncryptionFallback = true;
          console.warn(
            '[apiService] Payload encryption unavailable on server; falling back to standard HTTPS JSON.',
            error
          );
        }
      }
    }

    const options: RequestInit = {
      method,
      signal,
      headers: {
        'Content-Type': 'application/json',
      },
    };

    if (requestToken) {
      options.headers = {
        ...options.headers,
        Authorization: `Bearer ${requestToken}`,
      };
    }

    const doFetch = async (bodyData: any) => {
      checkProjectSession();
      const reqOptions: RequestInit = {
        ...options,
        body: bodyData ? JSON.stringify(bodyData) : undefined,
      };
      const resp = await fetch(`${API_BASE_URL}${endpoint}`, reqOptions);
      let payload: any = null;
      try {
        payload = await resp.json();
      } catch {
        payload = null;
      }
      checkProjectSession();
      return { resp, payload };
    };

    let { resp: response, payload: responsePayload } = await doFetch(requestData);

    if (!response.ok && encryptedAttempted && originalData) {
      const message = String(responsePayload?.error || responsePayload?.message || '').toLowerCase();
      const isDecryptError = message.includes('decrypt') || message.includes('encrypted payload');
      if (response.status === 400 && isDecryptError) {
        console.warn(`[apiService] Encrypted request failed on ${endpoint}, retrying with plain JSON payload.`);
        const retry = await doFetch(originalData);
        response = retry.resp;
        responsePayload = retry.payload;
      }
    }

    if (!response.ok) {
      const isPasswordMismatch =
        endpoint === '/auth/change-password' &&
        String(responsePayload?.error || '').toLowerCase().includes('old password');
      if (response.status === 401 && !isPasswordMismatch && requestToken && this.authToken === requestToken
          && localStorage.getItem('authToken') === requestToken) {
        // Token expired
        localStorage.removeItem('authToken');
        this.authToken = null;
        window.location.href = '/#/login';
      }
      const failure = new Error(responsePayload?.error || responsePayload?.message || `API request failed (${response.status})`) as Error & { payload?: any; status?: number };
      // Keep the body reachable: the AI advisor switches on the machine-readable `reason`
      // (why a visitor was refused), which the message text alone cannot express.
      failure.payload = responsePayload;
      failure.status = response.status;
      throw failure;
    }

    return responsePayload ?? {};
  }

  async getProfilePricing(): Promise<ProfileMaterialPricing> {
    const data = await this.request('GET', '/profiles/pricing');
    return data.pricing;
  }

  async getProfileInventory(): Promise<Array<{ variantId: string; colorId: string; totalMeters: number }>> {
    const data = await this.request('GET', '/profiles/inventory');
    return Array.isArray(data?.inventory) ? data.inventory.map((row: any) => ({
      variantId: String(row.variant_id || ''),
      colorId: String(row.color_id || ''),
      totalMeters: Number(row.total_meters || 0),
    })) : [];
  }

  async getAccessoryInventory(): Promise<Array<{
    accessoryId: string;
    profileSize: string;
    quantity: number;
  }>> {
    const data = await this.request('GET', '/accessories/inventory');
    return Array.isArray(data?.inventory) ? data.inventory.map((row: any) => ({
      accessoryId: String(row.accessory_id || ''),
      profileSize: String(row.profile_size || ''),
      quantity: Math.max(0, Number(row.quantity || 0)),
    })) : [];
  }

  // ===== AUTH =====
  async register(phone: string, password: string, username: string) {
    const data = await this.request('POST', '/auth/register', {
      phone,
      password,
      username,
    });
    if (data.access_token) {
      this.authToken = data.access_token;
      localStorage.setItem('authToken', data.access_token);
    }
    return {
      id: data.user.id,
      phone: data.user.phone,
      name: data.user.username,
      password: '',
      role: 'customer' as const,
      membershipLevel: this.extractMembershipLevel(data.user),
      addresses: [],
    };
  }

  async login(phone: string, password: string) {
    const data = await this.request('POST', '/auth/login', {
      phone,
      password,
    });
    if (data.access_token) {
      this.authToken = data.access_token;
      localStorage.setItem('authToken', data.access_token);
    }
    
    // Fetch complete user data including addresses
    const user = await this.getCurrentUser();
    return user || {
      id: data.user.id,
      phone: data.user.phone,
      name: data.user.username,
      password: '',
      role: 'customer' as const,
      membershipLevel: this.extractMembershipLevel(data.user),
      addresses: data.user.addresses || [],
    };
  }

  async getCurrentUser() {
    // Always read fresh from localStorage in case token was just set
    const token = localStorage.getItem('authToken');
    if (!token) {
      console.log('No auth token found in localStorage');
      return null;
    }
    
    try {
      const data = await this.request('GET', '/auth/me');
      const user = data.user || data;
      if (user.admin_role === 'fulfillment') return null;
      return {
        id: user.id,
        phone: user.phone,
        name: user.username,
        password: '',
        role: 'customer' as const,
        membershipLevel: this.extractMembershipLevel(user),
        addresses: data.addresses || user.addresses || [],
        invoiceInfo: user.invoice_info,
      };
    } catch (e) {
      console.error('getCurrentUser error:', e);
      return null;
    }
  }

  async logout() {
    this.authToken = null;
    localStorage.removeItem('authToken');
    try {
      await this.request('POST', '/auth/logout');
    } catch (e) {
      // Logout endpoint may return 401 if token expired, but we're clearing local state anyway
      console.log('Logout completed locally');
    }
  }

  async changePassword(oldPassword: string, newPassword: string) {
    await this.request('POST', '/auth/change-password', {
      old_password: oldPassword,
      new_password: newPassword,
    });
  }

  // ===== USER =====
  async updateInvoiceInfo(userId: string, invoiceInfo: InvoiceInfo): Promise<InvoiceInfo> {
    const data = await this.request('PUT', `/users/${userId}`, { invoice_info: invoiceInfo });
    return (data.user || data).invoice_info;
  }

  async updateUser(user: User) {
    const data = await this.request('PUT', `/users/${user.id}`, {
      username: user.name,
    });
    const payload = data.user || data;
    return {
      id: payload.id || user.id,
      phone: payload.phone || user.phone,
      name: payload.username || user.name,
      password: '',
      role: 'customer' as const,
      membershipLevel: this.extractMembershipLevel({
        membership_level: payload.membership_level,
        membershipLevel: user.membershipLevel,
      }),
      addresses: payload.addresses || user.addresses || [],
      invoiceInfo: payload.invoice_info || user.invoiceInfo,
    };
  }

  async saveUserAddress(userId: string, addr: Address) {
    // Save only this address. A conflicting legacy entry must not block corrections to another.
    const payload = {
      recipient_name: addr.recipient_name,
      phone: prepareShippingPhone(addr.phone),
      province: addr.province,
      detail: addr.detail,
    };
    const result = addr.id
      ? await this.request('PUT', `/users/addresses/${addr.id}`, payload)
      : await this.request('POST', `/users/${userId}/addresses`, { ...payload, is_default: addr.isDefault });
    const addressId: string = result.address.id;
    const user = await this.getCurrentUser();
    if (!user || user.id !== userId) throw new Error('Failed to fetch updated user');
    return { user, addressId };
  }

  async deleteAddress(addressId: string) {
    await this.request('DELETE', `/users/addresses/${addressId}`);
    return await this.getCurrentUser();
  }

  // ===== PRODUCTS (fallback to mock) =====
  async getProducts() {
    // Products are read-only, use local data
    return Promise.resolve([]);
  }

  async getVariants() {
    return Promise.resolve([]);
  }

  async getColors() {
    return Promise.resolve([]);
  }

  // ===== CART =====
  private getProductMeta(productId: string) {
    return INITIAL_PRODUCTS.find((p) => p.id === productId);
  }

  private mapServerCartItem(item: any): CartItem {
    const quantity = Math.max(1, Number(item?.quantity) || 1);
    const unitPriceFromConfig = Number(item?.config?.unitPrice);
    const unitPrice = Number(item?.unit_price) || (Number.isFinite(unitPriceFromConfig) ? unitPriceFromConfig : 0);
    const totalPrice = Number(item?.total_price) || Number((unitPrice * quantity).toFixed(2));
    const productId = String(item?.product_id || item?.id || 'unknown');
    const productName = String(item?.product_name || productId);
    const productType = String(item?.product_type || ProductType.PROFILE);
    const productMeta = this.getProductMeta(productId);
    const productNameCN = productMeta?.name?.cn || productName;
    const productNameEN = productMeta?.name?.en || productName;
    const productNameJP = productMeta?.name?.jp || productName;

    return {
      id: String(item?.config?.cartEntryId || item?.id || `${productId}_${Math.random().toString(36).slice(2, 8)}`),
      product: {
        id: productId,
        type: productType as ProductType,
        name: { en: productNameEN, cn: productNameCN, jp: productNameJP },
        description: { en: '', cn: '', jp: '' },
        basePrice: unitPrice,
        imageUrl: '',
      },
      quantity,
      config: item?.config || {},
      totalPrice,
    };
  }

  async getCart() {
    const token = this.authToken;
    await this.cartSyncQueue;
    this.assertCartSession(token);
    const data = await this.request('GET', '/cart');
    this.assertCartSession(token);
    if (!Array.isArray(data.items)) throw new Error('Invalid cart response');
    return {
      items: data.items.map((item: any) => this.mapServerCartItem(item)),
    };
  }

  private assertCartSession(token: string | null) {
    if (!token || this.authToken !== token || localStorage.getItem('authToken') !== token) {
      throw new Error('Cart session changed; pending synchronization cancelled');
    }
  }

  private serializeCartItemsForServer(items: CartItem[] = []) {
    return (items || []).map((item) => {
      const quantity = Math.max(1, Number(item.quantity) || 1);
      const unitPriceFromConfig = item.product?.type === ProductType.ACCESSORY ? NaN : Number(item?.config?.unitPrice);
      const unitPrice = Number.isFinite(unitPriceFromConfig) && unitPriceFromConfig > 0
        ? unitPriceFromConfig
        : Number((item.totalPrice / quantity).toFixed(6));
      const productName = item.product?.name?.cn || item.product?.name?.en || item.product?.name?.jp || item.product?.id || 'Unknown Product';

      return {
        product_id: item.product?.id,
        product_name: productName,
        product_type: item.product?.type || ProductType.PROFILE,
        quantity,
        unit_price: unitPrice,
        total_price: Number((Number(item.totalPrice) || unitPrice * quantity).toFixed(2)),
        config: item.config || {},
      };
    });
  }

  async syncCart(items: CartItem[]) {
    const token = this.authToken;
    const payload = {
      items: this.serializeCartItemsForServer(items),
    };

    // Freeze config too: callers may edit rows while this write waits in line.
    const snapshot = JSON.parse(JSON.stringify(payload));
    const result = this.cartSyncQueue.then(async () => {
      this.assertCartSession(token);
      const data = await this.request('PUT', '/cart/sync', snapshot);
      this.assertCartSession(token);
      return {
        items: (data?.cart?.items || data?.items || []).map((item: any) => this.mapServerCartItem(item)),
      };
    });
    // Keep failures visible to the caller without poisoning later retries.
    this.cartSyncQueue = result.catch(() => undefined);
    return result;
  }

  async addToCart(product: any, quantity: number, config: any) {
    const data = await this.request('POST', '/cart/items', {
      product_id: product.id,
      quantity,
      config,
    });
    return {
      id: data.id,
      product,
      quantity: data.quantity,
      config: data.config || {},
      totalPrice: data.total_price,
    };
  }

  async updateCartItem(itemId: string, quantity: number) {
    await this.request('PUT', `/cart/items/${itemId}`, { quantity });
  }

  async removeFromCart(itemId: string) {
    await this.request('DELETE', `/cart/items/${itemId}`);
  }

  async clearCart() {
    await this.request('POST', '/cart/clear');
  }

  // ===== ORDERS =====
  async createOrder(order: Order, drawings?: PegboardUpload[], remainingCartItems?: CartItem[], language: Language = 'cn') {
    return this.saveOrder(order, language, drawings, undefined, remainingCartItems);
  }

  async updatePendingOrder(orderId: string, order: Order, drawings?: PegboardUpload[], remainingCartItems?: CartItem[], language: Language = 'cn') {
    if (!orderId) throw new Error('Order ID is required');
    return this.saveOrder(order, language, drawings, orderId, remainingCartItems);
  }

  // Both operations must serialize the same item order as the confirmed drawing manifest.
  private async saveOrder(
    order: Order,
    language: Language,
    drawings?: PegboardUpload[],
    orderId?: string,
    remainingCartItems?: CartItem[],
  ): Promise<Order> {
    // Validate address exists and has all required fields
    if (!order.address) {
      throw new Error('Shipping address is required');
    }

    if (!order.address.recipient_name || !order.address.phone || !order.address.province || !order.address.detail) {
      console.error('Invalid address fields:', order.address);
      throw new Error('Shipping address must have name, phone, province, and detail');
    }
    const shippingPhone = prepareShippingPhone(order.address.phone);

    if (!Array.isArray(order.items) || order.items.length === 0) {
      throw new Error('Order must have at least one item');
    }

    if (!order.total || order.total <= 0) {
      throw new Error('Order total must be greater than 0');
    }

    // Format items to match backend expectations
    const formattedItems = order.items.map(item => ({
      product_id: item.product.id,
      product_name: item.product.name.cn || item.product.name.en || item.product.id,
      product_type: item.product.type,
      quantity: item.quantity,
      unit_price: item.totalPrice / item.quantity,
      total_price: item.totalPrice,
      config: item.config
    }));

    const payload = compactOrderPayload({
      items: formattedItems,
      pegboard_drawings: drawings,
      recipient_name: order.address.recipient_name,
      phone: shippingPhone,
      province: order.address.province,
      address_detail: order.address.detail,
      address_id: order.address.id || '',
      subtotal: Number((order.total - order.shippingFee - (order.invoiceFee || 0)).toFixed(2)),
      invoice_type: order.invoiceType || 'none',
      invoice_info: order.invoiceInfo,
      shipping_fee: order.shippingFee,
      total_amount: order.total,
      shipping_method: order.shippingMethod || '',
      label_fee: order.labelFee || 0,
      include_label_service: !!order.includeLabelService,
      overlength_fee: order.overlengthFee || 0,
      pdf_options: { language, include_304_screws: !!order.include304Screws },
      ...(remainingCartItems !== undefined
        ? { remaining_cart_items: this.serializeCartItemsForServer(remainingCartItems) }
        : {}),
    });

    // The server commits the cart remainder with the order. A previous cart PUT
    // must never finish afterwards and restore the already purchased rows.
    if (remainingCartItems !== undefined) {
      const token = this.authToken;
      await this.cartSyncQueue;
      this.assertCartSession(token);
    }
    const data = orderId
      ? await this.request('PUT', `/orders/${orderId}`, payload)
      : await this.request('POST', '/orders', payload);
    return {
      id: data.order.id,
      orderNumber: data.order.order_number,
      date: data.order.created_at,
      items: order.items,
      total: data.order.total_amount,
      shippingFee: data.order.shipping_fee,
      invoiceType: data.order.invoice_type || 'none',
      invoiceFee: data.order.invoice_fee || 0,
      invoiceRate: data.order.invoice_rate || 0,
      invoiceInfo: data.order.invoice_info,
      screwFee: order.screwFee,
      include304Screws: order.include304Screws,
      status: 'pending' as const,
      userId: data.order.user_id,
      address: { ...order.address, phone: shippingPhone },
      addressId: order.address.id,
      shippingMethod: order.shippingMethod,
      labelFee: order.labelFee,
      includeLabelService: order.includeLabelService,
      overlengthFee: order.overlengthFee,
    };
  }

  async getOrders(userId: string) {
    const data = await this.request('GET', '/orders');
    const orders = data.orders || data;
    return Array.isArray(orders) ? orders.map((order: any) => ({
      id: order.id,
      orderNumber: order.order_number,
      pdfStatus: order.pdf_status,
      date: order.created_at,
      items: (order.items || []).map((item: any) => ({
        id: item.id,
        product: {
          id: item.product_id,
          type: item.product_type,
          name: { en: item.product_name || item.product_id, cn: item.product_name || item.product_id, jp: item.product_name || item.product_id },
          description: { en: '', cn: '', jp: '' },
          basePrice: item.unit_price || 0,
          imageUrl: ''
        },
        quantity: item.quantity,
        config: item.config || {},
        totalPrice: item.total_price || 0
      })),
      total: order.total_amount ?? order.total ?? 0,
      shippingFee: order.shipping_fee ?? 0,
      invoiceType: order.invoice_type || 'none',
      invoiceFee: order.invoice_fee || 0,
      invoiceRate: order.invoice_rate || 0,
      invoiceInfo: order.invoice_info,
      status: order.status,
      userId: order.user_id,
      address: order.address || {
        id: order.address_id || '',
        recipient_name: order.recipient_name,
        phone: order.phone,
        province: order.province,
        detail: order.address_detail
      },
      addressId: order.address_id,
      trackingNumber: order.tracking_number,
      memo: order.memo,
      adminMemo: order.admin_memo,
      updatedAt: order.updated_at,
      shippedAt: order.shipped_at,
      deliveredAt: order.delivered_at,
      cancelledAt: order.cancelled_at,
      shippingMethod: order.shipping_method,
      includeLabelService: Array.isArray(order.items) ? order.items.some((it: any) => !!it?.config?.labelService) : false,
      labelFee: Array.isArray(order.items)
        ? order.items.reduce((sum: number, it: any) => {
            const isProfile = String(it?.product_type || '').toUpperCase() === String(ProductType.PROFILE);
            const enabled = !!it?.config?.labelService;
            return sum + (isProfile && enabled ? (Number(it?.quantity) || 0) : 0);
          }, 0)
        : 0,
      overlengthFee: order.overlength_fee,
    })) : [];
  }

  async getOrderById(orderId: string, summary = false) {
    const order = await this.request('GET', `/orders/${encodeURIComponent(orderId)}${summary ? '?summary=1' : ''}`);
    return this.mapOrder(order);
  }

  async getWorkOrderSource(orderId: string): Promise<{ order: Order; revision: string }> {
    const source = await this.request('GET', `/admin/orders/${encodeURIComponent(orderId)}/work-order/source`);
    const order = this.mapOrder(source.order);
    // Older snapshots used lowercase type names. Preserve stored quantities and machining specs.
    for (const item of order.items) {
      const type = String(item.product.type).toUpperCase() as ProductType;
      if (Object.values(ProductType).includes(type)) item.product.type = type;
      if (type === ProductType.PROFILE && !item.config.variantId
          && PROFILE_VARIANTS.some(variant => variant.id === item.product.id)) {
        item.config = { ...item.config, variantId: item.product.id };
      }
    }
    return { order, revision: source.revision };
  }

  async publishWorkOrder(orderId: string, revision: string, pdfBase64: string): Promise<void> {
    await this.request('POST', `/admin/orders/${encodeURIComponent(orderId)}/work-order`, {
      revision, pdf_base64: pdfBase64,
    });
  }

  private mapOrder(order: any): Order {
    return {
      id: order.id,
      orderNumber: order.order_number,
      pdfStatus: order.pdf_status,
      date: order.created_at,
      items: (order.items || []).map((item: any) => ({
        id: item.id,
        product: {
          id: item.product_id,
          type: item.product_type,
          name: { en: item.product_name || item.product_id, cn: item.product_name || item.product_id, jp: item.product_name || item.product_id },
          description: { en: '', cn: '', jp: '' },
          basePrice: item.unit_price || 0,
          imageUrl: ''
        },
        quantity: item.quantity,
        config: item.config || {},
        totalPrice: item.total_price || 0
      })),
      total: order.total_amount ?? order.total ?? 0,
      shippingFee: order.shipping_fee ?? 0,
      invoiceType: order.invoice_type || 'none',
      invoiceFee: order.invoice_fee || 0,
      invoiceRate: order.invoice_rate || 0,
      invoiceInfo: order.invoice_info,
      status: order.status,
      userId: order.user_id,
      address: order.address || {
        id: order.address_id || '',
        recipient_name: order.recipient_name,
        phone: order.phone,
        province: order.province,
        detail: order.address_detail
      },
      addressId: order.address_id,
      trackingNumber: order.tracking_number,
      memo: order.memo,
      adminMemo: order.admin_memo,
      updatedAt: order.updated_at,
      shippedAt: order.shipped_at,
      deliveredAt: order.delivered_at,
      cancelledAt: order.cancelled_at,
      shippingMethod: order.shipping_method,
      includeLabelService: Array.isArray(order.items) ? order.items.some((it: any) => !!it?.config?.labelService) : false,
      labelFee: Array.isArray(order.items)
        ? order.items.reduce((sum: number, it: any) => {
            const isProfile = String(it?.product_type || '').toUpperCase() === String(ProductType.PROFILE);
            const enabled = !!it?.config?.labelService;
            return sum + (isProfile && enabled ? (Number(it?.quantity) || 0) : 0);
          }, 0)
        : 0,
      overlengthFee: order.overlength_fee,
    } as Order;
  }

  async getPaymentConfig() {
    try {
      return await this.request('GET', '/payments/config');
    } catch (error) {
      console.warn('[apiService] /payments/config unavailable, using fallback config.', error);
      return {
        merchant_display_name: 'Mengkaile',
        wechat_contact: '',
        methods: {
          alipay: {
            enabled: true,
            configured: false,
            display_name: 'Alipay',
            qr_image_url: 'images/alipay-qr.jpg',
            web_pay_enabled: false,
          },
          wechat_pay: {
            enabled: true,
            configured: false,
            display_name: 'WeChat Pay',
            qr_image_url: 'images/wechatpay-qr.png',
          },
        },
      };
    }
  }

  async createAlipayPagePayment(orderId: string) {
    return await this.request('POST', `/payments/orders/${orderId}/alipay/create`, {});
  }

  async processOrderPayment(orderId: string, paymentMethod: 'alipay' | 'wechat_pay', transactionNo?: string) {
    const data = await this.request('POST', `/payments/orders/${orderId}/process`, {
      payment_method: paymentMethod,
      transaction_no: transactionNo || '',
    });
    return data.order;
  }

  async deleteOrder(id: string) {
    await this.request('DELETE', `/orders/${id}`);
  }

  async getOrderPdfStatus(orderId: string): Promise<OrderPdfStatus> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12_000);
    try {
      return await this.request('GET', `/orders/${encodeURIComponent(orderId)}/pdf/status`, undefined, controller.signal);
    } finally {
      clearTimeout(timer);
    }
  }

  async retryOrderPdf(orderId: string): Promise<OrderPdfStatus> {
    return this.request('POST', `/orders/${encodeURIComponent(orderId)}/pdf/retry`, {});
  }

  async downloadOrderPdf(orderId: string, withoutPrice: boolean, filename: string): Promise<void> {
    const token = this.authToken;
    this.assertCartSession(token);
    const url = `${this.getApiBaseUrl()}/orders/${encodeURIComponent(orderId)}/pdf?without_price=${withoutPrice ? 1 : 0}`;
    const response = await fetch(url, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store' });
    if (!response.ok || !response.headers.get('content-type')?.includes('application/pdf')) {
      throw new Error('Order PDF unavailable');
    }
    const blob = await response.blob();
    this.assertCartSession(token);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  }

  isAuthenticated(): boolean {
    return !!this.authToken;
  }

  getToken(): string | null {
    return this.authToken;
  }
}

export const ApiService = new ApiServiceClass();
