# AI sales assistant — phased delivery plan

Date: 2026-10-03. Branch: `codex/ai-sales-assistant`.
Status: phase-one text consultation, metering, admin controls and recharge paths implemented locally; disabled by default pending provider setup and live acceptance. Images/designer generation and purchase-order checkout remain later phases.

## Requested outcome

A chat bar at the top of the website accepts natural-language requirements and images, asks for missing information, quotes current products, hands editable models to the designer, generates PDFs, and leads to payment with backend records. Confirmed: VIP has a one-time RMB 5 AI allowance and VIP+ a one-time RMB 50 allowance, with no periodic reset. Anonymous visitors and standard registered users each have a three-message trial; this means user messages, including replies to clarification questions, not three complete conversations. The frontend must explicitly explain this and display remaining messages or money. Text-first delivery is approved.

The backend administration must support enabling/disabling AI access and adjusting customer allowances at any time, with an audit trail of operator, reason, delta and balance. Provide a customer recharge entry point. Confirmed: Alipay verified asynchronous notifications automatically credit the full paid amount; WeChat uses the existing receipt QR and administrator-verified manual credit. Customer-visible recharge RMB 100 means RMB 100 allowance. Usage debits provider metered cost × 1.10; the customer UI does not separately display the markup, per owner instruction. Administrators can adjust the markup. Provider account setup is pending; the owner currently has neither account configured.

## Verified starting points

- React/Vite storefront and Flask/SQLAlchemy backend.
- Membership already supports standard, vip and vip_plus. Password registration in `alufactory-backend/app/routes/auth.py` remains VIP, explicitly confirmed by the owner. Existing standard users retain the three-message trial. The membership rules themselves were not changed.
- `components/QuickQuote.tsx` and existing catalog/pricing utilities contain commerce rules to reconcile and reuse.
- `alufactory-backend/app/routes/orders.py` currently accepts submitted totals and line prices. An authoritative server quote is required before AI-generated purchases can be released.
- Existing designer, cart, factory PDF, order PDF storage and Alipay routes are integration points, not proof of deployed payment readiness.
- Experimental Qwen MayCAD import exists in `alufactory-backend/app/routes/ai_import.py`, gated by `ENABLE_MAYCAD_AI_IMPORT`. It is not a general chat or metered AI service. Project knowledge intentionally keeps customer PDF/image reconstruction disabled pending readiness and review.
- Existing editable schema-v2 AI handoff distinguishes assembled geometry from BOM staging. Preserve machining semantics, integer manufacturing dimensions, import add/replace decisions, and production-release blocks.

## Delivery stages and acceptance

1. **Text consultation and quote:** top-of-page chat; backend provider adapter; persisted sessions; structured requirement extraction; catalog validation; missing-field questions; server-calculated quote. Example `2020 pink 1000mm 两端攻丝` retains those facts and asks quantity and destination province, plus any machining/color ambiguity. Automatically select the sole catalog cut-section finish; ask about finish only when multiple choices exist. No fabricated price or silent quantity default. Quote parity tests cover membership, machining, freight and unsupported selections.
2. **Usage and rollout:** server-owned identity and allowance ledger, atomic cost reservation before upstream requests, actual usage settlement, idempotency, timeout reconciliation and bounded output/context. Anonymous allowance lives server-side with a signed visitor cookie and abuse controls; browser identity cannot guarantee three uses per physical person. Test concurrent requests, depleted balances, failed calls, retries and membership changes. Ship this with stage 1 before public availability.
3. **Images and designer:** image understanding produces proposed specs and explicit unknowns. Ask dimensions, quantity, material and intended use; a photograph does not establish hidden connections or load capacity. Generate known parametric templates first; use BOM staging where assembly coordinates are unknown. Validate schema/catalog/geometry and require review for uncertain manufacturing. Existing blocked designs remain blocked.
4. **PDF and checkout:** one versioned confirmed specification drives quote, designer, PDF and order snapshot. Reprice changed/expired quotes before checkout. Customer confirms goods and address before order/payment. Verify payment callbacks, amount and order identity; make callbacks idempotent. Store conversation/design/quote/PDF/order references and manufacturing details for administration.
5. **Production readiness:** real-provider evaluation against representative Chinese/mixed-language orders, pricing parity and adversarial inputs; end-to-end payment sandbox checks; deployment configuration, usage dashboard and operational limits. Run relevant backend tests and `npm run build` for frontend changes; local designer stays on port 3000.

