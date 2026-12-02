import React, { useState, useEffect } from 'react';
import { SupportTicket, CustomRequest } from '../types';
import { useLanguage } from '../utils/LanguageContext';
import {
  subscribeToSupportTickets,
  saveSupportTicketToFirestore,
  replySupportTicketSync
} from '../lib/firestoreRequests';
import { getActiveSessionToken, getActiveSession } from '../lib/sessionManager';
import { formatDisplayDate, formatDisplayDateTime } from '../utils/dateFormat';
import { auth } from '../lib/firebase';
import { 
  HelpCircle, 
  MessageSquare, 
  ShieldCheck, 
  Phone, 
  Send, 
  ChevronDown, 
  ChevronUp, 
  Plus, 
  CheckCircle2, 
  Clock, 
  AlertCircle,
  ExternalLink,
  MessageCircle,
  LifeBuoy
} from 'lucide-react';

interface CustomerSupportCenterProps {
  orders: CustomRequest[];
  onOpenDispute?: (request: CustomRequest) => void;
}

const DEFAULT_FAQS = [
  {
    id: 'faq-1',
    category: 'Escrow & Payments',
    questionEn: 'How does Nviel 100% Escrow Protection work?',
    questionHi: 'न्वील 100% एस्क्रो सुरक्षा कैसे काम करती है?',
    answerEn: 'When you accept an artisan proposal, your payment is held securely in the Nviel Escrow Vault. The artisan is notified to begin crafting. The funds are NEVER released until you receive the package, inspect the craftsmanship, and click "Confirm Delivery & Release Payout".',
    answerHi: 'जब आप किसी कारीगर के प्रपोजल को स्वीकार करते हैं, तो आपकी राशि न्वील एस्क्रो वॉल्ट में सुरक्षित रूप से जमा हो जाती है। जब तक आप उत्पाद प्राप्त करके उसकी जांच नहीं कर लेते और "डिलीवरी की पुष्टि करें" पर क्लिक नहीं करते, तब तक कारीगर को भुगतान जारी नहीं किया जाता।'
  },
  {
    id: 'faq-2',
    category: 'Delivery & Logistics',
    questionEn: 'What if my custom order is delayed or not shipped on time?',
    questionHi: 'अगर मेरा कस्टम ऑर्डर देर से आता है या समय पर नहीं भेजा जाता है तो क्या होगा?',
    answerEn: 'All artisans agree to committed turnaround days upon submitting their bid. If a creator exceeds their agreed deadline without mutual agreement, you can initiate a 1-click escrow cancellation or file a support ticket for full refund.',
    answerHi: 'सभी कारीगर अपनी बोली प्रस्तुत करते समय निर्माण समयसीमा की गारंटी देते हैं। यदि कोई कारीगर बिना सहमति के समयसीमा पार करता है, तो आप 100% रिफंड के लिए एस्क्रो रद्दीकरण का दावा कर सकते हैं।'
  },
  {
    id: 'faq-3',
    category: 'Craftsmanship & Quality',
    questionEn: 'Can I request design revisions during production?',
    questionHi: 'क्या मैं निर्माण के दौरान कारीगर से बदलाव का अनुरोध कर सकता हूँ?',
    answerEn: 'Yes! Open the Direct Chat drawer with your assigned artisan at any time. Creators regularly upload work-in-progress photos so you can suggest minor adjustments before final stitching or polishing.',
    answerHi: 'हाँ! आप किसी भी समय अपने कारीगर के साथ चैट बॉक्स खोल सकते हैं। कारीगर काम के दौरान तस्वीरें अपलोड करते हैं ताकि आप अंतिम फ़िनिश से पहले अपने सुझाव दे सकें।'
  },
  {
    id: 'faq-4',
    category: 'Tax & Invoices',
    questionEn: 'How do I download my GST tax invoice?',
    questionHi: 'मैं अपना जीएसटी टैक्स इनवॉइस कैसे डाउनलोड करूं?',
    answerEn: 'Go to your "Order History" or selected active order card, and click the "GST Invoice" button. A formal tax invoice compliant with Indian GST laws will open for instant PDF printing or download.',
    answerHi: 'अपने ऑर्डर कार्ड पर जाएं और "जीएसटी इनवॉइस" बटन पर क्लिक करें। भारतीय जीएसटी नियमों के अनुसार एक डिजिटल टैक्स इनवॉइस पीडीएफ डाउनलोड के लिए तैयार हो जाएगा।'
  }
];

