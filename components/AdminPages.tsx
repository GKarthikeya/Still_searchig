import React, { useState, useEffect } from 'react';
import {
  Product,
  Order,
  Category,
  OrderStatus,
  PaymentStatus,
  SiteSettings,
  CustomProjectRequest,
  ProjectRequestStatus,
  Ad,
  User,
  AdminRecord,
  PRIMARY_ADMIN_EMAIL,
  OWNER_CONTACT_EMAIL,
} from '../types';
import { dataService } from '../services/dataService';
import { toWhatsAppDigits, validateIndianMobile } from '../utils/phoneValidation';
import {
  CancelReasonModal,
  ADMIN_ORDER_CANCEL_REASONS,
  ADMIN_PROJECT_CANCEL_REASONS,
} from './CancelReasonModal';
import { SeasonalButtonsManager } from './SeasonalButtonsManager';
import { PaymentStatusBadge, getEffectivePaymentStatus } from './StorePages';
import { TwoStepConfirmButton } from './TwoStepConfirmButton';
import { CopyButton, formatTimestamp } from './CopyButton';
import {
  formatAddressLines,
  formatFullAddress,
  formatCoordinates,
  getMapsUrl,
  hasGeoCoordinates,
} from '../utils/formatAddress';
import firebaseConfig from '../firebase-applet-config.json';

interface AdminProps {
  products: Product[];
  orders: Order[];
  customProjects?: CustomProjectRequest[];
  onRefresh: () => Promise<void>;
  onNotify: (message: string, type: 'success' | 'error') => void;
}

type AdminTab = 'orders' | 'requests' | 'inventory' | 'ads' | 'buttons' | 'users' | 'admins' | 'settings' | 'preview';

