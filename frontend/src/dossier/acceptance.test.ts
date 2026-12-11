// @ts-nocheck
import { describe, it, expect } from 'vitest'
import {
  issueRetest,
  receiptForRecord,
  submitReview,
  submitSupplement,
  type AcceptanceBoard,
} from '@/domain/acceptance'

function baseBoard(): AcceptanceBoard {
  return {
    records: [
      {
        id: 'ACC-0001', measureNo: 'MEAS-0001', reportNo: 'REPO-0001', segment: '北段',
        kind: 'original', title: '北段原验收', requirement: '北段原要求', status: '退回补做',
        order: 20, returnOpinion: '<p>北段<strong>退回补做</strong></p>', returnedBy: '验收组',
        returnedAt: '2026-09-10', addendum: '<p>附记带<cite>原退单</cite></p>', version: 1,
      },
      {
        id: 'ACC-0002', measureNo: 'MEAS-0001', reportNo: 'REPO-0001', segment: '南段',
        kind: 'original', title: '南段原验收', requirement: '南段原要求', status: '已实收',
        order: 10, receivedAt: '2026-09-09', version: 1,
      },
    ],
    siteRecords: [
      {
        id: 'SITE-0001', measureNo: 'MEAS-0001', segment: '北段', title: '北段补报',
        body: '<p>北段补齐，<strong>现场负责人已核实</strong></p>', verifiedBy: '现场负责人', verifiedAt: '2026-09-11',
      },
    ],
    supplements: [], receipts: [], recordSequence: 2, supplementSequence: 0, receiptSequence: 0,
  }
}

const context = { shift: '早班', at: '2026-09-12', by: '复核人' }
const input = {
  recordId: 'ACC-0001', siteRecordId: 'SITE-0001', signoff: '现场签认：北段',
  body: '<p>北段补证，<em>签认单</em></p>', submittedBy: '经办人', submittedAt: '2026-09-11', submittedShift: '夜班',
}

describe('处置验收补做重送', () => {
  it('补证归原验收时，本次提交办结北段并交原验收回执', () => {
    const submitted = submitSupplement(baseBoard(), input)
    expect(submitted.ok).toBe(true)
    const reviewed = submitReview(submitted.board, submitted.supplement.id, context)
    expect(reviewed.ok).toBe(true)
    expect(reviewed.record.id).toBe('ACC-0001')
    expect(reviewed.record.status).toBe('已实收')
    expect(reviewed.receipt.kind).toBe('original')
    expect(reviewed.receipt.title).toContain('北段')
    expect(reviewed.receipt.id).toContain('RCPT')
  })

  it('复测受理顺序在前时，同一次提交实办复测，北段仍退回可续补', () => {
    const submitted = submitSupplement(baseBoard(), input)
    const withRetest = issueRetest(submitted.board, 'ACC-0001', { order: 15 })
    const reviewed = submitReview(withRetest.board, submitted.supplement.id, context)
    expect(reviewed.ok).toBe(true)
    expect(reviewed.record.kind).toBe('retest')
    expect(reviewed.receipt.kind).toBe('retest')
    expect(reviewed.receipt.title).toContain('复测')
    const north = reviewed.board.records.find((record) => record.id === 'ACC-0001')
    expect(north.status).toBe('退回补做')
    // 可以从原单续补
    const again = submitSupplement(reviewed.board, { ...input, signoff: '现场签认：北段二次' })
    expect(again.ok).toBe(true)
    expect(again.supplement.recordId).toBe('ACC-0001')
  })

  it('同一补证同班只办成一笔，重复提交返回同一回执', () => {
    const submitted = submitSupplement(baseBoard(), input)
    const first = submitReview(submitted.board, submitted.supplement.id, context)
    const second = submitReview(first.board, submitted.supplement.id, context)
    expect(second.ok).toBe(true)
    expect(second.created).toBe(false)
    expect(second.receipt.id).toBe(first.receipt.id)
    expect(second.board.receipts).toHaveLength(1)
    expect(second.board.records.filter((r) => r.id === 'ACC-0001')[0].status).toBe('已实收')
  })

  it('重复提交北段凭据只登记一份补证', () => {
    const first = submitSupplement(baseBoard(), input)
    const second = submitSupplement(first.board, input)
    expect(second.created).toBe(false)
    expect(second.supplement.id).toBe(first.supplement.id)
    expect(second.board.supplements).toHaveLength(1)
  })

  it('补证与退回意见各自保留引文和重点，附记带额外标签按原字句显示', () => {
    const submitted = submitSupplement(baseBoard(), input)
    const reviewed = submitReview(submitted.board, submitted.supplement.id, context)
    expect(reviewed.receipt.supplementBody).toContain('<em>签认单</em>')
    expect(reviewed.receipt.returnOpinion).toContain('<strong>退回补做</strong>')
    expect(reviewed.receipt.addendum).toContain('<cite>原退单</cite>')
  })

  it('回执按验收单原始实例查询，已实收南段回执不受北段流转影响', () => {
    const submitted = submitSupplement(baseBoard(), input)
    const reviewed = submitReview(submitted.board, submitted.supplement.id, context)
    // 南段先前已实收，回执不因按措施号或补送日期重编而串到同段新记录
    const south = reviewed.board.records.find((record) => record.id === 'ACC-0002')
    expect(south.status).toBe('已实收')
    expect(receiptForRecord(reviewed.board, 'ACC-0002')).toBeUndefined()
    expect(receiptForRecord(reviewed.board, 'ACC-0001')).toBe(reviewed.receipt)
  })
})
