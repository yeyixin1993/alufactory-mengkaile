# 后端 systemd 部署（gunicorn + 自动重启）

## 购物车异步 PDF 服务

**先更新 API 和 PDF 服务，再发布新版购物车。** 新版购物车建单后直接跳转付款。仅部署前端会导致新订单缺少生产单。订单与任务同库，客户离开付款页面后无需保持浏览器打开。

1. 在仓库根目录执行 `npm run build`，把同一版本的整个 `dist/` 放到服务端。渲染器需要其中的 `order-pdf.html`、字体、脚本、样式和商品图片。默认路径是 `/home/alufactory/alufactory-mengkaile/dist`。如路径不同，同时调整服务文件的 `ORDER_PDF_DIST` 和 `ExecStartPre`。可以先放到内部目录做测试，再切换对外站点。
2. 备份数据库，使用与 API 相同的 Python 虚拟环境、配置、数据库和可写的 `instance/`。确认 MySQL 账号能建表和升级字段，首次启动会创建 `order_pdf_jobs`、`work_order_owner_versions` 并检查 `profiles` 两个 PDF 字段的 LONGTEXT 容量。先让一个进程完成初始化再启用服务。检查反向代理请求上限与应用的 50 MiB 上限，以及数据库 `max_allowed_packet` 是否足够容纳实际订单 JSON 与文件。
3. 以下命令适用于使用仓库默认路径的 Linux 服务器。浏览器由服务账号安装和运行，保留 Chromium 沙箱。若系统已提供兼容的浏览器，可在服务中指定 `ORDER_PDF_CHROME` 的绝对路径。

```bash
cd /home/alufactory/alufactory-mengkaile/alufactory-backend
sudo -u alufactory -H ./venv/bin/python -m pip install -r requirements-pdf.txt
sudo ./venv/bin/python -m playwright install-deps chromium
sudo -u alufactory -H ./venv/bin/python -m playwright install chromium
sudo -u alufactory -H ./venv/bin/python -c 'from wsgi import app'
sudo cp deploy/alufactory-pdf.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl restart alufactory
sudo systemctl enable --now alufactory-pdf
sudo systemctl status alufactory-pdf --no-pager
sudo journalctl -u alufactory-pdf -n 40 --no-pager
```

4. 在测试环境提交一笔订单。确认总订单管理立即能查看 JSON，付款页面在排队时可以发起支付。关闭页面，回到「我的订单」核对两份 PDF 的件号、总额和无价版隐私。版本更新后同时重启两个服务。回滚前端时保留新 API 和任务服务，直到积压的任务处理完毕。旧版前端仍可按原接口上传 PDF。

若订单长期停在排队，检查 `systemctl is-active alufactory-pdf`、浏览器依赖、目录权限及日志。任务失败后最多自动尝试三次，之后可在总订单管理或客户订单中点「重试生成」。异常退出后最多约五分钟重新认领任务。总订单是建单依据，分类索引在后台任务开始时同步。排查未建单时按时间对照反向代理访问日志和 API 的 `Order save` 记录，查看状态码、请求字节和耗时。请求在代理处被拒时不会有应用日志。

本地开发使用 `./venv/bin/python pdf_worker.py --local` 对接 `run_local.py` 的 SQLite。加 `--once` 只检查一项到期任务。省略 `--local` 会读取生产配置。完成前端构建后可在装有 pytest 和浏览器的测试环境运行 `ORDER_PDF_RENDER_TEST=1 python -m pytest tests/test_order_pdf_render.py -q -s`，该测试使用隔离的临时数据库与文件目录，不调用真实支付。

## 为什么做这个
线上后端目前是手动起的 Flask dev server（`run_prod.py`，`Server: Werkzeug`），没有进程守护。
一旦进程崩溃 / 被 OOM 杀掉 / 机器重启，`:5000` 就没人监听，nginx 连不上会返回
502 的 HTML 页面，前端 `login.html` 拿 HTML 去 `JSON.parse` 就报
`Unexpected token '<'`，表现就是「后台突然登不上，过一会儿又能上」。

用 gunicorn + systemd（`Restart=always`）接管后，进程崩了 3 秒自动拉起，不再复发。

## 你服务器上的实际情况（已探测确认）
- 后端目录：`/home/alufactory/alufactory-mengkaile/alufactory-backend`
- Python 环境：该目录下的 `venv`（`venv/bin/python`）
- 生产入口：仓库自带的 `wsgi.py`，它自己 `load_dotenv` 读 `.env` 并用 `create_app('production')`
- 密钥 / 数据库：都在后端目录的 `.env` 里（不在进程环境里），**所以 systemd 不需要配 EnvironmentFile**，app 启动时会自己读到同一份 `.env`，行为与现状一致。

