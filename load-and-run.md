# 点击还在等看不见的文件，每一帧还在画 4096 的软阴影

角色网格和贴图已经变小，在提交 `b499351`。三张页面图片已经是无损 WebP，在提交 `d6e1719`。这个文件是剩下的工作。下面每一条都是建议，还没有做。

第一次点击要等，是因为 `main.js` 要等所有 import 结束，才加上点击监听。这些 import 会去取潜行者、城门和十只食尸鬼。竞技场里的相机看不见它们。每一帧很重，是因为太阳阴影是一张 4096 的软阴影，而且每个角色都会被画进这张阴影。

按下面的顺序做这六项。

## 1. 太阳阴影改成 2048 的 PCF 贴图

`main.js` 创建渲染器时写了 `antialias: true`。它把 `renderer.shadowMap.type` 设成 `PCFSoftShadowMap`。桌面端的阴影贴图一边是 4096。触屏已经是 2048。阴影相机是 90 米乘 90 米（`left` 和 `right` 是 -45 和 45），`far` 是 120。

`sculpt.js` 给幸存者、首领和潜行者设置了 `castShadow`，并且 `frustumCulled = false`。`eater.js` 给每一块身体都设置了 `castShadow`。Three r170 的 `WebGLShadowMap.js` 在 `frustumCulled` 为 false 时，会把这个网格画进阴影贴图，包括阴影相机外面的网格。

`horde.js` 只在 `update` 里把丧尸藏起来。`main.js` 只在 `isPlaying()` 为真时调用 `update`。点击之前，20 只丧尸一直是可见的。颜色通道和阴影通道都会画它们。

我建议改四处。

- 在 `main.js` 里把 `renderer.shadowMap.type` 设成 `PCFShadowMap`。桌面端用 2048。`isTouch` 为真时用 1024，并且 `antialias: false`。
- 把阴影相机的 `left`、`right`、`top`、`bottom` 设成 ±20。玩家出生在 (75, 90)，首领站在 (75, 75)，相距 15 米，这个盒子盖得住两者。`far` 保持 120。
- 在 `sculpt.js` 里，`mesh.bind` 之后用绑定姿势的几何体算出包围球。把球放大到一整段攻击动画都留在球里。然后把 `frustumCulled` 设为 true。
- 玩家和首领保持 `castShadow`。丧尸只有处在阴影相机里面时才打开 `castShadow`。

身体保持原样。地面上的影子边缘会更硬。先在竞技场里看过这条边缘，再留下这次改动。

## 2. 点击只等竞技场要用的文件

四个文件在模块顶层 `await` 模型：`src/survivor.js` 第 28 行，`src/boss.js` 第 34 行，`src/stalker.js` 第 28 行，`src/dragon.js` 第 14 行。接着 `horde.js` 造出 10 只潜行者和 10 只食尸鬼（`SPAWN_POINTS` 有 10 个点，`PER_POINT` 是 2），再加上首领。`eater.js` 在模块加载时就对皮肤调用 `texture()`。`world.js` 在模块加载时就对城门调用 `texture()`。

玩家出生在 (75, 90)。`ARENA` 是 x 55–95、z 55–95，出生点是 `maxZ - 5`。城门在 z = -14。出生点离城门 (0, -14) 有 128 米。`main.js` 里的雾在 90 米结束。

| 文件 | 大小 | 建议 |
| --- | ---: | --- |
| `assets/survivor.glb` | 1,296 KB | 留在第一次加载。这是玩家。 |
| `assets/zombies/boss.glb` | 1,225 KB | 留在第一次加载。这是首领。 |
| `assets/textures/ground.jpg` | 334 KB | 留在第一次加载。这是竞技场地面。 |
| `assets/dragon.glb` | 71 KB | 留在第一次加载。`main.js` 在循环开始前生成 8 个箱子。 |
| `assets/zombies/stalker.glb` | 882 KB | 第一帧之后再取。 |
| `assets/textures/stone.jpg` | 314 KB | 跟城门一起取。 |
| `assets/textures/wall.jpg` | 290 KB | 跟城门一起取。 |
| `assets/textures/roof_tiles.jpg` | 264 KB | 跟城门一起取。 |
| `assets/textures/pavers.jpg` | 295 KB | 跟城门一起取。这是庭院地面。 |
| `assets/textures/phoenix.jpg` | 296 KB | 跟城门一起取。 |
| `assets/textures/dragon.jpg` | 155 KB | 跟城门一起取。这是城门上的画，和 `dragon.glb` 不是同一个文件。 |
| `assets/textures/blood_splash.webp` | 265 KB | 跟城门一起取。 |
| `assets/textures/eater_skin.jpg` | 90 KB | 跟食尸鬼一起取。 |
| `assets/textures/flesh.jpg` | 97 KB | 跟食尸鬼一起取。 |

