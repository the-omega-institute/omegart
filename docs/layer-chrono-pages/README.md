# 用 Chrono Pages 发布项目官网

通过 GitHub 的 **Use this template** 创建仓库时，站点配置、示例书和 Chrono Pages 层已经就位。已有书库可在其 tbook 支持自定义首页、样式表及目录挂载后安装此层。

```sh
./tbook template install chrono-pages --source https://github.com/ChronoAIProject/chrono-pages-template.git
```

通过 `template install` 安装时，层提供 `pages/chrono/`、`docs/layer-chrono-pages/` 和层元数据。每个项目在自己的 `site.toml` 选择要发布的页面，并通过 `static/site-theme.css` 选择样式。维护者可用 `./tbook template status --layer chrono-pages` 查看版本，用 `./tbook template update --layer chrono-pages` 升级这一层。层发行标签的格式为 `chrono-pages-v<版本>`。

## 设置首页和挂载目录

把下列字段合并到 `site.toml` 的现有表中。示例首页使用 `pages/chrono/home.html`。要使用自己的独立页面，将 `homepage` 指向该 HTML 文件。

```toml
[site]
languages = ["en", "zh"]
homepage = "pages/chrono/home.html"
stylesheet = "site-theme.css"
post_build = ["python3", "pages/chrono/reader_theme.py"]

[site.mounts]
project = "pages/chrono/public"
styles = "pages/chrono/styles"
```

`homepage` 和挂载源相对于仓库根目录。`stylesheet` 相对于发布站点的根目录。图书目录的标题和说明分别在 `[site.title]` 与 `[site.tagline]` 设置。

| 发布路径 | 来源 |
| --- | --- |
| `./`、`project/guide/`、`library/` | 项目首页、设置指南和书目的通用入口 |
| `zh/`、`en/` | 中文、英文项目首页 |
| `zh/project/guide/`、`en/project/guide/` | 同语言的设置指南 |
| `zh/library/`、`en/library/` | tbook 生成的中文、英文书目 |
| `en/<slug>/`、`<slug>/en/` | 英文书籍介绍和英文正文；中文版使用 `zh` |
| `styles/` | `pages/chrono/styles/` |
| `site-theme.css` | 项目自己的 `static/site-theme.css` |

项目首页和指南由 `post_build` 生成。打开带语言前缀的地址会显示该语言。从通用入口进入时，依次采用有效的 `?lang=`、上次选择和 `languages` 中的首项。初次访问默认显示英文，浏览器语言不会覆盖站点设置。站点提供多个语言版本时，导航栏会显示当前语言。展开语言菜单后可选择同一页的其他版本，启用 JavaScript 时也会保留锚点和其他查询参数。

创建 `static/site-theme.css`，写入下列内容。将 `chronoai` 换成 `nyx` 或 `cma` 即可选用其他配色和字体。

```css
@import url("styles/chronoai.css");
```

`static/` 中的文件复制到站点根目录，因此该 CSS 用 `styles/chronoai.css` 导入主题。首页用 `site-theme.css` 加载样式，`project/guide/` 用 `../../site-theme.css`。生成的书目和书籍入口通过 `[site].stylesheet` 加载同一文件。在自定义首页中用 `library/` 链接书目，用挂载名加 `/` 链接附加页面。这样链接在 `/<repo>/` 下也能打开。

`chrono-pages` 1.1 起，上面的 `post_build` 命令会让在线书籍的默认阅读模式也加载所选样式。使用已有构建后命令的项目，可以在该命令中调用 `python3 pages/chrono/reader_theme.py`。运行 `./tbook build html site` 后，从书目进入中英文任一章节即可预览。读者可以在阅读器中选择纸面等其他配色，浏览器打印使用 tbook 的印刷样式。

## 挂载 SDK 文档

以 Nyx Assistant SDK 为例，在站点构建之前运行 SDK 的 `npm run build:site`。假设产物位于仓库根目录下的 `site/dist/`，将下面一行加到现有的 `[site.mounts]`。

```toml
sdk = "site/dist"
```

在自定义首页用 `sdk/` 指向文档。SDK 的中英文页面、脚本和样式会一起发布。

SDK 的 `site/dist/` 由构建生成。使用 SDK 自己的 Pages 作业发布时，在同一个 runner 上依次构建 SDK 和 tbook 官网。假设 SDK 在工作区根目录，已配置好上述挂载的 tbook 项目在 `website/`，这两份源码均已检出并已安装各自的构建依赖。

```sh
npm ci
npm run build:site
mkdir -p website/site
cp -R site/dist website/site/
(cd website && ./tbook build site)
```

将该作业现有 `actions/upload-pages-artifact` 的 `path` 设为 `website/_site`。在干净检出中，前两条命令生成双语站点，复制步骤让 tbook 能从自己仓库目录内读取挂载源。该作业发布的根页可以链接到 `sdk/` 和 `library/`。[SDK 发布作业](https://github.com/ChronoAIProject/nyx-assistant-sdk/blob/9bf38cdfb0bd6aba9b0f3df8cff7323215363a3f/.github/workflows/pages.yml#L39)

## 构建和发布

```sh
./tbook build site
./tbook serve
```

站点输出在 `_site/`。打开首页、`project/guide/` 和 `library/`，检查导航及样式。在 GitHub 仓库设置中将 Pages 的 Source 设为 **GitHub Actions**，使用仓库的 Pages 工作流部署。
