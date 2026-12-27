# 采石春秋

《采石春秋》者，采石校区之编年史也。采石之地，师生聚处，弦诵相闻，晨钟暮鼓之下，其事有足记焉。五九级诸生采而录之，依《春秋》遗法：系日月以次其事，纪人则以谥号爵位，纪时则以七曜，务求雅驯，盖仿古史之体而为之者也。虎山书局（hushanpress）刊行。

是书之为用，非欲垂戒后世、藏之名山也，特以备采石同学校暇览阅，相与笑乐而已。然岁月迁流，人事代谢，今日所记，他日或成陈迹；后之览者，亦将有感于斯文。

夫著述之业，贵乎继起。自五九级创为此编，后来诸生或续其未竟，或补其阙遗，或正其舛误，皆所欢迎。愿后学诸君执笔续书，毋使斯业中绝，则采石之史，庶几绵延不绝，与校史共久矣。

## 网站

不必会用 GitHub，访问本站即可在线阅读、下载书稿，并投稿续修：

**https://wooohaaa.github.io/hushanpress/**

- 在线阅读：简体横排、繁体竖排、旧稿三本俱可展卷，能翻页、缩放、循目录检阅。
- 书稿下载：站内一键径得全本 PDF；亦可由 Releases 下载：
  - 简体横排本：[点击下载](https://github.com/Wooohaaa/hushanpress/releases/latest/download/caishi-chunqiu-simplified.pdf)
  - 繁体竖排本：[点击下载](https://github.com/Wooohaaa/hushanpress/releases/latest/download/caishi-chunqiu-traditional.pdf)
- 投稿续修：站内直接填写文字或上传 txt、doc 文稿，无须注册账号；投稿连同附件经 FormSubmit 转发至编辑部邮箱。续写、补遗、勘误、校订皆所欢迎。

## 目次

- `最终版/`
  - `春秋-第二最终版.pdf` —— 简体横排本（十五页）
  - `春秋-繁体竖排最终版.pdf` —— 仿木雕版繁体竖排本（十九页）
  - `采石春秋 (1).pdf` —— 繁体竖排旧稿（其十六页以下未备，全本见上）
- `原始文件/` —— 历次稿本（docx、旧刊、封面之类）

## 发布

每有新订，辑刊于 Releases，以最终版 PDF 付焉。简体横排、繁体竖排两本此录均附。

## 网站维护

网站源码在 `docs/`，由 GitHub Pages 自 `main` 分支的 `docs/` 目录发布（仓库 Settings → Pages）。

- 站内书稿在 `docs/files/`：`jianti.pdf`（简体横排）、`fanti.pdf`（繁体竖排）、`old.pdf`（旧稿）。新订刊行时，须同步替换此三本，并核对 `docs/index.html`、`docs/js/reader.js` 中的页数、体积等标注。
- 投稿页在 `docs/submit.html`，表单逻辑与校验在 `docs/js/submit.js`，接收方式在 `docs/js/config.js` 配置：
  - 方式一：`SUBMIT_EMAIL` 填收稿邮箱（FormSubmit 邮箱直投，无须注册，首个投稿会向邮箱发送激活链接；激活后可用 FormSubmit 提供的匿名串替换邮箱以隐藏地址）。
  - 方式二（可选）：`SUBMIT_ENDPOINT` 填自建 Cloudflare Worker 地址（部署见 `worker/README.md`），投稿自动生成 Issue、附件存入 Releases。
  - 两者皆空时，表单提交会退化为打开 GitHub 投稿页（模板在 `.github/ISSUE_TEMPLATE/contribution.md`）。
- 阅读器在 `docs/js/reader.js`，从多个 CDN 加载 PDF.js（BootCDN、jsDelivr、unpkg、cdnjs）；尽数失败时自动改用浏览器自带 PDF 查看器。
