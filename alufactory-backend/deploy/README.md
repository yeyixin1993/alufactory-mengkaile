# 后端 systemd 部署（gunicorn + 自动重启）

## 为什么做这个
线上后端目前是手动起的 Flask dev server（`Server: Werkzeug`），没有进程守护。
一旦进程崩溃 / 被 OOM 杀掉 / 机器重启，`:5000` 就没人监听，nginx 连不上会返回
502 的 HTML 页面，前端 `login.html` 拿 HTML 去 `JSON.parse` 就报
`Unexpected token '<'`，表现就是「后台突然登不上，过一会儿又能上」。

用 gunicorn + systemd（`Restart=always`）接管后，进程崩了 3 秒自动拉起，不再复发。

## 前置：确认后端入口
本仓库后端用 `run.py` 里的 `app`（`gunicorn run:app`）。部署前先在服务器上手动验证一次：
```bash
cd <后端目录>          # 有 run.py / app/ 的那一层
gunicorn -w 2 -b 127.0.0.1:5001 run:app
curl -i http://127.0.0.1:5001/api/health   # 期望 200 JSON，验证通过就 Ctrl+C 停掉
```

## 步骤
1. 安装 gunicorn（建议用你现在跑后端的那个 Python 环境）：
   ```bash
   pip install gunicorn
   which gunicorn          # 记下路径，填进 service 的 ExecStart
   ```

2. 放置环境变量文件（**必须和现在手动启动时一致**，否则 JWT 密钥/数据库会变，
   导致已登录用户 token 失效或连不上库）：
   ```bash
   cat >/etc/alufactory/env <<'EOF'
   SECRET_KEY=你现在的值
   JWT_SECRET_KEY=你现在的值
   DATABASE_URL=mysql+pymysql://用户:密码@localhost:3306/alufactory_db
   FLASK_ENV=production
   EOF
   chmod 600 /etc/alufactory/env
   ```
   > 查现在进程用的环境变量：`cat /proc/<后端pid>/environ | tr '\0' '\n' | grep -E 'SECRET|DATABASE|FLASK'`

3. 安装 service 文件（先按实际路径改好 `WorkingDirectory` 和 `ExecStart` 里的 gunicorn 路径）：
   ```bash
   cp alufactory.service /etc/systemd/system/alufactory.service
   # 编辑：WorkingDirectory、ExecStart 的 gunicorn 绝对路径
   systemctl daemon-reload
   ```

4. 停掉旧的手动进程，启用 systemd：
   ```bash
   kill <旧的后端pid>                       # 或停掉你的 nohup/screen 会话
   systemctl enable --now alufactory
   systemctl status alufactory --no-pager
   curl -i http://127.0.0.1:5000/api/health # 期望 200 JSON
   ```

5. 验证自动重启（治本点）：
   ```bash
   kill $(pgrep -f 'gunicorn.*run:app' | head -1)
   sleep 5 && systemctl is-active alufactory   # 应显示 active（被自动拉起了）
   ```

## 回滚
systemd 只是换了个启动方式，nginx / 数据库 / 代码都没动。要退回手动：
```bash
systemctl disable --now alufactory
# 再按原来的方式 nohup python run_prod.py 起来即可
```

## 关于 login.html 的改动
`admin/login.html` 只是给 `response.json()` 加了 try/catch 兜底，不改登录逻辑：
后端正常时行为完全一致；后端宕机时显示「服务暂时不可用，请稍后重试」而不是乱码报错。
它是 Flask 直接读的静态文件，更新到服务器后刷新页面即生效，**不需要 npm 构建、也不需要重启后端**。
