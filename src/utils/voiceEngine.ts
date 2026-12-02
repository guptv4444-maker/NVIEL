// Superior Voice Engine for NVIEL AI - Multilingual Speech Recognition & Speech Synthesis (TTS)
// Supports English (en-US) and Hindi (hi-IN) for Individual Creators, Small Businesses & Customers

import { getSupportedAudioMimeType } from './deviceNativeFeatures';

export type LanguageCode = 'en' | 'hi';

export interface VoiceEngineStatus {
  isListening: boolean;
  isSpeaking: boolean;
  transcript: string;
  errorNotice: string | null;
  volumeLevel: number;
}

let audioCtx: AudioContext | null = null;

// Ensure browser AudioContext is unlocked on user interaction
export const unlockAudioContext = () => {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
};

// Select the highest-quality natural voice for chosen language (English or Hindi)
export const getBestVoice = (langCode: LanguageCode = 'en'): SpeechSynthesisVoice | null => {
  if (!('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  if (langCode === 'hi') {
    // Priority order for Hindi voices
    const hindiPreferred = [
      'Google हिन्दी',
      'Google Hindi',
      'Microsoft Hemant',
      'Microsoft Kalpana',
      'Hindi India',
      'hi-IN'
    ];
    for (const pref of hindiPreferred) {
      const found = voices.find(
        (v) =>
          v.name.toLowerCase().includes(pref.toLowerCase()) ||
          v.lang.toLowerCase().replace('_', '-').includes('hi')
      );
      if (found) return found;
    }
    const anyHindi = voices.find((v) => v.lang.startsWith('hi'));
    if (anyHindi) return anyHindi;
  }

  // Priority order for natural-sounding English voices
  const englishPreferred = [
    'Google US English',
    'Google UK English Female',
    'Google UK English Male',
    'Samantha',
    'Microsoft Jenny Online (Natural)',
    'Microsoft Guy Online (Natural)',
    'Microsoft Zira',
    'Karen',
    'Daniel',
    'Alex'
  ];

  for (const pref of englishPreferred) {
    const found = voices.find(
      (v) => v.name.toLowerCase().includes(pref.toLowerCase()) || v.voiceURI.toLowerCase().includes(pref.toLowerCase())
    );
    if (found) return found;
  }

  // Fallback to any English or primary voice
  const englishVoice = voices.find((v) => v.lang.startsWith('en'));
  return englishVoice || voices[0] || null;
};

// Text To Speech (TTS) speaker supporting English and Hindi
export const speakAiResponse = (
  rawText: string,
  langCode: LanguageCode = 'en',
  onStart?: () => void,
  onEnd?: () => void,
  onError?: (err: string) => void
) => {
  if (!('speechSynthesis' in window)) {
    onError?.('Speech Synthesis is not supported in this browser.');
    return;
  }

  unlockAudioContext();
  window.speechSynthesis.cancel(); // Stop active audio

  // Clean Markdown, URLs, code blocks, emojis
  const cleanText = rawText
    .replace(/https?:\/\/\S+/g, '')
    .replace(/```[\s\S]*?```/g, '')
    .replace(/[*#_~`\[\]()]/g, ' ')
    .replace(/[\u{1F600}-\u{1F64F}\u{1F300}-\u{1F5FF}\u{1F680}-\u{1F6FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanText) return;

  // Chunk text into chunks for smooth reading without browser timeout limits
  const chunks = cleanText.match(/[^.!?।]+[.!?।]+/g) || [cleanText];
  const fullMessage = chunks.slice(0, 4).join(' '); // Speak main response

  const utterance = new SpeechSynthesisUtterance(fullMessage);
  utterance.rate = langCode === 'hi' ? 0.95 : 1.0;
  utterance.pitch = 1.0;
  utterance.volume = 1.0;

  const bestVoice = getBestVoice(langCode);
  if (bestVoice) {
    utterance.voice = bestVoice;
    utterance.lang = bestVoice.lang;
  } else {
    utterance.lang = langCode === 'hi' ? 'hi-IN' : 'en-US';
  }

  utterance.onstart = () => {
    onStart?.();
  };

  utterance.onend = () => {
    onEnd?.();
  };

  utterance.onerror = (e) => {
    console.warn('SpeechSynthesis error:', e);
    onEnd?.();
  };

  window.speechSynthesis.speak(utterance);
};

export const stopAiSpeaking = () => {
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
};

// Voice Recognition setup supporting English (en-US) and Hindi (hi-IN)
export class SuperiorSpeechRecognizer {
  private recognition: any = null;
  private mediaRecorder: MediaRecorder | null = null;
  private audioStream: MediaStream | null = null;
  private audioAnalyser: AnalyserNode | null = null;
  private animationFrameId: number | null = null;
  private currentLanguage: LanguageCode = 'en';

  private onTranscriptUpdate: (text: string, isFinal: boolean) => void;
  private onStatusChange: (isListening: boolean, notice: string | null) => void;
  private onVolumeChange: (level: number) => void;

  constructor(
    onTranscriptUpdate: (text: string, isFinal: boolean) => void,
    onStatusChange: (isListening: boolean, notice: string | null) => void,
    onVolumeChange: (level: number) => void,
    initialLanguage: LanguageCode = 'en'
  ) {
    this.onTranscriptUpdate = onTranscriptUpdate;
    this.onStatusChange = onStatusChange;
    this.onVolumeChange = onVolumeChange;
    this.currentLanguage = initialLanguage;
  }

  public setLanguage(lang: LanguageCode) {
    this.currentLanguage = lang;
    if (this.recognition) {
      this.recognition.lang = lang === 'hi' ? 'hi-IN' : 'en-US';
    }
  }

  public startListening(langOverride?: LanguageCode) {
    if (langOverride) {
      this.currentLanguage = langOverride;
    }

    unlockAudioContext();
    stopAiSpeaking();

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (SpeechRecognition) {
      try {
        this.recognition = new SpeechRecognition();
        this.recognition.continuous = true;
        this.recognition.interimResults = true;
        this.recognition.lang = this.currentLanguage === 'hi' ? 'hi-IN' : 'en-US';

        this.recognition.onstart = () => {
          const notice =
            this.currentLanguage === 'hi'
              ? '🎙️ वॉइस एक्टिव: सुन रहे हैं... हिंदी या इंग्लिश में अपना विचार बोलें!'
              : '🎙️ Voice Active: Listening... Speak your prompt clearly in English or Hindi!';
          this.onStatusChange(true, notice);
          this.startVolumeMonitoring();
        };

        this.recognition.onresult = (event: any) => {
          let interimTranscript = '';
          let finalTranscript = '';

          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              finalTranscript += event.results[i][0].transcript;
            } else {
              interimTranscript += event.results[i][0].transcript;
            }
          }

          const currentText = finalTranscript || interimTranscript;
          if (currentText.trim()) {
            this.onTranscriptUpdate(currentText.trim(), Boolean(finalTranscript));
          }
        };

        this.recognition.onerror = (event: any) => {
          console.warn('SpeechRecognition error:', event.error);
          if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
            const err =
              this.currentLanguage === 'hi'
                ? 'माइक अनुमति अस्वीकृत। कृपया ब्राउज़र में माइक्रोफोन एक्सेस की अनुमति दें।'
                : 'Microphone permission denied. Please allow microphone access in your browser settings.';
            this.onStatusChange(false, err);
          } else if (event.error === 'no-speech') {
            const retryNotice =
              this.currentLanguage === 'hi'
                ? '🎙️ सुन रहे हैं... कृपया स्पष्ट बोलें!'
                : '🎙️ Listening... No speech detected yet. Speak clearly!';
            this.onStatusChange(true, retryNotice);
            return;
          } else {
            this.fallbackToMediaRecorder();
            return;
          }
          this.stopListening();
        };

        this.recognition.onend = () => {
          this.stopListening();
        };

        this.recognition.start();
        return;
      } catch (e) {
        console.warn('Failed to start SpeechRecognition, using MediaRecorder fallback:', e);
        this.fallbackToMediaRecorder();
      }
    } else {
      this.fallbackToMediaRecorder();
    }
  }

  private async fallbackToMediaRecorder() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const msg =
        this.currentLanguage === 'hi'
          ? 'इस डिवाइस ब्राउज़र पर वॉइस इनपुट समर्थित नहीं है।'
          : 'Voice input not supported on this browser device.';
      this.onStatusChange(false, msg);
      return;
    }

    try {
      this.audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const supportedMime = getSupportedAudioMimeType();
      this.mediaRecorder = supportedMime
        ? new MediaRecorder(this.audioStream, { mimeType: supportedMime })
        : new MediaRecorder(this.audioStream);

      const recMsg =
        this.currentLanguage === 'hi'
          ? '🎙️ आवाज़ रिकॉर्ड हो रही है... अपना ऑर्डर बोलें!'
          : '🎙️ Recording voice... Speak your request now!';
      this.onStatusChange(true, recMsg);
      this.startVolumeMonitoring(this.audioStream);

      this.mediaRecorder.start();
    } catch (err) {
      console.error('MediaRecorder fallback failed:', err);
      const permErr =
        this.currentLanguage === 'hi'
          ? 'माइक्रोफोन एक्सेस नहीं मिला। कृपया माइक एक्सेस इनेबल करें।'
          : 'Could not access microphone. Please enable mic access.';
      this.onStatusChange(false, permErr);
      this.stopListening();
    }
  }

  private startVolumeMonitoring(stream?: MediaStream) {
    if (!audioCtx) unlockAudioContext();
    if (!audioCtx) return;

    const setupAnalyzer = (audioStream: MediaStream) => {
      try {
        const source = audioCtx!.createMediaStreamSource(audioStream);
        this.audioAnalyser = audioCtx!.createAnalyser();
        this.audioAnalyser.fftSize = 64;
        source.connect(this.audioAnalyser);

        const dataArray = new Uint8Array(this.audioAnalyser.frequencyBinCount);

        const updateVolume = () => {
          if (!this.audioAnalyser) return;
          this.audioAnalyser.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const average = sum / dataArray.length;
          const normalized = Math.min(100, Math.round((average / 128) * 100));
          this.onVolumeChange(normalized);
          this.animationFrameId = requestAnimationFrame(updateVolume);
        };

        updateVolume();
      } catch (_e) {
        // Volume metering error ignored
      }
    };

    if (stream) {
      setupAnalyzer(stream);
    } else {
      navigator.mediaDevices?.getUserMedia({ audio: true }).then(setupAnalyzer).catch(() => {});
    }
  }

  public stopListening() {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (_e) {}
      this.recognition = null;
    }

    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      try {
        this.mediaRecorder.stop();
      } catch (_e) {}
      this.mediaRecorder = null;
    }

    if (this.audioStream) {
      this.audioStream.getTracks().forEach((track) => track.stop());
      this.audioStream = null;
    }

    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    this.onVolumeChange(0);
    this.onStatusChange(false, null);
  }
}
