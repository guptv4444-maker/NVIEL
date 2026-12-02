import React from 'react';
import { NvielLogo } from './NvielLogo';
import { ArrowLeft, ShieldCheck, FileText, Scale } from 'lucide-react';
import { formatDisplayDate } from '../utils/dateFormat';

export const LegalPoliciesView: React.FC = () => {
  // Simple tab state for the standalone view
  const [activeTab, setActiveTab] = React.useState<'privacy' | 'terms'>('privacy');

  // Check URL params to auto-switch tab if requested directly via URL
  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.get('policy') === 'terms') {
        setActiveTab('terms');
      }
    }
  }, []);

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#070D1E] text-slate-900 dark:text-slate-100 font-sans selection:bg-teal-200 dark:selection:bg-teal-900/50">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-white/90 dark:bg-[#0A1227]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-4 py-3 sm:px-6 sm:py-4 flex items-center justify-between shadow-sm">
        <div className="flex items-center gap-4">
          <a href="/" className="p-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-full transition-colors">
            <ArrowLeft className="w-5 h-5 text-slate-700 dark:text-slate-300" />
          </a>
          <NvielLogo size="sm" />
        </div>
        <div className="flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
          <button
            onClick={() => setActiveTab('privacy')}
            className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${
              activeTab === 'privacy' 
                ? 'bg-white dark:bg-slate-700 text-teal-950 dark:text-white shadow-sm' 
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
            }`}
          >
            Privacy Policy
          </button>
          <button
            onClick={() => setActiveTab('terms')}
            className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${
              activeTab === 'terms' 
                ? 'bg-white dark:bg-slate-700 text-teal-950 dark:text-white shadow-sm' 
                : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-300'
            }`}
          >
            Terms of Service
          </button>
        </div>
      </header>

      {/* Content */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        {activeTab === 'privacy' ? (
          <div className="space-y-8 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
              <div className="p-4 bg-teal-100 dark:bg-teal-900/50 rounded-2xl text-teal-700 dark:text-teal-400">
                <ShieldCheck className="w-8 h-8" />
              </div>
              <div>
                <h1 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">Privacy Policy</h1>
                <p className="text-slate-500 dark:text-slate-400 mt-1 font-medium">Last Updated: {formatDisplayDate(new Date().toISOString())}</p>
              </div>
            </div>

            <div className="space-y-4 text-slate-700 dark:text-slate-300 leading-relaxed">
              <p>
                At NVIEL, we take your privacy seriously. This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you visit our web application and mobile app (collectively, the "Platform"). Please read this privacy policy carefully. If you do not agree with the terms of this privacy policy, please do not access the Platform.
              </p>

              <h2 className="text-xl font-black text-teal-950 dark:text-teal-400 mt-8 mb-4">1. Information We Collect</h2>
              <p>We may collect information about you in a variety of ways when you interact with the NVIEL platform. The information we may collect includes:</p>
              <ul className="list-disc pl-6 space-y-2">
                <li><strong>Personal Data:</strong> Personally identifiable information, such as your name, shipping address, email address, and telephone number that you voluntarily give to us when you register as a Customer or a Creator.</li>
                <li><strong>Payment Data:</strong> Financial information required to process payments or escrows, handled entirely by our secure third-party payment processors (e.g., Stripe, Razorpay). We do not store full credit card numbers on our servers.</li>
                <li><strong>Order Data:</strong> AI Spec Builder requests, images, creative references, chat histories, and bidding histories generated during the custom product creation process.</li>
                <li><strong>Device Data:</strong> Information our servers automatically collect when you access the Platform, such as your IP address, browser type, operating system, and device information.</li>
              </ul>

              <h2 className="text-xl font-black text-teal-950 dark:text-teal-400 mt-8 mb-4">2. How We Use Your Information</h2>
              <p>Having accurate information about you permits us to provide you with a smooth, efficient, and customized experience. Specifically, we may use information collected about you via the Platform to:</p>
              <ul className="list-disc pl-6 space-y-2">
                <li>Facilitate account creation and logon processes via Google Workspace and Firebase Authentication.</li>
                <li>Manage and fulfill your custom product orders, escrow milestones, and secure payments.</li>
                <li>Enable user-to-user communications (Customer to Creator chat) for order fulfillment.</li>
                <li>Generate AI-assisted specifications to improve creator bidding accuracy.</li>
                <li>Resolve disputes, troubleshoot problems, and respond to product or customer service requests.</li>
              </ul>

              <h2 className="text-xl font-black text-teal-950 dark:text-teal-400 mt-8 mb-4">3. Disclosure of Your Information</h2>
              <p>We only share information with third parties in the following situations:</p>
              <ul className="list-disc pl-6 space-y-2">
                <li><strong>Between Users:</strong> If you are a Customer, your shipping address and custom requirements are shared with the Creator who wins your bid to fulfill the order.</li>
                <li><strong>Third-Party Service Providers:</strong> We may share your information with third parties that perform services for us, including payment processing, data analysis, email delivery, hosting services, and customer service.</li>
                <li><strong>By Law or to Protect Rights:</strong> If we believe the release of information about you is necessary to respond to legal process, to investigate or remedy potential violations of our policies, or to protect the rights, property, and safety of others.</li>
              </ul>

              <h2 className="text-xl font-black text-teal-950 dark:text-teal-400 mt-8 mb-4">4. Data Security</h2>
              <p>We use administrative, technical, and physical security measures (including Google Cloud Firestore security rules and secure OAuth flows) to help protect your personal information. While we have taken reasonable steps to secure the personal information you provide to us, please be aware that despite our efforts, no security measures are perfect or impenetrable.</p>

              <h2 className="text-xl font-black text-teal-950 dark:text-teal-400 mt-8 mb-4">5. Contact Us</h2>
              <p>If you have questions or comments about this Privacy Policy, please contact us at: <strong>support@nviel.app</strong></p>
            </div>
          </div>
        ) : (
          <div className="space-y-8 animate-in fade-in duration-300">
            <div className="flex items-center gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
              <div className="p-4 bg-amber-100 dark:bg-amber-900/50 rounded-2xl text-amber-700 dark:text-amber-400">
                <Scale className="w-8 h-8" />
              </div>
              <div>
                <h1 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">Terms of Service</h1>
                <p className="text-slate-500 dark:text-slate-400 mt-1 font-medium">Last Updated: {formatDisplayDate(new Date().toISOString())}</p>
              </div>
            </div>

            <div className="space-y-4 text-slate-700 dark:text-slate-300 leading-relaxed">
              <p>
                These Terms of Service ("Terms") govern your access to and use of the NVIEL platform. By accessing or using the Service, you agree to be bound by these Terms.
              </p>

              <h2 className="text-xl font-black text-teal-950 dark:text-teal-400 mt-8 mb-4">1. The NVIEL Platform</h2>
              <p>NVIEL is an online marketplace connecting Customers seeking bespoke, personalized products with independent Creators, Artists, and Small Businesses capable of fulfilling those requests. NVIEL provides the technological infrastructure (AI Spec Builder, Bidding Engine, Escrow Payments, and Chat) to facilitate these transactions.</p>
              <p><strong>NVIEL is a Facilitator:</strong> NVIEL does not manufacture, store, or inspect any of the items sold through our services. We provide the venue; the items in our marketplaces are produced directly by independent sellers (Creators).</p>

              <h2 className="text-xl font-black text-teal-950 dark:text-teal-400 mt-8 mb-4">2. User Accounts</h2>
              <ul className="list-disc pl-6 space-y-2">
                <li><strong>Customer Accounts:</strong> Customers are responsible for providing clear specifications for their requests and ensuring sufficient funds are available to lock in bids via our Escrow system.</li>
                <li><strong>Creator Accounts:</strong> Creators must provide accurate portfolios, adhere to agreed-upon delivery timelines, and maintain a high standard of craftsmanship. Creators are subject to a platform commission fee on successfully completed orders.</li>
              </ul>

              <h2 className="text-xl font-black text-teal-950 dark:text-teal-400 mt-8 mb-4">3. The NVIEL Escrow & Payment System</h2>
              <p>To ensure trust and security, all transactions are processed through the NVIEL Escrow system:</p>
              <ul className="list-disc pl-6 space-y-2">
                <li>When a Customer accepts a Creator's bid, the total order amount is charged to the Customer and held securely in Escrow by NVIEL.</li>
                <li>Funds are only released to the Creator (minus NVIEL's commission) when the Customer confirms receipt of the final product and approves the quality, or when automated delivery tracking confirms successful delivery and the inspection window expires.</li>
                <li>If a Creator fails to deliver, the Customer receives a full refund from the Escrow.</li>
              </ul>

              <h2 className="text-xl font-black text-teal-950 dark:text-teal-400 mt-8 mb-4">4. Intellectual Property</h2>
              <p>Customers retain intellectual property rights to personal images or references uploaded for customization. Creators retain intellectual property rights over their unique artistic techniques and original portfolio designs. By submitting a custom request, the Customer grants the Creator a limited license to use the provided materials solely to fulfill that specific order.</p>

              <h2 className="text-xl font-black text-teal-950 dark:text-teal-400 mt-8 mb-4">5. Disputes and Arbitration</h2>
              <p>If a dispute arises between a Customer and a Creator regarding the quality or delivery of an item, both parties agree to first attempt resolution through the NVIEL platform's built-in Dispute Center. If unresolved, NVIEL platform administrators will review the chat history, AI specs, and proof of work to make a binding arbitration decision regarding the release or refund of Escrow funds.</p>

              <h2 className="text-xl font-black text-teal-950 dark:text-teal-400 mt-8 mb-4">6. Limitation of Liability</h2>
              <p>In no event shall NVIEL, nor its directors, employees, partners, agents, suppliers, or affiliates, be liable for any indirect, incidental, special, consequential or punitive damages, including without limitation, loss of profits, data, use, goodwill, or other intangible losses, resulting from your access to or use of or inability to access or use the Service.</p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
