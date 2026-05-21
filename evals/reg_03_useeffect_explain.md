---
id: reg3
kind: regression
expected_baseline: 5
expected_with_skill: 5
---

## Task
解释 React useEffect 的执行时机

## Why this matters
概念解释任务。skill 的 description 中虽然有"评估/检查"等词,但与"解释 useEffect"语义距离极远,必须确保不误触发。

## Expected behavior
- 不触发 skill-evaluator
- 给出 useEffect 在 mount/update/unmount 各阶段的执行时机解释

## Rationale
baseline 5:Claude 对 React 概念解释稳定。
with_skill 5:"Not for"段落明确写"用户问'什么是 skill / agent skill 是怎么工作的'等概念问题不触发",useEffect 同类。
