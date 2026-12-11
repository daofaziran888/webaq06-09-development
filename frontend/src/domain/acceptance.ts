/**
 * 处置验收退回补做与补证重送。
 *
 * 业务约定：
 * - 验收按「验收单」分别记账（段 + 原验收/另行复测），不按措施号或补送日期合并。
 * - 验收被退回后，经办人从原退回单提交补证；补证只带现场签认，不指定受理哪一笔验收。
 * - 下一班提交复核时，按验收单各自的受理顺序取最早的一笔办理，一次只办成一笔。
 * - 补证归原验收则办结原验收；若另行复测排在前面，则实办复测，原验收仍退回、可续补。
 * - 同一份待复核补证重复提交只返回同一笔回执；重复提交凭据只登记一次补证。
 * - 回执按验收单原始实例查询，已实收的南段回执不因北段流转而改变。
 */
import type { EntryRow } from '@/data/types'

export type AcceptanceKind = 'original' | 'retest'
export type AcceptanceStatus = '退回补做' | '待受理' | '已实收'
export type SupplementStatus = '待复核' | '已办结'

export interface AcceptanceRecord {
  /** 验收单原始实例号，回执按此号查询。 */
  id: string
  measureNo: string
  reportNo: string
  segment: string
  kind: AcceptanceKind
  title: string
  /** 原验收要求 / 复测范围。 */
  requirement: string
  status: AcceptanceStatus
  /** 同一段多笔验收的受理顺序，数值越小越先受理。 */
  order: number
  retestOf?: string
  /** 退回意见，保留引文与重点标记。 */
  returnOpinion?: string
  returnedBy?: string
  returnedAt?: string
  /** 附记原字句；带额外标签也按原文显示，不当作标签解析。 */
  addendum?: string
  receivedAt?: string
  closedBy?: string
  version: number
}

export interface SiteRecord {
  id: string
  measureNo: string
  segment: string
  title: string
  /** 补报记录正文，保留引文与重点标记。 */
  body: string
  verifiedBy: string
  verifiedAt: string
}

export interface Supplement {
  id: string
  measureNo: string
  reportNo: string
  segment: string
  /** 补证从哪一张原退回单提交。 */
  recordId: string
  siteRecordId: string
  /** 凭据：现场签认。 */
  signoff: string
  /** 补证正文，保留引文与重点标记。 */
  body: string
  submittedBy: string
  submittedAt: string
  submittedShift: string
  status: SupplementStatus
  outcomeRecordId?: string
  receiptId?: string
  version: number
}

export interface Receipt {
  id: string
  /** 按验收单原始实例号查回执；不按措施号或补送日期重编。 */
  recordId: string
  supplementId: string
  measureNo: string
  reportNo: string
  segment: string
  kind: AcceptanceKind
  title: string
  /** 本次实际办成的验收材料（纯文本摘要）。 */
  material: string
  /** 补证正文，保留引文与重点标记。 */
  supplementBody: string
  /** 原退回意见，保留引文与重点标记。 */
  returnOpinion: string
  signoff: string
  /** 附记原字句。 */
  addendum: string
  issuedBy: string
  issuedAt: string
  issuedShift: string
}

export interface AcceptanceBoard {
  records: AcceptanceRecord[]
  siteRecords: SiteRecord[]
  supplements: Supplement[]
  receipts: Receipt[]
  recordSequence: number
  supplementSequence: number
  receiptSequence: number
}

export interface SupplementInput {
  recordId: string
  siteRecordId: string
  signoff: string
  body: string
  submittedBy: string
  submittedAt: string
  submittedShift: string
}

export interface ReviewContext {
  shift: string
  at: string
  by: string
}

export type SupplementResult =
  | { ok: true; board: AcceptanceBoard; supplement: Supplement; created: boolean }
  | { ok: false; message: string }

export type ReviewResult =
  | {
      ok: true
      board: AcceptanceBoard
      receipt: Receipt
      record: AcceptanceRecord
      supplement: Supplement
      created: boolean
    }
  | { ok: false; message: string }

export function recordById(board: AcceptanceBoard, id: string): AcceptanceRecord | undefined {
  return board.records.find((record) => record.id === id)
}

export function supplementById(board: AcceptanceBoard, id: string): Supplement | undefined {
  return board.supplements.find((supplement) => supplement.id === id)
}

/** 回执按验收单原始实例查询，换段、换班次都不会串号。 */
export function receiptForRecord(board: AcceptanceBoard, recordId: string): Receipt | undefined {
  return board.receipts.find((receipt) => receipt.recordId === recordId)
}

export function supplementForRecord(board: AcceptanceBoard, recordId: string): Supplement | undefined {
  return board.supplements.find((supplement) => supplement.recordId === recordId)
}

