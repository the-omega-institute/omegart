# 站点主题与字体来源

首页、附加页面、书目和在线书籍可以共用 `pages/chrono/styles/` 下的一份主题。项目在 `static/site-theme.css` 选择一次主题，按[官网配置](README.md#设置首页和挂载目录)接入在线阅读。发布时保留整个目录的相对结构，让 CSS 能加载同目录的 `base.css` 和 `fonts/`。

| 主题 | 正文 | 标题 | 强调色 |
| --- | --- | --- | --- |
| `nyx.css` | Mona Sans | Mona Sans | 紫色 |
| `cma.css` | Geist | Geist | 黄绿色 |
| `chronoai.css` | Inter | Inter Tight | 蓝色 |

自定义页面可使用 `--bg`、`--fg`、`--muted`、`--accent`、`--panel`、`--line`、`--text-accent`、`--on-accent` 和 `--font`。在深色背景和面板上用 `--text-accent` 写链接。实色按钮用 `--accent` 填充并用 `--on-accent` 写字。书目通过 `--tr-*` 别名采用主题，Lean 验证、无公理、开放问题和书面证明沿用 tbook 的证据色。

在线书目、书籍介绍和章节沿用所选主题的标题字、品牌色和分隔线。书籍介绍页的主按钮进入当前界面语言的可用版本，其他版本和文件在“阅读与下载”中展开。

站点构建后命令使用书库已有的 Playwright Chromium，将每种语言的书名、书籍代号与所选样式排成 640 × 1024 的网页封面。书目、介绍页和分享预览使用同一图片。已安装系统 Chromium 的本地环境可以用 `PW_CHROMIUM_PATH` 指定可执行文件。PDF 与 EPUB 使用各自的出版封面。

主题名称、色值和字体栈取自 Chrono App Template 提交 `344183d29308ca5f6cfd1faf7525b1b0117bbd3b`。 [config.ts](https://github.com/ChronoAIProject/chrono-app-template/blob/344183d29308ca5f6cfd1faf7525b1b0117bbd3b/web/src/config.ts) · [styles.css](https://github.com/ChronoAIProject/chrono-app-template/blob/344183d29308ca5f6cfd1faf7525b1b0117bbd3b/web/src/styles.css) · [corporate.css](https://github.com/ChronoAIProject/chrono-app-template/blob/344183d29308ca5f6cfd1faf7525b1b0117bbd3b/web/src/corporate.css)

`fonts/` 保存四个正式 Fontsource Variable 包的 Latin 正体可变字重 WOFF2 原件及 SIL Open Font License 1.1 文本。其他字符使用各主题的后备字体栈。

| 字体 | npm 包版本 |
| --- | --- |
| geist | [`@fontsource-variable/geist@5.3.1`](https://www.npmjs.com/package/@fontsource-variable/geist/v/5.3.1) |
| inter | [`@fontsource-variable/inter@5.3.2`](https://www.npmjs.com/package/@fontsource-variable/inter/v/5.3.2) |
| inter-tight | [`@fontsource-variable/inter-tight@5.3.1`](https://www.npmjs.com/package/@fontsource-variable/inter-tight/v/5.3.1) |
| mona-sans | [`@fontsource-variable/mona-sans@5.3.1`](https://www.npmjs.com/package/@fontsource-variable/mona-sans/v/5.3.1) |
