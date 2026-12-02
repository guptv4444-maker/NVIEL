import React, { useState, useEffect } from 'react';
import { appToast, appConfirm } from '../../utils/appDialogs';
import {
  Sparkles,
  Sliders,
  Layers,
  HelpCircle,
  Megaphone,
  History,
  RotateCcw,
  Check,
  AlertTriangle,
  Plus,
  Trash2,
  Edit2,
  Eye,
  Save,
  Clock,
  Shield,
  Search,
  Filter,
  CheckCircle,
  XCircle,
  FileText,
  Lock
} from 'lucide-react';
import {
  AdminAuthProfile,
  PlatformEditableContent,
  PlatformBannerItem,
  PlatformCategoryItem,
  PlatformFaqItem,
  PlatformNoticeItem
} from '../../types';
import {
  fetchPlatformContent,
  fetchPlatformContentHistory,
  updatePlatformContentSection,
  rollbackPlatformContentVersion
} from '../../lib/adminService';

interface PlatformLiveEditViewProps {
  authProfile: AdminAuthProfile | null;
}

export const PlatformLiveEditView: React.FC<PlatformLiveEditViewProps> = ({ authProfile }) => {
  const [activeSection, setActiveSection] = useState<'banners' | 'categories' | 'faqs' | 'notices' | 'history'>('banners');
  const [content, setContent] = useState<PlatformEditableContent | null>(null);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  // Edit / Staging State
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [isNewItem, setIsNewItem] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [previewMode, setPreviewMode] = useState(false);
  const [editNotes, setEditNotes] = useState('');

  const isFounder = authProfile?.role === 'FOUNDER';

  useEffect(() => {
    loadData();
  }, [authProfile?.email]);

  const loadData = async () => {
    if (!authProfile?.email) return;
    setLoading(true);
    try {
      const data = await fetchPlatformContent(authProfile.email);
      setContent(data);
      const hist = await fetchPlatformContentHistory(authProfile.email);
      setHistory(hist);
    } catch (err) {
      console.error('Failed to load platform content:', err);
    } finally {
      setLoading(false);
    }
  };

  const showToast = (msg: string) => {
    setSuccessToast(msg);
    setTimeout(() => setSuccessToast(null), 4000);
  };

  const handleEdit = (item: any) => {
    setEditingItem(JSON.parse(JSON.stringify(item)));
    setIsNewItem(false);
    setPreviewMode(false);
  };

  const handleAddNew = () => {
    const timestamp = new Date().toISOString();
    let newItem: any = {};

    if (activeSection === 'banners') {
      newItem = {
        id: `banner_${Date.now()}`,
        title: 'New Announcement Banner',
        message: 'Enter banner text for customers and creators...',
        active: true,
        type: 'announcement',
        targetAudience: 'all'
      };
    } else if (activeSection === 'categories') {
      newItem = {
        id: `cat_${Date.now()}`,
        name: 'New Custom Category',
        description: 'Describe the custom artisan category...',
        subCategories: ['Sub-category 1', 'Sub-category 2'],
        suggestedMinBudget: 499,
        averageTurnaroundDays: 3,
        active: true
      };
    } else if (activeSection === 'faqs') {
      newItem = {
        id: `faq_${Date.now()}`,
        question: 'Frequently asked customer question?',
        answer: 'Comprehensive verified explanation...',
        category: 'Orders & Requests',
        order: (content?.faqs.length || 0) + 1,
        active: true
      };
    } else if (activeSection === 'notices') {
      newItem = {
        id: `notice_${Date.now()}`,
        title: 'Operational Notice Title',
        content: 'Logistics SLA or platform update details...',
        severity: 'normal',
        enabled: true
      };
    }

    setEditingItem(newItem);
    setIsNewItem(true);
    setPreviewMode(false);
  };

  const handleStageForPublish = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setShowConfirmModal(true);
  };

  const handlePublishConfirmed = async () => {
    if (!authProfile?.email || !content || !editingItem) return;
    setSaving(true);

    try {
      const sectionKey = activeSection as 'banners' | 'categories' | 'faqs' | 'notices';
      const existingList = [...(content[sectionKey] || [])];
      let updatedList: any[] = [];

      if (isNewItem) {
        updatedList = [editingItem, ...existingList];
      } else {
        updatedList = existingList.map(item => (item.id === editingItem.id ? editingItem : item));
      }

      const res = await updatePlatformContentSection(
        authProfile.email,
        sectionKey,
        updatedList,
        editNotes || `Updated ${sectionKey}: ${editingItem.title || editingItem.name || editingItem.question}`
      );

      if (res?.content) {
        setContent(res.content);
      } else {
        // Local state update
        setContent({
          ...content,
          [sectionKey]: updatedList
        });
      }

      showToast(`✅ Successfully published changes to ${activeSection.toUpperCase()}`);
      setEditingItem(null);
      setShowConfirmModal(false);
      setEditNotes('');

      // Refresh history
      const hist = await fetchPlatformContentHistory(authProfile.email);
      setHistory(hist);
    } catch (err: any) {
      appToast.error(`Publish Failed: ${err?.message || 'Check server authorization.'}`);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    const confirmed = await appConfirm({
      title: 'Delete Live Item?',
      message: 'Are you sure you want to delete this live item? This action will be logged.',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      tone: 'danger'
    });
    if (!confirmed) return;
    if (!authProfile?.email || !content) return;

    const sectionKey = activeSection as 'banners' | 'categories' | 'faqs' | 'notices';
    const updatedList = (content[sectionKey] as any[]).filter(item => item.id !== itemId);

    try {
      await updatePlatformContentSection(
        authProfile.email,
        sectionKey,
        updatedList,
        `Deleted item ID: ${itemId}`
      );
      setContent({
        ...content,
        [sectionKey]: updatedList
      });
      showToast('Item deleted successfully.');
      const hist = await fetchPlatformContentHistory(authProfile.email);
      setHistory(hist);
    } catch (err: any) {
      appToast.error(`Delete Failed: ${err?.message}`);
    }
  };

  const handleRollback = async (versionId: string) => {
    const confirmed = await appConfirm({
      title: 'Restore Version?',
      message: `Are you sure you want to restore previous version (${versionId})?`,
      confirmLabel: 'Restore',
      cancelLabel: 'Cancel',
      tone: 'warning'
    });
    if (!confirmed) return;
    if (!authProfile?.email) return;

    setSaving(true);
    try {
      const res = await rollbackPlatformContentVersion(authProfile.email, versionId);
      if (res?.content) {
        setContent(res.content);
      }
      showToast(`🔄 Rolled back live configuration to version: ${versionId}`);
      const hist = await fetchPlatformContentHistory(authProfile.email);
      setHistory(hist);
    } catch (err: any) {
      appToast.error(`Rollback Failed: ${err?.message}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 sm:p-8 text-center text-stone-500 font-mono text-xs flex flex-col items-center justify-center space-y-3">
        <div className="w-8 h-8 border-2 border-amber-600 border-t-transparent rounded-full animate-spin" />
        <span>Loading Platform Configuration Repository...</span>
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      
      {/* Toast Notification */}
      {successToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-stone-900 text-white px-5 py-3 rounded-2xl shadow-2xl border border-emerald-500/40 flex items-center space-x-3 text-xs font-semibold">
          <CheckCircle className="w-4 h-4 text-emerald-400" />
          <span>{successToast}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white dark:bg-stone-850 p-6 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center space-x-2">
            <span className="p-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg">
              <Sliders className="w-4 h-4" />
            </span>
            <span className="text-[11px] font-mono font-bold tracking-wider text-amber-600 dark:text-amber-400 uppercase">
              Operational Real-Time Control Area
            </span>
          </div>
          <h1 className="font-serif font-black text-2xl text-stone-900 dark:text-stone-100">
            Platform Content & Operational Live Edit
          </h1>
          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-3xl">
            Update live categories, promotional banners, FAQs, and delivery SLA notices with version control, draft preview, and audit tracking.
          </p>
        </div>

        <div className="flex items-center space-x-3 shrink-0">
          <div className="p-2 bg-stone-100 dark:bg-stone-800 rounded-xl text-xs font-mono text-stone-600 dark:text-stone-300 flex items-center space-x-2 border border-stone-200 dark:border-stone-700">
            <Shield className="w-3.5 h-3.5 text-emerald-600" />
            <span>Audited By: {authProfile?.name}</span>
          </div>
        </div>
      </div>

      {/* Security Guardrail Notice */}
      <div className="p-4 bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-2xl flex items-start space-x-3 text-xs">
        <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="text-amber-800 dark:text-amber-300/90 leading-relaxed">
          <span className="font-bold">Strict Security Boundary Enforced:</span> Operational live editing allows modification of consumer-facing categories, banners, and help notices. Founder settlement account, bank details, 5% fee routing, and authentication credentials are fundamentally isolated from this interface.
        </div>
      </div>

      {/* Section Navigation Tabs */}
      <div className="flex flex-wrap border-b border-stone-200 dark:border-stone-800 gap-2 pb-2">
        <button
          onClick={() => { setActiveSection('banners'); setEditingItem(null); }}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center space-x-2 transition ${
            activeSection === 'banners'
              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30'
              : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
          }`}
        >
          <Megaphone className="w-4 h-4" />
          <span>Marketplace Banners ({content?.banners.length || 0})</span>
        </button>

        <button
          onClick={() => { setActiveSection('categories'); setEditingItem(null); }}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center space-x-2 transition ${
            activeSection === 'categories'
              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30'
              : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Product Categories & SLA ({content?.categories.length || 0})</span>
        </button>

        <button
          onClick={() => { setActiveSection('faqs'); setEditingItem(null); }}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center space-x-2 transition ${
            activeSection === 'faqs'
              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30'
              : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
          }`}
        >
          <HelpCircle className="w-4 h-4" />
          <span>Help & FAQs ({content?.faqs.length || 0})</span>
        </button>

        <button
          onClick={() => { setActiveSection('notices'); setEditingItem(null); }}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center space-x-2 transition ${
            activeSection === 'notices'
              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30'
              : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Operational Notices ({content?.notices.length || 0})</span>
        </button>

        <button
          onClick={() => { setActiveSection('history'); setEditingItem(null); }}
          className={`px-4 py-2.5 rounded-xl font-bold text-xs flex items-center space-x-2 transition ml-auto ${
            activeSection === 'history'
              ? 'bg-stone-800 text-white'
              : 'text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Version History & Rollback</span>
        </button>
      </div>

      {/* Main Content Area */}
      {activeSection !== 'history' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {/* Left Column: Live Item Cards */}
          <div className={`${editingItem ? 'lg:col-span-6' : 'lg:col-span-12'} space-y-4`}>
            <div className="flex items-center justify-between">
              <h3 className="font-serif font-bold text-sm text-stone-900 dark:text-stone-100">
                Active Live Entries ({activeSection.toUpperCase()})
              </h3>
              <button
                onClick={handleAddNew}
                className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl flex items-center space-x-1.5 shadow-xs transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add New Entry</span>
              </button>
            </div>

            {/* BANNERS LIST */}
            {activeSection === 'banners' && (
              <div className="space-y-3">
                {content?.banners.map(banner => (
                  <div
                    key={banner.id}
                    className={`p-5 rounded-2xl border transition-all ${
                      editingItem?.id === banner.id
                        ? 'border-amber-500 bg-amber-50/20 dark:bg-amber-950/20 shadow-md'
                        : 'bg-white dark:bg-stone-850 border-stone-200 dark:border-stone-700 hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                            banner.type === 'alert'
                              ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                          }`}>
                            {banner.type.toUpperCase()}
                          </span>
                          <span className="text-[10px] font-mono text-stone-400">
                            Audience: {banner.targetAudience.toUpperCase()}
                          </span>
                          {banner.active ? (
                            <span className="text-[10px] text-emerald-600 font-bold flex items-center">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1 animate-pulse" />
                              LIVE ON APP
                            </span>
                          ) : (
                            <span className="text-[10px] text-stone-400 font-bold">DRAFT / HIDDEN</span>
                          )}
                        </div>
                        <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">{banner.title}</h4>
                        <p className="text-xs text-stone-600 dark:text-stone-300">{banner.message}</p>
                      </div>

                      <div className="flex items-center space-x-1 shrink-0">
                        <button
                          onClick={() => handleEdit(banner)}
                          className="p-1.5 text-stone-500 hover:text-amber-600 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg transition"
                          title="Edit Banner"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteItem(banner.id)}
                          className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition"
                          title="Delete Banner"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-stone-100 dark:border-stone-750 flex items-center justify-between text-[10px] text-stone-400">
                      <span>Updated: {new Date(banner.lastUpdated || '').toLocaleString('en-IN')}</span>
                      <span>By: {banner.updatedBy || 'Founder'}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* CATEGORIES LIST */}
            {activeSection === 'categories' && (
              <div className="space-y-3">
                {content?.categories.map(cat => (
                  <div
                    key={cat.id}
                    className={`p-5 rounded-2xl border transition-all ${
                      editingItem?.id === cat.id
                        ? 'border-amber-500 bg-amber-50/20 dark:bg-amber-950/20 shadow-md'
                        : 'bg-white dark:bg-stone-850 border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">{cat.name}</h4>
                          {cat.active ? (
                            <span className="text-[10px] text-emerald-600 font-bold px-1.5 py-0.5 bg-emerald-50 dark:bg-emerald-950/40 rounded-md">
                              ACTIVE
                            </span>
                          ) : (
                            <span className="text-[10px] text-stone-400 font-bold px-1.5 py-0.5 bg-stone-100 dark:bg-stone-800 rounded-md">
                              INACTIVE
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-600 dark:text-stone-300">{cat.description}</p>
                        
                        <div className="flex flex-wrap items-center gap-2 pt-2 text-[11px] text-stone-500">
                          <span className="bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded-md font-mono">
                            Min Budget: ₹{cat.suggestedMinBudget}
                          </span>
                          <span className="bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded-md font-mono">
                            Avg Turnaround: {cat.averageTurnaroundDays} Days
                          </span>
                          <span className="text-stone-400">
                            Sub-categories: {cat.subCategories?.join(', ')}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center space-x-1 shrink-0">
                        <button
                          onClick={() => handleEdit(cat)}
                          className="p-1.5 text-stone-500 hover:text-amber-600 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg transition"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteItem(cat.id)}
                          className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* FAQS LIST */}
            {activeSection === 'faqs' && (
              <div className="space-y-3">
                {content?.faqs.map(faq => (
                  <div
                    key={faq.id}
                    className={`p-5 rounded-2xl border transition-all ${
                      editingItem?.id === faq.id
                        ? 'border-amber-500 bg-amber-50/20 dark:bg-amber-950/20 shadow-md'
                        : 'bg-white dark:bg-stone-850 border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2 py-0.5 rounded-md font-bold">
                          {faq.category}
                        </span>
                        <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100 pt-1">{faq.question}</h4>
                        <p className="text-xs text-stone-600 dark:text-stone-300">{faq.answer}</p>
                      </div>

                      <div className="flex items-center space-x-1 shrink-0">
                        <button
                          onClick={() => handleEdit(faq)}
                          className="p-1.5 text-stone-500 hover:text-amber-600 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg transition"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteItem(faq.id)}
                          className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* NOTICES LIST */}
            {activeSection === 'notices' && (
              <div className="space-y-3">
                {content?.notices.map(notice => (
                  <div
                    key={notice.id}
                    className={`p-5 rounded-2xl border transition-all ${
                      editingItem?.id === notice.id
                        ? 'border-amber-500 bg-amber-50/20 dark:bg-amber-950/20 shadow-md'
                        : 'bg-white dark:bg-stone-850 border-stone-200 dark:border-stone-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center space-x-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                            notice.severity === 'urgent'
                              ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                              : 'bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                          }`}>
                            {notice.severity.toUpperCase()}
                          </span>
                          <h4 className="font-bold text-sm text-stone-900 dark:text-stone-100">{notice.title}</h4>
                        </div>
                        <p className="text-xs text-stone-600 dark:text-stone-300">{notice.content}</p>
                      </div>

                      <div className="flex items-center space-x-1 shrink-0">
                        <button
                          onClick={() => handleEdit(notice)}
                          className="p-1.5 text-stone-500 hover:text-amber-600 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-lg transition"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteItem(notice.id)}
                          className="p-1.5 text-stone-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Right Column: Live Editor & Staging Workspace */}
          {editingItem && (
            <div className="lg:col-span-6 bg-white dark:bg-stone-850 p-6 rounded-3xl border-2 border-amber-500/40 shadow-xl space-y-4 sticky top-6">
              <div className="flex items-center justify-between border-b border-stone-200 dark:border-stone-750 pb-3">
                <div>
                  <h3 className="font-serif font-bold text-base text-stone-900 dark:text-stone-100">
                    {isNewItem ? 'Draft New Live Entry' : 'Staged Live Editor'}
                  </h3>
                  <span className="text-[11px] text-stone-500">
                    Section: {activeSection.toUpperCase()} | Author: {authProfile?.name}
                  </span>
                </div>
                
                <div className="flex items-center space-x-2">
                  <button
                    type="button"
                    onClick={() => setPreviewMode(!previewMode)}
                    className={`px-3 py-1.5 rounded-xl font-bold text-xs flex items-center space-x-1 transition ${
                      previewMode
                        ? 'bg-amber-600 text-white'
                        : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{previewMode ? 'Edit Mode' : 'Live Preview'}</span>
                  </button>

                  <button
                    onClick={() => setEditingItem(null)}
                    className="p-1.5 text-stone-400 hover:text-stone-600"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* EDIT FORM */}
              {!previewMode ? (
                <form onSubmit={handleStageForPublish} className="space-y-3.5 text-xs">
                  
                  {/* BANNERS FORM */}
                  {activeSection === 'banners' && (
                    <>
                      <div>
                        <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Banner Title</label>
                        <input
                          type="text"
                          value={editingItem.title}
                          onChange={e => setEditingItem({ ...editingItem, title: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Banner Message</label>
                        <textarea
                          rows={3}
                          value={editingItem.message}
                          onChange={e => setEditingItem({ ...editingItem, message: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                          required
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Banner Type</label>
                          <select
                            value={editingItem.type}
                            onChange={e => setEditingItem({ ...editingItem, type: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                          >
                            <option value="announcement">Announcement</option>
                            <option value="info">Information</option>
                            <option value="festive">Festive Workshop</option>
                            <option value="alert">Alert Notice</option>
                          </select>
                        </div>

                        <div>
                          <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Target Audience</label>
                          <select
                            value={editingItem.targetAudience}
                            onChange={e => setEditingItem({ ...editingItem, targetAudience: e.target.value })}
                            className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                          >
                            <option value="all">All Users</option>
                            <option value="customers">Customers Only</option>
                            <option value="creators">Creators & Artists</option>
                            <option value="businesses">MSME Workshops</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2 pt-1">
                        <input
                          type="checkbox"
                          id="bannerActive"
                          checked={editingItem.active}
                          onChange={e => setEditingItem({ ...editingItem, active: e.target.checked })}
                          className="rounded text-amber-600 focus:ring-amber-500"
                        />
                        <label htmlFor="bannerActive" className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                          Active & Visible in Marketplace Header
                        </label>
                      </div>
                    </>
                  )}

                  {/* CATEGORIES FORM */}
                  {activeSection === 'categories' && (
                    <>
                      <div>
                        <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Category Name</label>
                        <input
                          type="text"
                          value={editingItem.name}
                          onChange={e => setEditingItem({ ...editingItem, name: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Description</label>
                        <textarea
                          rows={2}
                          value={editingItem.description}
                          onChange={e => setEditingItem({ ...editingItem, description: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                          required
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Suggested Min Budget (₹)</label>
                          <input
                            type="number"
                            value={editingItem.suggestedMinBudget}
                            onChange={e => setEditingItem({ ...editingItem, suggestedMinBudget: Number(e.target.value) })}
                            className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                          />
                        </div>

                        <div>
                          <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Average Turnaround (Days)</label>
                          <input
                            type="number"
                            value={editingItem.averageTurnaroundDays}
                            onChange={e => setEditingItem({ ...editingItem, averageTurnaroundDays: Number(e.target.value) })}
                            className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">
                          Sub-categories (Comma separated)
                        </label>
                        <input
                          type="text"
                          value={editingItem.subCategories?.join(', ') || ''}
                          onChange={e => setEditingItem({
                            ...editingItem,
                            subCategories: e.target.value.split(',').map(s => s.trim()).filter(Boolean)
                          })}
                          placeholder="e.g. Hoodies, Denim Jackets, Graphic Tees"
                          className="w-full px-3.5 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                        />
                      </div>
                    </>
                  )}

                  {/* FAQS FORM */}
                  {activeSection === 'faqs' && (
                    <>
                      <div>
                        <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">FAQ Category</label>
                        <select
                          value={editingItem.category}
                          onChange={e => setEditingItem({ ...editingItem, category: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                        >
                          <option value="Orders & Requests">Orders & Requests</option>
                          <option value="Payments & 5% Fee">Payments & 5% Fee</option>
                          <option value="Artisans & MSME">Artisans & MSME</option>
                          <option value="Delivery & Tracking">Delivery & Tracking</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Question</label>
                        <input
                          type="text"
                          value={editingItem.question}
                          onChange={e => setEditingItem({ ...editingItem, question: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Answer</label>
                        <textarea
                          rows={4}
                          value={editingItem.answer}
                          onChange={e => setEditingItem({ ...editingItem, answer: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                          required
                        />
                      </div>
                    </>
                  )}

                  {/* NOTICES FORM */}
                  {activeSection === 'notices' && (
                    <>
                      <div>
                        <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Notice Title</label>
                        <input
                          type="text"
                          value={editingItem.title}
                          onChange={e => setEditingItem({ ...editingItem, title: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Notice Content</label>
                        <textarea
                          rows={3}
                          value={editingItem.content}
                          onChange={e => setEditingItem({ ...editingItem, content: e.target.value })}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-stone-700 dark:text-stone-300 font-semibold mb-1">Severity Level</label>
                        <select
                          value={editingItem.severity}
                          onChange={e => setEditingItem({ ...editingItem, severity: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
                        >
                          <option value="normal">Normal (Information)</option>
                          <option value="priority">Priority (Logistics Alert)</option>
                          <option value="urgent">Urgent (Immediate Attention)</option>
                        </select>
                      </div>
                    </>
                  )}

                  <div className="pt-3 flex justify-end space-x-2">
                    <button
                      type="button"
                      onClick={() => setEditingItem(null)}
                      className="px-4 py-2 text-stone-600 dark:text-stone-400 font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 rounded-xl"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow-xs transition flex items-center space-x-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Review & Publish Live</span>
                    </button>
                  </div>
                </form>
              ) : (
                /* LIVE PREVIEW BOX */
                <div className="space-y-4">
                  <div className="p-4 rounded-2xl bg-stone-100 dark:bg-stone-900 border border-stone-300 dark:border-stone-700 space-y-2">
                    <span className="text-[10px] font-mono font-bold text-amber-600 uppercase">
                      Draft Content Preview
                    </span>
                    <h4 className="font-bold text-base text-stone-900 dark:text-stone-100">
                      {editingItem.title || editingItem.name || editingItem.question}
                    </h4>
                    <p className="text-xs text-stone-600 dark:text-stone-300">
                      {editingItem.message || editingItem.description || editingItem.answer || editingItem.content}
                    </p>
                  </div>

                  <div className="flex justify-end space-x-2">
                    <button
                      onClick={() => setPreviewMode(false)}
                      className="px-4 py-2 bg-stone-200 dark:bg-stone-750 font-semibold rounded-xl text-xs"
                    >
                      Return to Edit
                    </button>
                    <button
                      onClick={() => setShowConfirmModal(true)}
                      className="px-5 py-2 bg-amber-600 text-white font-bold rounded-xl text-xs"
                    >
                      Proceed to Publish
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* VERSION HISTORY & ROLLBACK TAB */}
      {activeSection === 'history' && (
        <div className="bg-white dark:bg-stone-850 p-6 rounded-3xl border border-stone-200 dark:border-stone-700 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-serif font-bold text-base text-stone-900 dark:text-stone-100">
                Configuration Audit History & 1-Click Rollback
              </h3>
              <p className="text-xs text-stone-500">
                Inspect every live content modification, author, timestamp, and revert safely if required.
              </p>
            </div>
          </div>

          {history.length === 0 ? (
            <div className="p-8 text-center text-xs text-stone-500 font-mono">
              No version history logged yet. Every new publish will create a snapshot here.
            </div>
          ) : (
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {history.map((histEntry: any) => (
                <div key={histEntry.versionId} className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="font-mono font-bold text-xs text-amber-600 dark:text-amber-400">
                        {histEntry.versionId}
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 font-bold">
                        {histEntry.categoryModified?.toUpperCase()}
                      </span>
                      <span className="text-xs text-stone-400">
                        {new Date(histEntry.timestamp).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                      {histEntry.notes || 'Platform content update'}
                    </div>
                    <div className="text-[11px] text-stone-400">
                      Modified By: <span className="text-stone-600 dark:text-stone-300 font-medium">{histEntry.changedBy}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => handleRollback(histEntry.versionId)}
                    disabled={saving}
                    className="px-4 py-2 bg-stone-100 hover:bg-amber-50 dark:bg-stone-800 dark:hover:bg-amber-950/30 text-stone-700 hover:text-amber-600 dark:text-stone-300 font-bold text-xs rounded-xl flex items-center space-x-1.5 border border-stone-200 dark:border-stone-700 transition shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Rollback to Version</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CONFIRMATION & DIFF MODAL (Section 15 Safety Requirement) */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/70 backdrop-blur-xs">
          <div className="bg-white dark:bg-stone-850 rounded-3xl max-w-lg w-full p-6 border border-stone-200 dark:border-stone-700 shadow-2xl space-y-4">
            <div className="flex items-center space-x-2 text-amber-600">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-serif font-bold text-base text-stone-900 dark:text-stone-100">
                Confirm Live Platform Publication
              </h3>
            </div>

            <p className="text-xs text-stone-600 dark:text-stone-400">
              You are about to publish this change directly to the live NVIEL marketplace. An audit log snapshot will be generated.
            </p>

            {/* Audit & Diff Summary Box */}
            <div className="p-3.5 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200 dark:border-stone-700 text-xs space-y-2">
              <div className="flex justify-between text-[11px] text-stone-500">
                <span>Section: <strong className="text-stone-800 dark:text-stone-200">{activeSection.toUpperCase()}</strong></span>
                <span>Author: <strong className="text-stone-800 dark:text-stone-200">{authProfile?.name}</strong></span>
              </div>
              <div className="text-[11px] text-stone-500">
                Target: <strong className="text-stone-800 dark:text-stone-200">{editingItem?.title || editingItem?.name || editingItem?.question}</strong>
              </div>
            </div>

            <div>
              <label className="block text-stone-700 dark:text-stone-300 font-semibold text-xs mb-1">
                Change Reason / Audit Note (Optional)
              </label>
              <input
                type="text"
                value={editNotes}
                onChange={e => setEditNotes(e.target.value)}
                placeholder="e.g. Updated festive turnarounds for Mumbai creators"
                className="w-full px-3 py-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-800 text-xs"
              />
            </div>

            <div className="pt-2 flex justify-end space-x-2">
              <button
                type="button"
                onClick={() => setShowConfirmModal(false)}
                className="px-4 py-2 text-stone-600 dark:text-stone-400 font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 rounded-xl text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePublishConfirmed}
                disabled={saving}
                className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow-xs transition text-xs flex items-center space-x-1.5"
              >
                {saving ? (
                  <span>Publishing...</span>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirm & Publish</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
