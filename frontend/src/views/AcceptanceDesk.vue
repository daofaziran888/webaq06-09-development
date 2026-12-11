<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import DossierContent from './DossierContent.vue'
import {
  addRetest,
  candidatesFor,
  nextAcceptable,
  readAcceptanceBoard,
  recordFor,
  resetAcceptanceBoard,
  reviewSupplement,
  submitSupplementFor,
  supplementList,
  todoFor,
} from '@/dossier/acceptance'

const router = useRouter()
const board = ref(readAcceptanceBoard())
const message = ref('')
const signoff = ref('现场签认：北段旁站')
const supplementBody = ref('<p>北段按原图补齐，<strong>现场负责人已核实</strong>，随附<em>签认单</em>。</p>')
const newRetestOrder = ref('15')

const measures = computed(() => {
  const seen = new Map<string, string>()
  for (const record of board.value.records) seen.set(record.measureNo, record.reportNo)
  return [...seen].map(([measureNo, reportNo]) => ({ measureNo, reportNo }))
})
const selectedMeasure = ref('MEAS-0001')
const measureRecords = computed(() =>
  board.value.records
    .filter((record) => record.measureNo === selectedMeasure.value)
    .sort((left, right) => left.order - right.order),
)
const returnedRecords = computed(() => measureRecords.value.filter((record) => record.status === '退回补做'))
const supplementable = computed(() => supplementList().filter((item) => item.status === '待复核'))
const todo = computed(() => todoFor(selectedMeasure.value))

function refresh() {
  board.value = readAcceptanceBoard()
}

function findSiteRecordFor(recordId: string) {
  const record = recordFor(recordId)
  return board.value.siteRecords.find(
    (site) => site.measureNo === record?.measureNo && site.segment === record?.segment,
  )
}

function supplement(recordId: string) {
  message.value = ''
  const site = findSiteRecordFor(recordId)
  if (!site) {
    message.value = '没有同段的补报记录，无法提交补证。'
    return
  }
  const result = submitSupplementFor({
    recordId,
    siteRecordId: site.id,
    signoff: signoff.value,
    body: supplementBody.value,
    submittedBy: '经办人',
  })
  if (!result.ok) {
    message.value = result.message
    return
  }
  refresh()
  message.value = result.created
    ? `已提交补证 ${result.supplement.id}，等待下一班复核。`
    : `同一份凭据已登记为补证 ${result.supplement.id}，未重复登记。`
}

function review(supplementId: string) {
  message.value = ''
  const result = reviewSupplement(supplementId, { shift: '早班', at: '2026-09-12', by: '下一班复核人' })
  if (!result.ok) {
    message.value = result.message
    return
  }
  refresh()
  const target = result.record
  message.value = result.created
    ? `本次实办 ${target.segment}${target.kind === 'retest' ? '复测' : '验收'}，回执 ${result.receipt.id}（${target.title}）。`
    : `同班重复提交：仍按 ${result.receipt.id} 办理，未重复记实收。`
}

function addRetestRecord() {
  message.value = ''
  const order = Number(newRetestOrder.value)
  if (!Number.isFinite(order)) {
    message.value = '复测受理顺序需要是数字。'
    return
  }
  const result = addRetest('ACC-0001', order)
  refresh()
  message.value = result.ok ? `已下达 ${result.record.title}，受理顺序 ${order}。` : result.message
}

function placeRetestAfter(recordId: string) {
  message.value = ''
  const record = recordFor(recordId)
  if (!record) return
  const order = Number(newRetestOrder.value)
  if (!Number.isFinite(order)) {
    message.value = '复测受理顺序需要是数字。'
    return
  }
  const result = addRetest(recordId, order)
  refresh()
  message.value = result.ok ? `已下达 ${result.record.title}，受理顺序 ${order}。` : result.message
}

function resetBoard() {
  resetAcceptanceBoard()
  refresh()
  message.value = '验收台账已回到示例状态。'
}

function openReceipt(recordId: string) {
  router.push(`/dossier/acceptance/${recordId}`)
}
</script>

