import React, { useState } from 'react';
import { CustomRequest } from '../types';
import { useBackButton } from '../utils/useBackButton';
import { X, AlertTriangle, ShieldAlert, Upload, CheckCircle2, Camera } from 'lucide-react';

interface DisputeModalProps {
  request: CustomRequest;
  onClose: () => void;
  onSubmitDispute: (requestId: string, reason: string, description: string, photoUrl?: string) => void;
}

export const DisputeModal: React.FC<DisputeModalProps> = ({ request, onClose, onSubmitDispute }) => {
  useBackButton(Boolean(request), onClose, 'disputeModal');

  const [reason, setReason] = useState('Damaged or Defective Item');
  const [description, setDescription] = useState('');
  const [proofPhoto, setProofPhoto] = useState<string>('');
  const [submitted, setSubmitted] = useState(false);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setProofPhoto(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitDispute(request.id, reason, description, proofPhoto);
    setSubmitted(true);
  };

  return (
    <div className="fixed inset-0 bg-teal-900/70 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 relative max-h-[90dvh] overflow-y-auto animate-in fade-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 shrink-0">
          <div className="flex items-center space-x-2">
            <ShieldAlert className="w-6 h-6 text-rose-600" />
            <h2 className="text-base font-black text-teal-950">File Escrow Dispute & Support Escalation</h2>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submitted ? (
          <div className="py-8 text-center space-y-4">
            <div className="w-14 h-14 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h3 className="text-lg font-black text-teal-950">Dispute Ticket Filed Successfully</h3>
              <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                Escrow payout for order <strong>#{request.id}</strong> has been frozen. Our Nviel Trust & Compliance Desk will review the issue within 24 hours.
              </p>
            </div>
            <button
              onClick={onClose}
              className="px-6 py-2.5 bg-teal-900 hover:bg-slate-800 text-amber-300 font-extrabold text-xs rounded-xl shadow-md transition-all"
            >
              Back to Order Tracking
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="pt-4 space-y-4">
            <div className="bg-rose-50 border border-rose-200 p-3.5 rounded-2xl flex items-start space-x-3 text-xs text-rose-950">
              <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-extrabold block text-rose-900">Escrow Hold Action</span>
                <p className="text-[11px] text-rose-800 leading-snug">
                  Filing a dispute pauses instant payout release. Please provide detailed clear information and photo evidence.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-teal-950 mb-1">
                Dispute Reason
              </label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-teal-950 outline-none focus:ring-2 focus:ring-rose-500"
              >
                <option value="Damaged or Defective Item">Damaged or Defective Item</option>
                <option value="Product Doesn't Match Custom Specs">Product Doesn't Match Custom Specs</option>
                <option value="Late Delivery / Unresponsive Creator">Late Delivery / Unresponsive Creator</option>
                <option value="Wrong Item Delivered">Wrong Item Delivered</option>
                <option value="Other Issue">Other Issue</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-extrabold text-teal-950 mb-1">
                Explain the Issue in Detail
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder="Describe what went wrong with the physical order or delivery..."
                className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium outline-none focus:ring-2 focus:ring-rose-500"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-teal-950 mb-1">
                Attach Proof Photo (Defect / Wrong Spec / Damage)
              </label>
              {proofPhoto ? (
                <div className="relative rounded-2xl overflow-hidden border border-slate-200">
                  <img src={proofPhoto} alt="Dispute proof" className="w-full h-32 object-cover" />
                  <button
                    type="button"
                    onClick={() => setProofPhoto('')}
                    className="absolute top-2 right-2 p-1 bg-teal-900/80 text-white rounded-full hover:bg-teal-900"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="border-2 border-dashed border-slate-300 hover:border-rose-400 bg-slate-50 rounded-2xl p-4 flex flex-col items-center justify-center cursor-pointer transition-all">
                  <Camera className="w-6 h-6 text-slate-400 mb-1" />
                  <span className="text-xs font-extrabold text-slate-700">Upload Defect Photo</span>
                  <span className="text-[10px] text-slate-400">PNG, JPG up to 5MB</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <div className="pt-2 flex items-center justify-end space-x-2 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs rounded-xl"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center gap-1.5"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Submit Dispute & Hold Escrow</span>
              </button>
            </div>
          </form>
        )}

      </div>
    </div>
  );
};