延后的这些文件合计 2,948 KB。

`stone.jpg`、`wall.jpg`、`roof_tiles.jpg`、`pavers.jpg` 和 `ground.jpg` 是 1024×1024。`phoenix.jpg` 是 1280×720。`dragon.jpg` 是 368×1220。图片那一轮测过，这些 JPEG 的 WebP quality-90 副本比 JPEG 更大。这份计划保持这些 JPEG 不动。

`blood_drip.webp` 是 `index.html` 里菜单的背景，所以 HTML 会去取它。这个请求留着。

页面的请求里没有 `videos/stalker.mp4`（4.0 MB）、`videos/eater.mp4`（3.9 MB）、`assets/zombies/eater.png`、`assets/machete.png`、`assets/textures/stalker_skin.jpg`。删掉这五个文件，下载量不变。

我建议这样拆。`survivor.js`、`boss.js`、`dragon.js` 的 `await` 保留。把 `eater.js` 里的 `skinMaterial()` 移进 `createModel`，这样 import 这个文件时不去取贴图。把 `world.js` 里的城门材质拆成 `loadGate()`。让 `horde.js` 用动态 `import()` 去加载 `./stalker.js` 和 `./eater.js`，由 `main.js` 在第一帧启动。import 结束后再生成那 20 只丧尸。首领死时围栏打开（`hurtZombie` 里的 `openArena`）。那之前这 20 只丧尸要已经存在。

## 3. 藏起来的丧尸只做一次距离判断

`horde.js` 的 `update` 对每只丧尸都跑追击和游荡，然后用 `VIEW_DISTANCE`（50）设置 `group.visible`。`wander` 选目标时会新建一个 `Vector3`。超过 50 米的丧尸仍会做这些事。

我建议在 `distance >= VIEW_DISTANCE` 时，追击和游荡之前就返回，并在这个分支里把 `visible` 设为 false。20 只丧尸在进入 50 米之前，每只每帧只做一次距离判断。

## 4. 把 `bindVertices` 现在算的蒙皮权重写进 glb

`sculpt.js` 的 `bindVertices` 用每根骨头测试每个顶点。然后丢掉骨头相距超过 `MAX_HOPS`（2）的三角形。幸存者有 17 根骨头、31,490 个顶点。首领有 23 根骨头、28,811 个顶点。潜行者有 17 根骨头、15,933 个顶点。这发生在主线程上，在顶层 `await` 里面，点击监听出现之前。`create()` 复用同一份几何体，所以烘焙一次就够所有副本用。

我建议把这次绑定跑一遍，把 `skinIndex`、`skinWeight` 和保留下来的三角形写进 glb。之后 `loadSculpt` 直接读它们。`survivor.js`、`boss.js`、`stalker.js` 里的姿势代码保持不动。烘焙之后在浏览器里看这三个角色。权重就是现在这个函数写出来的那些，姿势应当一致。

## 5. 过场视频在 `play()` 之前就开始下载

`index.html` 给 `#cutscene` 设了 `preload="auto"`，没有 `src`。`main.js` 的 `playCutscene` 在同一次调用里设置 `src` 并调用 `play()`。`assets/boss-death.mp4` 是 1,632 KB，首领死时才开始下载。`assets/chop.mp4` 是 3,710 KB，首领打出致命一击时才开始下载。

我建议开局时就把 `boss-death.mp4` 赋给这个隐藏的 video，这样死亡那一刻播放的文件已经在下载。玩家第一次看见首领时，再把 `chop.mp4` 赋给它。我还建议用更低的码率重新编码这两个文件。替换之前，先和现在的画面对比。

## 6. 页面改成加载一份本地脚本

`index.html` 从 jsDelivr 加载 Three r170。`three.module.js` 是 1,314,681 字节。`src/` 里有 31 个模块。`main.js` 在点击监听出现之前把它们全部拉进来。这个 CDN 上的 `GLTFLoader.js` 用一条 import 引入 Three。

我建议加一次构建，在 `index.html` 旁边产出一份脚本，再放一份 Three 的副本。第一次打开时，游戏和页面来自同一个主机。这个仓库现在没有构建步骤。这一项会加上一个。
