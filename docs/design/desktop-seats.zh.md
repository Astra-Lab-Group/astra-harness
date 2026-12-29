# 桌面席位：增量 hero 与菜单贡献点

[English](desktop-seats.md) | 中文

状态：草案

## 范围

本文档固定 web 客户端壳声明的**增量 UI 席位**，使客户端插件无需 fork 壳即可贡献界面。覆盖会话 hero 上的一个新席位、三个菜单贡献点，以及让多个贡献者保持协调的排序规则。属于同一桌面工作包的 Linux 打包要求在文末陈述。

席位机制是 `ui-slots`：父组件声明槽位，插件用 `ctx.slots.inject` 占据。壳是 `apps/web`；桌面应用打包它。

## 原则

**超集，永不删除或改动既有槽位。** 官方插件注册既有的槽位即可原样运行；本补丁只增不减。冲突注册本就在插件加载时失败——那是 ui-slots 自己的契约，继续作为唯一仲裁。

## 审计

| 席位 | 种类 | 状态 |
|:--|:--|:--|
| `conversation.hero.options` | list（session） | **已存在**——New Session 行中右对齐的紧凑选项，位于 workspace 与 preset 控件之后 |
| `conversation.hero.frame` | hoc | 已存在——包裹会话滚动主体的层 |
| `sidebar.workspaces.session.menu.item` | list | 已存在——工作区会话菜单 |
| `settings.section` | list | 已存在——每个条目一个设置页；注册者携带 `id`、`order`、`label`（注册者本地化），并可通过匹配的 `settings.nav.icons` 注册提供导航图标 |
| `conversation.session.header.actions` | list（session） | 已存在——标题相邻的会话操作，升序 |
| `conversation.session.header.utilities` | list（session） | 已存在——右对齐的会话实用工具，升序 |
| `conversation.session.header.corner` | single（session） | 已存在——最右角的一个控件 |
| `conversation.session.header.views.actions` | list | 已存在——View 标签页 More 菜单的行 |

hero 不需要新席位：`conversation.hero.options` 就是计划要找的增量 list 席位，只是名字与 DSH-MultiFolder 笔记里用的（`workspaceExtras`）不同。插件按**已声明的名字**注册。设置导航同样无需补丁——`settings.section` 已带 `order` 与注册者本地化的标签。

## 唯一的新增

会话头部菜单成为贡献点——一个占据者为菜单条目的 list 席位：

```ts
type HeaderMenuSeat = { 'conversation.header.menu.item': { kind: 'list'; scope: 'session' } }
```

每个条目携带 `label`、可选 `icon`、`order` 与 `group`；宿主按 group 再按 order 排序。条目获得的局部状态与头部自身控件相同。渲染并入头部既有控件；某插件的条目抛错只影响它自己，头部保持完整。

## 谁管什么

| 关注点 | 归属 |
|:--|:--|
| 声明席位、排序贡献者、渲染 | 壳（`apps/web`） |
| 注册占据者、提供标签与处理器 | 插件 |
| 仲裁冲突 | ui-slots（照旧在插件加载时失败） |

## 失败语义

| 情形 | 结果 |
|:--|:--|
| 某插件的组件在渲染时抛错 | 仅该插件的条目不渲染；其他占据者与宿主菜单不受影响 |
| 两个插件声明同一个席位条目键 | 插件加载失败（ui-slots 冲突检测） |
| 插件注册到本文未声明的席位 | 插件加载失败 |

## Linux 打包

桌面 fork 的 Linux 构建在窗口行为与桌面集成上对齐 Windows 与 macOS 构建：

- 原生菜单栏与标题栏被隐藏，与其他平台一致；
- 安装的应用图标与 `.desktop` 条目（名称、图标、启动类）与打包的品牌一致，启动器显示统一的外观。

在打包的 Linux 构建上验证：窗口打开时无菜单栏与标题栏，启动器条目显示打包的图标与名称。

## 移除条件

当上游声明这些席位（增量 hero list 席位与带排序的菜单贡献点）时，本补丁的席位删除，插件改为注册上游的声明。

## 结论：无需 shell 补丁

计划要找的每个贡献点都已由壳声明。桌面工作因此缩减为：客户端插件注册进这些槽位，外加下文的 Linux 打包收拾。分发表中「带最小补丁集的 fork」措辞只适用于打包 fork。
