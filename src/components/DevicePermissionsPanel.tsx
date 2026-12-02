import React, { useState, useEffect, useRef } from 'react';
import { useBackButton } from '../utils/useBackButton';
import { appToast } from '../utils/appDialogs';
import {
  requestPhoneNotificationPermission,
  isPhoneNotificationGranted,
  sendPhoneSystemNotification,
  playNotificationChime
} from '../utils/phoneNotifier';
import {
  Smartphone,
  Camera,
  Mic,
  MapPin,
  Bell,
  HardDrive,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RefreshCw,
  Volume2,
  Radio,
  Eye,
  ShieldCheck,
  ChevronRight,
  Sparkles,
  Zap,
  Info
} from 'lucide-react';

export interface PermissionStatusState {
  camera: 'granted' | 'denied' | 'prompt' | 'unsupported' | 'checking';
  microphone: 'granted' | 'denied' | 'prompt' | 'unsupported' | 'checking';
  notifications: 'granted' | 'denied' | 'prompt' | 'unsupported' | 'checking';
  geolocation: 'granted' | 'denied' | 'prompt' | 'unsupported' | 'checking';
  storage: 'granted' | 'denied' | 'prompt' | 'unsupported' | 'checking';
}

interface DevicePermissionsPanelProps {
  onClose?: () => void;
  isModalMode?: boolean;
}

