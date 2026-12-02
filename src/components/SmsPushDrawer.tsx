import React, { useState, useEffect } from 'react';
import { SmsMessageLog, Language, UserRole } from '../types';
import {
  Smartphone,
  Bell,
  CheckCircle2,
  X,
  Send,
  Volume2,
  Sparkles,
  ShieldCheck,
  Clock,
  Trash2,
  Radio
} from 'lucide-react';
import { getSavedSmsLogs, saveSmsToLog, clearSmsLogs, sendDirectSmsNotification } from '../utils/smsGateway';
import { playNotificationChime, requestPhoneNotificationPermission, sendPhoneSystemNotification } from '../utils/phoneNotifier';

interface SmsPushDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  language: Language;
  userRole: UserRole;
  currentUserName: string;
}

export const SmsPushDrawer: React.FC<SmsPushDrawerProps> = ({
  isOpen,
  onClose,
  language,
  userRole,
  currentUserName
}) => {
  const [smsLogs, setSmsLogs] = useState<SmsMessageLog[]>([]);
  const [testPhoneNumber, setTestPhoneNumber] = useState<string>('');
  const [smsStatusMsg, setSmsStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isSendingTest, setIsSendingTest] = useState<boolean>(false);
  const [notificationPermission, setNotificationPermission] = useState<string>(
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'default'
  );

  // Load and subscribe to real-time SMS events
  useEffect(() => {
    setSmsLogs(getSavedSmsLogs());

    const handleSmsEvent = () => {
      setSmsLogs(getSavedSmsLogs());
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('nviel_sms_received', handleSmsEvent);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('nviel_sms_received', handleSmsEvent);
      }
    };
  }, [isOpen]);

  const handleEnablePush = async () => {
    setSmsStatusMsg(null);
    const perm = await requestPhoneNotificationPermission();
    setNotificationPermission(perm);
    if (perm === 'granted') {
      setSmsStatusMsg({ type: 'success', text: 'System push notifications enabled.' });
      sendPhoneSystemNotification(
        'Push Notifications Active',
        'You will receive instant alerts for incoming custom orders and updates.',
        { tag: 'welcome' }
      );
    } else if (perm === 'denied') {
      setSmsStatusMsg({
        type: 'error',
        text: 'Notifications are blocked in your browser settings. Allow notifications for this site to enable system alerts.'
      });
    } else if (perm === 'unsupported') {
      setSmsStatusMsg({
        type: 'error',
        text: 'Native notifications are unsupported in this view. Open in Chrome or install as a PWA.'
      });
    }
  };

  const handleSendTestAlert = async () => {
    setSmsStatusMsg(null);
    const digits = testPhoneNumber.replace(/\D/g, '');
    if (digits.length < 10) {
      setSmsStatusMsg({ type: 'error', text: 'Please enter a valid 10-digit Indian mobile number.' });
      return;
    }

    setIsSendingTest(true);
    playNotificationChime();

    const result = await sendDirectSmsNotification({
      recipientPhone: digits,
      recipientName: currentUserName,
      recipientRole: userRole,
      text: `Live Alert: Custom order dispatch & auto-forwarding engine is active.`,
      category: 'order_alert',
      senderHeader: 'VD-NVIEL'
    });

    if (result.success) {
      sendPhoneSystemNotification(
        'NVIEL Live Dispatch',
        `SMS dispatched to ${currentUserName} (+91 ${digits}).`,
        { tag: 'live-sms-test' }
      );
      setSmsStatusMsg({ type: 'success', text: result.message || `SMS sent to +91 ${digits}.` });
    } else {
      setSmsStatusMsg({ type: 'error', text: result.message || 'SMS gateway failed to deliver.' });
    }

    setSmsLogs(getSavedSmsLogs());
    setIsSendingTest(false);
  };

  const handleClearLogs = () => {
    clearSmsLogs();
    setSmsLogs([]);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-teal-950/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="w-full max-w-md h-full bg-slate-900 text-white shadow-2xl flex flex-col border-l border-teal-800/80 animate-in slide-in-from-right duration-300">
        {/* Drawer Header */}
        <div className="p-4 bg-teal-950 border-b border-teal-800 flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-400 text-teal-950 flex items-center justify-center font-black">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-white flex items-center gap-2">
                <span>{language === 'hi' ? 'डायरेक्ट पुश एवं SMS कंसोल' : 'Direct Push & SMS Console'}</span>
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                  Live
                </span>
              </h2>
              <p className="text-[11px] text-teal-300">
                {language === 'hi' ? 'भारतीय DLT SMS और वेब पुश सूचनाएं' : 'Indian DLT SMS & Live Web Push Trail'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-teal-300 hover:text-white hover:bg-teal-800 transition-all cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Quick Push Permission Card */}
          <div className="bg-teal-900/60 border border-teal-700/80 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Bell className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-bold text-white">
                  {language === 'hi' ? 'सिस्टम पुश नोटिफिकेशन' : 'System Push Notifications'}
                </span>
              </div>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  notificationPermission === 'granted'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                }`}
              >
                {notificationPermission === 'granted' ? 'Active / Granted' : 'Pending Action'}
              </span>
            </div>

            {notificationPermission !== 'granted' && (
              <button
                type="button"
                onClick={handleEnablePush}
                className="w-full py-2 bg-amber-400 hover:bg-amber-300 text-teal-950 font-black text-xs rounded-xl shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>{language === 'hi' ? 'पुश सूचनाएं सक्रिय करें' : 'Enable Native Push Notifications'}</span>
              </button>
            )}
          </div>

          {/* Test SMS Dispatcher */}
          <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-emerald-400" />
                <span>{language === 'hi' ? 'टेस्ट SMS और साउंड भेजें' : 'Send Test SMS & Audio Chime'}</span>
              </span>
              <button
                type="button"
                onClick={() => playNotificationChime()}
                className="text-[10px] text-amber-300 hover:text-amber-200 font-bold flex items-center gap-1 cursor-pointer"
              >
                <Volume2 className="w-3.5 h-3.5" /> {language === 'hi' ? 'चाइम सुनें' : 'Play Sound'}
              </button>
            </div>

            <div className="flex gap-2">
              <div className="flex-1 relative">
                <span className="absolute left-2.5 top-2.5 text-xs text-slate-400 font-bold">+91</span>
                <input
                  type="tel"
                  maxLength={10}
                  value={testPhoneNumber}
                  onChange={(e) => setTestPhoneNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 10-digit mobile"
                  className="w-full pl-10 pr-3 py-2 text-xs font-mono bg-slate-900 border border-slate-700 rounded-xl text-white focus:ring-1 focus:ring-amber-400 focus:border-amber-400"
                />
              </div>

              <button
                type="button"
                onClick={handleSendTestAlert}
                disabled={isSendingTest}
                className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs rounded-xl shadow-xs transition-all flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isSendingTest ? 'Sending...' : 'Send SMS'}</span>
              </button>
            </div>
            {smsStatusMsg && (
              <p className={`text-[11px] font-bold ${smsStatusMsg.type === 'success' ? 'text-emerald-400' : 'text-rose-400'}`}>
                {smsStatusMsg.text}
              </p>
            )}
          </div>

          {/* SMS Logs Inbox Feed */}
          <div className="space-y-2">
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-black uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Smartphone className="w-3.5 h-3.5 text-amber-400" />
                <span>{language === 'hi' ? 'प्राप्त SMS लॉग' : 'Live SMS Dispatch Trail'}</span>
                <span>({smsLogs.length})</span>
              </span>

              {smsLogs.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearLogs}
                  className="text-[10px] text-rose-400 hover:text-rose-300 font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" /> {language === 'hi' ? 'साफ़ करें' : 'Clear'}
                </button>
              )}
            </div>

            {smsLogs.length === 0 ? (
              <div className="bg-slate-800/40 border border-slate-800 rounded-2xl p-6 text-center space-y-1 text-slate-400">
                <p className="text-xs font-semibold text-slate-300">
                  {language === 'hi' ? 'कोई नया SMS नहीं है' : 'No SMS messages yet'}
                </p>
                <p className="text-[11px] text-slate-500">
                  {language === 'hi'
                    ? 'जब कोई नया ऑर्डर आता है या ऑटो-फॉरवर्ड होता है, तो SMS यहाँ दिखाई देगा।'
                    : 'When custom requests arrive or auto-forward, SMS alerts log here instantly.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {smsLogs.map((sms) => (
                  <div
                    key={sms.id}
                    className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-3.5 space-y-1.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-mono font-black text-amber-300 bg-amber-400/10 px-2 py-0.5 rounded border border-amber-400/20">
                        {sms.senderHeader}
                      </span>
                      <span className="text-slate-400 font-medium flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {sms.timestamp}
                      </span>
                    </div>

                    <p className="text-xs text-slate-100 font-mono leading-relaxed bg-slate-950/60 p-2.5 rounded-xl border border-slate-800">
                      {sms.text}
                    </p>

                    <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
                      <span>To: <strong className="text-slate-200">{sms.recipientPhone}</strong> ({sms.recipientName})</span>
                      <span className={`flex items-center gap-0.5 font-bold ${sms.status === 'failed' ? 'text-rose-400' : 'text-emerald-400'}`}>
                        <CheckCircle2 className="w-3 h-3" /> {sms.status === 'failed' ? 'Failed' : 'Dispatched'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-3 bg-slate-950 border-t border-slate-800 text-center text-[10px] text-slate-500 flex items-center justify-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
          <span>Nviel Multi-Channel Push & SMS Gateway Active</span>
        </div>
      </div>
    </div>
  );
};
