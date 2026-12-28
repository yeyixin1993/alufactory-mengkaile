# 后端 systemd 部署（gunicorn + 自动重启）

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