export const AdminDashboard: React.FC<AdminProps> = ({ products, orders, customProjects = [], onRefresh, onNotify }) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [seeding, setSeeding] = useState(false);
  const [importingPrev, setImportingPrev] = useState(false);

  const nonCancelledOrders = orders.filter((o) => o.status !== 'Cancelled');
  const cancelledOrdersCount = orders.filter((o) => o.status === 'Cancelled').length;
  const totalRevenue = nonCancelledOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
  const pendingCount = orders.filter((o) => o.status === 'Pending').length;
  const deliveredCount = orders.filter((o) => o.status === 'Delivered').length;
  const lowStockCount = products.filter((p) => p.stock <= 5).length;
  const pendingVerificationCount = orders.filter(
    (o) =>
      o.status !== 'Cancelled' &&
      o.paymentMethod === 'ONLINE' &&
      getEffectivePaymentStatus(o) === 'PENDING_VERIFICATION'
  ).length;
  const awaitingPaymentCount = orders.filter(
    (o) =>
      o.status !== 'Cancelled' &&
      o.paymentMethod === 'ONLINE' &&
      getEffectivePaymentStatus(o) === 'AWAITING_PAYMENT'
  ).length;

  const handleStatusChange = async (
    orderId: string,
    newStatus: OrderStatus,
    cancellationReason?: string
  ) => {
    try {
      await dataService.updateOrderStatus(orderId, newStatus, cancellationReason, 'admin');
      await onRefresh();
      onNotify(`Order status updated to ${newStatus}`, 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to update order status', 'error');
      throw err;
    }
  };

  const handleVerifyPayment = async (orderId: string, status: Extract<PaymentStatus, 'VERIFIED' | 'REJECTED'>) => {
    try {
      await dataService.verifyOrderPayment(orderId, status);
      await onRefresh();
      onNotify(
        status === 'VERIFIED'
          ? 'Payment confirmed and verified!'
          : 'Payment marked as not received. Customer can retry.',
        'success'
      );
    } catch (err) {
      console.error(err);
      onNotify('Failed to update payment verification status', 'error');
    }
  };

  const handleDateChange = async (orderId: string, dateStr: string) => {
    try {
      await dataService.updateOrderExpectedDate(orderId, dateStr);
      await onRefresh();
      onNotify('Expected delivery date updated', 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to update delivery date', 'error');
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    try {
      await dataService.deleteOrder(orderId);
      await onRefresh();
      onNotify('Order deleted', 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to delete order', 'error');
    }
  };

  const handleSeedStarterData = async () => {
    setSeeding(true);
    try {
      await dataService.seedStarterCatalog();
      await onRefresh();
      onNotify('Starter products, ads, and settings added to database', 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to seed starter catalog', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleImportPreviousDb = async () => {
    setImportingPrev(true);
    try {
      const result = await dataService.importFromPreviousDatabase(
        'savvy-splice-k4flp',
        'ai-studio-electronics-1e499b83-9fba-4730-9704-cb8015178201'
      );
      await onRefresh();
      onNotify(
        `Imported ${result.productsAdded} products and ${result.adsAdded} ads (${result.productsSkipped + result.adsSkipped} already existed).`,
        'success'
      );
    } catch (err) {
      console.error(err);
      onNotify(err instanceof Error ? err.message : 'Failed to import from previous database', 'error');
    } finally {
      setImportingPrev(false);
    }
  };

  const tabs: { id: AdminTab; label: string; count?: number }[] = [
    { id: 'orders', label: 'Orders', count: orders.length },
    { id: 'requests', label: 'Project Requests', count: customProjects.length },
    { id: 'inventory', label: 'Inventory', count: products.length },
    { id: 'ads', label: 'Ads' },
    { id: 'buttons', label: 'Seasonal Buttons' },
    { id: 'users', label: 'Users' },
    { id: 'admins', label: 'Admins' },
    { id: 'settings', label: 'Settings' },
    { id: 'preview', label: 'Live Preview' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 md:py-8">
      <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-6">
        <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-slate-900">
          Admin Console
        </h1>
        <div className="flex items-center gap-2.5 flex-wrap">
          {products.length === 0 && (
            <>
              <button
                type="button"
                onClick={handleImportPreviousDb}
                disabled={importingPrev || seeding}
                className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg font-bold text-sm transition shadow-sm"
              >
                {importingPrev ? 'Importing Previous DB...' : 'Import from Previous DB'}
              </button>
              <button
                type="button"
                onClick={handleSeedStarterData}
                disabled={seeding || importingPrev}
                className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-4 py-2 rounded-lg font-bold text-sm transition shadow-sm"
              >
                {seeding ? 'Loading Starter Data...' : 'Load Starter Catalog & Ads'}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'preview' ? 'orders' : 'preview')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg font-bold text-sm transition shadow-sm border ${
              activeTab === 'preview'
                ? 'bg-slate-900 text-white border-slate-900 hover:bg-slate-800'
                : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
            {activeTab === 'preview' ? 'Back to Console' : 'Preview Site'}
          </button>
        </div>
      </div>

      {activeTab !== 'preview' && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Revenue</div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">
              ₹{totalRevenue.toLocaleString('en-IN')}
            </div>
            <div className="mt-1 text-xs text-slate-500">
              {nonCancelledOrders.length} active {nonCancelledOrders.length === 1 ? 'order' : 'orders'}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Orders</div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">{orders.length}</div>
            <div className="mt-1 text-xs text-slate-500">
              {pendingCount > 0 ? <span className="text-amber-600 font-medium">{pendingCount} pending</span> : '0 pending'}
              {pendingVerificationCount + awaitingPaymentCount > 0 && (
                <span className="text-blue-600 font-semibold">
                  {' '}· {pendingVerificationCount + awaitingPaymentCount} pay pending
                </span>
              )}
              {cancelledOrdersCount > 0 && (
                <span className="text-red-600 font-medium"> · {cancelledOrdersCount} cancelled</span>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Products</div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">{products.length}</div>
            <div className={`mt-1 text-xs font-medium ${lowStockCount > 0 ? 'text-rose-600' : 'text-slate-500'}`}>
              {lowStockCount} low stock
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">Delivered</div>
            <div className="mt-2 text-2xl font-extrabold text-slate-900">{deliveredCount}</div>
            <div className="mt-1 text-xs text-emerald-600 font-medium">Completed orders</div>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-1.5 mb-6 shadow-sm overflow-x-auto no-scrollbar">
        <div className="flex items-center gap-1 min-w-max">
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`text-xs px-1.5 py-0.5 rounded-md font-bold ${
                      isActive ? 'bg-slate-700 text-slate-100' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="animate-fade-in">
        {activeTab === 'orders' ? (
          <OrdersTable
            orders={orders}
            onStatusChange={handleStatusChange}
            onVerifyPayment={handleVerifyPayment}
            onDateChange={handleDateChange}
            onDeleteOrder={handleDeleteOrder}
            onRefresh={onRefresh}
          />
        ) : activeTab === 'requests' ? (
          <ProjectRequestsManager
            requests={customProjects}
            onRefresh={onRefresh}
            onNotify={onNotify}
          />
        ) : activeTab === 'inventory' ? (
          <InventoryManager products={products} onUpdate={onRefresh} onNotify={onNotify} />
        ) : activeTab === 'ads' ? (
          <AdsManager onNotify={onNotify} />
        ) : activeTab === 'buttons' ? (
          <SeasonalButtonsManager onNotify={onNotify} />
        ) : activeTab === 'users' ? (
          <UsersManager onNotify={onNotify} />
        ) : activeTab === 'admins' ? (
          <AdminsManager onNotify={onNotify} />
        ) : activeTab === 'preview' ? (
          <StorefrontPreview />
        ) : (
          <SettingsManager
            onNotify={onNotify}
            onRefresh={onRefresh}
            products={products}
            orders={orders}
            customProjects={customProjects}
          />
        )}
      </div>
    </div>
  );
};

const StorefrontPreview: React.FC = () => {
  const [previewPath, setPreviewPath] = useState<'/' | '/ideas' | '/login'>('/');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [reloadKey, setReloadKey] = useState(0);

  const pages: { path: '/' | '/ideas' | '/login'; label: string }[] = [
    { path: '/', label: 'Storefront' },
    { path: '/ideas', label: 'Project Ideas' },
    { path: '/login', label: 'Login Page' },
  ];

  const previewUrl = `/#${previewPath}`;

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {pages.map((page) => (
            <button
              key={page.path}
              type="button"
              onClick={() => setPreviewPath(page.path)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                previewPath === page.path
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              {page.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              onClick={() => setViewport('desktop')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                viewport === 'desktop' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 17.25v1.007a3 3 0 01-.879 2.122L7.5 21h9l-.621-.621A3 3 0 0115 18.257V17.25m6-12V15a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 15V5.25m18 0A2.25 2.25 0 0018.75 3H5.25A2.25 2.25 0 003 5.25m18 0V12a2.25 2.25 0 01-2.25 2.25H5.25A2.25 2.25 0 013 12V5.25" />
              </svg>
              Desktop
            </button>
            <button
              type="button"
              onClick={() => setViewport('mobile')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-colors ${
                viewport === 'mobile' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" />
              </svg>
              Mobile
            </button>
          </div>

          <button
            type="button"
            onClick={() => setReloadKey((k) => k + 1)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 transition-colors"
            title="Refresh preview"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182m0-4.991v4.99" />
            </svg>
            Refresh
          </button>

          <a
            href={previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white border border-slate-200 text-blue-600 hover:bg-blue-50 transition-colors"
          >
            Open Tab
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
            </svg>
          </a>
        </div>
      </div>

      <div className={viewport === 'mobile' ? 'bg-slate-100 py-6 px-4 flex justify-center' : 'bg-white'}>
        <div
          className={
            viewport === 'mobile'
              ? 'w-full max-w-[390px] h-[720px] rounded-[2rem] border-[6px] border-slate-900 bg-white shadow-xl overflow-hidden'
              : 'w-full h-[760px] bg-white overflow-hidden'
          }
        >
          <iframe
            key={`${previewPath}-${reloadKey}`}
            src={previewUrl}
            title="Customer Site Preview"
            className="w-full h-full border-0 bg-white"
          />
        </div>
      </div>
    </div>
  );
};

const ProjectRequestsManager: React.FC<{
  requests: CustomProjectRequest[];
  onRefresh: () => Promise<void>;
  onNotify: (m: string, t: 'success' | 'error') => void;
}> = ({ requests, onRefresh, onNotify }) => {
  const [refreshing, setRefreshing] = useState(false);
  const [filterStatus, setFilterStatus] = useState<'All' | ProjectRequestStatus>('All');
  const [cancelTarget, setCancelTarget] = useState<CustomProjectRequest | null>(null);

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } catch (err) {
      console.error('Failed to refresh project requests:', err);
      onNotify('Failed to refresh project requests', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const handleStatusUpdate = async (
    id: string,
    status: ProjectRequestStatus,
    cancellationReason?: string
  ) => {
    try {
      await dataService.updateCustomProjectStatus(id, status, cancellationReason, 'admin');
      onNotify(`Request marked as ${status}`, 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to update request status', 'error');
      throw err;
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await dataService.deleteCustomProject(id);
      onNotify('Project request deleted', 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to delete project request', 'error');
    }
  };

  const formatDateSafe = (dateStr: string) => formatTimestamp(dateStr);

  const statusOptions: ProjectRequestStatus[] = ['New', 'Reviewed', 'Contacted', 'Completed', 'Archived', 'Cancelled'];
  const filtered = filterStatus === 'All' ? requests : requests.filter((r) => r.status === filterStatus);

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto no-scrollbar w-fit max-w-full">
          {(['All', ...statusOptions] as const).map((st) => {
            const count = st === 'All' ? requests.length : requests.filter((r) => r.status === st).length;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap transition-colors ${
                  filterStatus === st
                    ? st === 'Cancelled'
                      ? 'bg-red-600 text-white shadow-sm'
                      : 'bg-white text-slate-900 shadow-sm'
                    : st === 'Cancelled' && count > 0
                      ? 'text-red-600 hover:text-red-700'
                      : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}{count > 0 ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => void handleManualRefresh()}
          disabled={refreshing}
          className="px-4 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors self-start sm:self-auto disabled:opacity-50"
        >
          {refreshing ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white p-12 rounded-xl border border-dashed border-slate-200 text-center text-slate-500 text-sm">
          {filterStatus === 'All'
            ? 'No custom project requests yet. Student submissions from the homepage window will appear here.'
            : `No project requests with status "${filterStatus}".`}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((req) => {
            const waDigits = toWhatsAppDigits(req.phone);
            const whatsappHref = waDigits
              ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
                  `Hi ${req.name}, thanks for sharing your project idea "${req.title}" with Still Searching. Let's discuss the details!`
                )}`
              : '';
            const replyMailHref = `mailto:${encodeURIComponent(req.email)}?subject=${encodeURIComponent(
              `Re: ${req.title} — Still Searching`
            )}`;

            return (
              <div
                key={req.id}
                className={`bg-white rounded-xl border p-5 md:p-6 shadow-sm space-y-4 ${
                  req.status === 'Cancelled' ? 'border-red-200 bg-red-50/15' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1">
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <span>{req.id}</span>
                        <CopyButton value={req.id} title="Copy Project ID" compact />
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatDateSafe(req.date)}</span>
                      {req.timeline && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{req.timeline}</span>
                        </>
                      )}
                      {req.budget && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{req.budget}</span>
                        </>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-bold text-slate-900">{req.title}</h3>
                      {req.status === 'Cancelled' && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide bg-red-100 text-red-700 border border-red-200">
                          Cancelled
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      value={req.status}
                      onChange={(e) => {
                        const next = e.target.value as ProjectRequestStatus;
                        if (next === 'Cancelled') {
                          setCancelTarget(req);
                        } else {
                          void handleStatusUpdate(req.id, next).catch(() => {});
                        }
                      }}
                      aria-label={`Status for ${req.title}`}
                      className={`h-9 px-3 rounded-lg border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-600 ${
                        req.status === 'Cancelled'
                          ? 'border-red-300 bg-red-50 text-red-700'
                          : 'border-slate-300 bg-white text-slate-800'
                      }`}
                    >
                      {statusOptions.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                    <TwoStepConfirmButton
                      label="Delete"
                      confirmLabel="Sure?"
                      cancelLabel="No"
                      busyLabel="Deleting..."
                      className="h-9 px-3 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 text-xs font-semibold transition-colors"
                      confirmClassName="h-9 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors"
                      cancelClassName="h-9 px-2.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold transition-colors"
                      onConfirm={() => handleDelete(req.id)}
                    />
                  </div>
                </div>

                {req.status === 'Cancelled' && (
                  <div className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 space-y-1">
                    <div className="font-bold">
                      Cancelled by {req.cancelledBy === 'user' ? 'Student' : req.cancelledBy === 'admin' ? 'Admin' : 'User'}
                      {req.cancelledAt && !Number.isNaN(new Date(req.cancelledAt).getTime()) && (
                        <span className="font-normal text-red-600 ml-2">
                          · {new Date(req.cancelledAt).toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>
                    <div>
                      <span className="font-semibold">Reason:</span>{' '}
                      {req.cancellationReason || 'No reason provided.'}
                    </div>
                  </div>
                )}

                <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-4">
                  {req.description}
                </p>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                  <div className="text-sm text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold text-slate-900">{req.name}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <span>{req.email}</span>
                      <CopyButton value={req.email} title="Copy email" compact />
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <span>{req.phone}</span>
                      <CopyButton value={req.phone} title="Copy phone" compact />
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={replyMailHref}
                      className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center transition-colors"
                    >
                      Reply by Email
                    </a>
                    {whatsappHref && (
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-3.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold flex items-center justify-center transition-colors"
                      >
                        WhatsApp
                      </a>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <CancelReasonModal
        isOpen={Boolean(cancelTarget)}
        title={`Cancel "${cancelTarget?.title || 'Project'}"`}
        subtitle="Record the reason for cancelling this project request. The student will also see this status and reason."
        reasons={ADMIN_PROJECT_CANCEL_REASONS}
        keepLabel="Keep Request"
        confirmLabel="Cancel Project"
        onClose={() => setCancelTarget(null)}
        onConfirm={async (reason) => {
          if (!cancelTarget) return;
          await handleStatusUpdate(cancelTarget.id, 'Cancelled', reason);
        }}
      />
    </div>
  );
};

const SettingsManager: React.FC<{
  onNotify: (m: string, t: 'success' | 'error') => void;
  onRefresh: () => Promise<void>;
  products: Product[];
  orders: Order[];
  customProjects: CustomProjectRequest[];
}> = ({ onNotify, onRefresh, products, orders, customProjects }) => {
  const [settings, setSettings] = useState<SiteSettings>({ adminPhone: '', contactEmail: OWNER_CONTACT_EMAIL });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sourceProjectId, setSourceProjectId] = useState('savvy-splice-k4flp');
  const [sourceDatabaseId, setSourceDatabaseId] = useState('ai-studio-electronics-1e499b83-9fba-4730-9704-cb8015178201');
  const [importing, setImporting] = useState(false);
  const [testingDb, setTestingDb] = useState(false);
  const [dbStatus, setDbStatus] = useState<{ state: 'idle' | 'ok' | 'error'; message?: string }>({ state: 'idle' });
  const [aiStatus, setAiStatus] = useState<'checking' | 'configured' | 'missing' | 'unreachable'>('checking');

  const checkAiHealth = async (notify = false) => {
    setAiStatus('checking');
    try {
      const res = await fetch('/api/health/ai', { cache: 'no-store' });
      if (!res.ok) {
        setAiStatus('unreachable');
        if (notify) onNotify('Could not reach the server AI status endpoint.', 'error');
        return;
      }
      const data = (await res.json()) as { configured?: boolean };
      const next = data.configured ? 'configured' : 'missing';
      setAiStatus(next);
      if (notify) {
        onNotify(
          data.configured
            ? 'AI Project Generator key is configured on the server.'
            : 'GEMINI_API_KEY is not set on the server yet.',
          data.configured ? 'success' : 'error'
        );
      }
    } catch {
      setAiStatus('unreachable');
      if (notify) onNotify('Could not reach the server AI status endpoint.', 'error');
    }
  };

  useEffect(() => {
    let active = true;
    dataService
      .getSettings()
      .then((s) => {
        if (active) setSettings(s);
      })
      .catch((err) => {
        console.error(err);
        onNotify('Failed to load settings', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    fetch('/api/health/ai', { cache: 'no-store' })
      .then(async (res) => {
        if (!active) return;
        if (!res.ok) {
          setAiStatus('unreachable');
          return;
        }
        const data = (await res.json()) as { configured?: boolean };
        if (active) setAiStatus(data.configured ? 'configured' : 'missing');
      })
      .catch(() => {
        if (active) setAiStatus('unreachable');
      });

    return () => {
      active = false;
    };
  }, [onNotify]);

  const handleTestConnection = async () => {
    setTestingDb(true);
    const started = performance.now();
    try {
      await dataService.getSettings();
      const ms = Math.round(performance.now() - started);
      setDbStatus({ state: 'ok', message: `Connected and responded in ${ms} ms` });
      onNotify(`Database connection OK (${ms} ms)`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach Firestore database';
      setDbStatus({ state: 'error', message: msg });
      onNotify('Database connection check failed', 'error');
    } finally {
      setTestingDb(false);
    }
  };

  const handleExportBackup = () => {
    try {
      const now = new Date();
      const dateStamp = now.toISOString().slice(0, 10);
      const payload = {
        exportedAt: now.toISOString(),
        projectId: firebaseConfig.projectId,
        databaseId: firebaseConfig.firestoreDatabaseId,
        counts: {
          products: products.length,
          orders: orders.length,
          customProjects: customProjects.length,
        },
        products,
        orders,
        customProjects,
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `stillsearching-backup-${dateStamp}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      onNotify('Backup exported as JSON file', 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to export database backup', 'error');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const phoneCheck = validateIndianMobile(settings.adminPhone);
    if (!phoneCheck.valid) {
      onNotify(phoneCheck.error || 'Please enter a valid 10-digit Indian WhatsApp number.', 'error');
      return;
    }
    setSaving(true);
    try {
      const normalized = { ...settings, adminPhone: `91${phoneCheck.digits}` };
      await dataService.saveSettings(normalized);
      setSettings(normalized);
      onNotify('Settings saved to database', 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to save settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleImportPrevious = async (e: React.FormEvent) => {
    e.preventDefault();
    setImporting(true);
    try {
      const result = await dataService.importFromPreviousDatabase(sourceProjectId, sourceDatabaseId);
      await onRefresh();
      onNotify(
        `Imported ${result.productsAdded} products and ${result.adsAdded} ads (${result.productsSkipped + result.adsSkipped} already existed).`,
        'success'
      );
    } catch (err) {
      console.error(err);
      onNotify(err instanceof Error ? err.message : 'Failed to import from previous database', 'error');
    } finally {
      setImporting(false);
    }
  };

  if (loading) {
    return <div className="bg-white p-8 rounded-xl border border-gray-200 text-gray-500">Loading settings...</div>;
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="bg-white p-6 md:p-8 rounded-xl border border-gray-200 shadow-sm">
        <h2 className="text-xl font-bold text-gray-900 mb-6">Store Configuration</h2>
        <form onSubmit={handleSubmit}>
          <div className="mb-5">
            <label className="block text-sm font-semibold text-gray-700 mb-2">WhatsApp Support Number</label>
            <p className="text-xs text-gray-500 mb-2">Used for customer order-tracking links.</p>
            <input
              className="input-primary"
              value={settings.adminPhone}
              maxLength={30}
              onChange={(e) => setSettings({ ...settings, adminPhone: e.target.value })}
              placeholder="e.g. 919876543210"
            />
          </div>
          <div className="mb-6">
            <label className="block text-sm font-semibold text-gray-700 mb-2">Project Inquiries Email</label>
            <p className="text-xs text-gray-500 mb-2">Email address shown when students send custom college project descriptions.</p>
            <input
              type="email"
              className="input-primary"
              value={settings.contactEmail || ''}
              maxLength={200}
              onChange={(e) => setSettings({ ...settings, contactEmail: e.target.value })}
              placeholder="e.g. stillsearching.in.db@gmail.com"
            />
          </div>
          <button type="submit" disabled={saving} className="btn-primary disabled:opacity-50">
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </form>
      </div>

      <div className="bg-white p-6 md:p-8 rounded-xl border border-slate-200 shadow-sm space-y-5">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Database Connection &amp; Backup</h2>
          <p className="text-xs text-slate-500 mt-1">
            Your Firestore database connects automatically when published or deployed—no manual connection string needed.
          </p>
        </div>

        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Firebase Project ID</div>
              <div className="text-sm font-mono font-semibold text-slate-900 truncate">{firebaseConfig.projectId}</div>
            </div>
            <CopyButton value={firebaseConfig.projectId} title="Copy Project ID" compact />
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Firestore Database ID</div>
              <div className="text-sm font-mono font-semibold text-slate-900 truncate">{firebaseConfig.firestoreDatabaseId}</div>
            </div>
            <CopyButton value={firebaseConfig.firestoreDatabaseId} title="Copy Database ID" compact />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-lg border border-slate-200 p-3 text-center">
            <div className="text-lg font-extrabold text-slate-900 tabular-nums">{products.length}</div>
            <div className="text-[11px] font-semibold text-slate-500">Products</div>
          </div>
          <div className="rounded-lg border border-slate-200 p-3 text-center">
            <div className="text-lg font-extrabold text-slate-900 tabular-nums">{orders.length}</div>
            <div className="text-[11px] font-semibold text-slate-500">Orders</div>
          </div>
          <div className="rounded-lg border border-slate-200 p-3 text-center">
            <div className="text-lg font-extrabold text-slate-900 tabular-nums">{customProjects.length}</div>
            <div className="text-[11px] font-semibold text-slate-500">Project Requests</div>
          </div>
        </div>

        {dbStatus.state !== 'idle' && (
          <div
            className={`rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
              dbStatus.state === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-red-200 bg-red-50 text-red-700'
            }`}
          >
            {dbStatus.message}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testingDb}
            className="bg-slate-900 hover:bg-slate-800 text-white font-semibold px-4 py-2.5 rounded-lg text-sm transition shadow-sm disabled:opacity-50"
          >
            {testingDb ? 'Testing...' : 'Test Connection'}
          </button>
          <button
            type="button"
            onClick={handleExportBackup}
            className="bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold px-4 py-2.5 rounded-lg text-sm transition"
          >
            Export Backup (JSON)
          </button>
        </div>

        <p className="text-xs text-slate-500 leading-relaxed border-t border-slate-100 pt-4">
          When connecting a custom domain like <strong>stillsearching.in</strong>, add both <code>stillsearching.in</code> and <code>www.stillsearching.in</code> under Firebase Console &rarr; Authentication &rarr; Settings &rarr; Authorized domains so Google Sign-In works properly.
        </p>
      </div>

      <div className="bg-white p-6 md:p-8 rounded-xl border border-slate-200 shadow-sm space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">AI Project Generator Status</h2>
            <p className="text-xs text-slate-500 mt-1">
              Powers the <strong>Generate Project</strong> ideas and build guides securely on the server.
            </p>
          </div>
          <span
            className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-bold border ${
              aiStatus === 'configured'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : aiStatus === 'checking'
                  ? 'bg-slate-100 text-slate-600 border-slate-200'
                  : aiStatus === 'missing'
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-red-50 text-red-700 border-red-200'
            }`}
          >
            {aiStatus === 'configured'
              ? 'Configured'
              : aiStatus === 'checking'
                ? 'Checking...'
                : aiStatus === 'missing'
                  ? 'API Key Missing'
                  : 'Server Unavailable'}
          </span>
        </div>

        <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3.5">
          For security, API keys are never entered or stored inside the Admin UI or browser database. Add your free <code>GEMINI_API_KEY</code> in <strong>Settings &rarr; Secrets</strong> (in AI Studio) or in your hosting provider&apos;s server <strong>Environment Variables</strong>, then restart or redeploy.
        </p>

        <button
          type="button"
          onClick={() => void checkAiHealth(true)}
          disabled={aiStatus === 'checking'}
          className="bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold px-4 py-2 rounded-lg text-sm transition disabled:opacity-50"
        >
          {aiStatus === 'checking' ? 'Checking...' : 'Recheck Status'}
        </button>
      </div>

      <div className="bg-white p-6 md:p-8 rounded-xl border border-gray-200 shadow-sm">
        <h2 className="text-xl font-bold text-gray-900 mb-2">Import Catalog from Previous Database</h2>
        <p className="text-xs text-gray-500 mb-5">
          Copies publicly readable <strong>products</strong> and <strong>ads</strong> without overwriting records that already exist here.
        </p>
        <form onSubmit={handleImportPrevious} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Source Project ID</label>
            <input
              className="input-primary"
              value={sourceProjectId}
              maxLength={128}
              onChange={(e) => setSourceProjectId(e.target.value)}
              placeholder="e.g. savvy-splice-k4flp"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">Source Database ID</label>
            <input
              className="input-primary"
              value={sourceDatabaseId}
              maxLength={128}
              onChange={(e) => setSourceDatabaseId(e.target.value)}
              placeholder="e.g. ai-studio-electronics-..."
            />
          </div>
          <button
            type="submit"
            disabled={importing}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-5 py-2.5 rounded-lg text-sm transition shadow-sm disabled:opacity-50"
          >
            {importing ? 'Importing...' : 'Import Products & Ads'}
          </button>
        </form>
      </div>
    </div>
  );
};

const UsersManager: React.FC<{ onNotify: (m: string, t: 'success' | 'error') => void }> = ({ onNotify }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useEffect(() => {
    let active = true;
    dataService
      .getAllUsers()
      .then((list) => {
        if (active) setUsers(list);
      })
      .catch((err) => {
        console.error(err);
        onNotify('Failed to load users', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onNotify]);

  const filtered = users.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      u.id.toLowerCase().includes(search.toLowerCase())
  );

  const handleCopyUid = async (uid: string) => {
    try {
      await navigator.clipboard.writeText(uid);
      onNotify('User ID copied', 'success');
    } catch {
      onNotify('Could not copy User ID', 'error');
    }
  };

  if (loading) {
    return <div className="bg-white p-8 rounded-xl border border-gray-200 text-gray-500">Loading users...</div>;
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="p-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-gray-50/50">
        <input
          type="text"
          className="input-primary max-w-md"
          placeholder="Search users by name, email, or UID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span className="text-sm text-gray-500 font-medium">{filtered.length} users</span>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">Name</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">Email</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">Delivery Info</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase">User ID</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filtered.map((u) => (
              <tr key={u.id} className="hover:bg-gray-50">
                <td className="px-6 py-4 text-sm font-bold text-gray-900">{u.name}</td>
                <td className="px-6 py-4 text-sm text-gray-600">{u.email}</td>
                <td className="px-6 py-4 text-xs text-slate-600 max-w-xs">
                  {u.address ? (
                    <div className="space-y-1">
                      <div className="flex items-start gap-1.5">
                        <span className="leading-relaxed">{formatAddressLines(u.address)}</span>
                        <CopyButton value={formatFullAddress(u.address, true)} title="Copy address" compact />
                      </div>
                      {u.address.phone && (
                        <div className="font-mono text-slate-500">{u.address.phone}</div>
                      )}
                      {hasGeoCoordinates(u.address) && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="font-mono text-slate-500">
                            {formatCoordinates(u.address.latitude, u.address.longitude)}
                          </span>
                          <CopyButton
                            value={formatCoordinates(u.address.latitude, u.address.longitude)}
                            title="Copy GPS coordinates"
                            compact
                          />
                          <a
                            href={getMapsUrl(u.address.latitude, u.address.longitude)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-slate-900 underline hover:text-slate-700"
                          >
                            View Map
                          </a>
                        </div>
                      )}
                    </div>
                  ) : (
                    u.hostelBlock || 'Not saved yet'
                  )}
                </td>
                <td className="px-6 py-4 text-xs">
                  <button
                    onClick={() => handleCopyUid(u.id)}
                    className="bg-gray-100 hover:bg-blue-50 hover:text-blue-600 px-2 py-1 rounded transition"
                    title="Copy UID"
                  >
                    {u.id.slice(0, 12)}...
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={4} className="px-6 py-10 text-center text-gray-400">
                  No users found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

const AdminsManager: React.FC<{ onNotify: (m: string, t: 'success' | 'error') => void }> = ({ onNotify }) => {
  const [admins, setAdmins] = useState<AdminRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [label, setLabel] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAdmins = async () => {
    try {
      const list = await dataService.getAdmins();
      setAdmins(list);
    } catch (err) {
      console.error(err);
      onNotify('Failed to load admins', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAdmins();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid.trim() || !email.trim()) return;
    setSaving(true);
    try {
      await dataService.addAdmin(uid.trim(), email.trim(), label.trim());
      setUid('');
      setEmail('');
      setLabel('');
      await loadAdmins();
      onNotify('Admin added', 'success');
    } catch (err) {
      console.error(err);
      onNotify(err instanceof Error ? err.message : 'Failed to add admin', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (adminUid: string) => {
    try {
      await dataService.removeAdmin(adminUid);
      await loadAdmins();
      onNotify('Admin removed', 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to remove admin', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleAdd} className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
        <h2 className="text-lg font-bold text-gray-900 mb-1">Grant Admin Access</h2>
        <p className="text-xs text-gray-500 mb-4">Paste a UID from the Users tab.</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <input
            required
            className="input-primary"
            placeholder="Firebase User ID (UID)"
            value={uid}
            maxLength={128}
            onChange={(e) => setUid(e.target.value)}
          />
          <input
            required
            type="email"
            className="input-primary"
            placeholder="Email address"
            value={email}
            maxLength={200}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            className="input-primary"
            placeholder="Label (optional, e.g. Store Lead)"
            value={label}
            maxLength={100}
            onChange={(e) => setLabel(e.target.value)}
          />
        </div>
        <button type="submit" disabled={saving} className="btn-primary mt-4 disabled:opacity-50">
          {saving ? 'Adding...' : 'Add Admin'}
        </button>
      </form>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm divide-y divide-gray-100">
        <div className="p-4 flex items-center justify-between bg-blue-50/50">
          <div>
            <div className="font-bold text-gray-900 text-sm">{PRIMARY_ADMIN_EMAIL}</div>
            <div className="text-xs text-blue-700 font-medium">Primary Owner</div>
          </div>
          <span className="text-xs bg-blue-100 text-blue-800 px-2.5 py-1 rounded-full font-bold">Owner</span>
        </div>
        {loading ? (
          <div className="p-6 text-gray-500 text-sm">Loading admins...</div>
        ) : admins.length === 0 ? (
          <div className="p-6 text-gray-400 text-sm">No additional admins added yet.</div>
        ) : (
          admins.map((a) => (
            <div key={a.uid} className="p-4 flex items-center justify-between">
              <div>
                <div className="font-bold text-gray-900 text-sm">{a.email}</div>
                <div className="text-xs text-gray-500">
                  {a.uid} {a.label ? `• ${a.label}` : ''}
                </div>
              </div>
              <TwoStepConfirmButton
                label="Remove"
                confirmLabel="Sure?"
                cancelLabel="No"
                busyLabel="Removing..."
                className="text-red-600 hover:bg-red-50 border border-red-200 px-3 py-1.5 rounded text-xs font-bold transition"
                confirmClassName="bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded text-xs font-bold transition"
                cancelClassName="border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 px-2.5 py-1.5 rounded text-xs font-bold transition"
                onConfirm={() => handleRemove(a.uid)}
              />
            </div>
          ))
        )}
      </div>
    </div>
  );
};

const AdsManager: React.FC<{ onNotify: (m: string, t: 'success' | 'error') => void }> = ({ onNotify }) => {
  const [ads, setAds] = useState<Ad[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAdding, setIsAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<Ad>>({
    title: '',
    quote: '',
    description: '',
    cta: 'Shop Now',
    link: '/',
    type: 'gradient',
    source: 'from-blue-600 to-purple-600',
    icon: '✨',
  });

  const loadAds = async () => {
    try {
      const list = await dataService.getAds();
      setAds(list);
    } catch (err) {
      console.error(err);
      onNotify('Failed to load ads', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAds();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title?.trim()) return;
    setSaving(true);
    try {
      const ad: Ad = {
        id: editId || `ad-${Date.now()}`,
        title: form.title.trim(),
        quote: form.quote || '',
        description: form.description || '',
        cta: form.cta || 'Learn More',
        link: form.link || '/',
        type: (form.type as Ad['type']) || 'gradient',
        source: form.source || '',
        icon: form.icon || '✨',
      };
      await dataService.saveAd(ad, Boolean(editId));
      await loadAds();
      resetForm();
      onNotify(editId ? 'Ad updated' : 'Ad created', 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to save ad', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (ad: Ad) => {
    setForm({ ...ad });
    setEditId(ad.id);
    setIsAdding(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await dataService.deleteAd(id);
      await loadAds();
      onNotify('Ad deleted', 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to delete ad', 'error');
    }
  };

  const resetForm = () => {
    setIsAdding(false);
    setEditId(null);
    setForm({
      title: '',
      quote: '',
      description: '',
      cta: 'Shop Now',
      link: '/',
      type: 'gradient',
      source: 'from-blue-600 to-purple-600',
      icon: '✨',
    });
  };

  const handleRestoreDefaults = async () => {
    setRestoring(true);
    try {
      const added = await dataService.seedDefaultAds(ads.map((a) => a.id));
      await loadAds();
      onNotify(
        added > 0
          ? `Added ${added} default banner${added === 1 ? '' : 's'} to Firestore.`
          : 'All default banners are already in your store.',
        'success'
      );
    } catch (err) {
      console.error(err);
      onNotify('Failed to restore default banners', 'error');
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap justify-between items-center gap-3 mb-6">
        <h2 className="text-xl font-bold text-gray-800">Carousel Ads ({ads.length})</h2>
        <div className="flex flex-wrap items-center gap-2">
          {ads.length < 4 && (
            <button
              type="button"
              disabled={restoring}
              onClick={() => void handleRestoreDefaults()}
              className="bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 px-4 py-2 rounded-lg text-sm font-semibold transition disabled:opacity-50"
            >
              {restoring ? 'Restoring...' : 'Restore Default Banners'}
            </button>
          )}
          <button
            onClick={() => {
              isAdding ? resetForm() : setIsAdding(true);
            }}
            className={`${isAdding ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'} text-white px-5 py-2 rounded-lg font-bold transition`}
          >
            {isAdding ? 'Cancel' : '+ New Ad'}
          </button>
        </div>
      </div>

      {isAdding && (
        <form onSubmit={handleSubmit} className="bg-white p-6 rounded-xl border border-gray-200 shadow-lg mb-8 animate-fade-in">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Title</label>
              <input required maxLength={120} className="input-primary" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Ad Headline" />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Icon (Emoji)</label>
              <input maxLength={16} className="input-primary" value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} placeholder="e.g. 🚀" />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Background Type</label>
              <select className="input-primary" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as Ad['type'] })}>
                <option value="gradient">Gradient (Tailwind Classes)</option>
                <option value="image">Image URL</option>
                <option value="video">Video URL (mp4/webm)</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Source (URL or Classes)</label>
              <input maxLength={2000} className="input-primary" value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value })} placeholder={form.type === 'gradient' ? 'from-red-500 to-blue-500' : 'https://example.com/media.jpg'} />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Quote</label>
              <input maxLength={200} className="input-primary" value={form.quote} onChange={(e) => setForm({ ...form, quote: e.target.value })} placeholder="Short inspiring quote" />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Button Text</label>
              <input required maxLength={60} className="input-primary" value={form.cta} onChange={(e) => setForm({ ...form, cta: e.target.value })} placeholder="e.g. Shop Now" />
            </div>
            <div>
              <label className="block text-sm font-bold text-gray-700 mb-1">Link / Action</label>
              <input required maxLength={500} className="input-primary" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} placeholder="e.g. /ideas or filter:Component" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-bold text-gray-700 mb-1">Description</label>
              <textarea maxLength={500} className="input-primary" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Ad details..." />
            </div>
          </div>
          <button type="submit" disabled={saving} className="w-full btn-primary mt-6 disabled:opacity-50">
            {saving ? 'Saving...' : editId ? 'Update Ad' : 'Create Ad'}
          </button>
        </form>
      )}

      {loading ? (
        <div className="text-gray-500 p-6 bg-white rounded-xl border border-gray-200">Loading ads...</div>
      ) : ads.length === 0 ? (
        <div className="text-gray-400 p-8 text-center bg-white rounded-xl border border-dashed border-gray-200">
          No carousel ads yet. Click &ldquo;+ New Ad&rdquo; to create one.
        </div>
      ) : (
        <div className="grid gap-4">
          {ads.map((ad) => (
            <div key={ad.id} className="bg-white p-4 rounded-xl border border-gray-200 flex items-center justify-between shadow-sm">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-lg flex items-center justify-center text-2xl bg-gray-100">
                  {ad.icon}
                </div>
                <div>
                  <h4 className="font-bold text-gray-900">{ad.title}</h4>
                  <p className="text-xs text-gray-500">{ad.type} • {ad.cta}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <button onClick={() => handleEdit(ad)} className="text-blue-600 hover:bg-blue-50 px-3 py-1.5 rounded text-sm font-bold">Edit</button>
                <TwoStepConfirmButton
                  label="Delete"
                  confirmLabel="Sure?"
                  cancelLabel="No"
                  busyLabel="Deleting..."
                  className="text-red-600 hover:bg-red-50 px-3 py-1.5 rounded text-sm font-bold transition"
                  confirmClassName="bg-red-600 hover:bg-red-700 text-white px-3 py-1.5 rounded text-sm font-bold transition"
                  cancelClassName="border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 px-2.5 py-1.5 rounded text-sm font-bold transition"
                  onConfirm={() => handleDelete(ad.id)}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

type OrderFilterValue = 'All' | 'PAYMENTS_PENDING' | 'AWAITING_PAYMENT' | 'PAYMENT_VERIFIED' | OrderStatus;

const OrdersTable: React.FC<{
  orders: Order[];
  onStatusChange: (id: string, s: OrderStatus, cancellationReason?: string) => Promise<void>;
  onVerifyPayment: (id: string, status: Extract<PaymentStatus, 'VERIFIED' | 'REJECTED'>) => Promise<void>;
  onDateChange: (id: string, d: string) => void;
  onDeleteOrder: (id: string) => void;
  onRefresh: () => Promise<void>;
}> = ({ orders, onStatusChange, onVerifyPayment, onDateChange, onDeleteOrder, onRefresh }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderFilterValue>('All');
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const pendingPaymentsCount = orders.filter(
    (o) =>
      o.status !== 'Cancelled' &&
      o.paymentMethod === 'ONLINE' &&
      getEffectivePaymentStatus(o) === 'PENDING_VERIFICATION'
  ).length;

  const handleManualRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleVerifyClick = async (orderId: string, status: Extract<PaymentStatus, 'VERIFIED' | 'REJECTED'>) => {
    setVerifyingId(orderId);
    try {
      await onVerifyPayment(orderId, status);
    } finally {
      setVerifyingId(null);
    }
  };

  const filteredOrders = orders.filter((order) => {
    const query = searchTerm.toLowerCase();
    const matchesSearch =
      order.id.toLowerCase().includes(query) ||
      order.userName.toLowerCase().includes(query) ||
      (order.contactNumber || '').toLowerCase().includes(query) ||
      (order.utrNumber || '').toLowerCase().includes(query) ||
      (order.cancellationReason || '').toLowerCase().includes(query);

    const effPayment = getEffectivePaymentStatus(order);
    let matchesStatus = true;
    if (statusFilter === 'PAYMENTS_PENDING') {
      matchesStatus =
        order.status !== 'Cancelled' &&
        order.paymentMethod === 'ONLINE' &&
        effPayment === 'PENDING_VERIFICATION';
    } else if (statusFilter === 'AWAITING_PAYMENT') {
      matchesStatus =
        order.status !== 'Cancelled' &&
        order.paymentMethod === 'ONLINE' &&
        (effPayment === 'AWAITING_PAYMENT' || effPayment === 'REJECTED');
    } else if (statusFilter === 'PAYMENT_VERIFIED') {
      matchesStatus = order.paymentMethod === 'ONLINE' && effPayment === 'VERIFIED';
    } else if (statusFilter !== 'All') {
      matchesStatus = order.status === statusFilter;
    }

    return matchesSearch && matchesStatus;
  });

  const formatAddress = (addr: Order['deliveryAddress'] | string) => formatFullAddress(addr);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="p-4 border-b border-gray-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-gray-50/50">
        <div className="flex flex-col sm:flex-row gap-3 w-full max-w-3xl">
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-gray-400">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              className="input-primary pl-10"
              placeholder="Search order ID, customer, phone, UTR..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as OrderFilterValue)}
            className="input-primary sm:w-56 font-medium"
            aria-label="Filter orders by status"
          >
            <option value="All">All Statuses</option>
            <option value="PAYMENTS_PENDING">Payments Pending Verification</option>
            <option value="AWAITING_PAYMENT">Awaiting Payment</option>
            <option value="PAYMENT_VERIFIED">Payment Verified</option>
            <option value="Pending">Order: Pending</option>
            <option value="Processing">Order: Processing</option>
            <option value="Shipped">Order: Shipped</option>
            <option value="Delivered">Order: Delivered</option>
            <option value="Cancelled">Order: Cancelled</option>
          </select>
          <button
            type="button"
            onClick={() =>
              setStatusFilter((prev) => (prev === 'PAYMENTS_PENDING' ? 'All' : 'PAYMENTS_PENDING'))
            }
            className={`px-3.5 py-2 rounded-lg text-xs font-bold border transition whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
              statusFilter === 'PAYMENTS_PENDING'
                ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                : pendingPaymentsCount > 0
                ? 'bg-slate-100 text-slate-900 border-slate-300 hover:bg-slate-200'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            <span>Payments Pending</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                statusFilter === 'PAYMENTS_PENDING'
                  ? 'bg-white/20 text-white'
                  : pendingPaymentsCount > 0
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {pendingPaymentsCount}
            </span>
          </button>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <div className="text-sm text-gray-500 font-medium whitespace-nowrap">
            {filteredOrders.length} {filteredOrders.length === 1 ? 'order' : 'orders'}
          </div>
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            disabled={refreshing}
            className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Order Details</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Items &amp; Payment</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Fulfillment</th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredOrders.map((order) => {
              const addressStr = formatAddress(order.deliveryAddress);
              const waDigits = toWhatsAppDigits(order.contactNumber);
              const effPayment = getEffectivePaymentStatus(order);
              const canVerifyOnline =
                order.paymentMethod === 'ONLINE' &&
                order.status !== 'Cancelled' &&
                effPayment !== 'VERIFIED';
              return (
                <tr key={order.id} className={order.status === 'Cancelled' ? 'bg-red-50/20 hover:bg-red-50/40 transition-colors' : 'hover:bg-gray-50 transition-colors'}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-gray-900">
                      <span>#{order.id.slice(-6)}</span>
                      <CopyButton value={order.id} title="Copy full Order ID" compact />
                    </div>
                    <div className="text-sm text-gray-600">{order.userName}</div>
                    <div className="text-[11px] text-gray-500">{formatTimestamp(order.date)}</div>
                    <div className="flex items-center gap-1.5 text-xs mt-1 text-slate-700 font-mono">
                      <span>{order.contactNumber}</span>
                      {order.contactNumber && <CopyButton value={order.contactNumber} title="Copy phone" compact />}
                    </div>
                    <div className="flex items-start gap-1.5 text-xs mt-1 text-gray-500 max-w-xs whitespace-normal">
                      <span className="leading-snug" title={addressStr}>{addressStr}</span>
                      {addressStr && addressStr !== 'N/A' && <CopyButton value={addressStr} title="Copy address" compact />}
                    </div>
                    {hasGeoCoordinates(order.deliveryAddress) && (
                      <div className="mt-1 space-y-0.5 max-w-xs whitespace-normal">
                        {order.deliveryAddress.locationText && (
                          <div className="text-[11px] text-slate-500 truncate" title={order.deliveryAddress.locationText}>
                            {order.deliveryAddress.locationText}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          <span className="font-mono text-slate-500">
                            {formatCoordinates(order.deliveryAddress.latitude, order.deliveryAddress.longitude)}
                          </span>
                          <CopyButton
                            value={formatCoordinates(order.deliveryAddress.latitude, order.deliveryAddress.longitude)}
                            title="Copy GPS coordinates"
                            compact
                          />
                          <a
                            href={getMapsUrl(order.deliveryAddress.latitude, order.deliveryAddress.longitude)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-slate-900 underline hover:text-slate-700"
                          >
                            View Map
                          </a>
                        </div>
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 min-w-[230px]">
                    <ul className="list-disc list-inside text-sm text-gray-600">
                      {order.items.map((i) => (
                        <li key={i.id} className="truncate max-w-[220px]">
                          {i.name} <span className="text-gray-400">x{i.quantity}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-2 text-sm font-bold text-gray-900">
                      Total: ₹{order.totalAmount}{' '}
                      <span className="text-xs font-normal text-gray-500">({order.paymentMethod})</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <PaymentStatusBadge
                        paymentMethod={order.paymentMethod}
                        paymentStatus={order.paymentStatus}
                        orderStatus={order.status}
                      />
                      {order.utrNumber && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                          <span>UTR: {order.utrNumber}</span>
                          <CopyButton value={order.utrNumber} title="Copy UTR" compact />
                        </span>
                      )}
                    </div>
                    {(order.paymentSubmittedAt || order.paymentVerifiedAt) && (
                      <div className="mt-1 space-y-0.5 text-[10px] text-slate-500">
                        {order.paymentSubmittedAt && (
                          <div>Submitted: {formatTimestamp(order.paymentSubmittedAt)}</div>
                        )}
                        {order.paymentVerifiedAt && (
                          <div>Verified: {formatTimestamp(order.paymentVerifiedAt)}</div>
                        )}
                      </div>
                    )}
                    {canVerifyOnline && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        <TwoStepConfirmButton
                          label="Confirm Payment"
                          confirmLabel="Confirm"
                          cancelLabel="No"
                          busyLabel="Saving..."
                          disabled={verifyingId === order.id}
                          className="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition shadow-sm"
                          confirmClassName="px-2.5 py-1 rounded-md bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold transition shadow-sm"
                          cancelClassName="px-2 py-1 rounded-md bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-bold transition"
                          onConfirm={() => handleVerifyClick(order.id, 'VERIFIED')}
                        />
                        {effPayment === 'PENDING_VERIFICATION' && (
                          <TwoStepConfirmButton
                            label="Not Received"
                            confirmLabel="Sure?"
                            cancelLabel="No"
                            busyLabel="Saving..."
                            disabled={verifyingId === order.id}
                            className="px-2.5 py-1 rounded-md bg-white hover:bg-red-50 text-red-700 border border-red-200 text-[11px] font-bold transition"
                            confirmClassName="px-2.5 py-1 rounded-md bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold transition"
                            cancelClassName="px-2 py-1 rounded-md bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-bold transition"
                            onConfirm={() => handleVerifyClick(order.id, 'REJECTED')}
                          />
                        )}
                      </div>
                    )}
                    {order.status === 'Cancelled' && (
                      <div className="mt-2 p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800 max-w-xs whitespace-normal">
                        <div className="font-bold">
                          Cancelled by {order.cancelledBy === 'user' ? 'Customer' : order.cancelledBy === 'admin' ? 'Admin' : 'User'}
                        </div>
                        <div className="mt-0.5">
                          <span className="font-semibold">Reason:</span>{' '}
                          {order.cancellationReason || 'No reason provided.'}
                        </div>
                        {order.cancelledAt && !Number.isNaN(new Date(order.cancelledAt).getTime()) && (
                          <div className="mt-0.5 text-[11px] text-red-600/80">
                            {new Date(order.cancelledAt).toLocaleString('en-IN')}
                          </div>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="mb-2">
                      <span className="text-xs font-bold text-gray-500 uppercase block mb-1">Status</span>
                      <select
                        value={order.status}
                        onChange={(e) => {
                          const next = e.target.value as OrderStatus;
                          if (next === 'Cancelled') {
                            setCancelTarget(order);
                          } else {
                            void onStatusChange(order.id, next).catch(() => {});
                          }
                        }}
                        className={`text-xs font-bold py-1 px-2 rounded border focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer ${
                          order.status === 'Delivered'
                            ? 'bg-slate-900 text-white border-slate-900'
                            : order.status === 'Cancelled'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-slate-100 text-slate-800 border-slate-300'
                        }`}
                      >
                        <option value="Pending">Pending</option>
                        <option value="Processing">Processing</option>
                        <option value="Shipped">Shipped</option>
                        <option value="Delivered">Delivered</option>
                        <option value="Cancelled">Cancelled</option>
                      </select>
                    </div>
                    {order.status !== 'Cancelled' ? (
                      <div>
                        <span className="text-xs font-bold text-gray-500 uppercase block mb-1">Expected Delivery</span>
                        <input
                          type="date"
                          className="text-xs border border-gray-300 rounded px-2 py-1"
                          value={order.expectedDeliveryDate ? order.expectedDeliveryDate.split('T')[0] : ''}
                          onChange={(e) => {
                            if (e.target.value) onDateChange(order.id, new Date(e.target.value).toISOString());
                          }}
                        />
                      </div>
                    ) : (
                      <div className="text-xs text-red-600 font-semibold">
                        Delivery halted
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex flex-col gap-2">
                      {waDigits && (
                        <a
                          href={`https://wa.me/${waDigits}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-green-600 hover:bg-green-50 px-3 py-1.5 rounded text-xs font-bold border border-green-200 inline-flex items-center justify-center gap-1"
                        >
                          Chat
                        </a>
                      )}
                      <TwoStepConfirmButton
                        label="Delete"
                        confirmLabel="Sure?"
                        cancelLabel="No"
                        busyLabel="Deleting..."
                        wrapperClassName="inline-flex items-center justify-center gap-1"
                        className="w-full text-red-600 hover:bg-red-50 px-3 py-1.5 rounded text-xs font-bold border border-red-200 transition"
                        confirmClassName="flex-1 bg-red-600 hover:bg-red-700 text-white px-2.5 py-1.5 rounded text-xs font-bold transition"
                        cancelClassName="bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-2 py-1.5 rounded text-xs font-bold transition"
                        onConfirm={() => onDeleteOrder(order.id)}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
            {filteredOrders.length === 0 && (
              <tr>
                <td colSpan={4} className="px-6 py-12 text-center text-gray-400">
                  {searchTerm || statusFilter !== 'All'
                    ? 'No orders match the current filter.'
                    : 'No orders yet.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <CancelReasonModal
        isOpen={Boolean(cancelTarget)}
        title={`Cancel Order #${cancelTarget?.id.slice(-6) || ''}`}
        subtitle="Record the reason for cancelling this order. The customer will also see this status and reason."
        reasons={ADMIN_ORDER_CANCEL_REASONS}
        keepLabel="Keep Order"
        confirmLabel="Cancel Order"
        onClose={() => setCancelTarget(null)}
        onConfirm={async (reason) => {
          if (!cancelTarget) return;
          await onStatusChange(cancelTarget.id, 'Cancelled', reason);
        }}
      />
    </div>
  );
};

const InventoryManager: React.FC<{
  products: Product[];
  onUpdate: () => Promise<void>;
  onNotify: (m: string, t: 'success' | 'error') => void;
}> = ({ products, onUpdate, onNotify }) => {
  const [isAdding, setIsAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [addingCatalog, setAddingCatalog] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [currentImageInput, setCurrentImageInput] = useState('');
  const [specsText, setSpecsText] = useState('');
  const missingCatalogCount = dataService.getMissingCatalogCount(products.map((p) => p.id));
  const [formData, setFormData] = useState<Partial<Product>>({
    name: '',
    category: Category.COMPONENT,
    price: 0,
    codFee: 0,
    onlineFee: 0,
    description: '',
    images: [],
    stock: 0,
    specs: [],
  });

  const handleAddImageUrl = () => {
    const trimmed = currentImageInput.trim();
    if (!trimmed) return;
    if (!trimmed.startsWith('https://') && !trimmed.startsWith('http://') && !trimmed.startsWith('/images/')) {
      onNotify('Please enter a valid https://, http://, or /images/ URL', 'error');
      return;
    }
    if (trimmed.length > 2000) {
      onNotify('Image URL is too long (max 2000 characters)', 'error');
      return;
    }
    if ((formData.images?.length || 0) >= 10) {
      onNotify('Maximum 10 images per product', 'error');
      return;
    }
    setFormData((prev) => ({ ...prev, images: [...(prev.images || []), trimmed] }));
    setCurrentImageInput('');
  };

  const handleRemoveImage = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      images: prev.images?.filter((_, i) => i !== index),
    }));
  };

  const resetForm = () => {
    setIsAdding(false);
    setEditId(null);
    setFormData({
      name: '',
      category: Category.COMPONENT,
      price: 0,
      codFee: 0,
      onlineFee: 0,
      description: '',
      images: [],
      stock: 0,
      specs: [],
    });
    setSpecsText('');
    setCurrentImageInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name?.trim() || formData.price === undefined) return;
    setSaving(true);
    try {
      const specs = specsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const product: Product = {
        id: editId || `prod-${Date.now()}`,
        name: formData.name.trim(),
        description: formData.description || '',
        price: Number(formData.price),
        codFee: Number(formData.codFee || 0),
        onlineFee: Number(formData.onlineFee || 0),
        category: (formData.category as Category) || Category.COMPONENT,
        images: formData.images && formData.images.length > 0 ? formData.images : ['/images/electronics_default.jpg'],
        stock: Number(formData.stock || 0),
        specs,
      };
      await dataService.saveProduct(product, Boolean(editId));
      resetForm();
      await onUpdate();
      onNotify(editId ? 'Product updated' : 'Product saved', 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to save product', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (product: Product) => {
    setFormData({ ...product });
    setSpecsText((product.specs || []).join(', '));
    setEditId(product.id);
    setIsAdding(true);
    const formEl = document.getElementById('inventory-form');
    if (formEl) formEl.scrollIntoView({ behavior: 'smooth' });
    else window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id: string) => {
    try {
      await dataService.deleteProduct(id);
      await onUpdate();
      onNotify('Product deleted', 'success');
    } catch (err) {
      console.error(err);
      onNotify('Failed to delete product', 'error');
    }
  };

  const handleAddCatalogPack = async () => {
    setAddingCatalog(true);
    try {
      const added = await dataService.addMissingCatalogProducts(products.map((p) => p.id));
      await onUpdate();
      onNotify(
        added > 0
          ? `Added ${added} new components, projects & tools!`
          : 'All catalog items are already in your store.',
        'success'
      );
    } catch (err) {
      console.error(err);
      onNotify('Failed to add catalog items', 'error');
    } finally {
      setAddingCatalog(false);
    }
  };

  return (
    <div>
      <div className="flex flex-wrap justify-end gap-3 mb-6">
        {missingCatalogCount > 0 && !isAdding && (
          <button
            type="button"
            onClick={handleAddCatalogPack}
            disabled={addingCatalog}
            className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white px-5 py-2.5 rounded-lg transition shadow-sm font-medium flex items-center gap-2"
          >
            {addingCatalog ? 'Adding Items...' : `+ Add ${missingCatalogCount} Catalog Items`}
          </button>
        )}
        <button
          onClick={() => {
            if (isAdding) resetForm();
            else setIsAdding(true);
          }}
          className={`${isAdding ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700'} text-white px-5 py-2.5 rounded-lg transition shadow-sm font-medium flex items-center gap-2`}
        >
          {isAdding ? 'Cancel' : '+ Add Product'}
        </button>
      </div>

      {isAdding && (
        <form id="inventory-form" onSubmit={handleSubmit} className="bg-white p-6 rounded-xl border border-gray-200 shadow-lg mb-8 animate-fade-in relative overflow-hidden">
          <div className={`absolute top-0 left-0 w-1 h-full ${editId ? 'bg-yellow-400' : 'bg-blue-600'}`}></div>
          <h3 className="text-lg font-bold text-gray-800 mb-6">{editId ? 'Edit Product' : 'Add New Product'}</h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Product Name</label>
              <input required maxLength={160} className="input-primary" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} placeholder="e.g. Arduino Uno" />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
              <select className="input-primary" value={formData.category} onChange={(e) => setFormData({ ...formData, category: e.target.value as Category })}>
                {Object.values(Category).map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Stock Quantity</label>
              <input type="number" min={0} className="input-primary" value={formData.stock ?? ''} onChange={(e) => setFormData({ ...formData, stock: parseInt(e.target.value || '0', 10) })} placeholder="0" />
            </div>

            <div className="md:col-span-2 border-t border-gray-100 my-2 pt-4">
              <h4 className="text-sm font-bold text-gray-900 mb-3">Pricing & Fees</h4>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Base Price (₹)</label>
                  <input required type="number" min={0} className="input-primary" value={formData.price ?? ''} onChange={(e) => setFormData({ ...formData, price: parseFloat(e.target.value || '0') })} placeholder="0.00" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">COD Fee (₹)</label>
                  <input type="number" min={0} className="input-primary" value={formData.codFee ?? ''} onChange={(e) => setFormData({ ...formData, codFee: parseFloat(e.target.value || '0') })} placeholder="Optional fee" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-500 mb-1 uppercase">Online Fee (₹)</label>
                  <input type="number" className="input-primary" value={formData.onlineFee ?? ''} onChange={(e) => setFormData({ ...formData, onlineFee: parseFloat(e.target.value || '0') })} placeholder="Optional fee" />
                </div>
              </div>
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-2">Product Image URLs (up to 10)</label>
              <div className="flex gap-2 mb-4">
                <input
                  className="input-primary py-1.5"
                  value={currentImageInput}
                  onChange={(e) => setCurrentImageInput(e.target.value)}
                  placeholder="https://example.com/image.jpg"
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddImageUrl())}
                />
                <button type="button" onClick={handleAddImageUrl} className="bg-slate-900 text-white px-4 rounded-lg font-bold hover:bg-slate-800 transition">
                  Add
                </button>
              </div>

              {formData.images && formData.images.length > 0 ? (
                <div className="grid grid-cols-4 md:grid-cols-6 gap-3">
                  {formData.images.map((img, idx) => (
                    <div key={idx} className="relative group aspect-square rounded-lg border border-gray-200 overflow-hidden bg-gray-50">
                      <img src={img} alt={formData.name || 'Product image preview'} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        className="absolute top-1 right-1 bg-red-500 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 transition shadow-sm hover:bg-red-600"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-4 bg-gray-50 rounded-lg border border-dashed border-gray-200 text-gray-400 text-sm">
                  No images added yet (the default studio product photo will be used if left empty).
                </div>
              )}
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Specifications (comma separated)</label>
              <input className="input-primary" value={specsText} onChange={(e) => setSpecsText(e.target.value)} placeholder="e.g. ATmega328P, 5V Operating Voltage, 14 Digital Pins" />
            </div>

            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <textarea maxLength={2000} className="input-primary" rows={3} value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} placeholder="Product details..." />
            </div>
          </div>
          <button type="submit" disabled={saving} className={`w-full btn-primary disabled:opacity-50 ${editId ? 'bg-yellow-500 hover:bg-yellow-600 text-black' : ''}`}>
            {saving ? 'Saving...' : editId ? 'Update Product' : 'Save Product'}
          </button>
        </form>
      )}

      {products.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-200 text-gray-500">
          No products in the database yet. Add one above or click &ldquo;Load Starter Catalog &amp; Ads&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-6">
          {products.map((p) => (
            <div key={p.id} className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex gap-4 hover:shadow-md transition group">
              <img src={p.images[0]} alt={p.name} referrerPolicy="no-referrer" className="w-20 h-20 md:w-24 md:h-24 object-cover rounded-lg bg-gray-50 border border-gray-100" />
              <div className="flex-1 flex flex-col justify-between">
                <div>
                  <h4 className="font-bold text-gray-800 line-clamp-1 text-sm md:text-base">{p.name}</h4>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-sm font-semibold text-slate-900">₹{p.price}</span>
                    <span className="text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded-full whitespace-nowrap">{p.stock} in stock</span>
                  </div>
                  {(p.codFee || 0) > 0 && <div className="text-xs text-orange-600 mt-1">+₹{p.codFee} COD Fee</div>}
                  {p.images.length > 1 && <div className="text-xs text-blue-600 mt-1 font-medium">{p.images.length} images</div>}
                </div>

                <div className="flex items-center gap-2 mt-2">
                  <button onClick={() => handleEdit(p)} className="flex-1 bg-blue-50 text-blue-600 hover:bg-blue-100 text-xs font-bold py-1.5 rounded transition">
                    Edit
                  </button>
                  <TwoStepConfirmButton
                    label="Delete"
                    confirmLabel="Sure?"
                    cancelLabel="No"
                    busyLabel="Deleting..."
                    wrapperClassName="flex-1 inline-flex items-center gap-1"
                    className="flex-1 bg-red-50 text-red-600 hover:bg-red-100 text-xs font-bold py-1.5 rounded transition"
                    confirmClassName="flex-1 bg-red-600 hover:bg-red-700 text-white text-xs font-bold py-1.5 rounded transition"
                    cancelClassName="bg-red-50 border border-red-200 hover:bg-red-100 text-red-700 text-xs font-bold py-1.5 px-2 rounded transition"
                    onConfirm={() => handleDelete(p.id)}
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
