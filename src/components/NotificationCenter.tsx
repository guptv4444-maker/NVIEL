import React, { useState, useEffect, useMemo } from 'react';
import { AppNotification, UserRole, SmsMessageLog, CustomRequest, CreatorType } from '../types';
import { useBackButton } from '../utils/useBackButton';
import {
  requestPhoneNotificationPermission,
  getNotificationPermissionState,
  sendPhoneSystemNotification,
  playNotificationChime,
  getNotificationSoundEnabled,
  setNotificationSoundEnabled,
  formatRelativeNotificationTime
} from '../utils/phoneNotifier';
import {
  getEmailPreferences,
  saveEmailPreferences,
  getEmailDispatchLogs,
  sendEmailNotification,
  EmailLogEntry,
  EmailPreferences
} from '../utils/emailNotifier';
import { getSavedSmsLogs } from '../utils/smsGateway';
import {
  fetchNotificationsBootstrap,
  saveNotificationPreferencesSync,
  NotificationCapabilities
} from '../lib/firestoreRequests';
import {
  Bell,
  Check,
  CheckCheck,
  Clock,
  ShieldCheck,
  Sparkles,
  Truck,
  CheckCircle2,
  ChevronRight,
  X,
  Mail,
  Send,
  Eye,
  Settings,
  AlertCircle,
  FileText,
  Smartphone,
  Volume2,
  VolumeX,
  Radio,
  ExternalLink,
  Lock,
  MessageSquare,
  Trash2,
  Tag
} from 'lucide-react';

interface NotificationCenterProps {
  notifications: AppNotification[];
  requests?: CustomRequest[];
  userRole: UserRole;
  currentCreatorId?: string;
  userEmail?: string;
  userName?: string;
  currentUser?: { id?: string; name?: string; email?: string; role?: UserRole; creatorType?: CreatorType } | null;
  onOpenAuthModal?: () => void;
  onMarkAsRead: (id: string) => void;
  onMarkAllAsRead: () => void;
  onDismissNotification?: (id: string) => void;
  onSelectNotification?: (notification: AppNotification) => void;
  onOpenUpdateModal?: () => void;
  onOpenSmsPushDrawer?: () => void;
}