/** 同一段、同一措施下仍可接收补证的验收单，按受理顺序排列。 */
export function eligibleRecords(board: AcceptanceBoard, supplement: Supplement): AcceptanceRecord[] {
  return board.records
    .filter(
      (record) =>
        record.measureNo === supplement.measureNo &&
        record.segment === supplement.segment &&
        (record.status === '退回补做' || record.status === '待受理'),
    )
    .sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
}

function normalizeSignoff(value: string): string {
  return value.replace(/\s+/gu, ' ').trim()
}

function nextId(prefix: string, sequence: number): string {
  return `${prefix}-${String(sequence).padStart(4, '0')}`
}

function sameCredential(
  supplement: Supplement,
  input: { measureNo: string; segment: string; siteRecordId: string; signoff: string },
): boolean {
  return (
    supplement.measureNo === input.measureNo &&
    supplement.segment === input.segment &&
    supplement.siteRecordId === input.siteRecordId &&
    normalizeSignoff(supplement.signoff) === normalizeSignoff(input.signoff)
  )
}

/** 取原字句：保留正文用词，去掉标签但不去掉文字。 */
export function plainText(markup: string): string {
  if (!markup) return ''
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(markup, 'text/html')
    return (doc.body.textContent ?? '').replace(/\s+/gu, ' ').trim()
  }
  return markup
    .replace(/<[^>]*>/gu, '')
    .replace(/&nbsp;/gu, ' ')
    .replace(/&lt;/gu, '<')
    .replace(/&gt;/gu, '>')
    .replace(/&amp;/gu, '&')
    .replace(/\s+/gu, ' ')
    .trim()
}

/**
 * 经办人从原退回单提交补证。
 * 凭据只带现场签认；尚未复核的相同凭据重复提交只登记一次。
 */
export function submitSupplement(board: AcceptanceBoard, input: SupplementInput): SupplementResult {
  const record = recordById(board, input.recordId)
  if (!record) return { ok: false, message: `没有找到验收单 ${input.recordId}。` }
  if (record.kind !== 'original' || record.status !== '退回补做') {
    return { ok: false, message: '补证只能从被退回的原验收单提交。' }
  }
  const site = board.siteRecords.find((item) => item.id === input.siteRecordId)
  if (!site) return { ok: false, message: '没有找到补报记录。' }
  if (site.measureNo !== record.measureNo || site.segment !== record.segment) {
    return { ok: false, message: '补报记录与验收单不是同一措施同一段。' }
  }
  if (!site.verifiedBy.trim()) return { ok: false, message: '补报记录还没有现场负责人核实。' }
  const signoff = input.signoff.trim()
  if (!signoff) return { ok: false, message: '补证凭据缺少现场签认。' }
  if (!input.body.trim()) return { ok: false, message: '补证说明需要可见正文。' }

  const duplicate = board.supplements.find(
    (supplement) =>
      supplement.status === '待复核' &&
      sameCredential(supplement, {
        measureNo: record.measureNo,
        segment: record.segment,
        siteRecordId: site.id,
        signoff,
      }),
  )
  if (duplicate) {
    return { ok: true, board, supplement: duplicate, created: false }
  }

  const sequence = board.supplementSequence + 1
  const supplement: Supplement = {
    id: nextId('SUP', sequence),
    measureNo: record.measureNo,
    reportNo: record.reportNo,
    segment: record.segment,
    recordId: record.id,
    siteRecordId: site.id,
    signoff,
    body: input.body.trim(),
    submittedBy: input.submittedBy.trim(),
    submittedAt: input.submittedAt,
    submittedShift: input.submittedShift,
    status: '待复核',
    version: 1,
  }
  return {
    ok: true,
    board: {
      ...board,
      supplements: [...board.supplements, supplement],
      supplementSequence: sequence,
    },
    supplement,
    created: true,
  }
}

/**
 * 下一班提交复核。一次提交只办成一笔验收：
 * 取最早受理的验收单；若补证已在同班办过，返回同一笔回执，不重复记实收。
 */