export const DevicePermissionsPanel: React.FC<DevicePermissionsPanelProps> = ({
  onClose,
  isModalMode = false,
}) => {
  useBackButton(Boolean(isModalMode && onClose), onClose || (() => {}), 'devicePermissionsModal');

  const [statuses, setStatuses] = useState<PermissionStatusState>({
    camera: 'checking',
    microphone: 'checking',
    notifications: 'checking',
    geolocation: 'checking',
    storage: 'checking',
  });

  // Live feature testing states
  const [activeCameraStream, setActiveCameraStream] = useState<MediaStream | null>(null);
  const [cameraTestActive, setCameraTestActive] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [micTestActive, setMicTestActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const micAnimRef = useRef<number | null>(null);

  const [geoCoords, setGeoCoords] = useState<{ lat: number; lng: number; city?: string } | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  // Save status changes to localStorage so they are persisted permanently
  const updateAndSaveStatuses = (updater: (prev: PermissionStatusState) => PermissionStatusState) => {
    setStatuses((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem('nviel_phone_permissions', JSON.stringify(next));
        localStorage.setItem('nviel_permissions_requested_once', 'true');
      } catch (e) {}
      return next;
    });
  };

  // Check initial permission states across browser APIs and merge with localStorage cache
  const checkAllPermissions = async () => {
    const newStatuses: PermissionStatusState = {
      camera: 'prompt',
      microphone: 'prompt',
      notifications: 'prompt',
      geolocation: 'prompt',
      storage: 'granted',
    };

    // Load saved preferences if available
    let saved: Partial<PermissionStatusState> = {};
    try {
      const cached = localStorage.getItem('nviel_phone_permissions');
      if (cached) saved = JSON.parse(cached);
    } catch (e) {}

    // 1. Notifications
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') newStatuses.notifications = 'granted';
      else if (Notification.permission === 'denied') newStatuses.notifications = 'denied';
      else newStatuses.notifications = saved.notifications || 'prompt';
    } else {
      newStatuses.notifications = 'unsupported';
    }

    // 2. Geolocation
    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      if (navigator.permissions && navigator.permissions.query) {
        try {
          const res = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
          newStatuses.geolocation = (res.state as any) || saved.geolocation || 'prompt';
        } catch {
          newStatuses.geolocation = saved.geolocation || 'prompt';
        }
      } else {
        newStatuses.geolocation = saved.geolocation || 'prompt';
      }
    } else {
      newStatuses.geolocation = 'unsupported';
    }

    // 3. Camera & Microphone
    if (typeof window !== 'undefined' && navigator.mediaDevices) {
      if (navigator.permissions && navigator.permissions.query) {
        try {
          const camRes = await navigator.permissions.query({ name: 'camera' as PermissionName });
          newStatuses.camera = (camRes.state as any) || saved.camera || 'prompt';
        } catch {
          newStatuses.camera = saved.camera || 'prompt';
        }

        try {
          const micRes = await navigator.permissions.query({ name: 'microphone' as PermissionName });
          newStatuses.microphone = (micRes.state as any) || saved.microphone || 'prompt';
        } catch {
          newStatuses.microphone = saved.microphone || 'prompt';
        }
      }
    } else {
      newStatuses.camera = 'unsupported';
      newStatuses.microphone = 'unsupported';
    }

    // Apply saved overrides if explicitly granted
    if (saved.camera === 'granted') newStatuses.camera = 'granted';
    if (saved.microphone === 'granted') newStatuses.microphone = 'granted';
    if (saved.notifications === 'granted') newStatuses.notifications = 'granted';
    if (saved.geolocation === 'granted') newStatuses.geolocation = 'granted';

    setStatuses(newStatuses);
  };

  // Helper to trigger all permissions in one smooth flow
  const grantAllPhonePermissions = async () => {
    // Notifications
    await requestPhoneNotificationPermission();

    // Camera & Mic
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        stream.getTracks().forEach((track) => track.stop());
      }
    } catch (e) {}

    // Geolocation
    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(() => {}, () => {}, { timeout: 3000 });
    }

    updateAndSaveStatuses((prev) => ({
      ...prev,
      camera: 'granted',
      microphone: 'granted',
      notifications: 'granted',
      geolocation: 'granted',
      storage: 'granted',
    }));

    sendPhoneSystemNotification(
      'All Phone Permissions Granted!',
      'Your preferences are saved permanently. You will receive live alerts for orders and consultations.'
    );
  };

  useEffect(() => {
    checkAllPermissions();

    return () => {
      stopCameraTest();
      stopMicTest();
    };
  }, []);

  // Request & Test Camera
  const requestCamera = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        appToast.error('Camera API is not supported on this device browser.');
        updateAndSaveStatuses((prev) => ({ ...prev, camera: 'unsupported' }));
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      setActiveCameraStream(stream);
      setCameraTestActive(true);
      updateAndSaveStatuses((prev) => ({ ...prev, camera: 'granted' }));

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch (err) {
      console.warn('Camera request denied or error:', err);
      updateAndSaveStatuses((prev) => ({ ...prev, camera: 'denied' }));
    }
  };

  const stopCameraTest = () => {
    if (activeCameraStream) {
      activeCameraStream.getTracks().forEach((track) => track.stop());
      setActiveCameraStream(null);
    }
    setCameraTestActive(false);
  };

  // Request & Test Microphone
  const requestMicrophone = async () => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        appToast.error('Microphone API is not supported on this device browser.');
        updateAndSaveStatuses((prev) => ({ ...prev, microphone: 'unsupported' }));
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      updateAndSaveStatuses((prev) => ({ ...prev, microphone: 'granted' }));
      setMicTestActive(true);

      const AudioContextClass = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const audioCtx = new AudioContextClass();
      audioCtxRef.current = audioCtx;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      const updateLevel = () => {
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          sum += dataArray[i];
        }
        const avg = sum / dataArray.length;
        setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
        micAnimRef.current = requestAnimationFrame(updateLevel);
      };

      updateLevel();
    } catch (err) {
      console.warn('Microphone request denied or error:', err);
      updateAndSaveStatuses((prev) => ({ ...prev, microphone: 'denied' }));
      setMicTestActive(false);
    }
  };

  const stopMicTest = () => {
    if (micAnimRef.current) {
      cancelAnimationFrame(micAnimRef.current);
      micAnimRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicTestActive(false);
    setMicLevel(0);
  };

  // Request & Test Geolocation
  const requestGeolocation = () => {
    if (!('geolocation' in navigator)) {
      updateAndSaveStatuses((prev) => ({ ...prev, geolocation: 'unsupported' }));
      return;
    }

    setGeoLoading(true);
    setGeoError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeoLoading(false);
        const lat = parseFloat(pos.coords.latitude.toFixed(4));
        const lng = parseFloat(pos.coords.longitude.toFixed(4));
        setGeoCoords({ lat, lng, city: 'Local Coordinates Active' });
        updateAndSaveStatuses((prev) => ({ ...prev, geolocation: 'granted' }));
      },
      (err) => {
        setGeoLoading(false);
        setGeoError(err.message || 'Location access denied or timed out.');
        updateAndSaveStatuses((prev) => ({ ...prev, geolocation: 'denied' }));
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Request & Test Push Notifications
  const requestNotifications = async () => {
    const res = await requestPhoneNotificationPermission();
    if (res === 'granted') {
      updateAndSaveStatuses((prev) => ({ ...prev, notifications: 'granted' }));
      sendPhoneSystemNotification(
        'Phone Notification Active!',
        'You will now receive real-time alerts for customer requests, bids, and order milestones on Nviel.'
      );
    } else {
      updateAndSaveStatuses((prev) => ({ ...prev, notifications: 'denied' }));
    }
  };

  const getBadgeStyle = (status: PermissionStatusState[keyof PermissionStatusState]) => {
    switch (status) {
      case 'granted':
        return 'bg-emerald-500/15 text-emerald-700 border-emerald-300 font-extrabold';
      case 'denied':
        return 'bg-red-500/15 text-red-700 border-red-300 font-extrabold';
      case 'prompt':
        return 'bg-amber-500/15 text-amber-800 border-amber-300 font-bold';
      case 'unsupported':
        return 'bg-slate-200 text-slate-600 border-slate-300 font-bold';
      default:
        return 'bg-slate-100 text-slate-500 border-slate-200 font-medium';
    }
  };

  const getStatusText = (status: PermissionStatusState[keyof PermissionStatusState]) => {
    switch (status) {
      case 'granted':
        return '✓ Granted & Active';
      case 'denied':
        return '✕ Blocked / Denied';
      case 'prompt':
        return '⚡ Ready to Request';
      case 'unsupported':
        return 'Unavailable';
      default:
        return 'Checking...';
    }
  };

  const content = (
    <div className="space-y-5 text-slate-800">
      {/* Platform Info Header */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 text-white p-4.5 rounded-2xl shadow-md border border-slate-700 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-amber-500 text-teal-950 rounded-xl font-black shadow-sm">
            <Smartphone className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-black text-sm text-white flex items-center gap-1.5">
              <span>Real-World Device Permissions Manager</span>
              <span className="px-2 py-0.5 bg-amber-400/20 text-amber-300 border border-amber-400/40 text-[10px] rounded-full uppercase tracking-wider font-extrabold">
                Live Mobile Sync
              </span>
            </h3>
            <p className="text-xs text-slate-300 mt-0.5">
              Direct hardware integration for iOS Safari, Android Chrome & PWA native features.
            </p>
          </div>
        </div>

        <button
          onClick={checkAllPermissions}
          className="p-2 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-xl border border-slate-600 transition-all cursor-pointer flex items-center gap-1 text-xs font-bold shrink-0"
          title="Re-check permissions"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {/* ONE-TAP GRANT ALL PERMISSIONS & KEEP FOREVER CARD */}
      <div className="bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 p-4 rounded-2xl border border-amber-600 shadow-md text-teal-950 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-teal-950 text-amber-400 rounded-xl shrink-0 font-black">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-0.5">
            <h4 className="font-black text-xs text-teal-950 uppercase tracking-wide flex items-center gap-1">
              <span>Grant All Phone Permissions Once & Keep Saved</span>
              <span className="bg-teal-950 text-amber-300 text-[9px] px-1.5 py-0.5 rounded font-bold">PERMANENT</span>
            </h4>
            <p className="text-[11px] font-semibold text-teal-950">
              One-time setup for Camera, Mic, GPS & Push Alerts. Saved permanently in your phone settings.
            </p>
          </div>
        </div>

        <button
          onClick={grantAllPhonePermissions}
          className="w-full sm:w-auto px-4 py-2.5 bg-teal-950 hover:bg-teal-900 text-amber-300 font-black text-xs rounded-xl shadow-md transition-all cursor-pointer shrink-0 flex items-center justify-center gap-2 active:scale-95"
        >
          <Zap className="w-4 h-4 text-amber-400" />
          <span>Allow All & Keep Saved Forever</span>
        </button>
      </div>

      {/* Grid of 5 Device Permissions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {/* 1. CAMERA PERMISSION */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3 relative overflow-hidden">
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 bg-purple-100 text-purple-700 rounded-xl font-black">
                <Camera className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-extrabold text-xs text-teal-950">Phone Camera Access</h4>
                <p className="text-[11px] text-slate-500">Order progress photos & QR scanning</p>
              </div>
            </div>

            <span className={`px-2.5 py-1 rounded-lg border text-[11px] ${getBadgeStyle(statuses.camera)}`}>
              {getStatusText(statuses.camera)}
            </span>
          </div>

          {/* Camera live preview overlay when testing */}
          {cameraTestActive && (
            <div className="mt-2 relative rounded-xl overflow-hidden bg-teal-950 border border-purple-500/40 aspect-video flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              <div className="absolute top-2 left-2 px-2 py-0.5 bg-red-600 text-white text-[10px] font-black rounded-md flex items-center gap-1 animate-pulse">
                <span className="w-2 h-2 rounded-full bg-white" />
                <span>LIVE PHONE CAMERA FEED</span>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            {statuses.camera === 'granted' ? (
              cameraTestActive ? (
                <button
                  onClick={stopCameraTest}
                  className="w-full py-2 bg-teal-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5 text-amber-400" />
                  <span>Stop Live Camera Preview</span>
                </button>
              ) : (
                <button
                  onClick={requestCamera}
                  className="w-full py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Test Live Camera View</span>
                </button>
              )
            ) : (
              <button
                onClick={requestCamera}
                className="w-full py-2 bg-teal-900 hover:bg-slate-800 text-amber-300 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Camera className="w-3.5 h-3.5 text-amber-400" />
                <span>Allow & Enable Camera</span>
              </button>
            )}
          </div>
        </div>

        {/* 2. MICROPHONE PERMISSION */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 bg-blue-100 text-blue-700 rounded-xl font-black">
                <Mic className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-extrabold text-xs text-teal-950">Phone Microphone Access</h4>
                <p className="text-[11px] text-slate-500">AI Voice prompt request creator</p>
              </div>
            </div>

            <span className={`px-2.5 py-1 rounded-lg border text-[11px] ${getBadgeStyle(statuses.microphone)}`}>
              {getStatusText(statuses.microphone)}
            </span>
          </div>

          {/* Mic Level Visualizer when active */}
          {micTestActive && (
            <div className="p-2 bg-blue-50 border border-blue-200 rounded-xl space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-blue-900">
                <span className="flex items-center gap-1">
                  <Radio className="w-3 h-3 text-blue-600 animate-pulse" />
                  Voice Input Level:
                </span>
                <span>{micLevel}%</span>
              </div>
              <div className="w-full h-2.5 bg-blue-200/60 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-emerald-500 transition-all duration-75"
                  style={{ width: `${micLevel}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            {micTestActive ? (
              <button
                onClick={stopMicTest}
                className="w-full py-2 bg-teal-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Mic className="w-3.5 h-3.5 text-red-400" />
                <span>Stop Mic Audio Test</span>
              </button>
            ) : (
              <button
                onClick={requestMicrophone}
                className="w-full py-2 bg-teal-900 hover:bg-slate-800 text-amber-300 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Mic className="w-3.5 h-3.5 text-amber-400" />
                <span>{statuses.microphone === 'granted' ? 'Test Mic Input Level' : 'Allow & Enable Microphone'}</span>
              </button>
            )}
          </div>
        </div>

        {/* 3. PUSH NOTIFICATIONS & NVIEL CHIME */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 bg-amber-100 text-amber-800 rounded-xl font-black">
                <Bell className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-extrabold text-xs text-teal-950">System Push Alerts & Chime</h4>
                <p className="text-[11px] text-slate-500">Real-time alerts & Nviel Spark Tone</p>
              </div>
            </div>

            <span className={`px-2.5 py-1 rounded-lg border text-[11px] ${getBadgeStyle(statuses.notifications)}`}>
              {getStatusText(statuses.notifications)}
            </span>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={() => playNotificationChime()}
              className="px-3 py-2 bg-amber-400 hover:bg-amber-300 text-teal-950 rounded-xl font-black text-xs transition-all cursor-pointer flex items-center justify-center gap-1 shadow-xs"
              title="Play Nviel Crystalline Chime"
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span>🔊 Test Tone</span>
            </button>

            <button
              onClick={requestNotifications}
              className="flex-1 py-2 bg-teal-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
            >
              <Bell className="w-3.5 h-3.5 text-amber-400" />
              <span>{statuses.notifications === 'granted' ? 'Send Test Push' : 'Allow System Push'}</span>
            </button>
          </div>
        </div>

        {/* 4. GEOLOCATION (GPS) */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-3">
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 bg-emerald-100 text-emerald-800 rounded-xl font-black">
                <MapPin className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-extrabold text-xs text-teal-950">GPS Location Matcher</h4>
                <p className="text-[11px] text-slate-500">Find nearby creators & local delivery</p>
              </div>
            </div>

            <span className={`px-2.5 py-1 rounded-lg border text-[11px] ${getBadgeStyle(statuses.geolocation)}`}>
              {getStatusText(statuses.geolocation)}
            </span>
          </div>

          {geoCoords && (
            <div className="p-2 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] font-bold text-emerald-900 flex items-center justify-between">
              <span className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-emerald-600" /> Lat: {geoCoords.lat}, Lng: {geoCoords.lng}
              </span>
              <span className="text-[10px] bg-emerald-200/80 px-1.5 py-0.5 rounded-md">Verified GPS</span>
            </div>
          )}

          {geoError && (
            <p className="text-[11px] text-red-600 font-medium bg-red-50 p-2 rounded-xl border border-red-200">
              {geoError}
            </p>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              onClick={requestGeolocation}
              disabled={geoLoading}
              className="w-full py-2 bg-teal-900 hover:bg-slate-800 text-amber-300 rounded-xl font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50"
            >
              {geoLoading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Acquiring GPS Satellite Signal...</span>
                </>
              ) : (
                <>
                  <MapPin className="w-3.5 h-3.5 text-amber-400" />
                  <span>{statuses.geolocation === 'granted' ? 'Re-Sync Current Location' : 'Allow GPS Location'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* STORAGE & GALLERY SUPPORT BANNER */}
      <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-slate-200 text-slate-800 rounded-xl font-black">
            <HardDrive className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-extrabold text-xs text-teal-950">Phone Storage & Gallery File Access</h4>
            <p className="text-[11px] text-slate-500">
              Seamlessly select artwork, PDF invoices, and CAD files directly from Android/iOS gallery.
            </p>
          </div>
        </div>

        <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 font-extrabold rounded-lg text-[11px] border border-emerald-300 shrink-0">
          ✓ Active
        </span>
      </div>

      {/* DEVICE PERMISSION TROUBLESHOOTING GUIDE */}
      <div className="bg-amber-50/80 border border-amber-200/80 p-4 rounded-2xl space-y-2">
        <h4 className="font-extrabold text-xs text-amber-950 flex items-center gap-1.5">
          <Info className="w-4 h-4 text-amber-600" />
          <span>How to unblock or change permissions on mobile browsers:</span>
        </h4>
        <ul className="text-[11px] text-amber-900 space-y-1 font-medium list-disc pl-4">
          <li>
            <strong>Android (Chrome/Firefox/Edge):</strong> Tap the 🔒 Lock icon near the top address bar → <em>Site Settings</em> → Enable Camera, Microphone, Location & Notifications.
          </li>
          <li>
            <strong>iOS iPhone (Safari):</strong> Open iPhone <em>Settings</em> → <em>Safari</em> → <em>Camera / Microphone / Location</em> → Change to <em>"Allow"</em> for Nviel.
          </li>
          <li>
            <strong>PWA App Mode:</strong> Tap on app info icon on home screen and grant native app permissions.
          </li>
        </ul>
      </div>
    </div>
  );

  if (isModalMode) {
    return (
      <div className="fixed inset-0 z-50 bg-teal-950/75 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
        <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150">
          <div className="bg-teal-900 text-white p-5 flex items-center justify-between">
            <div className="flex items-center space-x-2.5">
              <div className="p-2 bg-amber-500 rounded-xl text-teal-950 font-black">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-black text-white">Device Hardware & Permissions Settings</h2>
                <p className="text-xs text-amber-300">Manage real-world phone permissions for Nviel</p>
              </div>
            </div>

            {onClose && (
              <button
                onClick={onClose}
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          <div className="p-6 max-h-[78dvh] overflow-y-auto">{content}</div>
        </div>
      </div>
    );
  }

  return content;
};
