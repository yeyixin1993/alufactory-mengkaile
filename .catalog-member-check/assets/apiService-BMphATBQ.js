import { n as normalizeMembershipLevel, I as INITIAL_PRODUCTS, P as ProductType } from "../tmp-export-member.js";
import "react/jsx-runtime";
import "react-dom/server";
import "node:fs/promises";
import "node:path";
import "react";
const ENVELOPE_KEY = "_secure_payload";
const ENCRYPTION_ALGORITHM = "RSA-OAEP-256+A256GCM";
const textEncoder = new TextEncoder();
const pemToArrayBuffer = (pem) => {
  const clean = pem.replace("-----BEGIN PUBLIC KEY-----", "").replace("-----END PUBLIC KEY-----", "").replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
};
const toBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 32768;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
};
class PayloadSecurity {
  constructor(apiBaseUrlProvider) {
    this.apiBaseUrlProvider = apiBaseUrlProvider;
    this.keyId = null;
    this.publicKey = null;
    this.encryptionUnavailable = false;
  }
  async loadPublicKey() {
    if (this.encryptionUnavailable) {
      throw new Error("Payload encryption is unavailable on current server");
    }
    if (this.publicKey && this.keyId) {
      return this.publicKey;
    }
    const response = await fetch(`${this.apiBaseUrlProvider()}/auth/public-key`);
    if (!response.ok) {
      this.encryptionUnavailable = true;
      throw new Error("Unable to fetch encryption public key");
    }
    const payload = await response.json();
    if (!(payload == null ? void 0 : payload.public_key) || payload.algorithm !== ENCRYPTION_ALGORITHM) {
      this.encryptionUnavailable = true;
      throw new Error("Server encryption configuration is invalid");
    }
    const key = await crypto.subtle.importKey(
      "spki",
      pemToArrayBuffer(payload.public_key),
      {
        name: "RSA-OAEP",
        hash: "SHA-256"
      },
      false,
      ["encrypt"]
    );
    this.publicKey = key;
    this.keyId = payload.key_id;
    return key;
  }
  async encryptObject(data) {
    const publicKey = await this.loadPublicKey();
    const aesKey = await crypto.subtle.generateKey(
      {
        name: "AES-GCM",
        length: 256
      },
      true,
      ["encrypt"]
    );
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const plaintext = textEncoder.encode(JSON.stringify(data));
    const ciphertext = await crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv
      },
      aesKey,
      plaintext
    );
    const rawAesKey = await crypto.subtle.exportKey("raw", aesKey);
    const encryptedKey = await crypto.subtle.encrypt(
      {
        name: "RSA-OAEP"
      },
      publicKey,
      rawAesKey
    );
    return {
      [ENVELOPE_KEY]: {
        v: 1,
        alg: ENCRYPTION_ALGORITHM,
        key_id: this.keyId || "",
        encrypted_key: toBase64(encryptedKey),
        iv: toBase64(iv.buffer),
        ciphertext: toBase64(ciphertext)
      }
    };
  }
}
const SHIPPING_PHONE_PATTERN = /^1\d{10}(?:-\d{4})?$/;
const normalizeShippingPhone = (value) => String(value || "").trim().replace(/[‐‑‒–—―－]/g, "-").replace(/\s+/g, "");
const isValidShippingPhone = (value) => SHIPPING_PHONE_PATTERN.test(normalizeShippingPhone(value));
const normalizeBaseUrl = (url) => url.replace(/\/+$/, "");
const prepareShippingPhone = (value) => {
  const phone = normalizeShippingPhone(value);
  if (!isValidShippingPhone(phone)) {
    throw new Error('Shipping phone must be 11 digits, optionally followed by "-" and a 4-digit virtual number');
  }
  return phone;
};
const isLocalhostUrl = (url) => {
  try {
    const u = new URL(url);
    return u.hostname === "localhost" || u.hostname === "127.0.0.1";
  } catch {
    return false;
  }
};
const isRunningRemotely = () => {
  var _a;
  if (typeof window === "undefined") return false;
  const host = (_a = window.location) == null ? void 0 : _a.hostname;
  return !!host && host !== "localhost" && host !== "127.0.0.1";
};
const isBrowserLocalhost = () => {
  var _a;
  if (typeof window === "undefined") return false;
  const host = (_a = window.location) == null ? void 0 : _a.hostname;
  return host === "localhost" || host === "127.0.0.1";
};
const resolveApiBaseUrl = () => {
  var _a;
  const envUrl = "/api".trim();
  if (envUrl) {
    const normalized = normalizeBaseUrl(envUrl);
    if (isLocalhostUrl(normalized) && isRunningRemotely()) {
      console.warn(
        `[apiService] VITE_API_URL 指向 localhost (${normalized})，但页面运行在 ${window.location.origin}，自动切换为当前域名`
      );
      return `${normalizeBaseUrl(window.location.origin)}/api`;
    }
    return normalized;
  }
  if (typeof window !== "undefined") {
    const runtimeUrl = window.__API_BASE_URL__;
    if (typeof runtimeUrl === "string" && runtimeUrl.trim()) {
      return normalizeBaseUrl(runtimeUrl.trim());
    }
    if (isBrowserLocalhost()) {
      return "http://localhost:5000/api";
    }
    if ((_a = window.location) == null ? void 0 : _a.origin) {
      return `${normalizeBaseUrl(window.location.origin)}/api`;
    }
  }
  return "https://mengkaile.top/api";
};
class ApiServiceClass {
  constructor() {
    this.authToken = localStorage.getItem("authToken");
    this.apiBaseUrl = null;
    this.hasLoggedApiBase = false;
    this.payloadSecurity = new PayloadSecurity(() => this.getApiBaseUrl());
    this.hasLoggedEncryptionFallback = false;
    this.cartSyncQueue = Promise.resolve();
  }
  async getProfileColorProcesses() {
    return this.request("GET", "/profiles/color-processes");
  }
  async aiRequest(endpoint, data) {
    return this.request(data === void 0 ? "GET" : "POST", `/ai${endpoint}`, data);
  }
  shouldEncryptPayload(method, endpoint) {
    const normalizedMethod = method.toUpperCase();
    if (normalizedMethod === "POST" && endpoint === "/auth/register") return true;
    if (normalizedMethod === "POST" && endpoint === "/auth/login") return true;
    if (normalizedMethod === "POST" && endpoint === "/auth/change-password") return true;
    if (normalizedMethod === "POST" && /\/users\/[^/]+\/addresses$/.test(endpoint)) return true;
    if (normalizedMethod === "PUT" && /\/users\/addresses\/[^/]+$/.test(endpoint)) return true;
    if (normalizedMethod === "PUT" && /\/users\/[^/]+$/.test(endpoint)) return true;
    if (normalizedMethod === "POST" && endpoint === "/orders") return true;
    return false;
  }
  extractMembershipLevel(source) {
    return normalizeMembershipLevel(
      (source == null ? void 0 : source.membership_level) ?? (source == null ? void 0 : source.membershipLevel) ?? (source == null ? void 0 : source.membership) ?? (source == null ? void 0 : source.level)
    );
  }
  getApiBaseUrl() {
    if (!this.apiBaseUrl) {
      this.apiBaseUrl = resolveApiBaseUrl();
    }
    if (!this.hasLoggedApiBase) {
      this.hasLoggedApiBase = true;
      console.info(`[apiService] Using API base URL: ${this.apiBaseUrl}`);
    }
    return this.apiBaseUrl;
  }
  async request(method, endpoint, data) {
    const API_BASE_URL = this.getApiBaseUrl();
    const requestToken = this.authToken;
    const originalData = data;
    let requestData = data;
    let encryptedAttempted = false;
    if (requestData && this.shouldEncryptPayload(method, endpoint)) {
      try {
        requestData = await this.payloadSecurity.encryptObject(requestData);
        encryptedAttempted = true;
      } catch (error) {
        if (!this.hasLoggedEncryptionFallback) {
          this.hasLoggedEncryptionFallback = true;
          console.warn(
            "[apiService] Payload encryption unavailable on server; falling back to standard HTTPS JSON.",
            error
          );
        }
      }
    }
    const options = {
      method,
      headers: {
        "Content-Type": "application/json"
      }
    };
    if (requestToken) {
      options.headers = {
        ...options.headers,
        Authorization: `Bearer ${requestToken}`
      };
    }
    if (requestData) {
      options.body = JSON.stringify(requestData);
    }
    const doFetch = async (bodyData) => {
      const reqOptions = {
        ...options,
        body: bodyData ? JSON.stringify(bodyData) : void 0
      };
      const resp = await fetch(`${API_BASE_URL}${endpoint}`, reqOptions);
      let payload = null;
      try {
        payload = await resp.json();
      } catch {
        payload = null;
      }
      return { resp, payload };
    };
    let { resp: response, payload: responsePayload } = await doFetch(requestData);
    if (!response.ok && encryptedAttempted && originalData) {
      const message = String((responsePayload == null ? void 0 : responsePayload.error) || (responsePayload == null ? void 0 : responsePayload.message) || "").toLowerCase();
      const isDecryptError = message.includes("decrypt") || message.includes("encrypted payload");
      if (response.status === 400 && isDecryptError) {
        console.warn(`[apiService] Encrypted request failed on ${endpoint}, retrying with plain JSON payload.`);
        const retry = await doFetch(originalData);
        response = retry.resp;
        responsePayload = retry.payload;
      }
    }
    if (!response.ok) {
      if (response.status === 401 && requestToken && this.authToken === requestToken && localStorage.getItem("authToken") === requestToken) {
        localStorage.removeItem("authToken");
        this.authToken = null;
        window.location.href = "/#/login";
      }
      const failure = new Error((responsePayload == null ? void 0 : responsePayload.error) || (responsePayload == null ? void 0 : responsePayload.message) || `API request failed (${response.status})`);
      failure.payload = responsePayload;
      failure.status = response.status;
      throw failure;
    }
    return responsePayload ?? {};
  }
  async getProfilePricing() {
    const data = await this.request("GET", "/profiles/pricing");
    return data.pricing;
  }
  async getProfileInventory() {
    const data = await this.request("GET", "/profiles/inventory");
    return Array.isArray(data == null ? void 0 : data.inventory) ? data.inventory.map((row) => ({
      variantId: String(row.variant_id || ""),
      colorId: String(row.color_id || ""),
      totalMeters: Number(row.total_meters || 0)
    })) : [];
  }
  async getAccessoryInventory() {
    const data = await this.request("GET", "/accessories/inventory");
    return Array.isArray(data == null ? void 0 : data.inventory) ? data.inventory.map((row) => ({
      accessoryId: String(row.accessory_id || ""),
      profileSize: String(row.profile_size || ""),
      quantity: Math.max(0, Number(row.quantity || 0))
    })) : [];
  }
  // ===== AUTH =====
  async register(phone, password, username) {
    const data = await this.request("POST", "/auth/register", {
      phone,
      password,
      username
    });
    if (data.access_token) {
      this.authToken = data.access_token;
      localStorage.setItem("authToken", data.access_token);
    }
    return {
      id: data.user.id,
      phone: data.user.phone,
      name: data.user.username,
      password: "",
      role: "customer",
      membershipLevel: this.extractMembershipLevel(data.user),
      addresses: []
    };
  }
  async login(phone, password) {
    const data = await this.request("POST", "/auth/login", {
      phone,
      password
    });
    if (data.access_token) {
      this.authToken = data.access_token;
      localStorage.setItem("authToken", data.access_token);
    }
    const user = await this.getCurrentUser();
    return user || {
      id: data.user.id,
      phone: data.user.phone,
      name: data.user.username,
      password: "",
      role: "customer",
      membershipLevel: this.extractMembershipLevel(data.user),
      addresses: data.user.addresses || []
    };
  }
  async getCurrentUser() {
    const token = localStorage.getItem("authToken");
    if (!token) {
      console.log("No auth token found in localStorage");
      return null;
    }
    try {
      const data = await this.request("GET", "/auth/me");
      const user = data.user || data;
      return {
        id: user.id,
        phone: user.phone,
        name: user.username,
        password: "",
        role: "customer",
        membershipLevel: this.extractMembershipLevel(user),
        addresses: data.addresses || user.addresses || [],
        invoiceInfo: user.invoice_info
      };
    } catch (e) {
      console.error("getCurrentUser error:", e);
      return null;
    }
  }
  async logout() {
    this.authToken = null;
    localStorage.removeItem("authToken");
    try {
      await this.request("POST", "/auth/logout");
    } catch (e) {
      console.log("Logout completed locally");
    }
  }
  async changePassword(oldPassword, newPassword) {
    await this.request("POST", "/auth/change-password", {
      old_password: oldPassword,
      new_password: newPassword
    });
  }
  // ===== USER =====
  async updateInvoiceInfo(userId, invoiceInfo) {
    const data = await this.request("PUT", `/users/${userId}`, { invoice_info: invoiceInfo });
    return (data.user || data).invoice_info;
  }
  async updateUser(user) {
    const data = await this.request("PUT", `/users/${user.id}`, {
      username: user.name
    });
    return {
      id: data.id,
      phone: data.phone || user.phone,
      name: data.username,
      password: "",
      role: "customer",
      membershipLevel: this.extractMembershipLevel({
        membership_level: data.membership_level,
        membershipLevel: user.membershipLevel
      }),
      addresses: data.addresses || [],
      invoiceInfo: data.invoice_info || user.invoiceInfo
    };
  }
  async updateUserAddresses(addresses) {
    var _a;
    const user = await this.getCurrentUser();
    if (!user) throw new Error("Not logged in");
    for (const addr of addresses) {
      const phone = prepareShippingPhone(addr.phone);
      if ((_a = addr.id) == null ? void 0 : _a.startsWith("temp_")) {
        await this.request("POST", `/users/${user.id}/addresses`, {
          recipient_name: addr.recipient_name,
          phone,
          province: addr.province,
          detail: addr.detail,
          is_default: addr.isDefault
        });
      } else if (addr.id) {
        await this.request("PUT", `/users/addresses/${addr.id}`, {
          recipient_name: addr.recipient_name,
          phone,
          province: addr.province,
          detail: addr.detail,
          is_default: addr.isDefault
        });
      }
    }
    return await this.getCurrentUser();
  }
  async deleteAddress(addressId) {
    await this.request("DELETE", `/users/addresses/${addressId}`);
    return await this.getCurrentUser();
  }
  // ===== PRODUCTS (fallback to mock) =====
  async getProducts() {
    return Promise.resolve([]);
  }
  async getVariants() {
    return Promise.resolve([]);
  }
  async getColors() {
    return Promise.resolve([]);
  }
  // ===== CART =====
  getProductMeta(productId) {
    return INITIAL_PRODUCTS.find((p) => p.id === productId);
  }
  mapServerCartItem(item) {
    var _a, _b, _c, _d, _e;
    const quantity = Math.max(1, Number(item == null ? void 0 : item.quantity) || 1);
    const unitPriceFromConfig = Number((_a = item == null ? void 0 : item.config) == null ? void 0 : _a.unitPrice);
    const unitPrice = Number(item == null ? void 0 : item.unit_price) || (Number.isFinite(unitPriceFromConfig) ? unitPriceFromConfig : 0);
    const totalPrice = Number(item == null ? void 0 : item.total_price) || Number((unitPrice * quantity).toFixed(2));
    const productId = String((item == null ? void 0 : item.product_id) || (item == null ? void 0 : item.id) || "unknown");
    const productName = String((item == null ? void 0 : item.product_name) || productId);
    const productType = String((item == null ? void 0 : item.product_type) || ProductType.PROFILE);
    const productMeta = this.getProductMeta(productId);
    const productNameCN = ((_b = productMeta == null ? void 0 : productMeta.name) == null ? void 0 : _b.cn) || productName;
    const productNameEN = ((_c = productMeta == null ? void 0 : productMeta.name) == null ? void 0 : _c.en) || productName;
    const productNameJP = ((_d = productMeta == null ? void 0 : productMeta.name) == null ? void 0 : _d.jp) || productName;
    return {
      id: String(((_e = item == null ? void 0 : item.config) == null ? void 0 : _e.cartEntryId) || (item == null ? void 0 : item.id) || `${productId}_${Math.random().toString(36).slice(2, 8)}`),
      product: {
        id: productId,
        type: productType,
        name: { en: productNameEN, cn: productNameCN, jp: productNameJP },
        description: { en: "", cn: "", jp: "" },
        basePrice: unitPrice,
        imageUrl: ""
      },
      quantity,
      config: (item == null ? void 0 : item.config) || {},
      totalPrice
    };
  }
  async getCart() {
    const token = this.authToken;
    await this.cartSyncQueue;
    this.assertCartSession(token);
    const data = await this.request("GET", "/cart");
    this.assertCartSession(token);
    if (!Array.isArray(data.items)) throw new Error("Invalid cart response");
    return {
      items: data.items.map((item) => this.mapServerCartItem(item))
    };
  }
  assertCartSession(token) {
    if (!token || this.authToken !== token || localStorage.getItem("authToken") !== token) {
      throw new Error("Cart session changed; pending synchronization cancelled");
    }
  }
  async syncCart(items) {
    const token = this.authToken;
    const payload = {
      items: (items || []).map((item) => {
        var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
        const quantity = Math.max(1, Number(item.quantity) || 1);
        const unitPriceFromConfig = Number((_a = item == null ? void 0 : item.config) == null ? void 0 : _a.unitPrice);
        const unitPrice = Number.isFinite(unitPriceFromConfig) && unitPriceFromConfig > 0 ? unitPriceFromConfig : Number((item.totalPrice / quantity).toFixed(4));
        const productName = ((_c = (_b = item.product) == null ? void 0 : _b.name) == null ? void 0 : _c.cn) || ((_e = (_d = item.product) == null ? void 0 : _d.name) == null ? void 0 : _e.en) || ((_g = (_f = item.product) == null ? void 0 : _f.name) == null ? void 0 : _g.jp) || ((_h = item.product) == null ? void 0 : _h.id) || "Unknown Product";
        return {
          product_id: (_i = item.product) == null ? void 0 : _i.id,
          product_name: productName,
          product_type: ((_j = item.product) == null ? void 0 : _j.type) || ProductType.PROFILE,
          quantity,
          unit_price: unitPrice,
          config: item.config || {}
        };
      })
    };
    const snapshot = JSON.parse(JSON.stringify(payload));
    const result = this.cartSyncQueue.then(async () => {
      var _a;
      this.assertCartSession(token);
      const data = await this.request("PUT", "/cart/sync", snapshot);
      this.assertCartSession(token);
      return {
        items: (((_a = data == null ? void 0 : data.cart) == null ? void 0 : _a.items) || (data == null ? void 0 : data.items) || []).map((item) => this.mapServerCartItem(item))
      };
    });
    this.cartSyncQueue = result.catch(() => void 0);
    return result;
  }
  async addToCart(product, quantity, config) {
    const data = await this.request("POST", "/cart/items", {
      product_id: product.id,
      quantity,
      config
    });
    return {
      id: data.id,
      product,
      quantity: data.quantity,
      config: data.config || {},
      totalPrice: data.total_price
    };
  }
  async updateCartItem(itemId, quantity) {
    await this.request("PUT", `/cart/items/${itemId}`, { quantity });
  }
  async removeFromCart(itemId) {
    await this.request("DELETE", `/cart/items/${itemId}`);
  }
  async clearCart() {
    await this.request("POST", "/cart/clear");
  }
  // ===== ORDERS =====
  async createOrder(order) {
    if (!order.address) {
      throw new Error("Shipping address is required");
    }
    if (!order.address.recipient_name || !order.address.phone || !order.address.province || !order.address.detail) {
      console.error("Invalid address fields:", order.address);
      throw new Error("Shipping address must have name, phone, province, and detail");
    }
    const shippingPhone = prepareShippingPhone(order.address.phone);
    if (!Array.isArray(order.items) || order.items.length === 0) {
      throw new Error("Order must have at least one item");
    }
    if (!order.total || order.total <= 0) {
      throw new Error("Order total must be greater than 0");
    }
    const formattedItems = order.items.map((item) => ({
      product_id: item.product.id,
      product_name: item.product.name.cn || item.product.name.en || item.product.id,
      product_type: item.product.type,
      quantity: item.quantity,
      unit_price: item.totalPrice / item.quantity,
      total_price: item.totalPrice,
      config: item.config
    }));
    const payload = {
      items: formattedItems,
      recipient_name: order.address.recipient_name,
      phone: shippingPhone,
      province: order.address.province,
      address_detail: order.address.detail,
      address_id: order.address.id || "",
      subtotal: Number((order.total - order.shippingFee - (order.invoiceFee || 0)).toFixed(2)),
      invoice_type: order.invoiceType || "none",
      invoice_info: order.invoiceInfo,
      shipping_fee: order.shippingFee,
      total_amount: order.total,
      shipping_method: order.shippingMethod || "",
      label_fee: order.labelFee || 0,
      include_label_service: !!order.includeLabelService,
      overlength_fee: order.overlengthFee || 0
    };
    console.log("Creating order with payload:", JSON.stringify(payload, null, 2));
    const data = await this.request("POST", "/orders", payload);
    return {
      id: data.order.id,
      orderNumber: data.order.order_number,
      date: data.order.created_at,
      items: order.items,
      total: data.order.total_amount,
      shippingFee: data.order.shipping_fee,
      invoiceType: data.order.invoice_type || "none",
      invoiceFee: data.order.invoice_fee || 0,
      invoiceRate: data.order.invoice_rate || 0,
      invoiceInfo: data.order.invoice_info,
      screwFee: order.screwFee,
      include304Screws: order.include304Screws,
      status: "pending",
      userId: data.order.user_id,
      address: { ...order.address, phone: shippingPhone },
      addressId: order.address.id,
      shippingMethod: order.shippingMethod,
      labelFee: order.labelFee,
      includeLabelService: order.includeLabelService,
      overlengthFee: order.overlengthFee
    };
  }
  async updatePendingOrder(orderId, order) {
    if (!orderId) throw new Error("Order ID is required");
    if (!order.address) throw new Error("Shipping address is required");
    if (!Array.isArray(order.items) || order.items.length === 0) {
      throw new Error("Order must have at least one item");
    }
    const shippingPhone = prepareShippingPhone(order.address.phone);
    const formattedItems = order.items.map((item) => ({
      product_id: item.product.id,
      product_name: item.product.name.cn || item.product.name.en || item.product.id,
      product_type: item.product.type,
      quantity: item.quantity,
      unit_price: item.totalPrice / item.quantity,
      total_price: item.totalPrice,
      config: item.config
    }));
    const payload = {
      items: formattedItems,
      recipient_name: order.address.recipient_name,
      phone: shippingPhone,
      province: order.address.province,
      address_detail: order.address.detail,
      address_id: order.address.id || "",
      subtotal: Number((order.total - order.shippingFee - (order.invoiceFee || 0)).toFixed(2)),
      invoice_type: order.invoiceType || "none",
      invoice_info: order.invoiceInfo,
      shipping_fee: order.shippingFee,
      total_amount: order.total,
      shipping_method: order.shippingMethod || "",
      label_fee: order.labelFee || 0,
      include_label_service: !!order.includeLabelService,
      overlength_fee: order.overlengthFee || 0
    };
    const data = await this.request("PUT", `/orders/${orderId}`, payload);
    return data == null ? void 0 : data.order;
  }
  async getOrders(userId) {
    const data = await this.request("GET", "/orders");
    const orders = data.orders || data;
    return Array.isArray(orders) ? orders.map((order) => ({
      id: order.id,
      orderNumber: order.order_number,
      date: order.created_at,
      items: (order.items || []).map((item) => ({
        id: item.id,
        product: {
          id: item.product_id,
          type: item.product_type,
          name: { en: item.product_name || item.product_id, cn: item.product_name || item.product_id, jp: item.product_name || item.product_id },
          description: { en: "", cn: "", jp: "" },
          basePrice: item.unit_price || 0,
          imageUrl: ""
        },
        quantity: item.quantity,
        config: item.config || {},
        totalPrice: item.total_price || 0
      })),
      total: order.total_amount ?? order.total ?? 0,
      shippingFee: order.shipping_fee ?? 0,
      invoiceType: order.invoice_type || "none",
      invoiceFee: order.invoice_fee || 0,
      invoiceRate: order.invoice_rate || 0,
      invoiceInfo: order.invoice_info,
      status: order.status,
      userId: order.user_id,
      address: order.address || {
        id: order.address_id || "",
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
      includeLabelService: Array.isArray(order.items) ? order.items.some((it) => {
        var _a;
        return !!((_a = it == null ? void 0 : it.config) == null ? void 0 : _a.labelService);
      }) : false,
      labelFee: Array.isArray(order.items) ? order.items.reduce((sum, it) => {
        var _a;
        const isProfile = String((it == null ? void 0 : it.product_type) || "").toUpperCase() === String(ProductType.PROFILE);
        const enabled = !!((_a = it == null ? void 0 : it.config) == null ? void 0 : _a.labelService);
        return sum + (isProfile && enabled ? Number(it == null ? void 0 : it.quantity) || 0 : 0);
      }, 0) : 0,
      overlengthFee: order.overlength_fee
    })) : [];
  }
  async getOrderById(orderId) {
    const order = await this.request("GET", `/orders/${orderId}`);
    return {
      id: order.id,
      orderNumber: order.order_number,
      date: order.created_at,
      items: (order.items || []).map((item) => ({
        id: item.id,
        product: {
          id: item.product_id,
          type: item.product_type,
          name: { en: item.product_name || item.product_id, cn: item.product_name || item.product_id, jp: item.product_name || item.product_id },
          description: { en: "", cn: "", jp: "" },
          basePrice: item.unit_price || 0,
          imageUrl: ""
        },
        quantity: item.quantity,
        config: item.config || {},
        totalPrice: item.total_price || 0
      })),
      total: order.total_amount ?? order.total ?? 0,
      shippingFee: order.shipping_fee ?? 0,
      invoiceType: order.invoice_type || "none",
      invoiceFee: order.invoice_fee || 0,
      invoiceRate: order.invoice_rate || 0,
      invoiceInfo: order.invoice_info,
      status: order.status,
      userId: order.user_id,
      address: order.address || {
        id: order.address_id || "",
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
      includeLabelService: Array.isArray(order.items) ? order.items.some((it) => {
        var _a;
        return !!((_a = it == null ? void 0 : it.config) == null ? void 0 : _a.labelService);
      }) : false,
      labelFee: Array.isArray(order.items) ? order.items.reduce((sum, it) => {
        var _a;
        const isProfile = String((it == null ? void 0 : it.product_type) || "").toUpperCase() === String(ProductType.PROFILE);
        const enabled = !!((_a = it == null ? void 0 : it.config) == null ? void 0 : _a.labelService);
        return sum + (isProfile && enabled ? Number(it == null ? void 0 : it.quantity) || 0 : 0);
      }, 0) : 0,
      overlengthFee: order.overlength_fee
    };
  }
  async getPaymentConfig() {
    try {
      return await this.request("GET", "/payments/config");
    } catch (error) {
      console.warn("[apiService] /payments/config unavailable, using fallback config.", error);
      return {
        merchant_display_name: "Mengkaile",
        wechat_contact: "",
        methods: {
          alipay: {
            enabled: true,
            configured: false,
            display_name: "Alipay",
            qr_image_url: "images/alipay-qr.jpg",
            web_pay_enabled: false
          },
          wechat_pay: {
            enabled: true,
            configured: false,
            display_name: "WeChat Pay",
            qr_image_url: "images/wechatpay-qr.png"
          }
        }
      };
    }
  }
  async createAlipayPagePayment(orderId) {
    return await this.request("POST", `/payments/orders/${orderId}/alipay/create`, {});
  }
  async processOrderPayment(orderId, paymentMethod, transactionNo) {
    const data = await this.request("POST", `/payments/orders/${orderId}/process`, {
      payment_method: paymentMethod,
      transaction_no: transactionNo || ""
    });
    return data.order;
  }
  async deleteOrder(id) {
    await this.request("DELETE", `/orders/${id}`);
  }
  async uploadOrderPdf(orderId, pdfBase64, pdfFilename, pdfType = "with_price") {
    await this.request("POST", `/orders/${orderId}/pdf`, {
      pdf_base64: pdfBase64,
      pdf_filename: pdfFilename,
      pdf_type: pdfType
    });
  }
  isAuthenticated() {
    return !!this.authToken;
  }
  getToken() {
    return this.authToken;
  }
}
const ApiService = new ApiServiceClass();
export {
  ApiService
};
