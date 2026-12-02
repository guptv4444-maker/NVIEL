import React, { useState, useEffect, useRef } from 'react';
import {
  Sparkles,
  MessageSquare,
  X,
  Send,
  Zap,
  Bot,
  ShieldCheck,
  Maximize2,
  Eye,
  RefreshCw,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Volume1,
  Globe,
  Paperclip,
  Image as ImageIcon,
  CheckCircle2,
  Clock,
  MapPin,
  Tag,
  Truck,
  DollarSign,
  AlertCircle,
  HelpCircle,
  Award,
  Star,
  Square,
  ArrowRight,
  ExternalLink,
  ChevronRight,
  UserCheck,
  Edit3
} from 'lucide-react';
import { NvielLogo } from './NvielLogo';
import { sanitizeInput } from '../utils/security';
import { useBackButton } from '../utils/useBackButton';
import { useSwipeGesture } from '../utils/useSwipeGesture';
import { triggerHaptic } from '../utils/deviceNativeFeatures';
import { speakAiResponse, stopAiSpeaking, SuperiorSpeechRecognizer, unlockAudioContext } from '../utils/voiceEngine';
import { useLanguage } from '../utils/LanguageContext';
import { CustomRequest, CreatorProfile, CreatorBid, UserAccount } from '../types';
import { InitialDemandProductData } from './PostRequestModal';
import { getActiveSessionToken } from '../lib/sessionManager';
import { appToast } from '../utils/appDialogs';

export interface AiAssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  requests?: CustomRequest[];
  creators?: CreatorProfile[];
  currentUser?: UserAccount | null;
  onRequestCreated?: (newReq: CustomRequest) => void;
  onNavigateTab?: (tab: 'philosophy' | 'customer' | 'creator' | 'gallery' | 'admin') => void;
  onOpenPostModal?: (initialData?: InitialDemandProductData) => void;
  onOpenPaymentModal?: (target: { request: CustomRequest; bid: CreatorBid }) => void;
}

export interface ActionCardData {
  type:
    | 'custom_request_confirmation'
    | 'creator_list'
    | 'order_status'
    | 'bid_comparison'
    | 'request_created_success'
    | 'human_handoff';
  data?: any;
  creators?: CreatorProfile[];
  order?: any;
  comparison?: any;
  request?: CustomRequest;
}

export interface MessageItem {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  images?: string[];
  userAttachedImage?: string;
  actionCard?: ActionCardData;
  timestamp: string;
}

