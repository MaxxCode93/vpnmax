import { apiJson, apiText } from './client'
import type { AuthStatus, PaymentMethodId, PurchaseStatus } from './types'

export interface AdminOverviewStats {
  pending: number
  total_users: number
  new_7d: number
  with_plan: number
  without_plan: number
  expiring_soon: number
  unlimited: number
  suspended: number
  active_devices: number
  used_gb_active: number
  rev_month_cup: number
  rev_total_cup: number
}

export interface AdminAuditItem {
  id: number
  at: string
  actor: string
  action: string
  target: string
  detail: string
}

export interface AdminOverviewResponse {
  stats: AdminOverviewStats
  pending_preview: Array<{
    id: number
    user_email: string
    plan: string
    price_cup: number
    created_at: string
  }>
  expiring_soon_list: Array<{
    user_id: number
    email: string
    expires_at: string
    remaining_gb: number | null
  }>
  top_consumers: Array<{
    user_id: number
    email: string
    used_gb: number
    traffic_gb: number
  }>
  recent_logs: AdminAuditItem[]
}

export interface AdminPurchaseItem {
  id: number
  user_id: number
  user_email: string
  plan_id: number
  plan: string
  price_cup: number
  status: PurchaseStatus
  contact?: string | null
  user_note?: string | null
  admin_note?: string | null
  created_at: string
  resolved_at?: string | null
  resolved_by?: string | null
  user_has_active_plan: boolean
  payment_method?: string | null
  payment_ref?: string | null
  has_proof?: boolean
  claimed_by?: string | null
  claimed_at?: string | null
}

export interface AdminPurchasesResponse {
  pending: AdminPurchaseItem[]
  history: AdminPurchaseItem[]
}

export interface AdminUserDevice {
  id: number
  name: string
  platform: string
  wg_ip?: string | null
  created_at: string
  revoked_at?: string | null
}

export interface AdminUserSubscription {
  plan_id: number
  plan_name: string
  traffic_gb: number | null
  used_gb: number | null
  remaining_gb: number | null
  expires_at?: string | null
  unlimited: boolean
}

export interface AdminUserItem {
  id: number
  email: string
  is_active: boolean
  is_admin: boolean
  created_at: string
  last_login?: string | null
  subscription: AdminUserSubscription | null
  devices: AdminUserDevice[]
}

export type AdminUserFilter = 'todos' | 'plan' | 'sinplan' | 'vence' | 'suspendidos'

export interface AdminUsersResponse {
  total: number
  page: number
  pages: number
  items: AdminUserItem[]
}

export interface AdminPlanItem {
  id: number
  name: string
  days: number
  traffic_gb: number
  max_devices: number
  price_cup: number
  is_active: boolean
  sales_count: number
}

export interface AdminPlanWriteIn {
  name: string
  days: number
  traffic_gb: number
  max_devices: number
  price_cup: number
  is_active: boolean
}

export interface AdminSystemInfo {
  settings?: AuthStatus
  mail_enabled: boolean
  smtp_port: number
  smtp_security: string
  mail_from: string
  admin_notify_email: string
  support_email: string
  server_utc: string
  protocols: {
    amneziawg: boolean
    wireguard: boolean
    ikev2: boolean
  }
}

export function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  return apiJson<AdminOverviewResponse>('/admin/api/overview', { method: 'GET' })
}

export function fetchAdminPurchases(): Promise<AdminPurchasesResponse> {
  return apiJson<AdminPurchasesResponse>('/admin/api/purchases', { method: 'GET' })
}

export function approveAdminPurchase(requestId: number, mode: 'sumar' | 'nuevo') {
  return apiJson<{ ok: boolean; mail_sent: boolean }>(`/admin/api/purchases/${requestId}/approve`, {
    method: 'POST',
    body: JSON.stringify({ mode }),
  })
}

