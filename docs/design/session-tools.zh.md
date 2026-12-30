# 会话工具

[English](session-tools.md) | 中文

面向模型的会话界面。功能决定插件的切分：五个读取工具来自上游 `tool-session-query` 插件，`session_rewind` 作为 `@astra-lab-group/astra-dsh-session` 的 `rewind` 子路径入包。消费保持一个面——六个工具都经 `tools.register` 注册，模型与任何读取工具目录的插件都面对同一张注册表； 它们共享同一条授权规则，且不打开任何套接字。

## 工具

| 工具 | 输入 | 输出 | 规则 |
|:--|:--|:--|:--|
| `session_search` | 查询、可选过滤器 | 每个会话最强的匹配事件 | 无游标；受 `maxSearchResults` 封顶 |
| `session_event_search` | 会话 id（默认：调用者）与查询 | 匹配的事件 | 当前会话排除执行该调用的步骤 |
| `session_trace` | 会话 id | 可见的谱系 | 调用者可见的祖先与后代 |
| `session_event_trace` | 会话 id 与 seq | 一个事件的替换与关系 | 含 shadowed 区间 |
| `session_event_read` | 会话 id 与 seq，可选 before/after | 一个完整事件及邻居摘要 | 含 shadowed 区间 |
| `session_rewind` | 会话 id（默认：调用者）与含端 seq | 新分支 id | 经会话服务分叉；源会话保留全部事件 |

## 授权

六个工具同一条规则：目标是调用者自己的会话，或其头部 `cwd` 与调用者相同， 才算授权。否则以 `SESSION_QUERY_TOOL_UNAUTHORIZED` 失败。

## Rewind

- 分叉原语保持为会话服务的私有实现，协议宿主、UI 与这些工具共用同一份实现。
- 分支继承到含端 seq 为止的前缀，并以分叉形态关闭未闭合的回合；源会话不被改动。
- 结果给出两个 id，并说明哪个对话继续运行：源会话。恢复分支是另一件事—— 打开它，或经宿主控制面把协议 key 重映射到它。
- 被拒绝的 rewind 以 `SESSION_REWIND_REJECTED` 呈现，并附会话服务的原因： 会话未知，或序号超出 `0..last`。
- Rewind 非并发安全：它修改会话存储。

## 组合

`astra-harness` bundle 挂载两个插件——读取用 `tool-session-query`、分叉用 `tool-session-rewind`——都因不打开套接字而默认启用。profile 通过重述对应行并 写 `disabled: true` 来禁用。
