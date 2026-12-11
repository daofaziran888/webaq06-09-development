<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import DossierContent from './DossierContent.vue'
import { readAcceptanceBoard } from '@/dossier/acceptance'

const route = useRoute()
const board = readAcceptanceBoard()
const recordId = computed(() => String(route.params.recordId ?? ''))
const record = computed(() => board.records.find((item) => item.id === recordId.value))
const receipt = computed(() => board.receipts.find((item) => item.recordId === recordId.value))
const supplement = computed(() => board.supplements.find((item) => item.receiptId === receipt.value?.id))
</script>

<template>
  <section class="page receipt">
    <header class="page-head">
      <div>
        <h2>验收回执</h2>
        <p class="page-desc">回执按验收单原始实例查询，换班或再补做都不会串到别的段。</p>
      </div>
      <RouterLink to="/dossier/acceptance">返回补做重送</RouterLink>
    </header>
    <p v-if="!record">没有找到验收单 {{ recordId }}。</p>
    <template v-else>
      <p>{{ record.title }} · {{ record.status }}</p>
      <p>{{ record.measureNo }} · {{ record.reportNo }} · {{ record.segment }}</p>
      <article v-if="receipt" class="evidence-card" data-testid="record-receipt">
        <h3>{{ receipt.id }} · {{ receipt.title }}</h3>
        <p>{{ receipt.issuedShift }} · {{ receipt.issuedAt }} · {{ receipt.issuedBy }}</p>
        <p>凭据：{{ receipt.signoff }}</p>
        <p>本次实际办成的验收材料：{{ receipt.material }}</p>
        <section v-if="receipt.returnOpinion">
          <h4>退回意见</h4>
          <DossierContent :body="receipt.returnOpinion" audience="review" />
        </section>
        <section v-if="supplement">
          <h4>补证</h4>
          <DossierContent :body="supplement.body" audience="review" />
        </section>
        <section v-if="receipt.addendum" data-testid="receipt-addendum">
          <h4>附记</h4>
          <DossierContent :body="receipt.addendum" audience="review" />
        </section>
      </article>
      <p v-else>本验收单尚未出具回执。</p>
    </template>
  </section>
</template>

<style scoped>
.receipt { display: grid; gap: .8rem; }
.evidence-card { border: 1px solid #c3c8d2; padding: .8rem; }
</style>