export function rejectAdminPurchase(requestId: number, reason: string) {
  return apiJson<{ ok: boolean }>(`/admin/api/purchases/${requestId}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

export function exportAdminPurchasesCsv(): Promise<string> {
  return apiText('/admin/api/purchases/export.csv')
}

export function fetchAdminUsers(params: {
  filter: AdminUserFilter
  query: string
  page: number
}): Promise<AdminUsersResponse> {
  const sp = new URLSearchParams({
    f: params.filter,
    q: params.query,
    p: String(params.page),
  })
  return apiJson<AdminUsersResponse>(`/admin/api/users?${sp.toString()}`, { method: 'GET' })
}

export function createAdminUser(payload: {
  email: string
  password: string
  is_admin: boolean
}) {
  return apiJson<{ id: number; email: string; is_admin: boolean }>('/admin/api/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function grantUserPlan(userId: number, planId: number, mode: 'sumar' | 'nuevo') {
  return apiJson<{ ok: boolean }>(`/admin/api/users/${userId}/grant`, {
    method: 'POST',
    body: JSON.stringify({ plan_id: planId, mode }),
  })
}

export function extendUserPlan(userId: number, days: number) {
  return apiJson<{ ok: boolean }>(`/admin/api/users/${userId}/extend`, {
    method: 'POST',
    body: JSON.stringify({ days }),
  })
}

export function toggleUserUnlimited(userId: number) {
  return apiJson<{ ok: boolean; unlimited: boolean }>(`/admin/api/users/${userId}/unlimited`, {
    method: 'POST',
  })
}

export function cutUserPlan(userId: number) {
  return apiJson<{ ok: boolean }>(`/admin/api/users/${userId}/cut`, { method: 'POST' })
}

export function toggleUserSuspend(userId: number) {
  return apiJson<{ ok: boolean; is_active: boolean }>(`/admin/api/users/${userId}/suspend`, {
    method: 'POST',
  })
}

export function toggleUserAdmin(userId: number) {
  return apiJson<{ ok: boolean; is_admin: boolean }>(`/admin/api/users/${userId}/admin`, {
    method: 'POST',
  })
}

export function resetUserPassword(userId: number, password: string) {
  return apiJson<{ ok: boolean }>(`/admin/api/users/${userId}/password`, {
    method: 'POST',
    body: JSON.stringify({ password }),
  })
}

export function deleteAdminUser(userId: number, confirm: string) {
  return apiJson<{ ok: boolean }>(`/admin/api/users/${userId}`, {
    method: 'DELETE',
    body: JSON.stringify({ confirm }),
  })
}

export function revokeAdminDevice(deviceId: number) {
  return apiJson<{ ok: boolean }>(`/admin/api/devices/${deviceId}/revoke`, {
    method: 'POST',
  })
}

export function fetchAdminPlans(): Promise<AdminPlanItem[]> {
  return apiJson<AdminPlanItem[]>('/admin/api/plans', { method: 'GET' })
}

export function createAdminPlan(payload: AdminPlanWriteIn) {
  return apiJson<{ id: number; name: string }>('/admin/api/plans', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateAdminPlan(planId: number, payload: AdminPlanWriteIn) {
  return apiJson<{ ok: boolean }>(`/admin/api/plans/${planId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function fetchAdminAudit(): Promise<AdminAuditItem[]> {
  return apiJson<AdminAuditItem[]>('/admin/api/audit', { method: 'GET' })
}

export function fetchAdminSystem(): Promise<AdminSystemInfo> {
  return apiJson<AdminSystemInfo>('/admin/api/system', { method: 'GET' })
}

export function sendAdminTestMail(to: string) {
  return apiJson<{ ok: boolean; to: string }>('/admin/api/system/testmail', {
    method: 'POST',
    body: JSON.stringify({ to }),
  })
}

export function claimAdminPurchase(requestId: number): Promise<{ ok: boolean; claimed_by: string; claimed_at: string }> {
  return apiJson(`/admin/api/purchases/${requestId}/claim`, { method: 'POST' })
}

export function releaseAdminPurchase(requestId: number): Promise<{ ok: boolean }> {
  return apiJson(`/admin/api/purchases/${requestId}/release`, { method: 'POST' })
}

export interface AdminPaymentAccount {
  id: number
  method: PaymentMethodId
  label: string
  account_number: string
  holder_name?: string | null
  instructions?: string | null
  is_active: boolean
}

export interface AdminWhatsappContact {
  id: number
  name: string
  phone: string
  is_active: boolean
}

export interface AdminPaymentConfigResponse {
  proof_method_enabled: boolean
  whatsapp_method_enabled: boolean
  accounts: AdminPaymentAccount[]
  whatsapp_admins: AdminWhatsappContact[]
}

export function fetchAdminPaymentConfig(): Promise<AdminPaymentConfigResponse> {
  return apiJson<AdminPaymentConfigResponse>('/admin/api/payment-config', { method: 'GET' })
}

export function createAdminPaymentAccount(payload: Omit<AdminPaymentAccount, 'id'>): Promise<{ id: number }> {
  return apiJson('/admin/api/payment-accounts', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateAdminPaymentAccount(
  accountId: number,
  payload: Omit<AdminPaymentAccount, 'id'>,
): Promise<{ ok: boolean }> {
  return apiJson(`/admin/api/payment-accounts/${accountId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function deleteAdminPaymentAccount(accountId: number): Promise<{ ok: boolean }> {
  return apiJson(`/admin/api/payment-accounts/${accountId}`, { method: 'DELETE' })
}

export function createAdminWhatsapp(payload: Omit<AdminWhatsappContact, 'id'>): Promise<{ id: number }> {
  return apiJson('/admin/api/whatsapp-admins', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function updateAdminWhatsapp(
  waId: number,
  payload: Omit<AdminWhatsappContact, 'id'>,
): Promise<{ ok: boolean }> {
  return apiJson(`/admin/api/whatsapp-admins/${waId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function deleteAdminWhatsapp(waId: number): Promise<{ ok: boolean }> {
  return apiJson(`/admin/api/whatsapp-admins/${waId}`, { method: 'DELETE' })
}

export interface AdminEmailTemplateItem {
  key: string
  name: string
  description: string
  enabled: boolean
  send_html: boolean
  subject: string
  body_text: string
  placeholders: string
  updated_at?: string | null
}

export interface AdminEmailTemplatesResponse {
  smtp_configured: boolean
  items: AdminEmailTemplateItem[]
}

export function fetchAdminEmailTemplates(): Promise<AdminEmailTemplatesResponse> {
  return apiJson<AdminEmailTemplatesResponse>('/admin/api/emails', { method: 'GET' })
}

export function updateAdminEmailTemplate(
  key: string,
  payload: { enabled: boolean; send_html: boolean; subject: string; body_text: string },
): Promise<{ ok: boolean }> {
  return apiJson(`/admin/api/emails/${encodeURIComponent(key)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function resetAdminEmailTemplate(key: string): Promise<{ ok: boolean }> {
  return apiJson(`/admin/api/emails/${encodeURIComponent(key)}/reset`, { method: 'POST' })
}

export function testAdminEmailTemplate(key: string): Promise<{ ok: boolean; to: string }> {
  return apiJson(`/admin/api/emails/${encodeURIComponent(key)}/test`, { method: 'POST' })
}

export function updateAdminPaymentSettings(payload: {
  proof_method_enabled: boolean
  whatsapp_method_enabled: boolean
}): Promise<{ ok: boolean }> {
  return apiJson('/admin/api/payment-settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export function updateAdminSystemSettings(payload: AuthStatus): Promise<{ ok: boolean }> {
  return apiJson('/admin/api/system/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}
