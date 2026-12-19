# PPith的个人终端

纯静态网站，不需要构建，双击 `index.html` 就能本地看。

## 改网名 / 站名

打开 `index.html`，搜索 `唯一需要改的地方`：

```js
const SITE = {
  name: "PPith",            // 网名：大标题和人员卡
  en: "PPITH",             // 字标用的写法：左上角和右下角（会转成大写）
  title: "PPith的个人终端",  // 浏览器标签页标题
};
```

## 发布到 GitHub Pages

1. 注册 GitHub 账号：https://github.com/signup
2. 新建一个仓库，名字必须是 `你的用户名.github.io`，选 Public
3. 在这个文件夹里运行（把 `你的用户名` 换掉）：

```powershell
git init
git add .
git commit -m "个人作品档案站"
git branch -M main
git remote add origin https://github.com/你的用户名/你的用户名.github.io.git
git push -u origin main
```

第一次推送会弹出 GitHub 登录窗口，在里面登录就行。

4. 一两分钟后打开 `https://你的用户名.github.io` 就能看到。

## 目录

- `index.html`：整站（样式和脚本都在里面）
- `assets/`：作品截图
- `lab/pixelsort.html`：像素排序工具，可以在线直接用
- `.nojekyll`：告诉 GitHub Pages 原样发布，不做额外处理