## 步骤
1. 把 gunicorn 装进后端用的那个 venv（当前 `which gunicorn` 是空的，说明没装）：
   ```bash
   /home/alufactory/alufactory-mengkaile/alufactory-backend/venv/bin/pip install gunicorn
   ```

2. 先手动验证一次能起来（**关键：确认能读到 .env、连上 MySQL**）：
   ```bash
   cd /home/alufactory/alufactory-mengkaile/alufactory-backend
   ./venv/bin/gunicorn -w 2 --timeout 120 -b 127.0.0.1:5001 wsgi:app
   # 另开一个终端
   curl -i http://127.0.0.1:5001/api/health      # 期望 200 + {"status":"ok"}
   # 再测登录，确认 JWT/数据库正常
   curl -i -X POST http://127.0.0.1:5001/api/auth/admin/login \
     -H 'Content-Type: application/json' \
     -d '{"phone":"13916813579","password":"你的密码"}'   # 期望 200 + JSON
   # 验证 OK 就 Ctrl+C 停掉这个临时进程
   ```
   > 如果这里报错（连不上库 / 找不到模块），先解决再往下，多半是没在 venv 里跑或路径不对。

3. 确认目录属主权限并安装 service 文件（默认以非特权用户 `alufactory` 运行，路径已按上面填好）：
   ```bash
   chown -R alufactory:alufactory /home/alufactory/alufactory-mengkaile/alufactory-backend
   cp /home/alufactory/alufactory-mengkaile/alufactory-backend/deploy/alufactory.service \
      /etc/systemd/system/alufactory.service
   systemctl daemon-reload
   ```

4. 停掉旧的手动进程，启用 systemd：
   ```bash
   # 干掉现在手动起的 Flask（run_prod.py）
   pkill -f 'run_prod.py'
   # 若是用 nohup/screen/tmux 起的，也一并退出那个会话
   systemctl enable --now alufactory
   systemctl status alufactory --no-pager
   curl -i http://127.0.0.1:5000/api/health      # 期望 200 JSON
   ```

5. 验证自动重启（治本点）：
   ```bash
   pkill -f 'gunicorn.*wsgi:app'
   sleep 5 && systemctl is-active alufactory     # 应显示 active（被自动拉起了）
   ```

## 回滚
systemd 只是换了个启动方式，nginx / 数据库 / 代码都没动。要退回手动：
```bash
systemctl disable --now alufactory
cd /home/alufactory/alufactory-mengkaile/alufactory-backend
nohup ./venv/bin/python run_prod.py >/tmp/alufactory.log 2>&1 &
```

## 关于 login.html / 后台各页的改动
`admin/*.html` 只是给 `response.json()` 加了安全兜底（解析失败返回 `{}` / 友好文案），
不改登录与业务逻辑：后端正常时行为完全一致；后端宕机时显示「服务暂时不可用，请稍后重试」
而不是 `Unexpected token '<'`。这些是 Flask 直接读的静态文件，`git pull` 后刷新页面即生效，
**不需要 npm 构建、也不需要重启后端**。

## 安全与多进程说明
- `alufactory.service` 已配置以非特权目录属主 `User=alufactory` 运行，且 `create_app()` 在建表与自动迁移完成后会调用 `db.engine.dispose()` 释放主进程预建连接池，确保 Gunicorn `-w 4` fork 出的每个 Worker 进程各自建立独立的 MySQL 连接。
- 后端用的是 MySQL（外部），重启后端不丢数据；已登录用户的 token 因 `.env` 里
  `JWT_SECRET_KEY` 不变而继续有效，切 systemd 不会把人踢下线。


## IP 后台的设计预览和工单入口

后台通过同源 `/api/order-ui/` 加载前端，无需将 IP 的 Nginx 根目录改为商城。发布时同步更新 admin 目录、Flask API 和 npm run build 生成的完整 dist。API 服务使用仓库根目录下的 dist，若另存，给 API 和 PDF 服务配置相同的绝对路径 ORDER_PDF_DIST。重启 API，确认 Nginx 将整个 /api/order-ui/ 前缀（包括 JS、CSS、字体和图片）原样转发到 Flask，避免被静态文件正则拦截。刷新后台后验证设计预览、补生成工单和本地打印。访问 /api/order-ui/order-pdf.html 应显示标题 Production sheet。
