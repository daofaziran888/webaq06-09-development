import {
  eligibleRecords,
  issueRetest,
  measureTodoView,
  receiptForRecord,
  recordById,
  submitReview,
  submitSupplement,
  supplementForRecord,
  supplementById,
  writeBackToMeasure,
  type AcceptanceBoard,
  type AcceptanceRecord,
  type Receipt,
  type SiteRecord,
  type Supplement,
} from '@/domain/acceptance'
import { listRows, saveRows } from '@/data/local-store'

/**
 * 处置验收台账：示例按题述场景播种。
 * 北段原验收已退回补做，南段已实收；北段另有一笔同范围复测待受理。
 */
const seedBoard = (): AcceptanceBoard => {
  const records: AcceptanceRecord[] = [
    {
      id: 'ACC-0001',
      measureNo: 'MEAS-0001',
      reportNo: 'REPO-0001',
      segment: '北段',
      kind: 'original',
      title: '北段原验收',
      requirement: '北段回填与排水沟按原图完成',
      status: '退回补做',
      order: 20,
      returnOpinion: '<p>北段回填厚度不足，<strong>退回补做</strong>后重报。</p>',
      returnedBy: '验收组',
      returnedAt: '2026-09-10',
      addendum: '<p>复验时携带<cite>原退单</cite>。</p>',
      version: 1,
    },
    {
      id: 'ACC-0002',
      measureNo: 'MEAS-0001',
      reportNo: 'REPO-0001',
      segment: '南段',
      kind: 'original',
      title: '南段原验收',
      requirement: '南段回填与排水沟按原图完成',
      status: '已实收',
      order: 10,
      addendum: '<p>南段由<mark>旁站</mark>签认。</p>',
      receivedAt: '2026-09-09',
      version: 1,
    },
    {
      id: 'ACC-0003',
      measureNo: 'MEAS-0001',
      reportNo: 'REPO-0001',
      segment: '北段',
      kind: 'retest',
      title: '北段同范围复测',
      requirement: '同范围复测合格',
      status: '待受理',
      order: 30,
      retestOf: 'ACC-0001',
      addendum: '<p>复测由<cite>第三方</cite>见证。</p>',
      version: 1,
    },
  ]
  const siteRecords: SiteRecord[] = [
    {
      id: 'SITE-0001',
      measureNo: 'MEAS-0001',
      segment: '北段',
      title: '北段补报记录',
      body: '<p>北段按<strong>原图</strong>补齐回填，现场负责人<em>已核实</em>。</p>',
      verifiedBy: '现场负责人',
      verifiedAt: '2026-09-11',
    },
  ]
  return {
    records,
    siteRecords,
    supplements: [],
    receipts: [],
    recordSequence: records.length,
    supplementSequence: 0,
    receiptSequence: 0,
  }
}

let board: AcceptanceBoard | null = null

export function readAcceptanceBoard(): AcceptanceBoard {
  if (board === null) board = seedBoard()
  return board
}

export function resetAcceptanceBoard(): AcceptanceBoard {
  board = seedBoard()
  return board
}

export function saveAcceptanceBoard(next: AcceptanceBoard): AcceptanceBoard {
  board = next
  return board
}

export function allRecords(): AcceptanceRecord[] {
  return readAcceptanceBoard().records
}

export function supplementList(): Supplement[] {
  return readAcceptanceBoard().supplements
}

export function recordFor(id: string): AcceptanceRecord | undefined {
  return recordById(readAcceptanceBoard(), id)
}

export function supplementFor(id: string): Supplement | undefined {
  return supplementById(readAcceptanceBoard(), id)
}

export function receiptOfRecord(recordId: string): Receipt | undefined {
  return receiptForRecord(readAcceptanceBoard(), recordId)
}

export function supplementOfRecord(recordId: string): Supplement | undefined {
  return supplementForRecord(readAcceptanceBoard(), recordId)
}

export function candidatesFor(supplementId: string): AcceptanceRecord[] {
  const supplement = supplementFor(supplementId)
  return supplement ? eligibleRecords(readAcceptanceBoard(), supplement) : []
}

export function nextAcceptable(supplementId: string): string | undefined {
  return candidatesFor(supplementId)[0]?.title
}

export function todoFor(measureNo: string) {
  return measureTodoView(readAcceptanceBoard(), measureNo)
}

export function addRetest(originalRecordId: string, order: number): ReturnType<typeof issueRetest> {
  const result = issueRetest(readAcceptanceBoard(), originalRecordId, { order })
  if (result.ok) saveAcceptanceBoard(result.board)
  return result
}

function writeMeasure(measureNo: string): void {
  const rows = listRows('measure')
  const next = writeBackToMeasure(rows, readAcceptanceBoard(), measureNo)
  if (next.some((row, index) => row !== rows[index])) saveRows('measure', next)
}

export function submitSupplementFor(input: {
  recordId: string
  siteRecordId: string
  signoff: string
  body: string
  submittedBy?: string
}): ReturnType<typeof submitSupplement> {
  const result = submitSupplement(readAcceptanceBoard(), {
    recordId: input.recordId,
    siteRecordId: input.siteRecordId,
    signoff: input.signoff,
    body: input.body,
    submittedBy: input.submittedBy ?? '经办人',
    submittedAt: '2026-09-11',
    submittedShift: '夜班',
  })
  if (result.ok) saveAcceptanceBoard(result.board)
  return result
}

export function reviewSupplement(
  supplementId: string,
  context: { shift: string; at: string; by: string },
): ReturnType<typeof submitReview> {
  const supplement = supplementFor(supplementId)
  const result = submitReview(readAcceptanceBoard(), supplementId, context)
  if (!result.ok) return result
  saveAcceptanceBoard(result.board)
  if (supplement) writeMeasure(supplement.measureNo)
  return result
}