export const AiAssistantDrawer: React.FC<AiAssistantDrawerProps> = ({
  isOpen,
  onClose,
  requests = [],
  creators = [],
  currentUser = null,
  onRequestCreated,
  onNavigateTab,
  onOpenPostModal,
  onOpenPaymentModal
}) => {
  useBackButton(isOpen, onClose, 'aiAssistantDrawer');
  const { language, setLanguage } = useLanguage();

  const initialGreeting =
    language === 'hi'
      ? 'नमस्ते! मैं NVIEL REAL AI एजेंट हूँ — आपका पर्सनल मार्केटप्लेस असिस्टेंट। मुझसे किसी भी कस्टम विचार के लिए कारीगर ढूंढने, नया ऑर्डर पोस्ट करने, आर्डर ट्रैकिंग या क्रिएटर बिड कंपेयर करने के लिए कहें!'
      : 'Hello! I am NVIEL Real AI Agent — your active marketplace assistant. Ask me to find creators, post custom requests, track your order status, or compare creator bids!';

  const [messages, setMessages] = useState<MessageItem[]>([
    {
      id: 'msg-init',
      role: 'assistant',
      text: initialGreeting,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [inputMsg, setInputMsg] = useState('');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [drawerStyle, setDrawerStyle] = useState<'studio' | 'artisan' | 'sketch' | 'luxury'>('studio');
  const [lightboxImg, setLightboxImg] = useState<string | null>(null);

  // Voice Chat & Speech States
  const [isListening, setIsListening] = useState(false);
  const [isTtsEnabled, setIsTtsEnabled] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [volumeMeter, setVolumeMeter] = useState(0);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recognizerRef = useRef<SuperiorSpeechRecognizer | null>(null);

  const swipeHandlers = useSwipeGesture({
    onSwipeRight: () => {
      triggerHaptic('medium');
      onClose();
    },
    onSwipeDown: () => {
      triggerHaptic('medium');
      onClose();
    },
    threshold: 40
  });

  // Scroll to bottom on new messages
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isLoading]);

  // Sync language with speech recognizer
  useEffect(() => {
    if (recognizerRef.current) {
      recognizerRef.current.setLanguage(language);
    }
  }, [language]);

  // Initialize Speech Recognizer
  useEffect(() => {
    recognizerRef.current = new SuperiorSpeechRecognizer(
      (text) => {
        setInputMsg(text);
      },
      (listening, notice) => {
        setIsListening(listening);
        setSpeechNotice(notice);
      },
      (volume) => {
        setVolumeMeter(volume);
      },
      language
    );

    return () => {
      stopAiSpeaking();
      recognizerRef.current?.stopListening();
    };
  }, []);

  const handleSpeakText = (textToSpeak: string) => {
    if (!isTtsEnabled) return;

    // First try browser natural TTS
    speakAiResponse(
      textToSpeak,
      language,
      () => {
        setIsSpeaking(true);
        setSpeechNotice(language === 'hi' ? '🔊 NVIEL AI जवाब बोल रहा है...' : '🔊 NVIEL AI Speaking Response...');
      },
      () => {
        setIsSpeaking(false);
        setSpeechNotice(null);
      },
      async (_err) => {
        // Fallback to server Gemini TTS endpoint
        try {
          const token = getActiveSessionToken();
          const res = await fetch('/api/ai/agent-chat/tts', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'Authorization': `Bearer ${token}`, 'x-nviel-session-token': token } : {})
            },
            body: JSON.stringify({ text: textToSpeak.slice(0, 300), language })
          });
          if (res.ok) {
            const data = await res.json();
            if (data.audioBase64) {
              const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
              audio.onplay = () => setIsSpeaking(true);
              audio.onended = () => setIsSpeaking(false);
              audio.play();
            }
          }
        } catch (_e) {
          setIsSpeaking(false);
        }
      }
    );
  };

  const toggleVoiceInput = () => {
    unlockAudioContext();
    if (isSpeaking) {
      stopAiSpeaking();
      setIsSpeaking(false);
    }

    if (isListening) {
      recognizerRef.current?.stopListening();
    } else {
      recognizerRef.current?.startListening(language);
    }
  };

  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      appToast.error(language === 'hi' ? 'कृपया केवल एक वैध छवि (Image) फ़ाइल चुनें।' : 'Please select a valid image file.');
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      appToast.error(language === 'hi' ? 'फ़ाइल बहुत बड़ी है (अधिकतम 8MB)।' : 'Image is too large (max 8MB).');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64Str = event.target?.result as string;
      setAttachedImage(base64Str);
      triggerHaptic('light');
    };
    reader.readAsDataURL(file);
  };

  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsLoading(false);
  };

  const generateImagesForPrompt = async (promptText: string) => {
    setIsLoading(true);
    const userMsgId = `msg-${Date.now()}`;
    setMessages((prev) => [
      ...prev,
      {
        id: userMsgId,
        role: 'user',
        text: `Generate ${drawerStyle.toUpperCase()} style AI concept image for: ${promptText}`,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);

    const stylePrefixes: Record<string, string> = {
      studio: 'photorealistic studio product photograph 8k clean lighting',
      artisan: 'handcrafted artisan workshop detail texture closeup',
      sketch: 'artisan blueprint sketch architectural technical drawing',
      luxury: 'luxury display showcase elegant cinematic lighting'
    };

    const finalPrompt = `${promptText} - ${stylePrefixes[drawerStyle] || stylePrefixes.studio}`;

    try {
      const token = getActiveSessionToken();
      const res = await fetch('/api/ai/generate-concept-images', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}`, 'x-nviel-session-token': token } : {})
        },
        body: JSON.stringify({ prompt: finalPrompt, count: 3 })
      });

      if (!res.ok) throw new Error('Failed to generate images');
      const data = await res.json();

      const aiMsgId = `msg-ai-${Date.now()}`;
      const replyText =
        language === 'hi'
          ? `यहाँ "${promptText}" (${drawerStyle.toUpperCase()} स्टाइल) के लिए 3 सुपरचार्ज्ड AI कॉन्सेप्ट रेंडर दिए गए हैं:`
          : `Here are 3 custom AI concept renders for "${promptText}" (${drawerStyle.toUpperCase()} style):`;

      setMessages((prev) => [
        ...prev,
        {
          id: aiMsgId,
          role: 'assistant',
          text: replyText,
          images: data.images || [],
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
      handleSpeakText(replyText);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `msg-ai-img-err-${Date.now()}`,
          role: 'assistant',
          text:
            language === 'hi'
              ? 'कॉन्सेप्ट इमेज अभी जनरेट नहीं हो सकी। कृपया अपना GEMINI_API_KEY कॉन्फ़िगरेशन जांचें या फिर से प्रयास करें।'
              : `Could not generate AI concept images right now (${err?.message || 'Service unavailable'}). Please check server GEMINI_API_KEY configuration and retry.`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();

    const cleanMsg = sanitizeInput(inputMsg.trim());
    const currentImg = attachedImage;

    if ((!cleanMsg && !currentImg) || isLoading) return;

    // Detect image generation request
    const lower = cleanMsg.toLowerCase();
    if (
      lower.startsWith('image ') ||
      lower.includes('generate image') ||
      lower.includes('draw ') ||
      lower.includes('create picture') ||
      lower.includes('concept image') ||
      lower.includes('फोटो बनाओ') ||
      lower.includes('इमेज बनाओ') ||
      lower.includes('चित्र बनाओ') ||
      lower.includes('तस्वीर बनाओ')
    ) {
      setInputMsg('');
      setAttachedImage(null);
      const promptToGen =
        cleanMsg
          .replace(/generate image|create image|show image|draw|picture|concept image|फोटो बनाओ|इमेज बनाओ|चित्र बनाओ|तस्वीर बनाओ|बनाओ|बना दो/gi, '')
          .trim() || cleanMsg;
      await generateImagesForPrompt(promptToGen);
      return;
    }

    setInputMsg('');
    setAttachedImage(null);

    const userMsgId = `msg-user-${Date.now()}`;
    const newUserMsg: MessageItem = {
      id: userMsgId,
      role: 'user',
      text: cleanMsg || (language === 'hi' ? 'संलग्न संदर्भ चित्र विश्लेषण' : 'Uploaded reference image for analysis'),
      userAttachedImage: currentImg || undefined,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    setMessages((prev) => [...prev, newUserMsg]);
    setIsLoading(true);

    abortControllerRef.current = new AbortController();

    // Prepare conversation history for server
    const historyPayload = messages.slice(-6).map((m) => ({
      role: m.role,
      parts: [{ text: m.text }]
    }));

    // Prepare image payload if present
    let imagePayload = null;
    if (currentImg && currentImg.includes('base64,')) {
      const mime = currentImg.split(';')[0].replace('data:', '') || 'image/png';
      const rawBase64 = currentImg.split('base64,')[1];
      imagePayload = {
        inlineData: {
          mimeType: mime,
          data: rawBase64
        }
      };
    }

    try {
      const token = getActiveSessionToken();
      const res = await fetch('/api/ai/agent-chat/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}`, 'x-nviel-session-token': token } : {})
        },
        signal: abortControllerRef.current.signal,
        body: JSON.stringify({
          userMessage: cleanMsg,
          language,
          history: historyPayload,
          image: imagePayload,
          userInfo: currentUser
            ? {
                name: currentUser.name,
                email: currentUser.email,
                role: currentUser.role,
                city: currentUser.city || '',
                state: currentUser.state || ''
              }
            : { name: 'Guest', role: 'customer', city: '' },
          marketplaceCreators: creators.slice(0, 15),
          marketplaceRequests: requests.slice(0, 15)
        })
      });

      if (!res.ok) throw new Error('AI Agent service request failed');
      const data = await res.json();

      const aiReply = data.reply || (language === 'hi' ? 'NVIEL AI आपकी मदद के लिए तैयार है!' : 'NVIEL AI is here to help!');
      const aiMsgId = `msg-ai-${Date.now()}`;

      setMessages((prev) => [
        ...prev,
        {
          id: aiMsgId,
          role: 'assistant',
          text: aiReply,
          actionCard: data.actionCard || undefined,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);

      handleSpeakText(aiReply);
    } catch (err: any) {
      if (err.name === 'AbortError') {
        setMessages((prev) => [
          ...prev,
          {
            id: `msg-ai-cancel-${Date.now()}`,
            role: 'assistant',
            text: language === 'hi' ? '⚠️ जवाब जनरेशन रोक दिया गया।' : '⚠️ Generation stopped.',
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
      } else {
        const errorReply =
          language === 'hi'
            ? 'AI एजेंट अभी अनुरोध प्रोसेस नहीं कर सका। कृपया कुछ क्षण बाद पुनः प्रयास करें।'
            : 'NVIEL AI Agent is currently unable to reach the AI service. Please verify your server configuration and try again.';

        setMessages((prev) => [
          ...prev,
          {
            id: `msg-ai-err-${Date.now()}`,
            role: 'assistant',
            text: errorReply,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  // Confirm and Post Request through AI Agent Action
  const handleConfirmPostFromCard = (data: any) => {
    triggerHaptic('heavy');
    const newReq: CustomRequest = {
      id: `req-${Date.now().toString().slice(-6)}`,
      title: data.title || 'Custom Handcrafted Item',
      rawDescription: data.description || 'Custom request extracted by NVIEL AI',
      category: data.category || 'Personalized Clothing',
      subCategory: data.subCategory || 'Custom Item',
      customerName: currentUser?.name || '',
      customerEmail: currentUser?.email || '',
      customerId: currentUser?.id || '',
      customerCity: currentUser?.city || '',
      customerState: currentUser?.state || '',
      budgetMax: Number(data.budgetMax) || 1500,
      deadlineDays: Number(data.deadlineDays) || 5,
      status: 'open',
      matchingRadiusStage: 'same_city',
      createdAt: new Date().toISOString(),
      requestedColor: data.requestedColor || '',
      requestedSize: data.requestedSize || '',
      bids: [],
      escrowStatus: 'unfunded'
    };

    if (onRequestCreated) {
      onRequestCreated(newReq);
    }

    setMessages((prev) => [
      ...prev,
      {
        id: `msg-posted-${Date.now()}`,
        role: 'assistant',
        text:
          language === 'hi'
            ? `🎉 बधाई हो! आपका कस्टम ऑर्डर "${newReq.title}" NVIEL पर लाइव पोस्ट कर दिया गया है! निकटतम प्रमाणित कारीगरों को नोटिफिकेशन भेज दिया गया है।`
            : `🎉 Congratulations! Your custom request "${newReq.title}" is now LIVE on NVIEL marketplace! Matching verified creators have been notified.`,
        actionCard: {
          type: 'request_created_success',
          request: newReq
        },
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[100] overflow-hidden">
      {/* Backdrop */}
      <div onClick={onClose} className="fixed inset-0 bg-teal-950/70 dark:bg-black/85 backdrop-blur-sm transition-opacity" />

      {/* Drawer Container */}
      <div
        {...swipeHandlers}
        className="fixed inset-0 sm:left-auto sm:right-0 sm:w-full sm:max-w-md z-[100] bg-white dark:bg-[#0A1227] text-slate-900 dark:text-slate-100 shadow-2xl border-l border-slate-200 dark:border-cyan-500/20 flex flex-col h-full max-h-full overflow-hidden animate-in slide-in-from-right duration-300"
      >
        {/* Mobile Pull Handle */}
        <div className="sm:hidden bg-teal-950 pt-2 pb-1 flex flex-col items-center justify-center shrink-0">
          <div className="w-10 h-1 bg-amber-400/80 rounded-full" />
        </div>

        {/* Drawer Header */}
        <div className="p-3.5 sm:p-4 bg-teal-900 dark:bg-[#091224] text-white flex items-center justify-between shrink-0 border-b border-teal-800 dark:border-slate-800">
          <div className="flex items-center space-x-2">
            <NvielLogo size="sm" lightText={true} />
            <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-400" />
              <span>REAL AI AGENT</span>
            </span>
          </div>

          <div className="flex items-center space-x-1.5 sm:space-x-2">
            {/* Language Switcher */}
            <div className="flex items-center bg-slate-800 p-0.5 rounded-lg border border-slate-700">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`px-1.5 py-0.5 rounded text-[10px] font-black transition-all cursor-pointer ${
                  language === 'en' ? 'bg-amber-500 text-teal-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLanguage('hi')}
                className={`px-1.5 py-0.5 rounded text-[10px] font-black transition-all cursor-pointer ${
                  language === 'hi' ? 'bg-amber-500 text-teal-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                हिंदी
              </button>
            </div>

            {/* TTS Speaker Toggle */}
            <button
              type="button"
              onClick={() => {
                if (isSpeaking) stopAiSpeaking();
                setIsTtsEnabled(!isTtsEnabled);
              }}
              title={isTtsEnabled ? 'Voice Response ON' : 'Voice Response Muted'}
              className={`p-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1 cursor-pointer ${
                isTtsEnabled
                  ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 hover:bg-amber-500/30'
                  : 'bg-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              {isTtsEnabled ? <Volume2 className="w-4 h-4 text-amber-400" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
              <span className="text-[10px] hidden sm:inline">{isTtsEnabled ? 'Voice ON' : 'Muted'}</span>
            </button>

            <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Voice Status Bar */}
        {(speechNotice || isSpeaking || isListening) && (
          <div className="px-3 py-2 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between text-xs text-amber-900 dark:text-amber-300 font-bold animate-in fade-in">
            <div className="flex items-center gap-2">
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-amber-500"></span>
              <span>
                {speechNotice ||
                  (isListening
                    ? language === 'hi'
                      ? '🎙️ आवाज़ चालू: अपनी पसंद बोलें...'
                      : '🎙️ Voice Active: Speak your request...'
                    : language === 'hi'
                    ? '🔊 NVIEL AI जवाब बोल रहा है...'
                    : '🔊 NVIEL AI Speaking Response...')}
              </span>

              {isListening && (
                <div className="flex items-end gap-0.5 h-3 ml-1">
                  <span className="w-1 bg-amber-500 rounded-full transition-all duration-75" style={{ height: `${Math.max(20, volumeMeter)}%` }}></span>
                  <span className="w-1 bg-amber-500 rounded-full transition-all duration-75" style={{ height: `${Math.max(15, volumeMeter * 0.8)}%` }}></span>
                  <span className="w-1 bg-amber-500 rounded-full transition-all duration-75" style={{ height: `${Math.max(30, volumeMeter * 1.2)}%` }}></span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {isListening && (
                <button
                  onClick={toggleVoiceInput}
                  className="text-[10px] bg-red-500 text-white px-2 py-0.5 rounded-md hover:bg-red-600 font-bold"
                >
                  Done
                </button>
              )}
              {isSpeaking && (
                <button
                  onClick={() => {
                    stopAiSpeaking();
                    setIsSpeaking(false);
                    setSpeechNotice(null);
                  }}
                  className="text-[10px] bg-amber-200 text-amber-900 px-2 py-0.5 rounded-md hover:bg-amber-300 font-bold"
                >
                  Stop Voice
                </button>
              )}
            </div>
          </div>
        )}

        {/* Message Stream */}
        <div className="flex-1 min-h-0 p-4 overflow-y-auto space-y-4 bg-slate-50/50 dark:bg-slate-900/50">
          {messages.map((m) => (
            <div key={m.id} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
              <div
                className={`max-w-[88%] p-3.5 rounded-2xl text-xs leading-relaxed relative group shadow-2xs ${
                  m.role === 'user'
                    ? 'bg-teal-900 dark:bg-amber-500 text-white dark:text-teal-950 font-medium rounded-br-xs'
                    : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-xs'
                }`}
              >
                {/* User attached image preview */}
                {m.userAttachedImage && (
                  <div className="mb-2 rounded-xl overflow-hidden max-h-48 border border-white/20">
                    <img src={m.userAttachedImage} alt="User attachment" className="w-full h-full object-cover" />
                  </div>
                )}

                {/* Message text content */}
                <div className="whitespace-pre-wrap">{m.text}</div>

                {/* Read Aloud button for AI responses */}
                {m.role === 'assistant' && (
                  <div className="mt-2 flex items-center justify-between border-t border-slate-100 dark:border-slate-700/60 pt-1.5">
                    <span className="text-[9px] text-slate-400 font-medium">{m.timestamp}</span>
                    <button
                      type="button"
                      onClick={() => handleSpeakText(m.text)}
                      className="text-[10px] font-bold text-amber-800 dark:text-amber-300 hover:text-amber-900 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-200/80 dark:border-amber-800/60 px-2 py-0.5 rounded-md flex items-center gap-1 transition-all cursor-pointer"
                    >
                      <Volume1 className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                      <span>Read Aloud</span>
                    </button>
                  </div>
                )}

                {/* AI Renders Images */}
                {m.images && m.images.length > 0 && (
                  <div className="mt-2.5 grid grid-cols-3 gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-700">
                    {m.images.map((img, i) => (
                      <div
                        key={i}
                        onClick={() => setLightboxImg(img)}
                        className="relative block rounded-xl overflow-hidden aspect-square border border-slate-200 dark:border-slate-700 hover:border-amber-400 cursor-pointer group bg-teal-900"
                      >
                        <img src={img} alt={`AI concept ${i + 1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                        <div className="absolute inset-0 bg-teal-950/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <Maximize2 className="w-4 h-4 text-white" />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* INTERACTIVE ACTION CARDS */}
                {m.actionCard && (
                  <div className="mt-3 text-slate-900 dark:text-slate-100">
                    {/* CARD 1: CUSTOM REQUEST CONFIRMATION CARD */}
                    {m.actionCard.type === 'custom_request_confirmation' && m.actionCard.data && (
                      <div className="p-3.5 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/60 rounded-xl space-y-2.5 shadow-sm">
                        <div className="flex items-center justify-between border-b border-amber-200 dark:border-amber-800/60 pb-2">
                          <span className="text-[11px] font-black text-amber-900 dark:text-amber-300 flex items-center gap-1">
                            <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span>CUSTOM REQUEST SPECIFICATION</span>
                          </span>
                          <span className="text-[10px] font-bold bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200 px-2 py-0.5 rounded-md">
                            Ready to Post
                          </span>
                        </div>

                        <div className="space-y-1.5 text-[11px]">
                          <div>
                            <span className="font-bold text-slate-500 dark:text-slate-400">Title: </span>
                            <span className="font-extrabold text-slate-900 dark:text-white">{m.actionCard.data.title}</span>
                          </div>
                          <div>
                            <span className="font-bold text-slate-500 dark:text-slate-400">Category: </span>
                            <span className="font-semibold">{m.actionCard.data.category} ({m.actionCard.data.subCategory})</span>
                          </div>
                          <div className="flex items-center gap-3 pt-1">
                            <div>
                              <span className="font-bold text-slate-500 dark:text-slate-400">Budget: </span>
                              <span className="font-black text-teal-700 dark:text-teal-400">₹{m.actionCard.data.budgetMax}</span>
                            </div>
                            <div>
                              <span className="font-bold text-slate-500 dark:text-slate-400">Deadline: </span>
                              <span className="font-black text-amber-700 dark:text-amber-400">{m.actionCard.data.deadlineDays} Days</span>
                            </div>
                          </div>
                          {m.actionCard.data.keyDetails?.length > 0 && (
                            <div className="pt-1">
                              <span className="font-bold text-slate-500 dark:text-slate-400">Extracted Specs:</span>
                              <ul className="list-disc list-inside mt-0.5 space-y-0.5 text-[10px] text-slate-700 dark:text-slate-300">
                                {m.actionCard.data.keyDetails.map((kd: string, kIdx: number) => (
                                  <li key={kIdx}>{kd}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-amber-200 dark:border-amber-800/60">
                          <button
                            type="button"
                            onClick={() => {
                              if (onOpenPostModal) {
                                onOpenPostModal({
                                  title: m.actionCard?.data.title,
                                  category: m.actionCard?.data.category,
                                  description: m.actionCard?.data.description,
                                  budgetMax: m.actionCard?.data.budgetMax,
                                  deadlineDays: m.actionCard?.data.deadlineDays
                                });
                              }
                            }}
                            className="flex-1 py-1.5 px-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-100 font-bold rounded-lg text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit Specs</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleConfirmPostFromCard(m.actionCard?.data)}
                            className="flex-1 py-1.5 px-2 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black rounded-lg text-[11px] flex items-center justify-center gap-1 shadow-sm cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Confirm & Post Request</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* CARD 2: CREATOR LIST CARD */}
                    {m.actionCard.type === 'creator_list' && Array.isArray(m.actionCard.creators) && (
                      <div className="p-3 bg-teal-50/80 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/60 rounded-xl space-y-2">
                        <div className="text-[11px] font-black text-teal-900 dark:text-teal-300 flex items-center justify-between">
                          <span>MATCHED VERIFIED CREATORS ({m.actionCard.creators.length})</span>
                          <UserCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        </div>
                        <div className="space-y-2">
                          {m.actionCard.creators.slice(0, 3).map((cr) => (
                            <div key={cr.id} className="p-2 bg-white dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                <img src={cr.avatar} alt={cr.name} className="w-8 h-8 rounded-full object-cover shrink-0" />
                                <div className="min-w-0">
                                  <div className="font-bold text-[11px] line-clamp-2">{cr.name}</div>
                                  <div className="text-[10px] text-slate-500 flex items-center gap-1">
                                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                    <span>{cr.rating} ({cr.completedOrders} orders)</span>
                                    <span>• {cr.city}</span>
                                  </div>
                                </div>
                              </div>
                              <button
                                onClick={() => {
                                  if (onNavigateTab) onNavigateTab('customer');
                                  onClose();
                                }}
                                className="px-2 py-1 bg-amber-500 text-teal-950 text-[10px] font-bold rounded hover:bg-amber-400 cursor-pointer shrink-0"
                              >
                                View
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* CARD 3: ORDER STATUS CARD */}
                    {m.actionCard.type === 'order_status' && m.actionCard.order && (
                      <div className="p-3 bg-cyan-50/80 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-800/60 rounded-xl space-y-2">
                        <div className="flex items-center justify-between text-[11px] font-black text-cyan-900 dark:text-cyan-300">
                          <span>ORDER STATUS #{m.actionCard.order.requestId}</span>
                          <span className="uppercase font-extrabold px-1.5 py-0.5 rounded bg-cyan-200 dark:bg-cyan-900 text-cyan-900 dark:text-cyan-100 text-[9px]">
                            {m.actionCard.order.status}
                          </span>
                        </div>
                        <div className="text-[11px] space-y-1 text-slate-700 dark:text-slate-300">
                          <div><span className="font-bold">Title:</span> {m.actionCard.order.title}</div>
                          <div>
                            <span className="font-bold">Delivery Stage:</span>{' '}
                            <span className="capitalize font-semibold">
                              {(m.actionCard.order.deliveryLogistics?.currentStatus || m.actionCard.order.status || '').replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div>
                            <span className="font-bold">Partner:</span>{' '}
                            {m.actionCard.order.deliveryLogistics?.partner || 'Pending'}
                            {m.actionCard.order.deliveryLogistics?.riderName ? ` · ${m.actionCard.order.deliveryLogistics.riderName}` : ''}
                            {m.actionCard.order.deliveryLogistics?.trackingNumber ? ` (${m.actionCard.order.deliveryLogistics.trackingNumber})` : ''}
                          </div>
                          {m.actionCard.order.deliveryLogistics?.otpForDelivery && (
                            <div><span className="font-bold">Delivery OTP:</span> <span className="font-mono bg-cyan-100 dark:bg-cyan-900 px-1 py-0.5 rounded font-black text-cyan-900 dark:text-cyan-200">{m.actionCard.order.deliveryLogistics.otpForDelivery}</span></div>
                          )}
                        </div>
                        <button
                          onClick={() => {
                            if (onNavigateTab) onNavigateTab('customer');
                            onClose();
                          }}
                          className="w-full py-1.5 bg-cyan-700 hover:bg-cyan-600 text-white font-bold rounded-lg text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>Track Order in Dashboard</span>
                        </button>
                      </div>
                    )}

                    {/* CARD 4: BID COMPARISON CARD */}
                    {m.actionCard.type === 'bid_comparison' && m.actionCard.comparison && (
                      <div className="p-3 bg-purple-50/80 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800/60 rounded-xl space-y-2">
                        <div className="text-[11px] font-black text-purple-900 dark:text-purple-300 flex items-center justify-between">
                          <span>CREATOR BIDS COMPARISON</span>
                          <DollarSign className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                        </div>
                        <div className="space-y-2">
                          {m.actionCard.comparison.comparisons?.map((c: any, idx: number) => (
                            <div key={idx} className="p-2 bg-white dark:bg-slate-800 rounded-lg border border-purple-100 dark:border-slate-700 space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-bold">
                                <span>{c.creatorName}</span>
                                <span className="text-teal-700 dark:text-teal-400 font-black">{c.priceQuote}</span>
                              </div>
                              <div className="text-[10px] text-slate-500 flex items-center gap-2">
                                <span>⭐ {c.rating}</span>
                                <span>⏱️ {c.completionDays}</span>
                                <span className="text-amber-600 dark:text-amber-400 font-semibold">{c.savingsFromBudget}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* CARD 5: REQUEST SUCCESS CREATED */}
                    {m.actionCard.type === 'request_created_success' && m.actionCard.request && (
                      <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700/60 rounded-xl space-y-2">
                        <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-300 font-black text-[11px]">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>REQUEST LIVE ON MARKETPLACE</span>
                        </div>
                        <div className="text-[11px] text-slate-700 dark:text-slate-300">
                          Request ID: <span className="font-mono font-bold text-slate-900 dark:text-white">{m.actionCard.request.id}</span>
                        </div>
                        <button
                          onClick={() => {
                            if (onNavigateTab) onNavigateTab('customer');
                            onClose();
                          }}
                          className="w-full py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white font-bold rounded-lg text-[11px] flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>View Request & Proposals</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}

          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between gap-3 shadow-xs">
                <div className="flex items-center space-x-2">
                  <div className="w-4 h-4 border-2 border-amber-500 border-t-transparent rounded-full animate-spin" />
                  <span className="font-semibold text-[11px]">NVIEL AI Agent Processing Request & Data Tools...</span>
                </div>
                <button
                  onClick={handleStopGeneration}
                  className="p-1 rounded bg-slate-100 dark:bg-slate-700 hover:bg-red-500 hover:text-white transition-colors cursor-pointer"
                  title="Stop Generation"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Style Selector */}
        <div className="shrink-0 px-3 py-1.5 bg-teal-900 dark:bg-slate-950 border-t border-slate-800 flex items-center justify-between text-[10px]">
          <span className="text-amber-400 font-extrabold flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-400" />
            <span>AI Render Style:</span>
          </span>
          <div className="flex items-center gap-1">
            {[
              { id: 'studio', label: '📸 Studio' },
              { id: 'artisan', label: '🎨 Artisan' },
              { id: 'sketch', label: '🖌️ Blueprint' },
              { id: 'luxury', label: '💎 Luxury' }
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => setDrawerStyle(st.id as any)}
                className={`px-2 py-0.5 rounded-lg font-bold transition-all cursor-pointer ${
                  drawerStyle === st.id ? 'bg-amber-500 text-teal-950 shadow-2xs' : 'text-slate-400 hover:text-white'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Attached Image Bar */}
        {attachedImage && (
          <div className="shrink-0 px-3 py-2 bg-amber-500/10 border-t border-amber-500/20 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <img src={attachedImage} alt="Attachment" className="w-8 h-8 rounded-lg object-cover border border-amber-400" />
              <span className="text-[11px] font-bold text-amber-900 dark:text-amber-300">Reference Image Attached</span>
            </div>
            <button onClick={() => setAttachedImage(null)} className="p-1 text-slate-400 hover:text-red-500 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Quick Prompt Chips */}
        <div className="shrink-0 p-2 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex overflow-x-auto gap-1.5 scrollbar-none text-[11px]">
          <button
            onClick={() => generateImagesForPrompt(language === 'hi' ? 'हाथ से पेंट की गई कैनवास आर्ट' : 'Hand-painted ocean wave canvas art')}
            className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-amber-900 dark:text-amber-300 font-extrabold border border-amber-200 dark:border-amber-800/60 rounded-lg whitespace-nowrap flex items-center gap-1 cursor-pointer"
          >
            <Sparkles className="w-3 h-3 text-amber-600 dark:text-amber-400" />
            <span>{language === 'hi' ? '✨ AI इमेज बनाएं' : '✨ Generate AI Concept Image'}</span>
          </button>
          <button
            onClick={() => setInputMsg(language === 'hi' ? 'मुंबई में टी-शर्ट कारीगर ढूंढो' : 'Find t-shirt creators in Mumbai')}
            className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg whitespace-nowrap font-medium cursor-pointer"
          >
            {language === 'hi' ? '🔍 मुंबई कारीगर' : '🔍 Find Creators'}
          </button>
          <button
            onClick={() => setInputMsg(language === 'hi' ? 'मेरे ऑर्डर का स्टेटस क्या है?' : 'What is the status of my order?')}
            className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg whitespace-nowrap font-medium cursor-pointer"
          >
            {language === 'hi' ? '📦 ऑर्डर स्टेटस' : '📦 Order Status'}
          </button>
          <button
            onClick={() => setInputMsg(language === 'hi' ? 'मेरे ऑर्डर की बिड्स की तुलना करें' : 'Compare bids on my custom request')}
            className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg whitespace-nowrap font-medium cursor-pointer"
          >
            {language === 'hi' ? '⚖️ बिड तुलना' : '⚖️ Compare Bids'}
          </button>
        </div>

        {/* Hidden File Input for Image Attachment */}
        <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageFileChange} className="hidden" />

        {/* Input Form */}
        <form onSubmit={handleSendMessage} className="shrink-0 p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center space-x-2">
          {/* File Attachment Button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Attach reference image"
            className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer shrink-0"
          >
            <ImageIcon className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </button>

          {/* Voice Input Button */}
          <button
            type="button"
            onClick={toggleVoiceInput}
            title={language === 'hi' ? 'बोलकर संदेश दें' : 'Voice input - click to speak'}
            className={`p-2.5 rounded-xl text-xs font-bold transition-all border cursor-pointer shrink-0 ${
              isListening
                ? 'bg-red-500 text-white border-red-600 animate-pulse'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-amber-100 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700'
            }`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
          </button>

          <input
            type="text"
            value={inputMsg}
            onChange={(e) => setInputMsg(e.target.value)}
            placeholder={
              isListening
                ? language === 'hi'
                  ? '🎙️ सुन रहे हैं... बोलिए!'
                  : '🎙️ Listening... speak your prompt!'
                : language === 'hi'
                ? 'सवाल पूछें या "तस्वीर बनाओ..." बोलें'
                : 'Ask AI or say "Custom hoodie budget ₹2000..."'
            }
            className="flex-1 min-w-0 px-3.5 py-2.5 bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 rounded-xl text-xs outline-none focus:ring-2 focus:ring-amber-500 font-medium border border-slate-200 dark:border-slate-800"
          />

          <button
            type="submit"
            disabled={(!inputMsg.trim() && !attachedImage) || isLoading}
            className="p-2.5 bg-amber-500 text-teal-950 font-black rounded-xl hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>

        {/* Lightbox Overlay */}
        {lightboxImg && (
          <div className="fixed inset-0 z-50 bg-white/95 dark:bg-black/90 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
            <div className="relative max-w-lg w-full bg-teal-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl space-y-4 p-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-amber-400" />
                  <h3 className="text-xs font-black text-white">NVIEL AI High-Res Concept Render</h3>
                </div>
                <button onClick={() => setLightboxImg(null)} className="p-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="relative rounded-2xl overflow-hidden bg-teal-950 aspect-square max-h-[50dvh] flex items-center justify-center">
                <img src={lightboxImg} alt="High res concept render" className="w-full h-full object-contain" />
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <a
                  href={lightboxImg}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <Maximize2 className="w-4 h-4" />
                  <span>Open Full Image in New Tab</span>
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
