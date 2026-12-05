# 芸王比赛目录

一个静态竞赛作品集，包含首页、可展开的作品目录、横向作品陈列和六个案例。

在仓库目录运行以下命令，然后在 Safari 打开 `http://127.0.0.1:8765/`。

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

首页入口是 `index.html`，案例由 `project.html` 读取本地 JavaScript 渲染。图片位于 `assets/`，页面运行无需联网。