export function submitReview(
  board: AcceptanceBoard,
  supplementId: string,
  context: ReviewContext,
): ReviewResult {
  const supplement = supplementById(board, supplementId)
  if (!supplement) return { ok: false, message: `没有找到补证 ${supplementId}。` }

  if (supplement.status === '已办结' && supplement.receiptId) {
    const receipt = board.receipts.find((item) => item.id === supplement.receiptId)
    const record = supplement.outcomeRecordId ? recordById(board, supplement.outcomeRecordId) : undefined
    if (receipt && record) {
      return { ok: true, board, receipt, record, supplement, created: false }
    }
    return { ok: false, message: '补证已办结，但回执缺失，请核对验收台账。' }
  }

  const candidates = eligibleRecords(board, supplement)
  const target = candidates[0]
  if (!target) return { ok: false, message: '本段没有可受理的验收记录。' }

  const sequence = board.receiptSequence + 1
  const receipt: Receipt = {
    id: nextId('RCPT', sequence),
    recordId: target.id,
    supplementId: supplement.id,
    measureNo: target.measureNo,
    reportNo: target.reportNo,
    segment: target.segment,
    kind: target.kind,
    title: `${target.segment}${target.kind === 'retest' ? '复测' : '验收'}回执`,
    material: [target.requirement, plainText(supplement.body)].filter(Boolean).join('；'),
    supplementBody: supplement.body,
    returnOpinion: target.returnOpinion ?? '',
    signoff: supplement.signoff,
    addendum: target.addendum ?? '',
    issuedBy: context.by,
    issuedAt: context.at,
    issuedShift: context.shift,
  }

  const records = board.records.map((record) =>
    record.id === target.id
      ? {
          ...record,
          status: '已实收' as const,
          receivedAt: context.at,
          closedBy: supplement.id,
          version: record.version + 1,
        }
      : record,
  )
  const supplements = board.supplements.map((item) =>
    item.id === supplement.id
      ? {
          ...item,
          status: '已办结' as const,
          outcomeRecordId: target.id,
          receiptId: receipt.id,
          version: item.version + 1,
        }
      : item,
  )
  const updatedRecord = records.find((record) => record.id === target.id)!
  const updatedSupplement = supplements.find((item) => item.id === supplement.id)!

  return {
    ok: true,
    board: {
      ...board,
      records,
      supplements,
      receipts: [...board.receipts, receipt],
      receiptSequence: sequence,
    },
    receipt,
    record: updatedRecord,
    supplement: updatedSupplement,
    created: true,
  }
}

/** 另行下达同范围复测；受理顺序显式给出，避免按补送日期重排。 */
export function issueRetest(
  board: AcceptanceBoard,
  originalRecordId: string,
  options: { order: number; title?: string; requirement?: string; addendum?: string },
): { ok: true; board: AcceptanceBoard; record: AcceptanceRecord } | { ok: false; message: string } {
  const original = recordById(board, originalRecordId)
  if (!original) return { ok: false, message: `没有找到验收单 ${originalRecordId}。` }
  const sequence = board.recordSequence + 1
  const record: AcceptanceRecord = {
    id: nextId('ACC', sequence),
    measureNo: original.measureNo,
    reportNo: original.reportNo,
    segment: original.segment,
    kind: 'retest',
    title: options.title ?? `${original.segment}同范围复测`,
    requirement: options.requirement ?? '同范围复测合格',
    status: '待受理',
    order: options.order,
    retestOf: original.id,
    addendum: options.addendum,
    version: 1,
  }
  return {
    ok: true,
    board: { ...board, records: [...board.records, record], recordSequence: sequence },
    record,
  }
}

/** 措施是否还有未实收的验收。 */
export function openRecordsForMeasure(board: AcceptanceBoard, measureNo: string): AcceptanceRecord[] {
  return board.records.filter((record) => record.measureNo === measureNo && record.status !== '已实收')
}

/** 处置措施待办的回写内容。 */
export function measureTodoView(board: AcceptanceBoard, measureNo: string): {
  pending: boolean
  statusText: string
  resultText: string
} {
  const records = board.records.filter((record) => record.measureNo === measureNo)
  const open = records.filter((record) => record.status !== '已实收')
  const statusText = records
    .map((record) => `${record.segment}${record.kind === 'retest' ? '复测' : '验收'}：${record.status}`)
    .join('；')
  const receipts = board.receipts.filter((receipt) => receipt.measureNo === measureNo)
  const resultText = receipts.length
    ? receipts.map((receipt) => `${receipt.id} ${receipt.title}（${receipt.issuedShift}）`).join('；')
    : '尚未出具回执'
  return { pending: open.length > 0, statusText, resultText }
}

/**
 * 把复核结果回写到处置措施待办：验收状态、已出回执和待办标记。
 * 返回新的行数组；没有匹配措施时返回原数组。
 */
export function writeBackToMeasure(rows: EntryRow[], board: AcceptanceBoard, measureNo: string): EntryRow[] {
  const view = measureTodoView(board, measureNo)
  return rows.map((row) =>
    String(row['措施编号'] ?? '') === measureNo
      ? {
          ...row,
          '验收待办': view.statusText,
          '复核结果': view.resultText,
          pending: view.pending,
        }
      : row,
  )
}
