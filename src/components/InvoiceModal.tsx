import React from 'react';
import { CustomRequest, CreatorBid } from '../types';
import { useBackButton } from '../utils/useBackButton';
import { formatDisplayDate } from '../utils/dateFormat';
import { useCurrency } from '../utils/CurrencyContext';
import { X, Printer, Download, ShieldCheck, CheckCircle2, FileText, Building, User } from 'lucide-react';
import { getPlatformCommissionRate, calculateCommissionBreakdown } from '../utils/commission';

interface InvoiceModalProps {
  request: CustomRequest;
  bid?: CreatorBid;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ request, bid, onClose }) => {
  const { formatPrice, isConverted, currency } = useCurrency();
  useBackButton(Boolean(request), onClose, 'invoiceModal');

  const selectedBid = bid || request.bids.find((b) => b.id === request.selectedBidId) || request.bids[0];
  const totalOrderValue = (selectedBid ? selectedBid.priceQuote : undefined) || request.budgetMax || 1000;
  const paidAmount = request.paidAmount || totalOrderValue;
  const isPartialPlan = request.paymentPlan === 'partial_50_50';
  const remainingDue = isPartialPlan && !request.remainingPaid
    ? Math.max(0, totalOrderValue - paidAmount)
    : 0;
  
  const deliveryFee = 50;
  const customerPlatformFee = 10;
  const netCraftAndGst = Math.max(0, totalOrderValue - deliveryFee - customerPlatformFee);
  const rawBase = Math.round(netCraftAndGst / 1.05);
  const gstAmount = netCraftAndGst - rawBase;

  const invoiceNumber = `INV-NV-${request.id.replace(/^req-/, '').slice(-8).toUpperCase()}`;
  const invoiceDate = formatDisplayDate(
    request.paidAt || request.payoutProcessedAt || request.createdAt || new Date().toISOString(),
    { day: '2-digit', month: 'short', year: 'numeric' }
  );

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadInvoiceFile = () => {
    const creatorName = selectedBid?.businessName || selectedBid?.creatorName || request.currentAssignedCreatorName || 'Verified Nviel Creator';
    const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Nviel Tax Invoice - ${invoiceNumber}</title>
  <style>
    body { font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 24px; }
    .invoice-card { max-width: 680px; margin: 0 auto; background: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 32px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); }
    .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; border-bottom: 2px solid #f1f5f9; padding-bottom: 16px; }
    .brand { font-size: 24px; font-weight: 900; color: #020617; }
    .status-tag { background: #d1fae5; color: #065f46; font-size: 11px; font-weight: 800; padding: 4px 12px; border-radius: 9999px; text-transform: uppercase; display: inline-block; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; background: #f8fafc; padding: 16px; border-radius: 12px; margin-bottom: 24px; }
    .box-title { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #64748b; margin-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    th { background: #f1f5f9; text-align: left; padding: 10px; font-size: 11px; text-transform: uppercase; font-weight: 800; color: #334155; }
    td { padding: 12px 10px; border-bottom: 1px solid #f1f5f9; font-size: 12px; }
    .summary { background: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; padding: 16px; font-size: 12px; }
    .summary-row { display: flex; justify-content: space-between; margin-bottom: 6px; }
    .summary-total { display: flex; justify-content: space-between; font-weight: 800; color: #065f46; font-size: 14px; border-top: 1px solid #fde68a; padding-top: 8px; margin-top: 8px; }
    .footer { text-align: center; font-size: 10px; color: #94a3b8; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 12px; }
    @media print {
      body { background: white; padding: 0; }
      .invoice-card { border: none; box-shadow: none; max-width: 100%; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>
  <div class="no-print" style="text-align: right; max-width: 680px; margin: 0 auto 16px;">
    <button onclick="window.print()" style="background: #020617; color: #fbbf24; border: none; padding: 10px 20px; font-weight: 800; border-radius: 8px; cursor: pointer;">Print / Save as PDF</button>
  </div>
  <div class="invoice-card">
    <div class="header">
      <div>
        <div class="brand">N Nviel</div>
        <div style="font-size: 12px; color: #64748b;">Hyperlocal Custom Gig Commerce & Escrow Platform</div>
        <div style="font-size: 11px; color: #94a3b8;">GSTIN: 07AAAAA0000A1Z5 • billing@nviel.app</div>
      </div>
      <div style="text-align: right;">
        <span class="status-tag">${remainingDue > 0 ? '50% ESCROW ADVANCE PAID' : 'PAID & ESCROW SECURED'}</span>
        <div style="font-weight: 900; font-size: 14px; margin-top: 4px;">Invoice #${invoiceNumber}</div>
        <div style="font-size: 12px; color: #64748b;">Date: ${invoiceDate}</div>
      </div>
    </div>

    <div class="grid-2">
      <div>
        <div class="box-title">Billed To (Customer)</div>
        <div style="font-weight: 900; font-size: 13px;">${request.customerName}</div>
        <div style="color: #475569;">${request.customerCity}, ${request.customerState}</div>
        <div style="color: #64748b; font-size: 11px; margin-top: 4px;">Order Ref: #${request.id}</div>
      </div>
      <div>
        <div class="box-title">Service Provider (Creator / Studio)</div>
        <div style="font-weight: 900; font-size: 13px;">${creatorName}</div>
        <div style="color: #475569;">${selectedBid?.creatorCity || 'India'}, ${selectedBid?.creatorState || ''}</div>
        <div style="color: #64748b; font-size: 11px; margin-top: 4px;">Verified Bank IMPS Connected</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th>Description</th>
          <th style="text-align: center;">Category</th>
          <th style="text-align: right;">Order Value</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>
            <strong style="font-size: 13px;">${request.title}</strong><br>
            <span style="color: #64748b; font-size: 11px;">${request.rawDescription.slice(0, 100)}...</span>
          </td>
          <td style="text-align: center; color: #475569;">${request.category}</td>
          <td style="text-align: right; font-weight: 900;">₹${totalOrderValue.toLocaleString('en-IN')}</td>
        </tr>
      </tbody>
    </table>

    <div class="summary">
      <div class="summary-row"><span>Base Craft Value:</span><strong>₹${rawBase.toLocaleString('en-IN')}</strong></div>
      <div class="summary-row"><span>Applicable GST (5% Handcraft):</span><strong>₹${gstAmount.toLocaleString('en-IN')}</strong></div>
      <div class="summary-row"><span>Doorstep Delivery Charge:</span><strong>₹50</strong></div>
      <div class="summary-row"><span>Customer Platform Fee:</span><strong>₹10</strong></div>
      <div class="summary-row"><span>Total Agreed Order Value:</span><strong>₹${totalOrderValue.toLocaleString('en-IN')}</strong></div>
      ${remainingDue > 0 ? `<div class="summary-row" style="color: #b45309;"><span>Remaining 50% Balance (Due on Delivery):</span><strong>₹${remainingDue.toLocaleString('en-IN')}</strong></div>` : ''}
      <div class="summary-total"><span>Total Paid via Nviel Escrow:</span><span>₹${paidAmount.toLocaleString('en-IN')}</span></div>
    </div>

    <div class="footer">
      This is an official electronically generated Tax Receipt by Nviel Technologies Pvt. Ltd.
    </div>
  </div>
  <script>
    window.onload = function() {
      setTimeout(function() { window.print(); }, 500);
    };
  </script>
</body>
</html>`;

    const blob = new Blob([htmlContent], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Nviel_Tax_Invoice_${invoiceNumber}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 bg-teal-900/70 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
      {/* Print-only stylesheet to ensure pristine PDF output when printing/saving */}
      <style>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #printable-invoice-modal, #printable-invoice-modal * {
            visibility: visible;
          }
          #printable-invoice-modal {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
            margin: 0;
            padding: 0;
            box-shadow: none;
            border: none;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div id="printable-invoice-modal" className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 shadow-2xl border border-slate-200 relative my-8 animate-in fade-in zoom-in-95 duration-200">
        
        {/* Top Header Actions */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-200 no-print">
          <div className="flex items-center space-x-2">
            <FileText className="w-6 h-6 text-amber-600" />
            <h2 className="text-lg font-black text-teal-950">Tax Invoice & Escrow Receipt</h2>
          </div>
          <div className="flex items-center space-x-2 flex-wrap gap-1">
            <button
              onClick={handlePrint}
              className="px-3.5 py-2 bg-teal-900 hover:bg-slate-800 text-amber-300 font-black text-xs rounded-xl transition-all flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
              title="Print or Save PDF directly"
            >
              <Printer className="w-4 h-4 text-amber-400" />
              <span>Print / Save PDF</span>
            </button>
            <button
              onClick={handleDownloadInvoiceFile}
              className="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-teal-950 font-black text-xs rounded-xl transition-all flex items-center gap-1.5 shadow-sm active:scale-95 cursor-pointer"
              title="Download standalone offline invoice file"
            >
              <Download className="w-4 h-4 text-teal-950" />
              <span>Download Bill</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-full transition-all cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* PRINTABLE INVOICE BODY */}
        <div className="pt-6 space-y-4 sm:space-y-6 text-slate-800">
          
          {/* Brand Header & Invoice ID */}
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div>
              <div className="flex items-center space-x-2">
                <span className="w-8 h-8 bg-amber-500 rounded-xl flex items-center justify-center text-teal-950 font-black text-lg shadow-sm">
                  N
                </span>
                <span className="text-2xl font-black tracking-tight text-teal-950">Nviel</span>
              </div>
              <p className="text-xs text-slate-500 font-medium mt-1">
                Hyperlocal Custom Gig Commerce & Escrow Platform
              </p>
              <p className="text-[11px] text-slate-400">GSTIN: 07AAAAA0000A1Z5 • Support: billing@nviel.app</p>
            </div>

            <div className="text-right">
              <span className="inline-block px-3 py-1 bg-emerald-100 text-emerald-900 font-extrabold text-xs rounded-full uppercase tracking-wider mb-1">
                PAID & ESCROW SECURED
              </span>
              <div className="text-sm font-black text-teal-950">Invoice #{invoiceNumber}</div>
              <div className="text-xs text-slate-500">Date: {invoiceDate}</div>
            </div>
          </div>

          {/* Billed To / Billed By */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-200/80 text-xs">
            <div>
              <span className="font-extrabold text-slate-400 uppercase text-[10px] tracking-wider block mb-1">
                Billed To (Customer)
              </span>
              <div className="font-black text-teal-950 text-sm">{request.customerName}</div>
              <div className="text-slate-600">{request.customerCity}, {request.customerState}</div>
              <div className="text-slate-500 text-[11px] mt-1">Order Ref ID: #{request.id}</div>
            </div>

            <div>
              <span className="font-extrabold text-slate-400 uppercase text-[10px] tracking-wider block mb-1">
                Service Provider (Creator / Studio)
              </span>
              <div className="font-black text-teal-950 text-sm flex items-center gap-1.5">
                {selectedBid?.creatorType === 'small_business' ? (
                  <Building className="w-4 h-4 text-blue-600 shrink-0" />
                ) : (
                  <User className="w-4 h-4 text-emerald-600 shrink-0" />
                )}
                <span>{selectedBid?.businessName || selectedBid?.creatorName || 'Verified Nviel Creator'}</span>
              </div>
              <div className="text-slate-600">
                {selectedBid?.creatorCity}, {selectedBid?.creatorState}
              </div>
              <div className="text-slate-500 text-[11px] mt-1">
                Verified Bank IMPS Account Connected
              </div>
            </div>
          </div>

          {/* Order Details Table */}
          <div className="border border-slate-200 rounded-2xl overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 font-extrabold uppercase text-[10px] border-b border-slate-200">
                <tr>
                  <th className="p-3.5">Service & Product Description</th>
                  <th className="p-3.5 text-center">Category</th>
                  <th className="p-3.5 text-right">Amount ({isConverted ? currency : 'INR'})</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                <tr>
                  <td className="p-3.5">
                    <div className="font-extrabold text-teal-950">{request.title}</div>
                    <div className="text-slate-500 text-[11px] line-clamp-1">{request.rawDescription}</div>
                  </td>
                  <td className="p-3.5 text-center font-semibold text-slate-600">
                    {request.category}
                  </td>
                  <td className="p-3.5 text-right font-black text-teal-950 tabular-nums">
                    {formatPrice(paidAmount)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Financial Breakdown Box (Including Base Price, GST, Delivery & 5% Commission) */}
          <div className="bg-amber-50/60 p-4 rounded-2xl border border-amber-200/80 space-y-2 text-xs">
            <div className="flex justify-between text-slate-700">
              <span>Base Craft Value:</span>
              <span className="font-bold text-teal-950 tabular-nums">{formatPrice(rawBase)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Applicable GST (5% Handcraft):</span>
              <span className="font-bold text-teal-950 tabular-nums">{formatPrice(gstAmount)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Doorstep Delivery Charge:</span>
              <span className="font-bold text-teal-950 tabular-nums">{formatPrice(deliveryFee)}</span>
            </div>
            <div className="flex justify-between text-slate-700">
              <span>Customer Platform Fee:</span>
              <span className="font-bold text-teal-950 tabular-nums">{formatPrice(customerPlatformFee)}</span>
            </div>
            <div className="flex justify-between text-teal-950 font-black text-sm pt-2 border-t border-amber-200">
              <span>Total Amount Paid:</span>
              <span className="text-amber-900 font-mono tabular-nums">{formatPrice(paidAmount)}</span>
            </div>
            {isConverted && (
              <div className="flex justify-between text-[10px] text-slate-500 pt-0.5 tabular-nums">
                <span>Official GST Settlement (INR):</span>
                <span className="font-mono font-semibold">₹{paidAmount.toLocaleString('en-IN')}</span>
              </div>
            )}
          </div>

          {/* Escrow Guarantee Stamp */}
          <div className="flex items-center space-x-3 p-3.5 bg-emerald-50 rounded-2xl border border-emerald-200 text-xs text-emerald-950">
            <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0" />
            <div className="text-[11px] leading-relaxed">
              <strong>Escrow Protection Notice:</strong> Funds are held safely in Nviel Escrow Vault and released to {selectedBid?.businessName || selectedBid?.creatorName || 'the verified creator'} upon delivery confirmation photo proof.
            </div>
          </div>

          {/* Footer Note */}
          <div className="text-center text-[10px] text-slate-400 pt-2 border-t border-slate-100">
            This is an electronically generated Tax Receipt by Nviel Technologies Pvt. Ltd. No physical signature required.
          </div>

        </div>

      </div>
    </div>
  );
};
