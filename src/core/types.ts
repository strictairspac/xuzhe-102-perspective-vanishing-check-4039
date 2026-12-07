export type InputValue = string | number
export type Field = { key: string; label: string; type: 'number' | 'text' | 'select'; unit?: string; min?: number; max?: number; step?: number; options?: string[] }
export type Item = { id: string; name: string; group: string; values: Record<string, InputValue>; note: string }
export type Scenario = { name: string; description: string; values: Record<string, InputValue> }
export type Tone = 'good' | 'warn' | 'neutral'
export type Finding = { id: string; title: string; detail: string; value: string; tone: Tone }
export type Metric = { label: string; value: string; detail: string }
export type Mark = { label: string; value: number; limit?: number; group?: string }
export type PlotBlock = { x: number; y: number; width: number; height: number; label?: string; tone?: Tone }
export type PlotPath = { points: [number, number][]; tone?: Tone; color?: string; filled?: boolean }
export type PlotLayout = { width: number; height: number; blocks?: PlotBlock[]; paths?: PlotPath[] }
export type Plot = { title: string; unit: string; marks: Mark[]; variant: 'bars' | 'line' | 'range' | 'matrix' | 'stack'; layout?: PlotLayout }

/** 需要回到原稿复核的超差延线。 */
export type ReturnLine = {
  id: string
  name: string
  distance: number
  limit: number
  reason: string
  note?: string
}

/** 一次演算所属的收束方向（聚类编号在整理时按均角排序确定）。 */
export type DirectionRef = { code: string; label: string; angle: number }

export type Result = {
  headline: string
  summary: string
  metrics: Metric[]
  findings: Finding[]
  plot: Plot
  direction?: DirectionRef | null
  returnLines?: ReturnLine[]
}
export type Parameters = Record<string, InputValue>

export type Role = 'operator' | 'reviewer' | 'reader'

/** 线位字段的一处改动（坐标字段或整条线的新增/删除）。 */
export type LineChange = {
  itemId: string
  name: string
  field: string
  fieldLabel: string
  before: InputValue | null
  after: InputValue | null
  kind: 'geometry' | 'add' | 'remove'
}

/** 线位版本：只在线位坐标集合发生变化时追加，永不改写。 */
export type LineVersion = {
  seq: number
  id: string
  at: string
  hash: string
  parentSeq: number | null
  changes: LineChange[]
  summary: string
}

export type RunStatus = 'active' | 'voided'

/** 演算快照：保存参数、输入线位、结果以及所沿用的线位版本与方向。 */
export type Snapshot = {
  id: string
  at: string
  scenario: string
  parameters: Parameters
  inputs: string[]
  inputIds?: string[]
  /** 演算当时参与线组的线位坐标冻结副本。 */
  inputLines?: SheetLine[]
  result: Result
  lineVersionSeq?: number
  lineVersionId?: string
  lineHash?: string
  direction?: DirectionRef | null
  status?: RunStatus
  voidedAt?: string
  voidReason?: string
}

/** 校稿单中冻结的一条线位。 */
export type SheetLine = {
  id: string
  name: string
  group: string
  note: string
  values: Record<string, InputValue>
}

/** 新校稿单与前序校稿单之间的版本血缘与不可复用说明。 */
export type SheetLineage = {
  previousSheetNo: number | null
  previousSheetId: string | null
  previousVersionSeq: number | null
  currentVersionSeq: number
  /** 自前单签发版本以来累计的线位改动（同一字段取最早旧值与最新新值）。 */
  changes: LineChange[]
  changedNames: string[]
  versionStatement: string
  reason: string
}

/** 已签发校稿单：签发时刻的线位、演算结论与版本血缘全部冻结。 */
export type ProofSheet = {
  id: string
  no: number
  runId: string
  at: string
  signer: Role
  note: string
  lineVersionSeq: number
  lineVersionId: string
  lineHash: string
  direction: DirectionRef | null
  lines: SheetLine[]
  run: Snapshot
  lineage: SheetLineage
}

export type Handoff = {
  id: string
  runId: string
  at: string
  note: string
  sheet?: ProofSheet
  /** 被更新版本之后签发的新校稿单接续（仅台账标记，不改动冻结内容）。 */
  supersededBy?: string
}

export type State = {
  schema?: number
  items: Item[]
  lineVersions: LineVersion[]
  runs: Snapshot[]
  handoffs: Handoff[]
  role: Role
  sheetSeq?: number
}
