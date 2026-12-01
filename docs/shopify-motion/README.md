# Shopify 动画移植

参考 Rosemary1812/design-engineering-library 的 `8a93d89`，目录 `cases/shopify-editions`。动画模型保留来源方程，界面继续使用 NSH 原生视图。

## 对应关系

- `ShopifyMotion.ts` 对应 `motion.mjs` 的 activationEase、perspectiveZoom、returnPresentation，以及 `narrow-motion.mjs` 的 narrowIntro、narrowPose。
- `EndpointPull.ts` 对应 `endpoint-pull.mjs`，保留触摸折转、输入打断和释放衰减模型。
- `MobileShelf.tsx` 用同一封面实体浏览、抽出及返回；浏览位置、末端折转和开合进度分别保存。保留相册名称、照片数量、按钮浏览及横屏／大字体／读屏列表替代。
- `AlbumMotion.ts` 对桌面相册和 CD 盒采用按相机距离变化的透视缩放；完整抽出／放回为 700 ms，中途反向保留当前姿态。CD 的转身和避让搁板仍沿用 PR #10 的路径。
- `Gallery.tsx` 返回时保留文字至 180 ms 后退出，背景从 170 ms 开始退出，在 760 ms 结束；连续切换到另一本时仍快速让出背景。

## 原生投影

NSH 没有参考实现使用的 CSS matrix3d。`narrowPlane` 将同一三维平面转换成 perspective、rotateX 和 scaleY，并补偿全局相机与局部变换中心的差异。对照工具检查每张封面的四个投影角点，而不是只检查中心点。

## 验证

使用支持 TypeScript 类型擦除的 Node 运行：

```sh
node scripts/verify-shopify-motion.mjs /path/to/design-engineering-library/cases/shopify-editions
scripts/still check
```

对照工具从本机私有参考库读取源文件，不把整个参考案例或 Shopify 素材打包进 Still。交互测试为 `app/MobileMotion.test.tsx`；真实库的创建、重命名、阅读和横屏路径沿用 `app/Mobile.test.tsx`。`MobileMotionPreview.tsx` 为不使用用户图库的四本空相册验收入口。

数值模型的一致性不等于最终像素一致。材质仍使用 Still 的封面、CD 壳和原生阴影；背景使用原生 blur，未移植参考案例的 WebGL 景深、贴纸及逐像素塑封光照。没有相册背面功能，因此未增加翻面按钮。

## 本次结果

- `scripts/still check` 与 TypeScript 检查通过。
- 1,828 组来源模型对照通过；三种窗口尺寸、共 918 组四角投影对照最大误差为 `5.12e-13` 点。
- 手机新交互无界面测试 2/2；原有 `Mobile.test.tsx` 业务流程 2/2。
- 手机组件在 macOS 原生宿主和 iPhone 18 Pro 模拟器中均通过选片、打开、返回和减少动态效果测试。中途反向另由无界面测试覆盖，原生测试的 press 步骤会等候动画结束。
- iPhone 模拟器截图已检查，使用四本空相册，不包含用户照片；额外的原生选片／返回截图测试通过。
- 桌面 CD 柜的中途关闭、快速切换与窄窗口原生用例通过。

截图：[初始堆叠](ios-stack.png)、[选片后打开并返回](ios-returned.png)。

- 桌面完整创建／导入／阅读／注释／切换视图流程在原生宿主用时 32 秒并通过，原来的 30 秒测试预算不足，现提高到 60 秒。
- 已知限制：原生照片菜单用例报 `label:查看照片 1 >> nth=0` 没有 native view。加入 500 ms 等待后仍复现；使用 `fcc3553` 的原版全部界面代码运行同一用例也复现。因此没有声称桌面整套测试全绿，未在动画任务中改动照片菜单。
