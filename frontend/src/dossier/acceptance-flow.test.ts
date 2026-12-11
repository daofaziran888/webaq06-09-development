// @ts-nocheck
import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  addRetest,
  nextAcceptable,
  readAcceptanceBoard,
  receiptOfRecord,
  resetAcceptanceBoard,
  reviewSupplement,
  submitSupplementFor,
  supplementList,
  todoFor,
} from './acceptance'

beforeEach(() => {
  resetAcceptanceBoard()
})

const credential = {
  recordId: 'ACC-0001',
  siteRecordId: 'SITE-0001',
  signoff: '现场签认：北段',
  body: '<p>北段补齐，<strong>现场负责人已核实</strong>，随附<em>签认单</em>。</p>',
}
const shift = { shift: '早班', at: '2026-09-12', by: '下一班复核人' }

describe('验收台账接线', () => {
  it('示例：北段退回、南段已实收、复测待受理', () => {
    const board = readAcceptanceBoard()
    expect(board.records.find((r) => r.id === 'ACC-0001').status).toBe('退回补做')
    expect(board.records.find((r) => r.id === 'ACC-0002').status).toBe('已实收')
    expect(board.records.find((r) => r.id === 'ACC-0003').status).toBe('待受理')
  })

  it('从原退回单提交补证后，领班看到最早受理的一笔', () => {
    const result = submitSupplementFor(credential)
    expect(result.ok).toBe(true)
    expect(supplementList()).toHaveLength(1)
    expect(nextAcceptable(result.supplement.id)).toBe('北段原验收')
  })

  it('复核结果回写处置措施待办', () => {
    const submitted = submitSupplementFor(credential)
    const reviewed = reviewSupplement(submitted.supplement.id, shift)
    expect(reviewed.ok).toBe(true)
    const todo = todoFor('MEAS-0001')
    expect(todo.pending).toBe(true) // 北段复测仍未实收
    expect(todo.statusText).toContain('北段验收：已实收')
    expect(todo.resultText).toContain(reviewed.receipt.id)
  })

  it('先下达复测则同一次提交实办复测，北段仍退回', () => {
    const submitted = submitSupplementFor(credential)
    const placed = addRetest('ACC-0001', 15)
    expect(placed.ok).toBe(true)
    expect(nextAcceptable(submitted.supplement.id)).toBe('北段同范围复测')
    const reviewed = reviewSupplement(submitted.supplement.id, shift)
    expect(reviewed.ok).toBe(true)
    expect(reviewed.record.kind).toBe('retest')
    expect(receiptOfRecord(placed.record.id).id).toBe(reviewed.receipt.id)
    expect(receiptOfRecord('ACC-0001')).toBeUndefined()
  })

  it('未重置时同班重复提交复核只留一笔回执', () => {
    const submitted = submitSupplementFor(credential)
    const first = reviewSupplement(submitted.supplement.id, shift)
    const boardBefore = readAcceptanceBoard().receipts.length
    const second = reviewSupplement(submitted.supplement.id, shift)
    expect(second.ok).toBe(true)
    expect(second.created).toBe(false)
    expect(second.receipt.id).toBe(first.receipt.id)
    expect(readAcceptanceBoard().receipts.length).toBe(boardBefore)
  })
})
