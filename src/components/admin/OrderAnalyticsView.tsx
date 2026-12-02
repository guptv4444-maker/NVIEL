import React, { useState, useEffect } from 'react';
import {
  Search,
  AlertCircle,
  CheckCircle2,
  Truck,
  MapPin,
  FileSpreadsheet,
  FileText,
  Navigation,
  Package,
  KeyRound,
  ChevronDown,
  ChevronUp,
  Loader2,
  ShieldCheck
} from 'lucide-react';
import {
  AdminOrderListItem,
  AdminAuthProfile,
  CustomRequest,
  DeliveryPartnerProfile,
  DeliveryLifecycleStatus
} from '../../types';
import { fetchAdminOrders, exportAdminDataset } from '../../lib/adminService';
import {
  fetchRoleShipments,
  fetchDeliveryPartners,
  bookLogisticsShipment,
  advanceLogisticsShipment
} from '../../lib/firestoreRequests';
import { getDeliveryStatusMeta } from '../../utils/logisticsDispatcher';
import { appToast } from '../../utils/appDialogs';
import { WaybillLabelModal } from '../WaybillLabelModal';

interface OrderAnalyticsViewProps {
  authProfile: AdminAuthProfile | null;
}

export const OrderAnalyticsView: React.FC<OrderAnalyticsViewProps> = ({ authProfile }) => {
  const [orders, setOrders] = useState<AdminOrderListItem[]>([]);
  const [shipmentsById, setShipmentsById] = useState<Record<string, CustomRequest>>({});
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');

  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const [partnersCache, setPartnersCache] = useState<Record<string, DeliveryPartnerProfile[]>>({});
  const [selectedPartnerByOrder, setSelectedPartnerByOrder] = useState<Record<string, string>>({});
  const [hubLocationInput, setHubLocationInput] = useState<Record<string, string>>({});
  const [otpInput, setOtpInput] = useState<Record<string, string>>({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [waybillOrder, setWaybillOrder] = useState<CustomRequest | null>(null);

  const isFounder = authProfile?.role === 'FOUNDER';

  const loadOrders = async () => {
    if (!authProfile?.email) return;
    setLoading(true);
    try {
      const [data, liveShipments] = await Promise.all([
        fetchAdminOrders(authProfile.email, {
          search: searchQuery,
          status: selectedStatus,
          category: selectedCategory
        }),
        fetchRoleShipments()
      ]);
      setOrders(data);
      const map: Record<string, CustomRequest> = {};
      liveShipments.forEach((s) => {
        if (s?.id) map[s.id] = s;
      });
      setShipmentsById(map);
    } catch (err) {
      console.error('Error fetching orders:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [authProfile?.email, searchQuery, selectedStatus, selectedCategory]);

  const handleToggleLogistics = async (order: AdminOrderListItem) => {
    const id = order.orderId;
    if (expandedOrderId === id) {
      setExpandedOrderId(null);
      return;
    }
    setExpandedOrderId(id);

    if (!partnersCache[id]) {
      const res = await fetchDeliveryPartners({
        senderCity: order.creatorCity,
        recipientCity: order.customerCity,
        category: order.category
      });
      if (res?.partners) {
        setPartnersCache((prev) => ({ ...prev, [id]: res.partners }));
        if (res.partners[0]) {
          setSelectedPartnerByOrder((prev) => ({ ...prev, [id]: prev[id] || res.partners[0].name }));
        }
      }
    }
  };

  const handleBookCourier = async (order: AdminOrderListItem) => {
    const partner = selectedPartnerByOrder[order.orderId];
    setBusyOrderId(order.orderId);
    try {
      const res = await bookLogisticsShipment({
        requestId: order.orderId,
        partner,
        senderCity: order.creatorCity,
        recipientCity: order.customerCity
      });
      if (res.success && res.request) {
        appToast.success(
          `Assigned ${res.request.deliveryLogistics?.partner} · AWB ${res.request.deliveryLogistics?.trackingNumber}`
        );
        setShipmentsById((prev) => ({ ...prev, [order.orderId]: res.request! }));
        await loadOrders();
      } else {
        appToast.error(res.error || 'Could not assign delivery partner.');
      }
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleAdvanceStatus = async (
    orderId: string,
    status: DeliveryLifecycleStatus,
    useAdminOverride = false
  ) => {
    setBusyOrderId(orderId);
    try {
      const res = await advanceLogisticsShipment(orderId, {
        status,
        otp: otpInput[orderId],
        location: hubLocationInput[orderId],
        adminOverride: useAdminOverride
      });
      if (res.success && res.request) {
        appToast.success(`Updated delivery to ${getDeliveryStatusMeta(status).labelEn}`);
        setOtpInput((prev) => ({ ...prev, [orderId]: '' }));
        setHubLocationInput((prev) => ({ ...prev, [orderId]: '' }));
        setShipmentsById((prev) => ({ ...prev, [orderId]: res.request! }));
        await loadOrders();
      } else {
        appToast.error(res.error || 'Failed to advance delivery milestone.');
      }
    } finally {
      setBusyOrderId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="font-serif font-bold text-lg text-stone-900 dark:text-stone-100">
              Order Fulfillment & Delivery Partner Operations
            </h2>
            <span className="text-xs font-mono px-2 py-0.5 bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 rounded font-semibold tabular-nums">
              {orders.length} Orders
            </span>
          </div>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
            {isFounder
              ? 'Complete pickup-to-delivery courier dispatch, live hub milestones, escrow settlements & exports'
              : 'Assign verified delivery partners, verify studio pickups, and monitor courier hand-offs'}
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <button
            onClick={() => exportAdminDataset(authProfile?.email || '', 'orders', 'excel', authProfile)}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 rounded-xl transition shadow-xs cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export Excel</span>
          </button>
          <button
            onClick={() => exportAdminDataset(authProfile?.email || '', 'orders', 'pdf', authProfile)}
            className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-bold text-white bg-stone-800 hover:bg-stone-900 rounded-xl transition shadow-xs cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order ID, customer, creator..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />
        </div>

        <div>
          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none"
          >
            <option value="all">All Order Stages</option>
            <option value="IN_PRODUCTION">In Production</option>
            <option value="SHIPPED">Shipped / In Transit</option>
            <option value="DELIVERED">Delivered</option>
            <option value="COMPLETED">Completed</option>
            <option value="DISPUTED">Disputed / Under Review</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>

        <div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none"
          >
            <option value="all">All Categories</option>
            <option value="Leather Bags & Goods">Leather Bags & Goods</option>
            <option value="Personalized Clothing">Personalized Clothing</option>
            <option value="Resin Art">Resin Art</option>
            <option value="Woven & Handloomed Bags">Woven & Handloomed Bags</option>
            <option value="Personalized Phone Cases">Personalized Phone Cases</option>
            <option value="Handmade Crafts">Handmade Crafts</option>
          </select>
        </div>
      </div>

      {/* Orders Operational Cards */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-white dark:bg-stone-800 p-8 rounded-2xl border border-stone-200 dark:border-stone-700 text-center text-xs text-stone-500">
            Loading order fulfillment data...
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-white dark:bg-stone-800 p-8 rounded-2xl border border-stone-200 dark:border-stone-700 text-center text-xs text-stone-500">
            No orders found matching the filter criteria.
          </div>
        ) : (
          orders.map((order) => {
            const liveReq = shipmentsById[order.orderId];
            const logistics = liveReq?.deliveryLogistics;
            const stageMeta = getDeliveryStatusMeta(logistics?.currentStatus);
            const isExpanded = expandedOrderId === order.orderId;
            const isBusy = busyOrderId === order.orderId;

            return (
              <div
                key={order.id}
                className={`p-4 sm:p-5 rounded-2xl bg-white dark:bg-stone-800 border transition shadow-xs space-y-4 ${
                  order.orderStatus === 'DISPUTED'
                    ? 'border-red-300 dark:border-red-900 bg-red-50/20 dark:bg-red-950/10'
                    : order.orderStatus === 'COMPLETED'
                    ? 'border-emerald-200 dark:border-emerald-900/40'
                    : 'border-stone-200 dark:border-stone-700'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                  {/* Main Order Details */}
                  <div className="space-y-2.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-stone-900 dark:text-stone-100 bg-stone-100 dark:bg-stone-700 px-2 py-0.5 rounded tabular-nums">
                        {order.orderId}
                      </span>
                      <span className="text-stone-400">·</span>
                      <span className="font-semibold text-stone-700 dark:text-stone-300">{order.category}</span>
                      <span className="text-stone-400">·</span>
                      <span
                        className={`font-bold ${
                          order.orderStatus === 'COMPLETED'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : order.orderStatus === 'SHIPPED' || order.orderStatus === 'DELIVERED'
                            ? 'text-sky-700 dark:text-sky-400'
                            : order.orderStatus === 'IN_PRODUCTION'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {order.orderStatus.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <h3 className="font-serif font-bold text-stone-900 dark:text-stone-100 text-sm sm:text-base">
                      {order.orderTitle}
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-stone-600 dark:text-stone-400 bg-stone-50 dark:bg-stone-900/50 p-3 rounded-xl border border-stone-200/70 dark:border-stone-700/60">
                      <div>
                        <span className="text-stone-400 text-[10px] uppercase font-semibold block">Recipient Customer</span>
                        <strong className="text-stone-900 dark:text-stone-100">{order.customerName}</strong> · {order.customerCity}
                      </div>
                      <div>
                        <span className="text-stone-400 text-[10px] uppercase font-semibold block">Creator Workshop</span>
                        <strong className="text-stone-900 dark:text-stone-100">{order.creatorName}</strong> · {order.creatorCity}
                      </div>
                    </div>

                    {/* Live Courier & Pickup Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                      <div className="flex flex-wrap items-center gap-2 text-stone-700 dark:text-stone-300">
                        <Truck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                        <span className="font-semibold">
                          {logistics ? stageMeta.labelEn : order.deliveryStatus}
                        </span>
                        {(logistics?.partner || order.deliveryPartner) && (
                          <>
                            <span className="text-stone-400">·</span>
                            <span className="font-medium">{logistics?.partner || order.deliveryPartner}</span>
                          </>
                        )}
                        {(logistics?.trackingNumber || order.trackingNumber) && (
                          <>
                            <span className="text-stone-400">·</span>
                            <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
                              {logistics?.trackingNumber || order.trackingNumber}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {liveReq?.deliveryLogistics && (
                          <button
                            type="button"
                            onClick={() => setWaybillOrder(liveReq)}
                            className="px-2.5 py-1 rounded-lg border border-stone-300 dark:border-stone-600 text-[11px] font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-700 cursor-pointer"
                          >
                            Waybill
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleLogistics(order)}
                          className="px-3 py-1.5 rounded-lg bg-teal-900 hover:bg-teal-800 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Navigation className="w-3 h-3 text-amber-400" />
                          <span>{isExpanded ? 'Hide Dispatch' : 'Manage Delivery'}</span>
                          {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        </button>
                      </div>
                    </div>

                    {order.disputeReason && (
                      <div className="flex items-start space-x-2 text-xs bg-red-100/70 dark:bg-red-950/40 text-red-900 dark:text-red-200 p-2.5 rounded-xl border border-red-300 dark:border-red-800">
                        <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                        <div>
                          <strong>Dispute Flag:</strong> {order.disputeReason}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Right Side: Financial Breakdown (Founder Only) vs Operational Date */}
                  <div className="text-right shrink-0 lg:ml-4 space-y-1">
                    {isFounder && order.grossAmountRupees ? (
                      <div className="bg-amber-50/70 dark:bg-amber-950/30 p-3 rounded-xl border border-amber-200 dark:border-amber-800/60 text-right space-y-1">
                        <div className="text-[10px] uppercase font-bold text-amber-800 dark:text-amber-300 tracking-wider">
                          Escrow Breakdown
                        </div>
                        <div className="text-base font-bold font-mono text-stone-900 dark:text-stone-100 tabular-nums">
                          ₹{order.grossAmountRupees.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[11px] text-stone-600 dark:text-stone-400 font-mono tabular-nums">
                          Fee 5%: <span className="font-bold text-amber-600 dark:text-amber-400">₹{order.platformFeeRupees}</span>
                        </div>
                        <div className="text-[11px] text-stone-600 dark:text-stone-400 font-mono tabular-nums">
                          Creator 95%: <span className="font-bold text-teal-600 dark:text-teal-400">₹{order.creatorPayoutRupees}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-stone-400 font-mono tabular-nums">
                        SLA: {order.productionDays} days
                      </div>
                    )}

                    <div className="text-[11px] text-stone-400 pt-1 font-mono tabular-nums">
                      {new Date(order.createdAt).toLocaleDateString('en-IN')}
                    </div>
                  </div>
                </div>

                {/* EXPANDED DELIVERY PARTNER & HUB DISPATCH CONSOLE */}
                {isExpanded && (
                  <div className="pt-3 border-t border-stone-200 dark:border-stone-700 space-y-3">
                    {!logistics ? (
                      <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200 dark:border-stone-700 space-y-3">
                        <div className="flex items-center justify-between text-xs font-bold text-stone-800 dark:text-stone-200">
                          <span className="flex items-center gap-1.5">
                            <Package className="w-4 h-4 text-amber-500" />
                            Assign Delivery Partner for Studio Pickup ({order.creatorCity} -&gt; {order.customerCity})
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={selectedPartnerByOrder[order.orderId] || ''}
                            onChange={(e) =>
                              setSelectedPartnerByOrder((prev) => ({
                                ...prev,
                                [order.orderId]: e.target.value
                              }))
                            }
                            className="flex-1 min-w-[220px] px-3 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-600 text-xs font-semibold outline-none"
                          >
                            {(partnersCache[order.orderId] || []).map((p) => (
                              <option key={p.id} value={p.name}>
                                {p.displayName} · ₹{p.baseCostRupees} · {p.etaLabel}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleBookCourier(order)}
                            className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-teal-950 text-xs font-bold cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
                          >
                            {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                            <span>Book Studio Pickup & AWB</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200 dark:border-stone-700 space-y-3 text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <span className="text-[10px] uppercase font-bold text-stone-400 block">Partner Captain</span>
                            <span className="font-bold text-stone-900 dark:text-stone-100">
                              {logistics.riderName || logistics.partner}
                            </span>
                            <div className="text-[11px] text-stone-500 font-mono">
                              {logistics.vehicleNumber || logistics.serviceLevel}
                            </div>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase font-bold text-stone-400 block">Security OTPs</span>
                            <div className="font-mono text-[11px] tabular-nums space-x-2">
                              {logistics.pickupOtp && (
                                <span className="text-amber-700 dark:text-amber-400 font-bold">
                                  Pickup: {logistics.pickupOtp}
                                </span>
                              )}
                              {logistics.otpForDelivery && (
                                <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                                  Delivery: {logistics.otpForDelivery}
                                </span>
                              )}
                            </div>
                          </div>
                          <div>
                            <span className="text-[10px] uppercase font-bold text-stone-400 block">Live Checkpoint</span>
                            <span className="text-[11px] text-stone-700 dark:text-stone-300 flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                              <span className="truncate">{logistics.liveLocation?.address || stageMeta.labelEn}</span>
                            </span>
                          </div>
                        </div>

                        {/* Stage Progression Controls */}
                        {logistics.currentStatus !== 'delivered' && (
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-200 dark:border-stone-700">
                            <input
                              type="text"
                              value={hubLocationInput[order.orderId] || ''}
                              onChange={(e) =>
                                setHubLocationInput((prev) => ({
                                  ...prev,
                                  [order.orderId]: e.target.value
                                }))
                              }
                              placeholder="Hub / city checkpoint (optional)"
                              className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-600 text-xs outline-none w-52"
                            />
                            <input
                              type="text"
                              inputMode="numeric"
                              maxLength={4}
                              value={otpInput[order.orderId] || ''}
                              onChange={(e) =>
                                setOtpInput((prev) => ({
                                  ...prev,
                                  [order.orderId]: e.target.value.replace(/\D/g, '').slice(0, 4)
                                }))
                              }
                              placeholder="4-digit PIN/OTP"
                              className="px-3 py-1.5 rounded-lg bg-white dark:bg-stone-800 border border-stone-300 dark:border-stone-600 text-xs font-mono font-bold tabular-nums outline-none w-36"
                            />

                            {(logistics.currentStatus === 'pickup_scheduled' || logistics.currentStatus === 'partner_assigned' || logistics.currentStatus === 'dispatched') && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleAdvanceStatus(order.orderId, 'en_route_pickup')}
                                className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold cursor-pointer"
                              >
                                Mark En Route Pickup
                              </button>
                            )}

                            {!logistics.pickupVerified && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleAdvanceStatus(order.orderId, 'picked_up', !otpInput[order.orderId])}
                                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-teal-950 font-bold cursor-pointer flex items-center gap-1"
                              >
                                <KeyRound className="w-3 h-3" />
                                <span>{otpInput[order.orderId] ? 'Verify Pickup (PIN)' : 'Confirm Pickup (Ops)'}</span>
                              </button>
                            )}

                            {logistics.pickupVerified && logistics.currentStatus !== 'out_for_delivery' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleAdvanceStatus(order.orderId, 'in_transit')}
                                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-bold cursor-pointer"
                              >
                                Log Hub Transit Scan
                              </button>
                            )}

                            {(logistics.pickupVerified || logistics.currentStatus === 'in_transit') && logistics.currentStatus !== 'out_for_delivery' && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleAdvanceStatus(order.orderId, 'out_for_delivery')}
                                className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white font-bold cursor-pointer"
                              >
                                Mark Out for Delivery
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isBusy || !otpInput[order.orderId] || otpInput[order.orderId].length !== 4}
                              onClick={() => handleAdvanceStatus(order.orderId, 'delivered')}
                              className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Complete Delivery (OTP)</span>
                            </button>
                          </div>
                        )}

                        {logistics.currentStatus === 'delivered' && (
                          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-semibold pt-1">
                            <ShieldCheck className="w-4 h-4" />
                            <span>Delivered & verified via doorstep OTP custody.</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {waybillOrder && (
        <WaybillLabelModal
          isOpen={Boolean(waybillOrder)}
          request={waybillOrder}
          onClose={() => setWaybillOrder(null)}
        />
      )}
    </div>
  );
};