const INITIAL_TICKETS: SupportTicket[] = [];

const getTicketsCacheKey = () => {
  const session = getActiveSession();
  const uid = auth?.currentUser?.uid || session?.userId;
  return uid ? `nviel_customer_tickets_${uid}` : 'nviel_customer_tickets';
};

export const CustomerSupportCenter: React.FC<CustomerSupportCenterProps> = ({
  orders,
  onOpenDispute
}) => {
  const { language } = useLanguage();
  const [activeFaq, setActiveFaq] = useState<string | null>(null);
  const [tickets, setTickets] = useState<SupportTicket[]>(() => {
    try {
      const saved = localStorage.getItem(getTicketsCacheKey());
      if (saved) {
        return JSON.parse(saved);
      }
    } catch {}
    return INITIAL_TICKETS;
  });

  const [isNewTicketOpen, setIsNewTicketOpen] = useState(false);
  const [ticketCategory, setTicketCategory] = useState<SupportTicket['category']>('delivery_delay');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDesc, setTicketDesc] = useState('');
  const [selectedTicketForChat, setSelectedTicketForChat] = useState<SupportTicket | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [isSendingReply, setIsSendingReply] = useState(false);

  useEffect(() => {
    const cacheKey = getTicketsCacheKey();
    const unsubscribe = subscribeToSupportTickets((liveTickets) => {
      if (liveTickets && liveTickets.length > 0) {
        setTickets(liveTickets);
        setSelectedTicketForChat((prev) =>
          prev ? liveTickets.find((lt) => lt.id === prev.id) || prev : null
        );
        try {
          localStorage.setItem(cacheKey, JSON.stringify(liveTickets));
        } catch {}
      }
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(getTicketsCacheKey(), JSON.stringify(tickets));
    } catch {}
  }, [tickets]);

  const handleCreateTicket = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketDesc.trim()) return;

    const matchedOrder = orders.find((o) => o.id === selectedOrderId);
    const activeSession = getActiveSession();

    let localUserId: string | undefined;
    try {
      const rawUser = localStorage.getItem('nviel_current_user');
      if (rawUser) localUserId = JSON.parse(rawUser)?.id;
    } catch {}

    const newTicket: SupportTicket = {
      id: `TCK-${Math.floor(1000 + Math.random() * 9000)}`,
      userId: auth?.currentUser?.uid || activeSession?.userId || localUserId,
      requestId: selectedOrderId || undefined,
      orderTitle: matchedOrder?.title,
      category: ticketCategory,
      subject: ticketSubject.trim(),
      description: ticketDesc.trim(),
      status: 'open',
      priority: 'high',
      createdAt: new Date().toISOString(),
      chatHistory: [
        {
          sender: 'customer',
          text: ticketDesc.trim(),
          timestamp: new Date().toISOString()
        }
      ]
    };

    setTickets([newTicket, ...tickets]);
    saveSupportTicketToFirestore(newTicket);

    const token = getActiveSessionToken();
    fetch('/api/support/tickets', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}`, 'x-nviel-session-token': token } : {})
      },
      body: JSON.stringify(newTicket)
    }).catch((err) => console.warn('Support ticket server sync trace:', err));

    setTicketSubject('');
    setTicketDesc('');
    setSelectedOrderId('');
    setIsNewTicketOpen(false);
    setSelectedTicketForChat(newTicket);
  };

  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !selectedTicketForChat || isSendingReply) return;

    const trimmedMsg = chatInput.trim();
    const targetTicketId = selectedTicketForChat.id;
    const userMsg = {
      sender: 'customer' as const,
      text: trimmedMsg,
      timestamp: new Date().toISOString()
    };

    let updatedTicketObj: SupportTicket | null = null;
    const updatedTickets = tickets.map((t) => {
      if (t.id === targetTicketId) {
        const history = [...(t.chatHistory || []), userMsg];
        const updated = { ...t, chatHistory: history };
        updatedTicketObj = updated;
        return updated;
      }
      return t;
    });

    setTickets(updatedTickets);
    if (updatedTicketObj) {
      saveSupportTicketToFirestore(updatedTicketObj);
    }
    setSelectedTicketForChat((prev) =>
      prev && prev.id === targetTicketId
        ? { ...prev, chatHistory: [...(prev.chatHistory || []), userMsg] }
        : prev
    );
    setChatInput('');
    setIsSendingReply(true);

    try {
      const res = await replySupportTicketSync(targetTicketId, trimmedMsg);
      if (res.success && res.ticket) {
        setTickets((prev) =>
          prev.map((t) => (t.id === targetTicketId ? { ...t, ...res.ticket } : t))
        );
        setSelectedTicketForChat((prev) =>
          prev && prev.id === targetTicketId ? { ...prev, ...res.ticket } : prev
        );
      }
    } finally {
      setIsSendingReply(false);
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-200">
      {/* Top Banner */}
      <div className="bg-gradient-to-r from-teal-800 via-teal-700 to-emerald-800 text-white rounded-3xl p-6 sm:p-7 shadow-lg relative overflow-hidden border border-teal-600/30">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/20 backdrop-blur-xs border border-white/30 text-white text-xs font-black">
              <LifeBuoy className="w-3.5 h-3.5 text-amber-300" />
              <span>{language === 'hi' ? '24x7 ग्राहक सहायता एवं समाधान केंद्र' : '24x7 Customer Help & Resolution Hub'}</span>
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
              {language === 'hi' ? 'हम आपकी मदद के लिए सदैव तत्पर हैं' : 'How can we help with your custom order today?'}
            </h2>
            <p className="text-teal-100 text-xs max-w-xl leading-relaxed">
              {language === 'hi'
                ? 'एस्क्रो सुरक्षा, डिलीवरी स्थिति, कारीगर के साथ संवाद या रिफंड से संबंधित किसी भी सहायता के लिए टिकट दर्ज करें।'
                : 'Instant answers for delivery tracking, escrow guarantee, design revisions, and dedicated priority support tickets.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start sm:self-auto">
            <a
              href="mailto:support@nviel.com?subject=Nviel%20Order%20Support%20Request"
              className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-teal-950 font-black text-xs rounded-2xl shadow-xs transition-all flex items-center space-x-1.5 cursor-pointer active:scale-95"
            >
              <MessageCircle className="w-4 h-4" />
              <span>{language === 'hi' ? 'ईमेल सहायता' : 'Email Support'}</span>
            </a>

            <button
              type="button"
              onClick={() => setIsNewTicketOpen(true)}
              className="px-4 py-2.5 bg-white hover:bg-teal-50 text-teal-950 font-black text-xs rounded-2xl shadow-xs transition-all flex items-center space-x-1.5 cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4 text-teal-700" />
              <span>{language === 'hi' ? '+ नया टिकट दर्ज करें' : '+ Raise New Ticket'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Raise Ticket Modal */}
      {isNewTicketOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl max-w-lg w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div className="flex items-center space-x-2">
                <LifeBuoy className="w-5 h-5 text-teal-700 dark:text-cyan-400" />
                <h3 className="font-extrabold text-teal-950 dark:text-white text-sm">
                  {language === 'hi' ? 'नया सहायता टिकट दर्ज करें' : 'Raise Priority Support Ticket'}
                </h3>
              </div>
              <button
                onClick={() => setIsNewTicketOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateTicket} className="space-y-3">
              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  {language === 'hi' ? 'समस्या श्रेणी *' : 'Issue Category *'}
                </label>
                <select
                  value={ticketCategory}
                  onChange={(e) => setTicketCategory(e.target.value as any)}
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:border-teal-500 focus:outline-hidden"
                >
                  <option value="delivery_delay">Delivery & Dispatch Status</option>
                  <option value="quality_craftsmanship">Craftsmanship & Finishing Quality</option>
                  <option value="escrow_payment">Escrow Payment & Refunds</option>
                  <option value="creator_communication">Artisan Communication / Changes</option>
                  <option value="cancellation_refund">Cancellation & Escrow Release</option>
                  <option value="general">General Platform Inquiry</option>
                </select>
              </div>

              {orders.length > 0 && (
                <div>
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    {language === 'hi' ? 'संबंधित ऑर्डर चुनें (वैकल्पिक)' : 'Link to Specific Order (Optional)'}
                  </label>
                  <select
                    value={selectedOrderId}
                    onChange={(e) => setSelectedOrderId(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:border-teal-500 focus:outline-hidden"
                  >
                    <option value="">-- No specific order / General --</option>
                    {orders.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.title} (₹{o.paidAmount || o.budgetMax})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  {language === 'hi' ? 'विषय / संक्षिप्त शीर्षक *' : 'Subject Summary *'}
                </label>
                <input
                  type="text"
                  required
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="e.g. Need estimated delivery time update for wedding apparel"
                  className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:border-teal-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  {language === 'hi' ? 'विस्तृत विवरण *' : 'Detailed Description *'}
                </label>
                <textarea
                  required
                  rows={3}
                  value={ticketDesc}
                  onChange={(e) => setTicketDesc(e.target.value)}
                  placeholder="Explain what happened and what resolution you require..."
                  className="w-full p-3 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:border-teal-500 focus:outline-hidden"
                />
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-800/60 text-[11px] text-amber-900 dark:text-amber-200 font-medium">
                <ShieldCheck className="w-4 h-4 text-amber-700 dark:text-amber-400 inline mr-1.5" />
                {language === 'hi'
                  ? 'आपकी राशि एस्क्रो में सुरक्षित है। सहायता टीम 2 घंटे के भीतर समाधान प्रदान करेगी।'
                  : 'Your escrow funds are 100% safeguarded. Our support team responds within 2 business hours.'}
              </div>

              <div className="flex items-center justify-end space-x-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNewTicketOpen(false)}
                  className="px-4 py-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl cursor-pointer"
                >
                  {language === 'hi' ? 'रद्द करें' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-teal-800 hover:bg-teal-900 text-white font-black text-xs rounded-xl shadow-xs transition-all cursor-pointer"
                >
                  {language === 'hi' ? 'टिकट सबमिट करें' : 'Submit Ticket'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Main Grid: Left FAQs, Right Active Tickets & Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Instant Resolution FAQ Accordions (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl p-6 border border-slate-200/90 dark:border-slate-800 shadow-2xs space-y-4">
            <div className="flex items-center space-x-2.5 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="p-2 bg-teal-100 dark:bg-teal-950/60 rounded-xl text-teal-800 dark:text-cyan-400">
                <HelpCircle className="w-4 h-4 text-teal-700 dark:text-cyan-400" />
              </div>
              <div>
                <h3 className="font-extrabold text-teal-950 dark:text-white text-sm">
                  {language === 'hi' ? 'त्वरित सहायता एवं अक्सर पूछे जाने वाले प्रश्न' : 'Instant Help & Frequently Answered Questions'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                  {language === 'hi' ? 'कस्टम ऑर्डर और एस्क्रो सुरक्षा संबंधी सभी उत्तर' : 'Everything you need to know about custom orders and escrow safety'}
                </p>
              </div>
            </div>

            <div className="space-y-2.5 pt-1">
              {DEFAULT_FAQS.map((faq) => {
                const isExpanded = activeFaq === faq.id;
                return (
                  <div
                    key={faq.id}
                    className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden transition-all"
                  >
                    <button
                      type="button"
                      onClick={() => setActiveFaq(isExpanded ? null : faq.id)}
                      className="w-full p-3.5 text-left bg-slate-50/60 dark:bg-slate-900/60 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <div className="flex items-center space-x-2">
                        <span className="w-1.5 h-1.5 rounded-full bg-teal-600 dark:bg-cyan-400 shrink-0" />
                        <span className="text-xs font-bold text-teal-950 dark:text-white">
                          {language === 'hi' ? faq.questionHi : faq.questionEn}
                        </span>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="p-4 bg-white dark:bg-[#0B142C] text-xs text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800 space-y-2">
                        <p>{language === 'hi' ? faq.answerHi : faq.answerEn}</p>
                        <div className="pt-2 flex items-center gap-2">
                          <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                            Category: {faq.category}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Active Support Tickets & Live Status (5 cols) */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white dark:bg-[#0E1A38] rounded-3xl p-6 border border-slate-200/90 dark:border-slate-800 shadow-2xs space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center space-x-2">
                <MessageSquare className="w-4 h-4 text-teal-700 dark:text-cyan-400" />
                <h3 className="font-extrabold text-teal-950 dark:text-white text-sm">
                  {language === 'hi' ? 'आपके सपोर्ट टिकट' : 'Your Support Tickets'} ({tickets.length})
                </h3>
              </div>

              <button
                type="button"
                onClick={() => setIsNewTicketOpen(true)}
                className="text-xs font-bold text-teal-800 dark:text-cyan-400 hover:text-teal-950 dark:hover:text-cyan-300 underline cursor-pointer"
              >
                {language === 'hi' ? '+ नया' : '+ New'}
              </button>
            </div>

            {tickets.length === 0 ? (
              <div className="p-6 text-center text-slate-500 dark:text-slate-400 text-xs space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <p>{language === 'hi' ? 'कोई सक्रिय टिकट नहीं है। सभी ऑर्डर सही चल रहे हैं।' : 'No active support tickets. All orders operating smoothly!'}</p>
              </div>
            ) : (
              <div className="space-y-3">
                {tickets.map((t) => {
                  const isSelected = selectedTicketForChat?.id === t.id;
                  return (
                    <div
                      key={t.id}
                      onClick={() => setSelectedTicketForChat(t)}
                      className={`p-3.5 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-teal-50/60 dark:bg-teal-950/40 border-teal-400 dark:border-cyan-500 shadow-2xs'
                          : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono font-bold text-slate-500 dark:text-slate-400">
                          {t.id} · {formatDisplayDate(t.createdAt)}
                        </span>
                        <span
                          className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                            t.status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                              : 'bg-amber-100 text-amber-900 border border-amber-300'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>

                      <h4 className="text-xs font-black text-teal-950 dark:text-white mt-1 line-clamp-1">
                        {t.subject}
                      </h4>
                      {t.orderTitle && (
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold line-clamp-1">
                          Order: {t.orderTitle}
                        </p>
                      )}

                      <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2 mt-1">
                        {t.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Live Chat / Resolution Details Box */}
            {selectedTicketForChat && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black text-teal-950 dark:text-white">
                    Live Chat ({selectedTicketForChat.id})
                  </h4>
                  <span className="text-[10px] text-slate-400 font-mono">
                    Priority: {selectedTicketForChat.priority.toUpperCase()}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 max-h-48 overflow-y-auto space-y-2">
                  {selectedTicketForChat.chatHistory?.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`text-xs p-2.5 rounded-xl max-w-[90%] leading-relaxed ${
                        msg.sender === 'customer'
                          ? 'ml-auto bg-teal-800 text-white rounded-br-none'
                          : 'mr-auto bg-white dark:bg-[#0E1A38] border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 rounded-bl-none shadow-2xs'
                      }`}
                    >
                      <p>{msg.text}</p>
                      <span className="text-[9px] opacity-75 block text-right mt-1">
                        {formatDisplayDateTime(msg.timestamp)}
                      </span>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleSendChatMessage} className="flex items-center space-x-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Type reply to support agent..."
                    className="flex-1 px-3 py-2 text-xs bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl focus:border-teal-500 focus:outline-hidden"
                  />
                  <button
                    type="submit"
                    disabled={isSendingReply || !chatInput.trim()}
                    className="p-2 bg-teal-800 hover:bg-teal-900 disabled:opacity-50 text-white rounded-xl cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
