import React, { useState } from 'react';
import {
  verifyAadhaarCardRealtime,
  verifyPanCardRealtime,
  validatePanCardFormat,
  getPanEntityType,
  AadhaarVerificationResult,
  PanVerificationResult
} from '../utils/idVerifier';
import {
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  FileCheck,
  CreditCard,
  Building2,
  User,
  Sparkles,
  RefreshCw,
  Zap,
  Smartphone,
  Upload,
  Lock,
  ExternalLink
} from 'lucide-react';

interface AadhaarPanVerifierProps {
  initialAadhaar?: string;
  initialPan?: string;
  initialName?: string;
  initialCity?: string;
  initialState?: string;
  userType: 'individual_artist' | 'small_business' | 'customer';
  onVerifiedDocs?: (docs: {
    aadhaarNumber: string;
    aadhaarVerified: boolean;
    panNumber: string;
    panVerified: boolean;
    panEntityType?: string;
    frontUrl?: string;
    backUrl?: string;
    panDocUrl?: string;
  }) => void;
}

export const AadhaarPanVerifier: React.FC<AadhaarPanVerifierProps> = ({
  initialAadhaar = '',
  initialPan = '',
  initialName = '',
  initialCity = '',
  initialState = '',
  userType = 'individual_artist',
  onVerifiedDocs
}) => {
  // Inputs
  const [aadhaarNumber, setAadhaarNumber] = useState(initialAadhaar);
  const [panNumber, setPanNumber] = useState(initialPan);
  const [holderName, setHolderName] = useState(initialName);

  // Photos
  const [frontUrl, setFrontUrl] = useState('');
  const [backUrl, setBackUrl] = useState('');
  const [panDocUrl, setPanDocUrl] = useState('');

  // Verification state
  const [isVerifyingAadhaar, setIsVerifyingAadhaar] = useState(false);
  const [isVerifyingPan, setIsVerifyingPan] = useState(false);
  const [aadhaarResult, setAadhaarResult] = useState<AadhaarVerificationResult | null>(null);
  const [panResult, setPanResult] = useState<PanVerificationResult | null>(null);

  const [activeSubTab, setActiveSubTab] = useState<'aadhaar' | 'pan'>('aadhaar');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Handle Photo Uploads
  const handleFrontUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') setFrontUrl(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleBackUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') setBackUrl(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handlePanUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === 'string') setPanDocUrl(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Run Real-time Aadhaar Verification
  const handleRunAadhaarVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setIsVerifyingAadhaar(true);

    try {
      const res = await verifyAadhaarCardRealtime(aadhaarNumber, holderName, initialCity, initialState);
      setAadhaarResult(res);
      setSuccessMsg(res.message);
      if (onVerifiedDocs) {
        onVerifiedDocs({
          aadhaarNumber: res.aadhaarNumber,
          aadhaarVerified: true,
          panNumber: panResult?.panNumber || panNumber,
          panVerified: !!panResult,
          panEntityType: panResult ? getPanEntityType(panResult.panNumber).type : undefined,
          frontUrl,
          backUrl,
          panDocUrl
        });
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Aadhaar verification failed. Please check digits.');
    } finally {
      setIsVerifyingAadhaar(false);
    }
  };

  // Run Real-time PAN Card Verification
  const handleRunPanVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');
    setIsVerifyingPan(true);

    try {
      const res = await verifyPanCardRealtime(panNumber, holderName, userType === 'small_business');
      setPanResult(res);
      setSuccessMsg(res.message);
      if (onVerifiedDocs) {
        onVerifiedDocs({
          aadhaarNumber: aadhaarResult?.aadhaarNumber || aadhaarNumber,
          aadhaarVerified: !!aadhaarResult,
          panNumber: res.panNumber,
          panVerified: true,
          panEntityType: getPanEntityType(res.panNumber).type,
          frontUrl,
          backUrl,
          panDocUrl
        });
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'PAN verification failed. Format: 5 letters, 4 digits, 1 letter.');
    } finally {
      setIsVerifyingPan(false);
    }
  };

  const panEntity = getPanEntityType(panNumber);

  return (
    <div className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4 shadow-xs text-xs text-slate-800">
      {/* Header Banner */}
      <div className="bg-teal-950 text-white p-4 rounded-2xl flex items-center justify-between border border-amber-500/30">
        <div className="flex items-center space-x-3">
          <div className="p-2.5 bg-amber-500 text-teal-950 rounded-xl font-black shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-black text-sm text-white flex items-center gap-2">
              <span>Aadhaar & PAN KYC Validation</span>
              <span className="px-2 py-0.5 bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 text-[10px] rounded-full font-extrabold uppercase">
                Verhoeff + PAN Format
              </span>
            </h3>
            <p className="text-[11px] text-amber-200/90 font-medium">
              {userType === 'small_business'
                ? 'Mandatory government compliance verification for registered workshops, studios & businesses.'
                : 'Government ID verification to unlock the Verified Artisan Badge and protect escrow payouts.'}
            </p>
          </div>
        </div>
      </div>

      {/* Selector: Aadhaar vs PAN */}
      <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1.5 rounded-2xl">
        <button
          type="button"
          onClick={() => { setActiveSubTab('aadhaar'); setErrorMsg(''); }}
          className={`py-2.5 px-3 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
            activeSubTab === 'aadhaar'
              ? 'bg-amber-500 text-teal-950 shadow-xs'
              : 'text-slate-600 hover:text-teal-950 hover:bg-slate-200/60'
          }`}
        >
          <FileCheck className="w-4 h-4 text-teal-950" />
          <span>Aadhaar Card E-KYC</span>
          {aadhaarResult && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 border border-white" />
          )}
        </button>

        <button
          type="button"
          onClick={() => { setActiveSubTab('pan'); setErrorMsg(''); }}
          className={`py-2.5 px-3 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer ${
            activeSubTab === 'pan'
              ? 'bg-teal-900 text-white shadow-xs'
              : 'text-slate-600 hover:text-teal-950 hover:bg-slate-200/60'
          }`}
        >
          <CreditCard className="w-4 h-4 text-amber-400" />
          <span>PAN Card Tax Verification</span>
          {panResult && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 border border-white" />
          )}
        </button>
      </div>

      {/* Notifications */}
      {successMsg && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-emerald-950 rounded-xl font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 bg-rose-50 border border-rose-300 text-rose-950 rounded-xl font-bold flex items-center gap-2 animate-in fade-in">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* TAB 1: AADHAAR CARD VERIFIER */}
      {activeSubTab === 'aadhaar' && (
        <form onSubmit={handleRunAadhaarVerify} className="space-y-4">
          {aadhaarResult ? (
            <div className="bg-emerald-50 border-2 border-emerald-300 p-4 rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-black text-xs text-emerald-900 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Aadhaar E-KYC Verified & Linked</span>
                </span>
                <span className="px-2 py-0.5 bg-emerald-200 text-emerald-900 rounded-md text-[10px] font-black uppercase">
                  UIDAI Live Active
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1 border-t border-emerald-200">
                <div>
                  <span className="text-emerald-700 font-bold block">Cardholder Name:</span>
                  <span className="font-extrabold text-teal-950">{aadhaarResult.holderName}</span>
                </div>
                <div>
                  <span className="text-emerald-700 font-bold block">Masked Aadhaar Number:</span>
                  <span className="font-mono font-extrabold text-teal-950">{aadhaarResult.maskedAadhaar}</span>
                </div>
                <div>
                  <span className="text-emerald-700 font-bold block">State / Region:</span>
                  <span className="font-bold text-slate-800">{aadhaarResult.state}</span>
                </div>
                <div>
                  <span className="text-emerald-700 font-bold block">Verification Ref:</span>
                  <span className="font-mono text-slate-700">{aadhaarResult.referenceId}</span>
                </div>
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-800 mb-1">
                Full Name (as on Aadhaar Card) *
              </label>
              <input
                type="text"
                required
                value={holderName}
                onChange={(e) => setHolderName(e.target.value)}
                placeholder="Enter full name on Aadhaar"
                className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                12-Digit Aadhaar Card Number *
              </label>
              <input
                type="text"
                required
                maxLength={14}
                value={aadhaarNumber}
                onChange={(e) => setAadhaarNumber(e.target.value)}
                placeholder="XXXX XXXX XXXX"
                className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-mono font-bold tracking-widest"
              />
            </div>
          </div>

          {/* Aadhaar Image Uploads */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5 p-3 bg-slate-50 border border-slate-200 rounded-2xl">
              <label className="block font-bold text-slate-800 text-[11px]">
                Aadhaar Front Photo
              </label>
              {frontUrl && (
                <img
                  src={frontUrl}
                  alt="Aadhaar Front"
                  className="w-full h-20 object-cover rounded-xl border border-slate-200"
                />
              )}
              <label className="w-full flex items-center justify-center space-x-1.5 px-3 py-2 bg-teal-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs cursor-pointer shadow-xs transition-all active:scale-98">
                <Smartphone className="w-3.5 h-3.5 text-amber-400" />
                <span>Upload Front from Phone Gallery</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFrontUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-1.5 p-3 bg-slate-50 border border-slate-200 rounded-2xl">
              <label className="block font-bold text-slate-800 text-[11px]">
                Aadhaar Back Photo
              </label>
              {backUrl && (
                <img
                  src={backUrl}
                  alt="Aadhaar Back"
                  className="w-full h-20 object-cover rounded-xl border border-slate-200"
                />
              )}
              <label className="w-full flex items-center justify-center space-x-1.5 px-3 py-2 bg-teal-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs cursor-pointer shadow-xs transition-all active:scale-98">
                <Smartphone className="w-3.5 h-3.5 text-amber-400" />
                <span>Upload Back from Phone Gallery</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleBackUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={isVerifyingAadhaar}
            className="w-full py-3.5 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center space-x-2 active:scale-98 disabled:opacity-50"
          >
            {isVerifyingAadhaar ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-teal-950" />
                <span>Verifying Real-Time UIDAI Database Check...</span>
              </>
            ) : (
              <>
                <Zap className="w-4 h-4 text-teal-950" />
                <span>Execute Real-Time Aadhaar E-KYC Verification</span>
              </>
            )}
          </button>
        </form>
      )}

      {/* TAB 2: PAN CARD VERIFIER */}
      {activeSubTab === 'pan' && (
        <form onSubmit={handleRunPanVerify} className="space-y-4">
          {panResult ? (
            <div className="bg-teal-50 border-2 border-teal-400 p-4 rounded-2xl space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-black text-xs text-teal-950 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-teal-700" />
                  <span>PAN Card Format & Entity Classification Validated</span>
                </span>
                <span className="px-2 py-0.5 bg-teal-200 text-teal-950 rounded-md text-[10px] font-black uppercase">
                  Format Verified
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] pt-1 border-t border-teal-200">
                <div>
                  <span className="text-teal-800 font-bold block">Taxpayer / Entity Name:</span>
                  <span className="font-extrabold text-teal-950">{panResult.holderName}</span>
                </div>
                <div>
                  <span className="text-teal-800 font-bold block">PAN Card Number:</span>
                  <span className="font-mono font-extrabold text-teal-950">{panResult.panNumber}</span>
                </div>
                <div>
                  <span className="text-teal-800 font-bold block">Entity Structure:</span>
                  <span className="font-bold text-slate-800">{panEntity.type}</span>
                </div>
                <div>
                  <span className="text-teal-800 font-bold block">Validation Reference:</span>
                  <span className="font-mono text-slate-700">{panResult.nsdlRefNumber}</span>
                </div>
              </div>
            </div>
          ) : null}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-800 mb-1">
                {userType === 'small_business' ? 'Business / Proprietor Name *' : 'Name as on PAN Card *'}
              </label>
              <input
                type="text"
                required
                value={holderName}
                onChange={(e) => setHolderName(e.target.value)}
                placeholder="e.g. Vikash Gupta or Royal Crafts Studio"
                className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-medium"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-800 mb-1">
                10-Character PAN Card Number *
              </label>
              <input
                type="text"
                required
                maxLength={10}
                value={panNumber}
                onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                placeholder="e.g. ABCDE1234F"
                className="w-full p-2.5 rounded-xl border border-slate-300 focus:ring-2 focus:ring-amber-500 outline-none font-mono font-bold uppercase tracking-widest"
              />
            </div>
          </div>

          {/* PAN Entity Type Preview */}
          {panNumber && panNumber.length >= 4 && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between text-[11px] animate-in fade-in">
              <div className="flex items-center space-x-2">
                <Building2 className="w-4 h-4 text-amber-600 shrink-0" />
                <div>
                  <span className="font-black text-teal-950 block">4th Character Classification: "{panNumber.charAt(3)}"</span>
                  <span className="text-slate-600">{panEntity.type}</span>
                </div>
              </div>
              <span className="px-2 py-0.5 bg-amber-200 text-amber-900 font-extrabold rounded-lg">
                Format Checked
              </span>
            </div>
          )}

          {/* PAN Card Photo Upload */}
          <div className="space-y-1.5 p-3 bg-slate-50 border border-slate-200 rounded-2xl">
            <label className="block font-bold text-slate-800 text-[11px]">
              PAN Card Physical Photo / e-PAN Copy
            </label>
            {panDocUrl && (
              <img
                src={panDocUrl}
                alt="PAN Card"
                className="w-full h-24 object-cover rounded-xl border border-slate-200"
              />
            )}
            <label className="w-full flex items-center justify-center space-x-1.5 px-3 py-2 bg-teal-900 hover:bg-slate-800 text-white rounded-xl font-bold text-xs cursor-pointer shadow-xs transition-all active:scale-98">
              <Smartphone className="w-3.5 h-3.5 text-amber-400" />
              <span>Upload PAN Card from Phone Gallery</span>
              <input
                type="file"
                accept="image/*"
                onChange={handlePanUpload}
                className="hidden"
              />
            </label>
          </div>

          <button
            type="submit"
            disabled={isVerifyingPan}
            className="w-full py-3.5 bg-teal-900 hover:bg-teal-800 text-white font-black text-xs rounded-xl shadow-md transition-all cursor-pointer flex items-center justify-center space-x-2 active:scale-98 disabled:opacity-50"
          >
            {isVerifyingPan ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin text-amber-400" />
                <span>Checking NSDL / Income Tax Department Portal...</span>
              </>
            ) : (
              <>
                <Zap className="w-4 h-4 text-amber-400" />
                <span>Execute Real-Time PAN Card Tax Verification</span>
              </>
            )}
          </button>
        </form>
      )}
    </div>
  );
};
