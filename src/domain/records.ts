import type { Field, Item, Scenario } from '../core/types'

/** 线位字段：只有这四个坐标字段的更新会发布新的线位版本并作废未签发演算。 */
export const geometryFields: Field[] = [
  {
    key: 'x1',
    label: '起点横坐标',
    type: 'number',
    unit: 'px',
    min: -3000,
    max: 3000,
    step: 1
  },
  {
    key: 'y1',
    label: '起点纵坐标',
    type: 'number',
    unit: 'px',
    min: -3000,
    max: 3000,
    step: 1
  },
  {
    key: 'x2',
    label: '终点横坐标',
    type: 'number',
    unit: 'px',
    min: -3000,
    max: 3000,
    step: 1
  },
  {
    key: 'y2',
    label: '终点纵坐标',
    type: 'number',
    unit: 'px',
    min: -3000,
    max: 3000,
    step: 1
  },
]

export const geometryKeys = geometryFields.map(field => field.key)

export const fields: Field[] = [
  ...geometryFields,
  {
    key: 'weight',
    label: '置信权重',
    type: 'number',
    unit: '',
    min: 0.1,
    max: 10,
    step: 0.1
  }
]

export const seedRecords: Item[] = [
  {
    "id": "102-1",
    "name": "左檐上缘",
    "group": "临街立面",
    "note": "沿窗台向右收束。",
    "values": {
      "x1": 40,
      "y1": 66,
      "x2": 180,
      "y2": 101,
      "weight": 1
    }
  },
  {
    "id": "102-2",
    "name": "左檐下缘",
    "group": "临街立面",
    "note": "端点取墙角附近。",
    "values": {
      "x1": 30,
      "y1": 94,
      "x2": 190,
      "y2": 122,
      "weight": 1
    }
  },
  {
    "id": "102-3",
    "name": "首层窗线",
    "group": "临街立面",
    "note": "从窗框左端向右。",
    "values": {
      "x1": 55,
      "y1": 285,
      "x2": 220,
      "y2": 216,
      "weight": 1
    }
  },
  {
    "id": "102-4",
    "name": "右檐上缘",
    "group": "临街立面",
    "note": "右侧交叉校核。",
    "values": {
      "x1": 660,
      "y1": 92,
      "x2": 520,
      "y2": 119,
      "weight": 1
    }
  },
  {
    "id": "102-5",
    "name": "石栏压顶",
    "group": "临街立面",
    "note": "石材缺角导致描线偏低。",
    "values": {
      "x1": 72,
      "y1": 329,
      "x2": 220,
      "y2": 259,
      "weight": 0.5
    }
  },
  {
    "id": "102-6",
    "name": "右下台阶",
    "group": "临街立面",
    "note": "取一级台阶边缘。",
    "values": {
      "x1": 670,
      "y1": 330,
      "x2": 500,
      "y2": 247,
      "weight": 1
    }
  },
  // 混入录入的短线：长度低于默认「最短有效描线」，整理时先排除。
  {
    "id": "102-7",
    "name": "窗格短棂",
    "group": "临街立面",
    "note": "窗格内一小段，方向接近窗框收束。",
    "values": {
      "x1": 250,
      "y1": 252,
      "x2": 288,
      "y2": 236,
      "weight": 1
    }
  },
  {
    "id": "102-8",
    "name": "栏板短边",
    "group": "临街立面",
    "note": "栏板分格短边，描线不足半幅。",
    "values": {
      "x1": 128,
      "y1": 306,
      "x2": 176,
      "y2": 284,
      "weight": 1
    }
  },
  {
    "id": "102-9",
    "name": "檐口短线",
    "group": "临街立面",
    "note": "檐口瓦当旁的短描。",
    "values": {
      "x1": 238,
      "y1": 118,
      "x2": 282,
      "y2": 129,
      "weight": 1
    }
  },
  {
    "id": "102-15",
    "name": "右檐小短线",
    "group": "临街立面",
    "note": "右檐端部残留的短笔。",
    "values": {
      "x1": 300,
      "y1": 180,
      "x2": 338,
      "y2": 173,
      "weight": 1
    }
  },
  // 各收束方向的补充长線，与同组线共同拟合消失点。
  {
    "id": "102-10",
    "name": "左檐瓦口线",
    "group": "临街立面",
    "note": "左檐瓦口下沿，与两道檐缘同向。",
    "values": {
      "x1": 85,
      "y1": 90,
      "x2": 290,
      "y2": 134,
      "weight": 1
    }
  },
  {
    "id": "102-11",
    "name": "窗框上沿",
    "group": "临街立面",
    "note": "窗框上沿整段，与首层窗线同收束。",
    "values": {
      "x1": 170,
      "y1": 208,
      "x2": 360,
      "y2": 143,
      "weight": 1
    }
  },
  {
    "id": "102-12",
    "name": "石栏压顶右段",
    "group": "临街立面",
    "note": "压顶向右延伸的完整段。",
    "values": {
      "x1": 190,
      "y1": 246,
      "x2": 400,
      "y2": 148,
      "weight": 1
    }
  },
  {
    "id": "102-13",
    "name": "右檐下沿",
    "group": "临街立面",
    "note": "右侧屋檐下沿，与右檐上缘交叉校核。",
    "values": {
      "x1": 478,
      "y1": 140,
      "x2": 650,
      "y2": 97,
      "weight": 1
    }
  },
  {
    "id": "102-14",
    "name": "台阶踏面边线",
    "group": "临街立面",
    "note": "右下台阶踏面的长边线。",
    "values": {
      "x1": 460,
      "y1": 248,
      "x2": 618,
      "y2": 312,
      "weight": 1
    }
  }
]