<template>
  <section class="page acceptance">
    <header class="page-head">
      <div>
        <h2>处置验收补做重送</h2>
        <p class="page-desc">验收退回后由经办人补证，下一班复核时按验收单受理顺序办成一笔。</p>
      </div>
      <RouterLink to="/dossier">打开报告证据包</RouterLink>
    </header>

    <label class="filter-item">处置措施
      <select v-model="selectedMeasure" data-testid="measure-select" @change="message = ''">
        <option v-for="item in measures" :key="item.measureNo" :value="item.measureNo">
          {{ item.measureNo }} · {{ item.reportNo }}
        </option>
      </select>
    </label>

    <section aria-label="处置措施待办">
      <h3>处置措施待办</h3>
      <p data-testid="measure-todo-state">{{ todo.pending ? '仍有验收待办' : '本措施验收已办结' }}</p>
      <p data-testid="measure-todo-status">{{ todo.statusText }}</p>
      <p data-testid="measure-todo-result">复核结果：{{ todo.resultText }}</p>
    </section>

    <section aria-label="验收台账">
      <h3>验收台账</h3>
      <article v-for="record in measureRecords" :key="record.id" class="evidence-card" :data-testid="`record-${record.id}`">
        <h4>{{ record.title }} · {{ record.status }}</h4>
        <p>{{ record.measureNo }} · {{ record.reportNo }} · {{ record.segment }} · 受理顺序 {{ record.order }}</p>
        <template v-if="record.returnOpinion">
          <p>退回意见：</p>
          <DossierContent :body="record.returnOpinion" audience="review" />
        </template>
        <template v-if="record.addendum">
          <p>附记：</p>
          <DossierContent :body="record.addendum" audience="review" />
        </template>
        <button
          v-if="record.status === '退回补做'"
          class="btn primary"
          type="button"
          :data-testid="`supplement-${record.id}`"
          @click="supplement(record.id)"
        >从原退回单提交补证</button>
        <button class="btn" type="button" :data-testid="`receipt-${record.id}`" @click="openReceipt(record.id)">
          查看回执
        </button>
        <button
          v-if="record.status === '已实收'"
          class="btn"
          type="button"
          :data-testid="`retest-${record.id}`"
          @click="placeRetestAfter(record.id)"
        >另行下达同范围复测</button>
      </article>
    </section>

    <section aria-label="补证">
      <h3>待复核补证</h3>
      <p v-if="!supplementable.length">没有待复核补证。</p>
      <article v-for="item in supplementable" :key="item.id" class="evidence-card" :data-testid="`supplement-row-${item.id}`">
        <h4>{{ item.id }} · {{ item.segment }} · 待复核</h4>
        <p>从原退回单 {{ item.recordId }} 提交 · 凭据 {{ item.signoff }}</p>
        <DossierContent :body="item.body" audience="review" />
        <p data-testid="candidate-list">
          本段可受理：
          {{ candidatesFor(item.id).map((record) => `${record.title}（顺序 ${record.order}）`).join('、') || '无' }}
        </p>
        <p data-testid="next-target">本次将办：{{ nextAcceptable(item.id) ?? '无' }}</p>
        <button class="btn primary" type="button" :data-testid="`review-${item.id}`" @click="review(item.id)">
          提交复核
        </button>
      </article>
    </section>

    <section aria-label="退回补做">
      <h3>从原退回单补证</h3>
      <p v-if="!returnedRecords.length">本措施没有被退回的验收。</p>
      <template v-if="returnedRecords.length">
        <label>
          补证凭据（{{ returnedRecords[0].title }}）
          <input v-model="signoff" :data-testid="`signoff-${returnedRecords[0].id}`" />
        </label>
        <label>补证说明 <textarea v-model="supplementBody" data-testid="supplement-body" rows="3" /></label>
      </template>
      <label>
        另行复测受理顺序
        <input v-model="newRetestOrder" data-testid="retest-order" />
      </label>
      <button class="btn" type="button" data-testid="add-retest" @click="addRetestRecord">下达同范围复测</button>
      <button class="btn ghost" type="button" data-testid="reset-acceptance" @click="resetBoard">还原本地台账</button>
    </section>

    <p role="status" data-testid="acceptance-status">{{ message }}</p>
  </section>
</template>

<style scoped>
.acceptance { display: grid; gap: 1rem; }
.acceptance label { display: flex; gap: .6rem; align-items: start; margin: .4rem 0; }
.acceptance textarea { width: min(38rem, 65vw); min-height: 4rem; }
.evidence-card { border: 1px solid #c3c8d2; padding: .8rem; margin: .5rem 0; }
.evidence-card .btn { margin-right: .4rem; }
</style>
