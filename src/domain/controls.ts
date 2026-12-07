import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  {
    "key": "limit",
    "label": "允许正交偏差",
    "type": "number",
    "unit": "px",
    "min": 0.1,
    "max": 250,
    "step": 0.1
  },
  {
    "key": "minimum",
    "label": "最短有效描线",
    "type": "number",
    "unit": "px",
    "min": 1,
    "max": 1000,
    "step": 1
  },
  {
    "key": "angle",
    "label": "收束方向角容差",
    "type": "number",
    "unit": "°",
    "min": 3,
    "max": 30,
    "step": 1
  }
]

export const scenarios: Scenario[] = [
  {
    "name": "课堂讲评",
    "description": "按收束方向分组，先排除手绘短线，再容差标记回稿线。",
    "values": {
      "limit": 12,
      "minimum": 56,
      "angle": 8
    }
  },
  {
    "name": "印刷校稿",
    "description": "检测精修阶段的像素偏差，方向容差收紧。",
    "values": {
      "limit": 4,
      "minimum": 40,
      "angle": 8
    }
  },
  {
    "name": "短线降噪",
    "description": "只保留跨越较长画幅的结构边，可能使个别方向不足两线。",
    "values": {
      "limit": 10,
      "minimum": 150,
      "angle": 12
    }
  }
]