## Provider choice

Keep credentials exclusively on the backend; provider/model/rate table must be configurable. Select the cheapest model that passes extraction and tool-use evaluations, rather than choosing by brand. No API key was requested or accessed during discovery.

Official prices checked 2026-10-03, RMB per million tokens:

- Qwen3.7 Flash, Beijing, input up to 32K: input 0.2 / output 0.8.
- DeepSeek Flash: uncached input 1 off-peak / 2 peak; output 4 off-peak / 8 peak. Cache-hit input 0.02 / 0.04. Its current pricing page lists image understanding support.

At 3,000 uncached input and 500 output tokens, these rates imply approximately RMB 0.001 for Qwen versus RMB 0.005/0.010 for DeepSeek. This excludes additional turns/tool calls, image tokens and extra reasoning; it is not a quota-to-message guarantee. Qwen is the initial short-text cost candidate; validate quality and actual account availability first. Recheck prices before enabling billing.

Sources: [Qwen pricing](https://help.aliyun.com/zh/model-studio/model-pricing), [DeepSeek pricing](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/).

## Implemented defaults and next acceptance

- VIP receives RMB 5 once. Upgrading to VIP+ brings cumulative grants to RMB 50 (adds RMB 45 if RMB 5 was granted); downgrading/re-upgrading never repeats a grant.
- Not signed in means guest, signed in means account: two separate allowances with nothing copied between them, so neither signing in nor signing out changes what the browser still has (see the 2026-10-09 section below); new VIP registrations receive the VIP allowance. Resetting a conversation does not reset allowance.
- Money uses integer hundred-millionths of RMB; provider usage and markup are stored separately in the admin ledger. Malformed/failed responses do not debit customers. A locked per-account request prevents parallel overspend; uncertain/crashed requests have an admin reconciliation path, with uncertain provider costs absorbed by the merchant.
- The first provider is pinned Qwen3.7 Flash Beijing with <=32K input and 800 output token limits. Cache usage receives its applicable input discount. The credential is server-only. Provider discounts/free credits are not inferable from API token usage; the metered tariff must be reconciled with the merchant account before launch.
- Generated `app/ai_catalog.json` comes from frontend catalog constants on `npm run build`. Deploy this file with the backend. The deterministic single-profile estimate follows QuickQuote material, end-tapping, short-piece surcharge, membership and courier rules. It is not a payable order; unsupported/multi-port machining is referred to the existing editors.
- Default text UI is Chinese; no live provider or real money payment has been exercised. Alipay callback tests use a stubbed signature verifier, plus negative signature/amount/merchant tests.
- Guest limits are per signed browser identity with an IP issuance cap, not a guaranteed physical-person identity. Production proxy IP handling, data retention and registration abuse need deployment review; registration remains VIP by explicit owner choice.
- Before image/checkout stages: supported product families/templates, review of uncertain designs, quotation versus production PDF, conversation/image retention, and authoritative product-order repricing remain to be completed.

Setup and rollout instructions: `docs/AI_ASSISTANT_SETUP.md`. Existing manufacturing acceptance rules remain in force.


## AI 问答规则库（2026-10-03）

后台入口为「AI 问答规则库」（`/admin/ai-faq.html`）。初始整理 35 条问答：28 条启用，7 条交期、售后、发票、海外配送、公差、代组装和充值退款政策草稿停用，需商家补充正式答案后启用。完整清单见 [AI_FAQ_STARTER.md](AI_FAQ_STARTER.md)。

管理员可新增和编辑标准问题、相似问法、答案、分类、内部备注和依据，随时启用/停用、搜索、测试匹配和导出 JSON 备份。保存后下条消息立即生效；版本冲突要求重新加载，修改记录留在后台流水。数据库中的规则为日常维护来源；启动仅补入缺失的初始规则，不覆盖人工修改。

聊天优先匹配整句标准问题或相似问法，统一大小写、空白和句末标点；保留内部标点、数字和否定内容，不做宽泛关键词匹配。只有唯一的已启用规则可直接回复。命中不调用外部 API，不扣人民币额度；游客及普通用户仍消耗一条试用消息。没有密钥时已收录问答仍可用，未命中则提示智能服务尚未配置，不扣次数。全局开关和账号停用仍生效。后台匹配测试不扣次数或额度。

本期规则用于常见问题回答，不代替实时商品报价、设计器建模、PDF 导出或付款结果确认；具体规格需求继续由现有报价流程处理。

### 店主政策补充（2026-10-03）

问答库现为 32 条启用、3 条未启用。公差在 1mm 以内，尺寸精确到毫米（不改写成 ±1mm，不更改设计器的几何精度或吸附容差）；3–5 个工作日发货，起算点尚未指定；开票政策已由 2026-11-27 决策更新：默认不开票，普票加收 1%，增票加收 10%，按含运费的开票前订单金额计算；定制产品和定制颜色不支持退换，质量问题或订单不符转人工核实。

充值可退、余额可提现已记录，但可提现范围（实充/赠送）待确认，暂不启用自动答复，也未实现自动退款提现。海外可经境内转运仓发货已记录，国内段运费承担范围待确认，暂不启用自动答复。组装服务仍待补充。

启动时仅升级与历史原稿完全一致、版本 1 且更新人为 seed 的政策占位条目；后台人工修改过的条目不覆盖。旧草稿留在 ai_faq_legacy_drafts.json，用于安全升级与禁止直接发布占位答案。

### 退款与转运范围确认（2026-10-03，替代上述待确认事项）

仅未使用的实际充值余额可退款、提现；赠送额度不可退、不可提现。当前仅提供政策答复和人工办理指引，自动退款/提现尚未实现；人工办理须核对实充、使用和已退款记录，不能使用包含赠送额度的总余额作为可退金额。

海外订单可发往境内转运仓。商家负责国内段发货，不代表包邮；国内段运费按转运仓所在省份、商品规格数量和现有运费模板报价，不改变运费计算逻辑。

这两条问答已启用，现为 34 条启用、1 条组装服务草稿。启动升级兼容未编辑的原始及上次待确认草稿，仍不覆盖后台人工编辑。

## Homepage entry design (2026-10-04)

AI consultation is the primary homepage entry: centered headline, large multiline request field, suggested questions that fill without sending, and direct links to quick quote, designer and catalog. Other routes retain a compact entry. Mobile is the primary target: wrapping layouts, 16px input to avoid iOS focus zoom, 44px touch targets and 48px send control. Enter sends (except IME composition); Shift+Enter inserts a line break. Existing quota, recharge and history behavior is retained. Visual verification at 320px and 375px found no page horizontal overflow; real-device software-keyboard testing remains outstanding. The isolated static preview does not connect to the AI backend.

### 组装服务确认（2026-10-04）

店主确认：不含组装服务。对应问答已启用，35 条初始问答现全部启用，替代此前组装服务待确认状态。不将此政策扩大为不销售成品或不提供其他安装服务。

## DeepSeek adapter (2026-10-04)

Implemented explicit backend `AI_PROVIDER=deepseek` with `DEEPSEEK_API_KEY`, official Flash JSON/non-thinking API, time-period/cached-token metering and provider-specific reserve. Qwen remains the default for compatibility. See AI_ASSISTANT_SETUP.md for deployment, billing assumptions and live acceptance. Requests with uncertain billing are not charged to customers. Real-key integration has not been exercised. No image, designer-generation or checkout capability was added by this adapter.

### 游客与账号是两套独立额度（2026-10-09，店主确认）

店主口径：**没登录就是游客，登录了就看账号自己的 status**，两套额度互不掺和，越简单越好。游客的三条免费按**设备**算 —— 一台浏览器三条，用完即止；同一网络下的其他设备互不影响。

实现（`app/routes/ai_chat.py` 的 `identity()`）：

- 游客身份 = 浏览器里的签名 token（`g:<uuid>`，`ai-visitor-v1` salt），存在 `localStorage['mengkaile-ai-visitor']`。额度记在 `ai_accounts.trial_used / trial_limit`，不随新会话、不随时间重置。
- **不合并**：带游客 token 登录时，不把设备的已用次数并入账号，也不给设备行盖任何标记（`claimed_by` 字段已从 `app/ai_models.py` 删除）。登录后完全看账号自己的额度。
- **已取消**：旧行为会以 `reason: 'trial_claimed'` 返回 400「试用次数已转入注册账号，请登录使用。」——它会让「用过三条 + 登录过一次」的浏览器永久只能登录，是 2026-10-09 店主报障的根因。前端也删掉了对应的锁态与文案。
- **已知代价（店主 2026-10-09 明确接受）**：同一台设备「游客用完三条 → 注册/登录」可以再得到账号自己的三条。这是两套额度互不掺和的直接结果，换来的是「没登录就是游客」这一点不会被历史登录搅浑。
- 防刷闸门不变：每个出口 IP 每天最多**新建 10 个**游客身份（`ai_rate_windows` 的 `guest:<ip>:<utc-day>`），即单 IP 每天上限 30 条。清除 `localStorage` 能换回三条，但受这个闸门约束；上限与改动前相同，未新增成本敞口。
- 界面：始终显示 `剩余 3/3 → 0/3`；`0/3` 时提交键禁用并在旁边给「登录」入口与一行提示。已登录账号不显示登录引导（走账户充余额），避免让登录用户「再登录一次」。
- 历史规则（2026-10-09，已由下方 2026-10-21 本地验证规则取代）：当时删除 `AI_LOCAL_UNLIMITED`，本地与线上执行相同额度规则。目前仅专用隔离测试入口重新开启本地不限额度；普通启动及生产默认仍执行额度规则。

### 后台可查全部问答记录（2026-10-09，店主确认）

店主口径：**客户的问答必须都留在后台、能查看**（含游客）。落点选**独立后台页**，范围选**全部客户**，游客额外记一份**首次访问 IP/浏览器**。

- 归档本身早在 `app/ai_conversations.py` + `ai_requests` 里：每条消息写 `ai_requests.message` 与 `ai_requests.response`（含 reply / quote / review / 状态），并靠 `ai_conversation_messages` 归到某个会话。游客存 `g:<设备UUID>`，登录用户存 `u:<用户ID>`。客户侧只能看到自己的（`/status` 的 `history` 只给本人，且只留最近 8 条工作上下文）。
- 新增只读后台接口（`app/routes/ai_chat.py`，全部 `@admin_required`）：
  - `GET /api/ai/admin/conversations?q=&kind=&page=` —— 跨用户与游客分页列会话（20/页），可按**手机号 / 用户名 / 游客ID / 首次访问 IP** 搜索，`kind=user|guest` 过滤；每行带问答条数、最后提问、最近时间、待人工核对条数。
  - `GET /api/ai/admin/conversations/<id>` —— 完整问答明细（逐条时间/状态/扣费/命中规则/报价与加工摘要）。
  - `GET /api/ai/admin/messages/<request_id>/images` —— 按需取该消息附件。**明细里绝不内联 base64**（单张最多 4MB），页面点「查看客户附件」才拉取。
- `ai_accounts` 新增 `first_ip / first_user_agent / first_seen_at`，由 `identity()` **首次见到账号时写一次**（`app/__init__.py` 自动迁移补列）。这是后台区分两个匿名游客的唯一抓手；历史行为 NULL，显示「—」。
- **「一条都不能漏」**：归档功能上线前写的 `ai_requests` 没有会话链接，只有该账号下次被访问时才补（`_initialize_conversation`）。后台列表读取时会先跑 `adopt_orphan_requests()`（幂等、限 500 条）收编这些孤儿，否则「问了就再也不回来的客户」的问答会永远看不见。
- 页面：`alufactory-backend/admin/ai-conversations.html`，左侧会话列表 + 右侧问答明细；左侧导航新增「💬 AI聊天记录」，与额度管理、问答规则库互相加链接。客户文本一律走 `textContent` 渲染，不拼 HTML。
- 回归：`npm run`/后台测试新增 `tests/test_ai_conversations_admin.py`（6 项：权限、游客来源与明细、搜索与过滤、附件按需、分页与空会话隐藏、孤儿收编幂等）。

2026-10-19: One-time AI grants are VIP RMB 5 / VIP+ cumulative RMB 50. Previously granted credits are retained, never clawed back; an old RMB 10 VIP grant receives only RMB 40 on upgrade. Recharge and usage pricing are unchanged.

## 问答库三层应答与「待补知识」闭环（2026-10-20）

店主诉求：外包客服在微信群里反复问同一批问题，网站 AI 又答不上来新问法。本轮把「问答库」从**只能整句精确命中**扩成三层，并补上「问了没答上」的收集面。

- 回答顺序：`advice()` 本地话术 → 整句/同义问法精确命中 → **近似命中** → 模型。
- 近似命中（`app/ai_knowledge.py`，不调模型）：归一化后取字符二元组 Dice 与 `SequenceMatcher` 的加权分（0.6/0.4）；`AUTO_ANSWER=0.68`、`MIN_COVERAGE=0.55`，且与第二名的分差 `<0.06` 视为歧义——**一律不答**，与精确通道一样 fail closed。
- **钱相关分类（报价咨询 / 付款与充值 / 账户与额度）永不由近似命中回答**：报价、余额、优惠说错一次就是真金白银。价格与账户只走精确问法，或模型 + 现有计价工具。
- 近似命中同样免模型、免扣费，响应 `source='knowledge'`（精确命中仍是 `'faq'`），流水 `detail.match` 记 `exact` / `recalled` 便于事后复核。
- 未命中落 `ai_knowledge_misses`：按归一化问法去重（sha1 前 32 位）、累加 `count`、保存最近一次的最接近条目。只收「像提问」的消息（含问句特征且不含尺寸+数量的纯报价），避免报价需求污染列表。
- 后台「待补知识」面板（`/admin/ai-faq.html`）：按被问次数排序，可**加为已有条目的同义问法**或**用它新建问答**，保存后该记录自动标记已处理；也可忽略。这是「知识库该补什么」的唯一依据，取代凭印象补规则。
- 走模型的路径会把最接近的 2 条知识作为「参考知识」附在用户消息后，明确要求：不相关就忽略、不得据此编造价格/库存/交期、不得改变输出格式。
- 批量导入：`python import_ai_knowledge.py qa.csv --category 常见问题`，默认写**未启用草稿**（`--publish` 才启用，`--update` 覆盖）。id 由问题文本哈希，可重复执行；模板 `outputs/ai-knowledge-qa-template.csv`。
- 建表：`ai_knowledge_misses` 由 `create_app()` 里的 `db.create_all()` 自动创建，生产升级只需重启服务，无需手工 ALTER。
- 回归：`tests/test_ai_knowledge.py`（10 项：精确优先、未录入问法免模型命中、歧义不答、钱分类不命中、停用条目不命中、未命中去重累加、报价不入队、后台权限与忽略、测试匹配建议、归一化等价）。
- 顺手修了一个既有 bug：`admin/ai-faq.html` 的 `newId()` 在 `crypto.randomUUID` 存在时**递归调用自己**，导致 localhost / https 打开后台时整页脚本栈溢出、页面看似空白；已改为 `return crypto.randomUUID()`。

### Local live verification (2026-10-21)
- `run_deepseek_local.py` alone enables `AI_LOCAL_UNLIMITED`; the storefront reflects this and does not lock after the three-message trial. Production still enforces balances and trials.
- In local Vite development only, expired visitor credentials from a different local database are replaced once; production visitor identity is unchanged.
- Reproduced a DeepSeek response containing only whitespace after mixed informational turns. Retry that response once with an explicit JSON instruction, retaining both attempts' measured costs and reserving for both before paid production requests.
- Real API checks: tapping depth, shipping, cross-section, accessories, cabinet dimensions, unavailable materials, cleaning advice, pegboard quote, intervening advice, then quantity update. Pegboard 800×600×2mm × 1 = ¥518.4; × 2 = ¥1036.8, shipping included. Regression script and production build pass.

### 来料加工上色话术（2026-11-25）
- 按实际称重计费：不足40kg为45元/公斤，40kg及以上为25元/公斤；来回运费自理。
- 来料/自带材料上色、按公斤上色费用及该服务运费问题直接返回此话术，不套用打孔费或购买彩色型材的米价，不添加未确认的会员优惠。
- 询问时已有商品报价也可直接答复，保留原清单与确认状态；此服务话术不创建自动下单商品。

### 设备树规格话术（2026-11-25）
- 业主确认：设备树光轴为直径35mm的实心镀铬硬轴；设备树3D打印件为PETG材料，目前仅黑色。
- 仅用于明确询问设备树的光轴或打印件规格，不套用到其他产品；不推断承重、硬度数值、耐温或价格。
- 普通咨询和已有报价过程中均直接答复已知规格，不调用模型、不改原清单；“直径多少”“多少种颜色”不能误判为询价。

### 型材端面攻丝规格（2026-11-27）
- 1515系列M4、攻丝长度至少10mm；2020系列M6，3030及4040系列M8、攻丝长度至少20mm。优先直接返回确定规格，不追问颜色、数量或完整订单，不以配件螺丝的M6规格替代3030端面M8。
- 普通咨询和已有报价过程中都可命中，保留清单；模型系统提示同步同一规格来源，优先于旧问答和历史错误回复。
- 2047的中央孔M8、两侧孔M6为既有端口特例；底孔、侧面螺纹孔、刀具及特殊要求不套用普通端面规格。

### 表面工艺咨询（2026-11-27 业主确认）
表面工艺有三种：喷砂阳极氧化、喷砂高定水性漆、喷涂砂纹。前两种支持截面彩色，喷涂砂纹只有截面本色。AI直接回答此工艺规则，不能仅解释切口颜色；已有报价中咨询也保留原清单。本次调整咨询话术，不改现有商品价格或配置字段。

### 2026-11-27 新版产品话术与 Excel 备份
- 新版原件保存于后端 app/knowledge_files；整理后的来源、原行号、标准问答见 ai_owner_knowledge.json，并合并既有客服 CSV。启动时补入缺失条目，重复运行不重复插入、不覆盖管理员已有修改。
- 新版含48条问题：缺上下文的“最右边的是什么”“角码多厚”和无答案的电脑旋臂配件暂不启用。攻丝最小长度、同品类同厚度同颜色累计0.2㎡、来料上色40kg价格沿用业主已确认规则。设备树打印件黑色与主体定制色60元分别说明。
- 后台 AI 问答规则库增加“下载全部话术 Excel”“下载新版原件”，均要求管理员权限。汇总每次读取当前数据库全部状态的规则，加上系统确认话术及三档会员目录价格示例；修改后台规则后重新下载即取得最新备份。不自动创建定时任务。
- 价格示例注明导出时价格，不代替实时目录。已识别的新表精确问答在已有报价过程中也可答复且保留原清单。


### 实验颜色工艺 AI 接入（2026-11-30）
仅 `ENABLE_PROFILE_COLOR_PROCESSES=1` 时启用。AI 咨询、模型目录、型材估价及加入购物车均读取后台颜色注册表的当前可售颜色、逐工艺截面销售范围和长度上限；不使用工艺技术能力推断所有颜色均可选。颜色新增、改名、停用后实时生效，无需改写静态问答。粉色工艺尚待确认，不自动虚构组合。关闭开关保留旧版行为。

咨询直接答复当前可售组合及用户确认的工艺优缺点，优先于旧 FAQ；既有清单保持不变。阳极氧化保留金属质感、较耐磨，但可能有批次色差及部分颜色光照褪色；水性漆色彩选择多、批次较稳定，喷砂改善附着和质感，耐磨性通常低于阳极；砂纹较经济、耐磨，涂层厚度可能影响配件配合，仅销售截面本色。不声称所有颜色绝对环保、永久不褪色或只能使用原生铝，不向买家输出设备采购成本。

型材报价保留 `surfaceProcess / surfaceProcessName / surfaceCutEnd / colorNames / colorHex / colorImageUrl`，价格仍按银白色、彩色截面本色、彩色截面彩色三档和账号真实会员等级计算。无工艺时有阳极选项则暂按阳极，唯一工艺/唯一截面自动补齐；明确不销售的截面、工艺或超长要求不静默纠正。购物车重新校验当前注册表并保存名称、颜色图和工艺快照；历史订单读取不重写。AI话术Excel备份同步当前工艺说明与可售矩阵。


### 多品类表面工艺（2026-12-01）
实验开关开启时，板材、相框与配件沿用同一颜色注册表，并按商品固定编号分别校验；客户端 category 不能覆盖品类。铝板/洞洞板仅阳极或水性漆，阳极宽高均受所选颜色上限约束；海洋板和木框原木本色不涂装，彩色仅水性漆，不声称木材喷砂。铝框按当前填写的宽高及型材截面规则验证，不自行增加边框余量；铝木框和铝框门本轮无新增工艺。
彩色配件仅2、3、7号L/T全部系列及9号1515支持阳极或水性漆，其余仅水性漆，所有配件无砂纹和截面选项。按目录编号及系列校验已标涂装明细；仅原色件不能标涂装，未标涂装的安装件保持原色。混选取可售工艺交集。AI读取同一商品规则，购物车与订单逐项验证并保留工艺和颜色快照；不新增未经确认的加价。历史未标工艺记录保持原读取行为。
