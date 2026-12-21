# QSP v1 同步服务器

Go 版支持当前插件上传的网站、组件和一层文件夹。原有的 Node.js 示例可用于基础网站数据联调。两者使用相同的 `data/users.json` 文件格式，切换前请先停止原进程，避免同时写入。

> 协议规范见 [`../doc/PROTOCOL.md`](../doc/PROTOCOL.md)

## 运行

```bash
cd server
go run .
# 默认监听 http://127.0.0.1:8787
```

需要 Go 1.26 或更高版本。首次运行会下载 `golang.org/x/crypto`。在 `server/` 下执行 `go test ./...` 可用临时数据检查接口。若使用原有的 Node.js 示例，在同一目录执行 `node server.js`（Node.js 18+，无需安装 npm 依赖）。

可选环境变量：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `8787` | 监听端口 |
| `HOST` | `127.0.0.1` | 监听地址；局域网调试可设为 `0.0.0.0` |

## 数据文件

首次注册成功时自动创建 `data/users.json`。Go 版以当前工作目录为基准，请从 `server/` 启动。示例结构如下。

```json
{
  "version": 1,
  "users": [
    {
      "id": "u_1a2b3c4d5e6f7890",
      "username": "demo",
      "salt": "随机盐",
      "passwordHash": "scrypt(password, salt) 十六进制",
      "createdAt": "2026-11-06T08:30:00.000Z",
      "sync": {
        "rev": 2,
        "updatedAt": "2026-11-06T08:35:00.000Z",
        "payload": { "schema": 1, "groups": [], "activeGroupId": "" }
      }
    }
  ],
  "tokens": [
    { "token": "qst_xxx", "userId": "u_1a2b…", "createdAt": "…", "expiresAt": 1794000000000 }
  ]
}
```

- 密码用 `scrypt` + 随机盐存储，存档里没有明文密码。
- 令牌默认 30 天有效，退出登录即吊销。
- 想清空所有账号，停服后删除 `data/users.json` 即可。

## 在扩展中连接

1. 在 `server/` 下运行 `go run .`
2. 打开导航页 → 右上角菜单/右键 → **设置 → 远程同步**
3. 服务器地址填 `http://127.0.0.1:8787`，无需添加 `/api/v1`
4. 输入用户名与密码，点「注册」或「登录」
5. 之后可用「上传到服务器」「从服务器恢复」「智能合并」

> 首次连接时 Chrome 会弹出「读取和更改此站点数据」授权，这是扩展的 `optional_host_permissions` 机制，同意后才能请求该服务器。

## 接口速查

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/v1/health` | 否 | 健康检查 |
| GET | `/api/v1/meta` | 否 | 协议版本与限制 |
| POST | `/api/v1/auth/register` | 否 | 注册并返回令牌 |
| POST | `/api/v1/auth/login` | 否 | 登录并返回令牌 |
| POST | `/api/v1/auth/logout` | 是 | 吊销当前令牌 |
| GET | `/api/v1/auth/session` | 是 | 校验令牌 |
| GET | `/api/v1/sync` | 是 | 拉取载荷 |
| PUT | `/api/v1/sync` | 是 | 写入载荷（`baseRev` 冲突检测） |
| DELETE | `/api/v1/sync` | 是 | 清空载荷 |

## 安全提醒

两个版本默认均使用 HTTP，适合本机联调。Go 版在单进程内串行提交写入，同一来源 IP 在每分钟窗口内最多注册和登录共 10 次。Node.js 示例没有限流和并发写入保护。

- 数据文件包含有效令牌和导航数据，限制文件访问权限，打包和分享时排除 `data/`。
- 对外部署时使用反向代理提供 HTTPS 和 HSTS，限制允许访问的扩展来源，并按真实客户端 IP 限流。Go 版按直连地址计数，代理后的用户会共用代理地址的额度。
