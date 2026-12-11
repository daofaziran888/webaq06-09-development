import { createRouter, createWebHistory } from 'vue-router'

import Overview from '@/views/Overview.vue'
import ReportDossier from '@/views/ReportDossier.vue'
import DossierIntake from '@/views/DossierIntake.vue'
import AcceptanceDesk from '@/views/AcceptanceDesk.vue'
import AcceptanceReceipt from '@/views/AcceptanceReceipt.vue'
import WorkbenchView from '@/views/WorkbenchView.vue'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', name: 'overview', component: Overview },
    { path: '/dossier/intake', name: 'dossier-intake', component: DossierIntake },
    { path: '/dossier/acceptance', name: 'dossier-acceptance', component: AcceptanceDesk },
    { path: '/dossier/acceptance/:recordId', name: 'dossier-acceptance-receipt', component: AcceptanceReceipt },
    { path: '/dossier', name: 'dossier', component: ReportDossier },
    { path: '/:moduleKey', name: 'module', component: WorkbenchView, props: true },
  ],
})

export default router
