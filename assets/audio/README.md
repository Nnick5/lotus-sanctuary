# 自定义佛曲目录

本网站内置 4 首零版权、完全离线的 Web Audio 禅意冥想乐章与仪式音效（颂钵、梵钟、木鱼、竹签筒、掷筊）。

如需加入你喜爱的真人唱诵《绿度母心咒》或其他佛曲，有两种方式：

1. **浏览器直接导入（推荐，无需改代码）**：打开网页 → 点击底部「佛曲」→ 点击「导入本地佛曲」，选择 `.mp3` / `.wav` / `.m4a` / `.ogg` 文件即可保存在本地浏览器（IndexedDB）中随时循环播放。
2. **静态内置到仓库**：将音频文件放入本目录（例如 `om-tare-tuttare.mp3`），并在 `data/tracks.json` 中添加对应条目：

```json
{
  "id": "custom-om-tare",
  "title": "绿度母心咒（真人唱诵）",
  "subtitle": "自定义静态曲目",
  "type": "file",
  "src": "assets/audio/om-tare-tuttare.mp3",
  "showMantra": true
}
```