type CategoryFilter = 'all' | 'unread' | 'orders' | 'payments';

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  notifications,
  requests = [],
  userRole,
  currentCreatorId,
  userEmail,
  userName,
  currentUser,
  onOpenAuthModal,
  onMarkAsRead,
  onMarkAllAsRead,
  onDismissNotification,
  onSelectNotification,
  onOpenSmsPushDrawer
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'in_app' | 'sms_push' | 'email_logs' | 'email_settings'>('in_app');
  const [activeFilter, setActiveFilter] = useState<CategoryFilter>('all');
  const [permissionState, setPermissionState] = useState<'granted' | 'denied' | 'default' | 'unsupported'>(() =>
    getNotificationPermissionState()
  );
  const [pushPromptDismissed, setPushPromptDismissed] = useState(false);
  const [permissionNotice, setPermissionNotice] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => getNotificationSoundEnabled());
  const [capabilities, setCapabilities] = useState<NotificationCapabilities>({
    emailConfigured: false,
    smsConfigured: false
  });
  const [isSavingPrefs, setIsSavingPrefs] = useState(false);

  useBackButton(isOpen, () => setIsOpen(false), 'notificationCenterDrawer');

  const [smsLogs, setSmsLogs] = useState<SmsMessageLog[]>([]);
  const [emailLogs, setEmailLogs] = useState<EmailLogEntry[]>([]);
  const [emailPrefs, setEmailPrefs] = useState<EmailPreferences>(() => getEmailPreferences(userEmail));
  const [previewEmail, setPreviewEmail] = useState<EmailLogEntry | null>(null);
  const [settingsNotice, setSettingsNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  useEffect(() => {
    setPermissionState(getNotificationPermissionState());
    if (isOpen) {
      setSmsLogs(getSavedSmsLogs());
      setEmailLogs(getEmailDispatchLogs());
      setEmailPrefs(getEmailPreferences(userEmail));
      setSoundEnabled(getNotificationSoundEnabled());
      setPermissionNotice(null);

      if (currentUser) {
        fetchNotificationsBootstrap().then((res) => {
          if (res.success) {
            if (res.capabilities) setCapabilities(res.capabilities);
            if (res.preferences) {
              const p = res.preferences;
              setSoundEnabled(p.soundEnabled);
              setNotificationSoundEnabled(p.soundEnabled);
              setEmailPrefs((prev) => {
                const merged: EmailPreferences = {
                  ...prev,
                  enabled: p.emailEnabled,
                  newOrderAlerts: p.newOrderAlerts,
                  chatOffers: p.chatOffers,
                  escrowUpdates: p.escrowUpdates,
                  orderTracking: p.orderTracking,
                  targetEmail: p.targetEmail || prev.targetEmail || userEmail || ''
                };
                saveEmailPreferences(merged);
                return merged;
              });
            }
          }
        });
      }
    }

    const handleSmsEvent = () => setSmsLogs(getSavedSmsLogs());
    if (typeof window !== 'undefined') {
      window.addEventListener('nviel_sms_received', handleSmsEvent);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('nviel_sms_received', handleSmsEvent);
      }
    };
  }, [isOpen, userEmail, currentUser]);

  // Strict Privacy: Filter notifications strictly for the authenticated logged-in account
  const relevantNotifications = useMemo(() => {
    if (!currentUser) return [];

    const isCustomer = currentUser.role === 'customer';
    const isCreator = currentUser.role === 'creator';
    const userEmailLower = currentUser.email?.trim().toLowerCase();
    const userId = currentUser.id;
    const effectiveCreatorId = currentCreatorId || (isCreator ? currentUser.id : undefined);
    const creatorType = currentUser.creatorType;
    const seenSystemKeys = new Set<string>();

    return notifications.filter((n) => {
      if (!n) return false;

      if (n.type === 'system') {
        const key = (n.title || '').trim().toLowerCase();
        if (seenSystemKeys.has(key)) return false;
        seenSystemKeys.add(key);
        return true;
      }

      if (isCustomer && n.recipientRole === 'creator') return false;
      if (isCreator && n.recipientRole === 'customer') return false;

      const notifRecipientId = n.recipientId?.trim();
      const notifRecipientEmail = n.recipientEmail?.trim().toLowerCase();

      let hasExplicitRecipient = false;
      let directRecipientMatches = false;

      if (notifRecipientId || notifRecipientEmail) {
        hasExplicitRecipient = true;
        if (isCustomer) {
          const matchId =
            notifRecipientId &&
            (notifRecipientId === userId ||
              (userEmailLower && notifRecipientId.toLowerCase() === userEmailLower));
          const matchEmail = Boolean(notifRecipientEmail && userEmailLower && notifRecipientEmail === userEmailLower);
          if (matchId || matchEmail) directRecipientMatches = true;
        } else if (isCreator) {
          const matchId =
            notifRecipientId &&
            (notifRecipientId === effectiveCreatorId ||
              notifRecipientId === userId ||
              (userEmailLower && notifRecipientId.toLowerCase() === userEmailLower));
          const matchEmail = Boolean(notifRecipientEmail && userEmailLower && notifRecipientEmail === userEmailLower);
          if (matchId || matchEmail) directRecipientMatches = true;
        }
      }

      if (hasExplicitRecipient && !directRecipientMatches) return false;

      if (isCreator && n.recipientType && creatorType && n.recipientType !== creatorType) {
        return false;
      }

      if (n.requestId && requests && requests.length > 0) {
        const req = requests.find((r) => r.id === n.requestId);
        if (req) {
          if (isCustomer) {
            const isMyRequest =
              (userId && req.customerId === userId) ||
              (userEmailLower && req.customerEmail?.toLowerCase() === userEmailLower) ||
              (currentUser.name && req.customerName?.toLowerCase() === currentUser.name.toLowerCase());
            if (!isMyRequest) return false;
          } else if (isCreator) {
            const isAssignedToMe = effectiveCreatorId && req.currentAssignedCreatorId === effectiveCreatorId;
            const hasMyBid = req.bids?.some(
              (b) =>
                (effectiveCreatorId && b.creatorId === effectiveCreatorId) ||
                (userEmailLower && b.creatorEmail?.toLowerCase() === userEmailLower)
            );
            if (!isAssignedToMe && !hasMyBid) return false;
          }
        } else if (!directRecipientMatches) {
          return false;
        }
      }

      if (!hasExplicitRecipient && !n.requestId) return false;
      return true;
    });
  }, [notifications, currentUser, currentCreatorId, requests]);

  const unreadCount = currentUser ? relevantNotifications.filter((n) => !n.read).length : 0;

  const displayList = useMemo(() => {
    switch (activeFilter) {
      case 'unread':
        return relevantNotifications.filter((n) => !n.read);
      case 'orders':
        return relevantNotifications.filter((n) =>
          [
            'new_automated_request',
            'incoming_direct_request',
            'request_declined_rerouted',
            'request_auto_forwarded',
            'proposal_accepted',
            'bid_received',
            'order_status_update',
            'slot_booked',
            'direct_message',
            'bid',
            'order'
          ].includes(n.type)
        );
      case 'payments':
        return relevantNotifications.filter((n) => n.type === 'payment_escrow_secured');
      default:
        return relevantNotifications;
    }
  }, [relevantNotifications, activeFilter]);

  const userRelevantSmsLogs = useMemo(() => {
    if (!currentUser) return [];
    const userNameLower = currentUser.name?.trim().toLowerCase();
    return smsLogs.filter((log) => {
      if (userNameLower && log.recipientName && log.recipientName.trim().toLowerCase() === userNameLower) {
        return true;
      }
      if (currentUser.role === log.recipientRole && userNameLower && log.recipientName) {
        return log.recipientName.trim().toLowerCase() === userNameLower;
      }
      return false;
    });
  }, [smsLogs, currentUser]);

  const userRelevantEmailLogs = useMemo(() => {
    if (!currentUser?.email) return [];
    const userEmailLower = currentUser.email.trim().toLowerCase();
    return emailLogs.filter((log) => log.recipientEmail?.trim().toLowerCase() === userEmailLower);
  }, [emailLogs, currentUser]);

  const getNotificationIcon = (type: AppNotification['type']) => {
    switch (type) {
      case 'new_automated_request':
      case 'incoming_direct_request':
        return <Clock className="w-4 h-4 text-amber-500" />;
      case 'proposal_accepted':
        return <CheckCircle2 className="w-4 h-4 text-emerald-500" />;
      case 'bid_received':
      case 'bid':
        return <Tag className="w-4 h-4 text-teal-600 dark:text-cyan-400" />;
      case 'payment_escrow_secured':
        return <ShieldCheck className="w-4 h-4 text-emerald-600" />;
      case 'order_status_update':
      case 'order':
        return <Truck className="w-4 h-4 text-indigo-500" />;
      case 'direct_message':
        return <MessageSquare className="w-4 h-4 text-sky-500" />;
      case 'slot_booked':
        return <Sparkles className="w-4 h-4 text-amber-500" />;
      case 'request_declined_rerouted':
      case 'request_auto_forwarded':
        return <Radio className="w-4 h-4 text-orange-500" />;
      default:
        return <Bell className="w-4 h-4 text-slate-400" />;
    }
  };

  const handleEnableDevicePush = async () => {
    setPermissionNotice(null);
    const res = await requestPhoneNotificationPermission();
    setPermissionState(res);
    if (res === 'granted') {
      await saveNotificationPreferencesSync({ pushEnabled: true });
      sendPhoneSystemNotification(
        'Notifications Enabled',
        'You will now receive instant alerts for orders, quotes, and escrow updates.',
        { tag: 'nviel-push-enabled' }
      );
    } else if (res === 'denied') {
      setPermissionNotice(
        'Notifications are blocked in your browser. Tap the lock/settings icon in the address bar and set Notifications to Allow.'
      );
    } else if (res === 'unsupported') {
      setPermissionNotice(
        'Device notifications are not supported in this browser view. Open the app in Chrome or install as a PWA to enable.'
      );
    }
  };

  const handleToggleSound = async () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    setNotificationSoundEnabled(next);
    if (next) playNotificationChime();
    await saveNotificationPreferencesSync({ soundEnabled: next });
  };

  const handleSavePrefs = async (updated: EmailPreferences) => {
    setIsSavingPrefs(true);
    setEmailPrefs(updated);
    saveEmailPreferences(updated);
    await saveNotificationPreferencesSync({
      pushEnabled: permissionState === 'granted',
      soundEnabled,
      emailEnabled: updated.enabled,
      newOrderAlerts: updated.newOrderAlerts,
      chatOffers: updated.chatOffers,
      escrowUpdates: updated.escrowUpdates,
      orderTracking: updated.orderTracking,
      targetEmail: updated.targetEmail
    });
    setIsSavingPrefs(false);
    setSettingsNotice({ type: 'success', text: 'Notification preferences saved.' });
    setTimeout(() => setSettingsNotice(null), 3500);
  };

  const handleSendTestEmail = async () => {
    const target = emailPrefs.targetEmail || userEmail || '';
    if (!target) {
      setSettingsNotice({ type: 'error', text: 'Enter a valid email address in Settings first.' });
      setTimeout(() => setSettingsNotice(null), 4000);
      return;
    }
    setSettingsNotice({ type: 'info', text: 'Sending test email...' });
    const result = await sendEmailNotification({
      recipientEmail: target,
      recipientName: userName || 'NVIEL Member',
      recipientRole: userRole === 'creator' ? 'creator' : 'customer',
      type: 'security_alert',
      subject: `[NVIEL] Notification Channel Check`,
      title: `Email Notifications Verified`,
      bodyText: `This confirms ${target} is configured for NVIEL order, bid, and escrow alerts.`,
      keyDetails: [
        { label: 'Account Role', value: userRole === 'creator' ? 'Creator Studio' : 'Customer' },
        { label: 'Recipient', value: target }
      ],
      actionLabel: 'Open Nviel',
      actionUrl: '#'
    });

    setEmailLogs(getEmailDispatchLogs());
    if (result.success) {
      setSettingsNotice({ type: 'success', text: `Test email sent (Ref: ${result.dispatchId}).` });
    } else {
      setSettingsNotice({
        type: 'error',
        text: result.error || 'SMTP service is not configured on this server.'
      });
    }
    setTimeout(() => setSettingsNotice(null), 5000);
  };

  return (
    <div className="relative">
      {/* Bell Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ''}`}
        className="relative p-2.5 rounded-xl bg-slate-100 dark:bg-[#0E1A38] hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 transition-colors border border-slate-200/80 dark:border-cyan-500/30 active:scale-95 flex items-center gap-1.5 cursor-pointer shadow-2xs"
        title="Notifications"
      >
        <Bell className="w-4 h-4 sm:w-5 sm:h-5 text-slate-800 dark:text-cyan-300" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 bg-teal-600 dark:bg-cyan-500 text-white dark:text-slate-950 text-[10px] font-black rounded-full flex items-center justify-center border-2 border-white dark:border-[#0A1227] shadow-xs">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Popover Drawer */}
      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-slate-950/50 dark:bg-black/75 backdrop-blur-xs transition-opacity"
            onClick={() => setIsOpen(false)}
          />

          <div className="fixed inset-x-2 sm:inset-x-4 top-14 sm:top-16 md:absolute md:top-full md:right-0 md:inset-auto md:mt-2 w-auto md:w-[430px] max-w-lg md:max-w-none mx-auto md:mx-0 max-h-[calc(100dvh-4.5rem)] md:max-h-[620px] bg-white dark:bg-[#0E1A38] rounded-2xl shadow-2xl border border-slate-200/90 dark:border-cyan-500/30 z-50 overflow-hidden flex flex-col animate-in fade-in slide-in-from-top-2 duration-150">
            {/* Header */}
            <div className="bg-slate-900 dark:bg-[#0A1227] text-white px-4 py-3 flex items-center justify-between shrink-0 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-teal-400" />
                <h3 className="font-bold text-sm text-white">Notifications</h3>
                {unreadCount > 0 && (
                  <span className="text-[11px] font-bold bg-teal-500/20 text-teal-300 border border-teal-500/30 px-2 py-0.5 rounded-full">
                    {unreadCount} unread
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && activeTab === 'in_app' && (
                  <button
                    type="button"
                    onClick={onMarkAllAsRead}
                    className="text-[11px] font-semibold text-teal-300 hover:text-teal-200 flex items-center gap-1 cursor-pointer px-2 py-1 rounded-lg hover:bg-white/5 transition-colors"
                  >
                    <CheckCheck className="w-3.5 h-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Close notifications"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {!currentUser ? (
              <div className="p-8 text-center space-y-4 my-auto">
                <div className="w-14 h-14 bg-teal-500/10 rounded-2xl border border-teal-500/30 flex items-center justify-center mx-auto text-teal-500">
                  <ShieldCheck className="w-7 h-7" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">
                    Sign in for Live Notifications
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto leading-relaxed">
                    Order alerts, creator quotes, and payment updates are private to your account. Sign in to view real-time notifications.
                  </p>
                </div>
                {onOpenAuthModal && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsOpen(false);
                      onOpenAuthModal();
                    }}
                    className="px-5 py-2.5 bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs rounded-xl shadow-sm transition-all cursor-pointer inline-flex items-center gap-2"
                  >
                    <span>Sign In / Create Account</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Navigation Tabs */}
                <div className="bg-slate-100 dark:bg-[#0A1227]/80 border-b border-slate-200 dark:border-slate-800 p-1.5 flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveTab('in_app')}
                    className={`flex-1 py-1.5 px-2 rounded-lg font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      activeTab === 'in_app'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>Activity ({relevantNotifications.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('sms_push')}
                    className={`flex-1 py-1.5 px-2 rounded-lg font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      activeTab === 'sms_push'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>SMS ({userRelevantSmsLogs.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('email_logs')}
                    className={`flex-1 py-1.5 px-2 rounded-lg font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      activeTab === 'email_logs'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Email ({userRelevantEmailLogs.length})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('email_settings')}
                    className={`p-1.5 px-2.5 rounded-lg font-semibold text-[11px] flex items-center justify-center transition-all cursor-pointer ${
                      activeTab === 'email_settings'
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                    title="Notification Preferences"
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* TAB 1: IN-APP ACTIVITY FEED */}
                {activeTab === 'in_app' && (
                  <>
                    {/* Contextual Push Permission Prompt (only shown when permission is default & not dismissed) */}
                    {permissionState === 'default' && !pushPromptDismissed && (
                      <div className="bg-teal-50 dark:bg-teal-950/40 border-b border-teal-200 dark:border-teal-800/60 px-3.5 py-2.5 flex items-center justify-between gap-2 shrink-0">
                        <div className="flex items-center gap-2 min-w-0">
                          <Smartphone className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                          <span className="text-[11px] font-medium text-teal-950 dark:text-teal-100 truncate">
                            Enable device push alerts for instant updates
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={handleEnableDevicePush}
                            className="px-2.5 py-1 bg-teal-600 hover:bg-teal-700 text-white rounded-lg font-semibold text-[11px] cursor-pointer transition-colors"
                          >
                            Enable
                          </button>
                          <button
                            type="button"
                            onClick={() => setPushPromptDismissed(true)}
                            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
                            aria-label="Dismiss prompt"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Inline Permission Notice (Replaces forbidden window.alert) */}
                    {permissionNotice && (
                      <div className="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/60 px-3.5 py-2.5 flex items-start justify-between gap-2 shrink-0">
                        <div className="flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200">
                          <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <span>{permissionNotice}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPermissionNotice(null)}
                          className="p-0.5 text-amber-700 dark:text-amber-300 hover:opacity-75 cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Filter Bar */}
                    <div className="px-3 py-2 bg-slate-50/70 dark:bg-slate-900/40 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-1">
                        {(['all', 'unread', 'orders', 'payments'] as CategoryFilter[]).map((filterKey) => {
                          const label =
                            filterKey === 'all'
                              ? `All (${relevantNotifications.length})`
                              : filterKey === 'unread'
                              ? `Unread (${unreadCount})`
                              : filterKey === 'orders'
                              ? 'Orders'
                              : 'Payments';
                          return (
                            <button
                              key={filterKey}
                              type="button"
                              onClick={() => setActiveFilter(filterKey)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer ${
                                activeFilter === filterKey
                                  ? 'bg-slate-900 dark:bg-cyan-600 text-white'
                                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                              }`}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>

                      <span className="text-[10px] font-semibold text-slate-400 flex items-center gap-1 shrink-0" title="Account isolated notifications">
                        <Lock className="w-3 h-3 text-emerald-500" />
                        <span className="hidden sm:inline">Private</span>
                      </span>
                    </div>

                    {/* Notification Feed List */}
                    <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 min-h-0 overscroll-contain">
                      {displayList.map((notif, idx) => (
                        <div
                          key={`${notif.id || 'notif'}-${idx}`}
                          onClick={() => {
                            if (!notif.read) onMarkAsRead(notif.id);
                            if (onSelectNotification) onSelectNotification(notif);
                            setIsOpen(false);
                          }}
                          className={`px-3.5 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer flex items-start gap-3 relative group ${
                            !notif.read ? 'bg-teal-50/40 dark:bg-cyan-950/20' : ''
                          }`}
                        >
                          <div className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 shrink-0 mt-0.5 relative">
                            {getNotificationIcon(notif.type)}
                            {!notif.read && (
                              <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-teal-600 dark:bg-cyan-400 border-2 border-white dark:border-[#0E1A38]" />
                            )}
                          </div>

                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <h4 className={`text-xs leading-snug ${!notif.read ? 'font-bold text-slate-950 dark:text-white' : 'font-semibold text-slate-800 dark:text-slate-200'}`}>
                                {notif.title}
                              </h4>
                              <span className="text-[10px] text-slate-400 font-medium whitespace-nowrap shrink-0">
                                {formatRelativeNotificationTime(notif.createdAt || notif.created_at, notif.timestamp)}
                              </span>
                            </div>

                            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                              {notif.message}
                            </p>

                            {notif.bookedSlot && (
                              <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                                Slot: {notif.bookedSlot}
                              </span>
                            )}

                            <div className="flex items-center justify-between pt-0.5">
                              <span className="inline-flex items-center text-[10px] font-semibold text-teal-700 dark:text-cyan-400 group-hover:underline">
                                {notif.requestId ? 'Open order' : 'View details'}
                                <ChevronRight className="w-3 h-3 ml-0.5" />
                              </span>

                              <div className="flex items-center gap-1 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                {!notif.read && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onMarkAsRead(notif.id);
                                    }}
                                    className="p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-teal-700 dark:text-cyan-400 cursor-pointer"
                                    title="Mark as read"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {onDismissNotification && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onDismissNotification(notif.id);
                                    }}
                                    className="p-1 rounded-md hover:bg-rose-100 dark:hover:bg-rose-950/60 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
                                    title="Dismiss notification"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}

                      {displayList.length === 0 && (
                        <div className="p-10 text-center text-slate-400 space-y-1.5">
                          <Bell className="w-7 h-7 mx-auto text-slate-300 dark:text-slate-600" />
                          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            {activeFilter === 'unread' ? 'You are all caught up' : 'No notifications yet'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
                            Real-time updates for bids, orders, messages, and escrow payments will appear here automatically.
                          </p>
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* TAB 2: SMS & PUSH CONSOLE */}
                {activeTab === 'sms_push' && (
                  <div className="flex-1 overflow-y-auto p-3 space-y-3 min-h-0 overscroll-contain">
                    <div className="p-3 bg-slate-900 dark:bg-slate-950 text-white rounded-xl border border-slate-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <Smartphone className="w-4 h-4 text-teal-400 shrink-0" />
                          <div>
                            <div className="text-xs font-bold">
                              Device Push: {permissionState === 'granted' ? 'Enabled' : permissionState === 'denied' ? 'Blocked' : permissionState === 'unsupported' ? 'Unsupported' : 'Off'}
                            </div>
                            <p className="text-[10px] text-slate-400">
                              SMS Gateway: {capabilities.smsConfigured ? 'Twilio Active' : 'In-App Dispatch Trail'}
                            </p>
                          </div>
                        </div>

                        {onOpenSmsPushDrawer && (
                          <button
                            type="button"
                            onClick={() => {
                              setIsOpen(false);
                              onOpenSmsPushDrawer();
                            }}
                            className="py-1.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-white font-semibold rounded-lg text-[11px] flex items-center gap-1 border border-slate-700 cursor-pointer shrink-0"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Console</span>
                          </button>
                        )}
                      </div>

                      {permissionState !== 'granted' && (
                        <button
                          type="button"
                          onClick={handleEnableDevicePush}
                          className="w-full py-1.5 px-3 rounded-lg font-semibold text-xs bg-teal-600 hover:bg-teal-500 text-white transition-colors cursor-pointer"
                        >
                          Enable System Push Notifications
                        </button>
                      )}

                      {permissionNotice && (
                        <p className="text-[11px] text-amber-300 leading-snug">{permissionNotice}</p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between px-1">
                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          SMS Alerts ({userRelevantSmsLogs.length})
                        </span>
                      </div>

                      {userRelevantSmsLogs.map((log) => (
                        <div
                          key={log.id}
                          className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5"
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[11px] text-slate-900 dark:text-white">
                              {log.recipientPhone.startsWith('+91') ? log.recipientPhone : `+91 ${log.recipientPhone}`}
                            </span>
                            <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                              {log.status === 'delivered' || log.status === 'sent' ? 'Delivered' : log.status}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-100 dark:border-slate-800">
                            {log.text}
                          </p>
                          <div className="flex items-center justify-between text-[10px] text-slate-400">
                            <span>{log.senderHeader || log.category}</span>
                            <span>{log.timestamp}</span>
                          </div>
                        </div>
                      ))}

                      {userRelevantSmsLogs.length === 0 && (
                        <div className="p-6 text-center text-slate-400 space-y-1 bg-slate-50 dark:bg-slate-800/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                          <Smartphone className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
                          <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">No SMS alerts yet</p>
                          <p className="text-[11px] text-slate-400">
                            Order and dispatch SMS notifications for your account appear here.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 3: EMAIL DISPATCH LOGS */}
                {activeTab === 'email_logs' && (
                  <div className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-0 overscroll-contain">
                    <div className="p-2.5 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl text-xs flex items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white block">
                          Email Dispatch Log ({userRelevantEmailLogs.length})
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          {capabilities.emailConfigured ? 'SMTP Mailer Active' : 'SMTP Not Configured on Server'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={handleSendTestEmail}
                        className="px-2.5 py-1.5 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-lg text-[11px] flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        <Send className="w-3 h-3" /> Test Email
                      </button>
                    </div>

                    {settingsNotice && (
                      <div
                        className={`p-2.5 rounded-lg text-[11px] font-medium border ${
                          settingsNotice.type === 'error'
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                            : settingsNotice.type === 'success'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {settingsNotice.text}
                      </div>
                    )}

                    {userRelevantEmailLogs.map((log) => (
                      <div
                        key={log.id}
                        className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-xs text-slate-900 dark:text-white truncate">{log.subject}</span>
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded-md shrink-0 ${
                              log.status === 'DELIVERED'
                                ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                                : 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300'
                            }`}
                          >
                            {log.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">{log.bodyText}</p>
                        <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                          <span className="truncate">{log.recipientEmail} • {log.sentAt}</span>
                          <button
                            type="button"
                            onClick={() => setPreviewEmail(log)}
                            className="text-teal-700 dark:text-cyan-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <Eye className="w-3 h-3" /> Preview
                          </button>
                        </div>
                      </div>
                    ))}

                    {userRelevantEmailLogs.length === 0 && (
                      <div className="p-8 text-center text-slate-400 space-y-1">
                        <Mail className="w-6 h-6 mx-auto text-slate-300 dark:text-slate-600" />
                        <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">No email logs yet</p>
                        <p className="text-[11px]">
                          Emails dispatched for quotes, orders, and escrow updates will appear here.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 4: PREFERENCES & CHANNELS */}
                {activeTab === 'email_settings' && (
                  <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs text-slate-800 dark:text-slate-200 min-h-0 overscroll-contain">
                    {/* Device Push & Sound Section */}
                    <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">Browser & Mobile Push</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            Status: {permissionState === 'granted' ? 'Granted' : permissionState === 'denied' ? 'Blocked in browser' : permissionState === 'unsupported' ? 'Unsupported' : 'Not enabled'}
                          </div>
                        </div>
                        {permissionState !== 'granted' ? (
                          <button
                            type="button"
                            onClick={handleEnableDevicePush}
                            className="px-3 py-1.5 bg-teal-600 hover:bg-teal-500 text-white font-semibold rounded-lg text-[11px] cursor-pointer"
                          >
                            Enable
                          </button>
                        ) : (
                          <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">Active</span>
                        )}
                      </div>

                      {permissionNotice && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-300">{permissionNotice}</p>
                      )}

                      <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
                        <div className="flex items-center gap-2">
                          {soundEnabled ? (
                            <Volume2 className="w-4 h-4 text-teal-600 dark:text-cyan-400" />
                          ) : (
                            <VolumeX className="w-4 h-4 text-slate-400" />
                          )}
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">Notification Sound</div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400">Play chime on new alerts</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => playNotificationChime()}
                            className="px-2 py-1 text-[10px] font-semibold bg-slate-200 dark:bg-slate-700 rounded-md hover:opacity-80 cursor-pointer"
                          >
                            Test
                          </button>
                          <input
                            type="checkbox"
                            checked={soundEnabled}
                            onChange={handleToggleSound}
                            className="w-4 h-4 accent-teal-600 rounded cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Email Preferences */}
                    <div>
                      <label className="block font-bold text-slate-900 dark:text-white mb-1">
                        Notification Email Address
                      </label>
                      <input
                        type="email"
                        value={emailPrefs.targetEmail}
                        onChange={(e) => setEmailPrefs({ ...emailPrefs, targetEmail: e.target.value })}
                        placeholder="you@example.com"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-medium text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-teal-500"
                      />
                    </div>

                    <div className="space-y-2 pt-1 border-t border-slate-200 dark:border-slate-700">
                      <label className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                        <span className="font-bold text-slate-900 dark:text-white text-xs">Email Notifications</span>
                        <input
                          type="checkbox"
                          checked={emailPrefs.enabled}
                          onChange={(e) => setEmailPrefs({ ...emailPrefs, enabled: e.target.checked })}
                          className="w-4 h-4 accent-teal-600 rounded"
                        />
                      </label>

                      <label className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                        <span className="font-medium text-slate-800 dark:text-slate-200 text-xs">New Custom Requests</span>
                        <input
                          type="checkbox"
                          checked={emailPrefs.newOrderAlerts}
                          onChange={(e) => setEmailPrefs({ ...emailPrefs, newOrderAlerts: e.target.checked })}
                          className="w-4 h-4 accent-teal-600 rounded"
                        />
                      </label>

                      <label className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                        <span className="font-medium text-slate-800 dark:text-slate-200 text-xs">Quotes & Direct Offers</span>
                        <input
                          type="checkbox"
                          checked={emailPrefs.chatOffers}
                          onChange={(e) => setEmailPrefs({ ...emailPrefs, chatOffers: e.target.checked })}
                          className="w-4 h-4 accent-teal-600 rounded"
                        />
                      </label>

                      <label className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                        <span className="font-medium text-slate-800 dark:text-slate-200 text-xs">Escrow & Payment Updates</span>
                        <input
                          type="checkbox"
                          checked={emailPrefs.escrowUpdates}
                          onChange={(e) => setEmailPrefs({ ...emailPrefs, escrowUpdates: e.target.checked })}
                          className="w-4 h-4 accent-teal-600 rounded"
                        />
                      </label>

                      <label className="flex items-center justify-between p-2.5 bg-slate-50 dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer">
                        <span className="font-medium text-slate-800 dark:text-slate-200 text-xs">Shipping & Delivery Tracking</span>
                        <input
                          type="checkbox"
                          checked={emailPrefs.orderTracking}
                          onChange={(e) => setEmailPrefs({ ...emailPrefs, orderTracking: e.target.checked })}
                          className="w-4 h-4 accent-teal-600 rounded"
                        />
                      </label>
                    </div>

                    {settingsNotice && (
                      <div
                        className={`p-2.5 rounded-xl text-[11px] font-medium border ${
                          settingsNotice.type === 'error'
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                            : settingsNotice.type === 'success'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                            : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {settingsNotice.text}
                      </div>
                    )}

                    <div className="pt-1 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleSendTestEmail}
                        className="px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" /> Test Email
                      </button>

                      <button
                        type="button"
                        disabled={isSavingPrefs}
                        onClick={() => handleSavePrefs(emailPrefs)}
                        className="px-4 py-2 bg-teal-600 hover:bg-teal-500 disabled:opacity-60 text-white font-bold rounded-xl text-xs shadow-sm cursor-pointer"
                      >
                        {isSavingPrefs ? 'Saving...' : 'Save Preferences'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Footer */}
            <div className="px-4 py-2 bg-slate-50 dark:bg-[#0A1227] text-slate-500 dark:text-slate-400 text-[10px] flex items-center justify-between border-t border-slate-200 dark:border-slate-800 shrink-0">
              <span className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                Real-time notification stream
              </span>
              <span>
                Push: {permissionState === 'granted' ? 'On' : permissionState === 'denied' ? 'Blocked' : 'Off'}
              </span>
            </div>
          </div>
        </>
      )}

      {/* HTML EMAIL TEMPLATE PREVIEW MODAL OVERLAY */}
      {previewEmail && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-slate-950/50 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0E1A38] w-full max-w-xl rounded-3xl p-5 border border-slate-200 dark:border-slate-700 shadow-2xl space-y-3 max-h-[90dvh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-700 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-teal-600 dark:text-cyan-400" />
                <div>
                  <h4 className="font-bold text-sm text-slate-950 dark:text-white">Email Preview</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Ref: {previewEmail.id}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewEmail(null)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-700 rounded-2xl p-2 bg-slate-50 dark:bg-slate-900">
              <iframe
                title="Email Preview"
                srcDoc={previewEmail.htmlPreview}
                className="w-full aspect-video sm:h-[450px] rounded-xl border-none bg-white"
              />
            </div>

            <div className="pt-2 flex items-center justify-between shrink-0 text-xs">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Verification: {previewEmail.securityHash}
              </span>
              <button
                type="button"
                onClick={() => setPreviewEmail(null)}
                className="px-4 py-2 bg-slate-900 dark:bg-cyan-600 text-white font-bold rounded-xl cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
