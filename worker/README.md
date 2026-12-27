# 投稿中转 Worker（可选方案）

> 注：网站投稿默认走邮箱 FormSubmit（在 `docs/js/config.js` 填 `SUBMIT_EMAIL` 即可，无须注册）；本 Worker 是可选的自建替代方案，需要注册 Cloudflare。

网站是纯静态页面，「直接投稿」表单通过这个 Cloudflare Worker 中转：

1. 接收网页提交的文字和附件；
2. 附件上传到仓库 Releases 的「投稿附件」（标签 `submissions`，预发布）；
3. 自动在仓库开一个投稿 Issue，写入署名、类别、正文和附件下载链接。

全程免费（Cloudflare Workers 免费套餐），需要 GitHub 账号（已有）和 Cloudflare 账号（免费注册）。

## 一、生成 GitHub 令牌

1. 打开 GitHub → Settings → Developer settings → Personal access tokens → **Fine-grained tokens** → Generate new token。
2. Token name 随意；Repository access 选 **Only select repositories** → `Wooohaaa/hushanpress`。
3. Repository permissions：
   - **Contents: Read and write**（创建「投稿附件」发布并上传附件）
   - **Issues: Read and write**（创建投稿帖）
   - Metadata: Read-only（自动附带）
4. 生成并复制令牌（只显示一次）。

## 二、部署 Worker（网页方式，无需命令行）

1. 登录 [Cloudflare 控制台](https://dash.cloudflare.com/) → **Workers & Pages** → **Create** → **Create Worker**。
2. 名称填 `hushanpress-submit`，先点 **Deploy**。
3. 点 **Edit code**，把 `worker/src/index.js` 全文粘贴进去，点 **Deploy**。
4. 回到 Worker 的 **Settings → Variables and Secrets**，添加：
   - Secret：`GITHUB_TOKEN` = 第一步的令牌（务必选 Secret，不要选 Text）
   - 可选变量：`GITHUB_REPO` = `Wooohaaa/hushanpress`、`SUBMISSIONS_TAG` = `submissions`、`ALLOWED_ORIGINS` = `https://wooohaaa.github.io`（不填则用默认值）
5. 再点一次 **Deploy** 使变量生效。
6. 记下 Worker 地址，形如 `https://hushanpress-submit.<你的子域>.workers.dev`。

命令行方式（可选）：`cd worker && npx wrangler deploy`，并先执行 `npx wrangler secret put GITHUB_TOKEN`；其余变量见 `wrangler.toml`。

## 三、填到网站

编辑 `docs/js/config.js`：

```js
window.SUBMIT_ENDPOINT = 'https://hushanpress-submit.<你的子域>.workers.dev/submit';
```

提交并推送，GitHub Pages 更新后即启用。未填写时，表单提交会改为打开 GitHub 投稿页。

## 四、验证

1. 打开网站投稿页，填一段测试文字提交，应显示「投稿已收到」并可点进投稿帖。
2. 再上传一个小 txt 测试，投稿帖中应出现附件链接，Releases 中出现「投稿附件」。
3. 确认无误后，可删掉测试 Issue 和测试附件。

## 说明

- 限制：单附件 ≤ 5 MB、合计 ≤ 8 MB、最多 5 个；均在 `worker/src/index.js` 顶部的常量与 `docs/js/submit.js` 中，可自行调整。
- 单个 Release 最多 1000 个附件，若将满，可更换 `SUBMISSIONS_TAG` 换用新标签。
- 防滥用：仅允许 `ALLOWED_ORIGINS` 中的网站域名调用；表单带隐藏蜜罐字段；若被刷可再加 Cloudflare Turnstile。
- `GITHUB_TOKEN` 只保存在 Cloudflare Secret 中，不会进入仓库或网页。
