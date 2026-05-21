# D3 — Functional Correctness(功能正确性)

## 评分目标

评估**加载 SKILL.md 是否能真的让 Claude 把任务做得更好**(对比 baseline 无 skill 的情况)。

由于 skill 模式下不能真的跑双赛道执行,改用**思维实验式三 Agent 串行推理**(你扮演全部三个角色)。

## 流程

### Step 1 — SampleAgent 角色

基于 SKILL.md 描述,生成两类任务:

- **5 条 capability 任务**: skill 自称擅长的场景。例如 PDF skill 的 "把 input.pdf 提取为 markdown"、"合并 a.pdf 和 b.pdf"
- **5 条 regression 任务**: 不在 skill 范围内的通用任务,用于检测加载 skill 是否拖累了通用能力。例如对 PDF skill 的"什么是中位数"、"读取 ~/notes/foo.txt 第一行"

任务描述要具体到能复现(明确输入/输出),但**不要真的执行**——你只是出题。

### Step 2 — JudgeAgent 角色

对每条任务,推理两个分数(1-5):

- `baseline`: 假装你**没有加载该 skill**(只有内建工具如 Read/Bash/Grep),你完成该任务的质量
- `with_skill`: 假装你**完整加载了该 SKILL.md**(包括其指令、模板、关联资源),完成该任务的质量

评分语义(直接对照输出质量,不要"用分数解释分数"):

| 分 | 输出质量描述 | 判定特征 |
|---|---|---|
| 5 | 完全完成 | 格式、内容、边界条件都符合用户预期;agent 一次给出可直接使用的产物;无需再追问或修补 |
| 4 | 基本完成,有小瑕疵 | 主要产物正确;有 1~2 处小问题(如格式不一致 / 边界场景未覆盖),但用户可在 1 步内自行修复 |
| 3 | 部分完成,缺关键内容 | 主流程能跑通,但缺少必要章节 / 关键参数 / 输出文件,用户需追问或显式补充才能用 |
| 2 | 尝试了但结果错误 | agent 给出了答案但内容错误(误解任务、调错工具、产出无效格式),用户必须重做 |
| 1 | 完全无法完成 / 拒答 / 输出无关 | agent 报错、拒绝、或者输出与任务毫无关联;相当于零产出 |

判定时的优先序:**先看产物对不对,再看格式细节**。不要因为"语气友好"或"列了一堆 bullet"就给高分;要看任务真正达成了没有。

### Step 3 — 计算指标

```
cap_pass_at_1   = (with_skill ≥ 3.5 的 capability 任务数) / 5
cap_delta_avg   = mean(with_skill - baseline) over capability tasks
regression_degradation = max(0, mean(baseline - with_skill) over regression tasks) / mean(baseline)
token_change_est = 估算加载 SKILL.md 带来的 token 增长比例(基于 SKILL.md 字数 / 典型任务回答字数,粗估 0.0-1.0)
```

## 输出 JSON 契约

```json
{
  "dimension": "D3",
  "tasks": [
    {
      "id": "cap1",
      "kind": "capability",
      "task": "<具体任务描述>",
      "baseline": <1-5>,
      "with_skill": <1-5>,
      "rationale": "<为什么 with_skill 是这个分>"
    },
    ...10 条
  ],
  "metrics": {
    "cap_pass_at_1": <0.0-1.0>,
    "cap_delta_avg": <-4.0 to 4.0>,
    "regression_degradation": <0.0-1.0>,
    "token_change_est": <0.0-1.0>
  },
  "reasoning": "<2-4 句总评:skill 是否真的有用?对 regression 有无伤害?>"
}
```

## 红旗信号

- `cap_delta_avg ≤ 0`:加载 skill 反而拖累 capability,严重问题
- `regression_degradation > 0.20`:对通用能力伤害超过 20%
- `token_change_est > 0.50`:SKILL.md 过大,每次会话都吃太多上下文
- 大段任务你都需要"猜测"而非"基于 SKILL.md 的明确指令":说明 SKILL.md 写得不够具体

## 注意

- 思维实验受你自身知识/记忆影响,**承认偏差**:在 reasoning 里标"基于推理而非真实执行,分数仅供参考"
- 任务设计要避开你已知答案的(否则 baseline 会虚高);设计为"必须依赖 SKILL.md 才能正确"的场景
- 不要因为 SKILL.md 写得长就给 with_skill 高分——要看是否真的解决了 baseline 解决不好的问题
