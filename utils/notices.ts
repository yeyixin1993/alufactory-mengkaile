import type { Language } from '../types';

// Customer notices must provide all three supported languages.
export const NOTICE_MESSAGES = {
  fillFields: {"cn": "请填写所有必填项。", "en": "Please fill all fields", "jp": "必須項目をすべて入力してください。"},
  addressLimit: {"cn": "最多保存10个收货地址。", "en": "Maximum 10 addresses allowed", "jp": "配送先は最大10件まで保存できます。"},
  addressSave: {"cn": "保存地址失败，请确认已登录后重试。", "en": "Failed to save address. Please ensure you are logged in.", "jp": "配送先を保存できませんでした。ログインを確認して再試行してください。"},
  passwordSaved: {"cn": "密码修改成功！", "en": "Password changed!", "jp": "パスワードを変更しました。"},
  loginCheckout: {"cn": "请先登录或注册，再结算。", "en": "Please login or register to proceed with checkout.", "jp": "購入手続きの前にログインまたは新規登録してください。"},
  selectAddress: {"cn": "请先添加并选择收货地址。", "en": "Please add and select a shipping address first.", "jp": "配送先を追加して選択してください。"},
  checkoutFailed: {"cn": "结算失败，请重试。", "en": "Checkout failed. Please try again.", "jp": "購入手続きに失敗しました。再試行してください。"},
  registerAddress: {"cn": "请先注册账户，再保存收货地址。", "en": "Please register an account to save shipping addresses.", "jp": "配送先を保存するにはアカウントを登録してください。"},
  plateSpace: {"cn": "当前板材剩余空间不足，请减小尺寸。", "en": "No space left on the current plate for this size! Try smaller dimensions.", "jp": "現在の板材に空きがありません。寸法を小さくしてください。"},
  pickSurface: {"cn": "请先选择目录中可用的颜色与上色工艺。", "en": "Please select an available color and surface process.", "jp": "利用可能な色と表面処理を選択してください。"},
  invalidSurface: {"cn": "此颜色与工艺组合尚未确认，请先选择可用组合。", "en": "Please select an available color and process combination.", "jp": "利用可能な色と処理の組み合わせを選択してください。"},
  draftSurface: {"cn": "部分颜色与工艺组合尚未确认，请编辑后重试。", "en": "Some color and process combinations are unavailable. Edit them and retry.", "jp": "利用できない色と処理の組み合わせがあります。編集して再試行してください。"},
  pdfFailed: {"cn": "PDF 导出失败，购物车数据仍保留。请重试或分批导出。", "en": "PDF export failed. Your cart is retained. Retry or export in smaller batches.", "jp": "PDF出力に失敗しました。カートは保持されています。再試行するか分割して出力してください。"},
  failed: {"cn": "操作失败，请重试；如仍失败，请联系客服。", "en": "The operation failed. Please retry or contact support.", "jp": "操作に失敗しました。再試行するかサポートへお問い合わせください。"},
} satisfies Record<string, Record<Language, string>>;

export const notice = (language: Language, key: keyof typeof NOTICE_MESSAGES): string => NOTICE_MESSAGES[key][language];
