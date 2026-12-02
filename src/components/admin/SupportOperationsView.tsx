import React, { useState, useEffect } from 'react';
import {
  LifeBuoy,
  Search,
  Filter,
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageSquare,
  User,
  ShoppingBag,
  Send
} from 'lucide-react';
import { AdminSupportTicket, AdminAuthProfile } from '../../types';
import { fetchAdminSupportTickets } from '../../lib/adminService';
import { getActiveSessionToken } from '../../lib/sessionManager';
import { formatDisplayDateTime } from '../../utils/dateFormat';

interface SupportOperationsViewProps {
  authProfile: AdminAuthProfile | null;
}

export const SupportOperationsView: React.FC<SupportOperationsViewProps> = ({ authProfile }) => {
  const [tickets, setTickets] = useState<AdminSupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedPriority, setSelectedPriority] = useState('all');
  const [activeTicket, setActiveTicket] = useState<AdminSupportTicket | null>(null);
  const [replyMessage, setReplyMessage] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    loadTickets();
  }, [authProfile?.email, selectedStatus, selectedPriority]);

  const loadTickets = async () => {
    if (!authProfile?.email) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchAdminSupportTickets(authProfile.email, {
        status: selectedStatus === 'all' ? undefined : selectedStatus,
        priority: selectedPriority === 'all' ? undefined : selectedPriority
      });
      setTickets(data);
      setActiveTicket((prev) => {
        if (!data.length) return null;
        if (prev) {
          const refreshed = data.find((t) => t.id === prev.id);
          if (refreshed) return refreshed;
        }
        return data[0];
      });
    } catch (err: any) {
      console.error('Error fetching support tickets:', err);
      setErrorMsg(err?.message || 'Unable to load support tickets.');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateTicketStatus = async (ticketId: string, newStatus: AdminSupportTicket['status']) => {
    setErrorMsg(null);
    setUpdatingStatus(true);
    try {
      const token = getActiveSessionToken();
      const res = await fetch(`/api/admin/support/${encodeURIComponent(ticketId)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-nviel-user-email': authProfile?.email || '',
          ...(token ? { 'Authorization': `Bearer ${token}`, 'x-nviel-session-token': token } : {})
        },
        body: JSON.stringify({ status: newStatus })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.error || `Failed to update ticket status (${res.status})`);
      }
      if (json?.ticket && activeTicket?.id === ticketId) {
        setActiveTicket(json.ticket);
      }
      await loadTickets();
    } catch (err: any) {
      console.error('Failed to update ticket status:', err);
      setErrorMsg(err?.message || 'Failed to update ticket status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicket || !replyMessage.trim() || sendingReply) return;

    setErrorMsg(null);
    setSendingReply(true);
    try {
      const token = getActiveSessionToken();
      const res = await fetch(`/api/admin/support/${encodeURIComponent(activeTicket.id)}/reply`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-nviel-user-email': authProfile?.email || '',
          ...(token ? { 'Authorization': `Bearer ${token}`, 'x-nviel-session-token': token } : {})
        },
        body: JSON.stringify({ text: replyMessage.trim() })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ticket) {
        throw new Error(json?.error || `Failed to post reply (${res.status})`);
      }
      setReplyMessage('');
      setActiveTicket(json.ticket);
      setTickets((prev) => prev.map((t) => (t.id === json.ticket.id ? json.ticket : t)));
    } catch (err: any) {
      console.error('Failed to send support reply:', err);
      setErrorMsg(err?.message || 'Failed to send reply.');
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="space-y-5">
      
      {/* Header */}
      <div className="bg-white dark:bg-stone-800 p-5 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs flex items-center justify-between">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="font-serif font-bold text-lg text-stone-900 dark:text-stone-100">
              Customer Support & Dispute Resolutions
            </h2>
            <span className="text-xs font-mono px-2 py-0.5 bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 rounded-full font-semibold">
              {tickets.length} Tickets
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-0.5">
            Resolve customer inquiries, artisan dispatch delays, and dispute escalations
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 rounded-xl text-xs text-red-700 dark:text-red-300 flex items-center space-x-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filter Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <select
          value={selectedStatus}
          onChange={e => setSelectedStatus(e.target.value)}
          className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none"
        >
          <option value="all">All Ticket Statuses</option>
          <option value="open">Open Cases</option>
          <option value="in_progress">In Progress</option>
          <option value="waiting_on_user">Waiting on Customer/Creator</option>
          <option value="resolved">Resolved</option>
        </select>

        <select
          value={selectedPriority}
          onChange={e => setSelectedPriority(e.target.value)}
          className="w-full px-3 py-2 text-xs rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none"
        >
          <option value="all">All Priorities</option>
          <option value="urgent">Urgent Escalations</option>
          <option value="high">High Priority</option>
          <option value="medium">Medium Priority</option>
          <option value="low">Low Priority</option>
        </select>
      </div>

      {/* Two Column Layout: Ticket List & Ticket Details Pane */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        
        {/* Left Column: Tickets Queue */}
        <div className="lg:col-span-1 space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
          {loading ? (
            <div className="p-8 text-center text-xs text-stone-500 bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700">
              Loading support cases...
            </div>
          ) : tickets.length === 0 ? (
            <div className="p-8 text-center text-xs text-stone-500 bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700">
              No support tickets found matching filters.
            </div>
          ) : (
            tickets.map(ticket => (
              <div
                key={ticket.id}
                onClick={() => setActiveTicket(ticket)}
                className={`p-3.5 rounded-xl border transition cursor-pointer text-xs space-y-1.5 ${
                  activeTicket?.id === ticket.id
                    ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20 shadow-xs'
                    : 'bg-white dark:bg-stone-800 border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-750'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-stone-900 dark:text-stone-100">
                    {ticket.ticketNumber}
                  </span>
                  <span className={`text-[9px] font-semibold px-2 py-0.5 rounded-full ${
                    ticket.priority === 'urgent'
                      ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                      : ticket.priority === 'high'
                      ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                      : 'bg-stone-100 text-stone-600 dark:bg-stone-700 dark:text-stone-300'
                  }`}>
                    {ticket.priority.toUpperCase()}
                  </span>
                </div>

                <div className="font-semibold text-stone-900 dark:text-stone-100 line-clamp-1">
                  {ticket.subject}
                </div>

                <div className="text-[11px] text-stone-500 flex items-center justify-between pt-1">
                  <span>{ticket.userName} ({ticket.userRole})</span>
                  <span className="capitalize">{ticket.status.replace(/_/g, ' ')}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Right Column: Active Ticket Inspector & Resolution Actions */}
        <div className="lg:col-span-2">
          {activeTicket ? (
            <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 shadow-xs p-6 space-y-5">
              
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-stone-100 dark:border-stone-700 pb-4">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-mono text-sm font-bold text-stone-900 dark:text-stone-100">
                      {activeTicket.ticketNumber}
                    </span>
                    <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      activeTicket.priority === 'urgent'
                        ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    }`}>
                      {activeTicket.priority.toUpperCase()} PRIORITY
                    </span>
                  </div>
                  <h3 className="font-serif font-bold text-stone-900 dark:text-stone-100 text-base mt-1">
                    {activeTicket.subject}
                  </h3>
                </div>

                {/* Status Updater */}
                <div className="flex items-center space-x-2">
                  <span className="text-xs text-stone-400">Status:</span>
                  <select
                    value={activeTicket.status}
                    disabled={updatingStatus}
                    onChange={e => handleUpdateTicketStatus(activeTicket.id, e.target.value as any)}
                    className="text-xs px-3 py-1.5 rounded-lg bg-stone-100 dark:bg-stone-700 border border-stone-200 dark:border-stone-600 text-stone-900 dark:text-stone-100 font-semibold focus:outline-none disabled:opacity-60"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="waiting_on_user">Waiting on User</option>
                    <option value="resolved">Resolved & Closed</option>
                  </select>
                </div>
              </div>

              {/* Case Metadata */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-stone-50 dark:bg-stone-750/50 p-3.5 rounded-xl">
                <div>
                  <span className="text-stone-400 text-[10px] uppercase font-semibold block">Inquirer</span>
                  <strong className="text-stone-900 dark:text-stone-100">{activeTicket.userName}</strong>
                  <div className="text-[10px] text-stone-500 capitalize">{activeTicket.userRole}</div>
                </div>

                <div>
                  <span className="text-stone-400 text-[10px] uppercase font-semibold block">Category</span>
                  <span className="font-medium text-stone-800 dark:text-stone-200 capitalize">
                    {activeTicket.category.replace(/_/g, ' ')}
                  </span>
                </div>

                <div>
                  <span className="text-stone-400 text-[10px] uppercase font-semibold block">Associated ID</span>
                  <span className="font-mono text-stone-800 dark:text-stone-200">
                    {activeTicket.orderId || activeTicket.requestId || 'General Query'}
                  </span>
                </div>

                <div>
                  <span className="text-stone-400 text-[10px] uppercase font-semibold block">Opened</span>
                  <span className="font-mono text-stone-700 dark:text-stone-300 text-[11px] tabular-nums">
                    {formatDisplayDateTime(activeTicket.createdAt)}
                  </span>
                </div>
              </div>

              {/* Notes / Case Description */}
              <div className="space-y-1.5 text-xs">
                <span className="text-stone-400 uppercase font-semibold text-[10px] block">
                  Case Details & Customer Message
                </span>
                <div className="p-4 bg-stone-50 dark:bg-stone-750 rounded-xl border border-stone-200 dark:border-stone-700 text-stone-800 dark:text-stone-200 leading-relaxed">
                  {activeTicket.notes}
                </div>
              </div>

              {/* Replies Thread */}
              <div className="space-y-2.5 text-xs">
                <span className="text-stone-400 uppercase font-semibold text-[10px] flex items-center space-x-1">
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Response Thread ({activeTicket.replies?.length || 0})</span>
                </span>

                {activeTicket.replies && activeTicket.replies.length > 0 ? (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {activeTicket.replies.map((reply) => {
                      const isSupport = reply.senderRole === 'support';
                      return (
                        <div
                          key={reply.id}
                          className={`p-3 rounded-xl border text-xs ${
                            isSupport
                              ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/70 ml-4'
                              : 'bg-stone-50 dark:bg-stone-750 border-stone-200 dark:border-stone-700 mr-4'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px] mb-1">
                            <span className="font-bold text-stone-900 dark:text-stone-100">
                              {reply.senderName}{' '}
                              <span className="uppercase text-stone-500 dark:text-stone-400 font-mono">
                                ({reply.senderRole})
                              </span>
                            </span>
                            <span className="text-stone-400 font-mono tabular-nums">
                              {formatDisplayDateTime(reply.createdAt)}
                            </span>
                          </div>
                          <p className="text-stone-700 dark:text-stone-200 leading-relaxed whitespace-pre-wrap">
                            {reply.message || reply.text}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-stone-400 italic">No replies sent on this ticket yet.</p>
                )}

                <form onSubmit={handleSendReply} className="space-y-2 pt-2">
                  <textarea
                    rows={2}
                    value={replyMessage}
                    onChange={(e) => setReplyMessage(e.target.value)}
                    placeholder="Write an official support response to the customer or artisan..."
                    className="w-full px-3 py-2 text-xs rounded-xl bg-stone-50 dark:bg-stone-900 border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                  />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] text-stone-400">
                      Last updated: {formatDisplayDateTime(activeTicket.updatedAt)}
                    </span>
                    <button
                      type="submit"
                      disabled={sendingReply || !replyMessage.trim()}
                      className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-50 rounded-xl transition flex items-center space-x-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>{sendingReply ? 'Sending...' : 'Send Official Reply'}</span>
                    </button>
                  </div>
                </form>
              </div>

              {/* Resolution Action Confirmation */}
              {activeTicket.status === 'resolved' ? (
                <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 rounded-xl border border-emerald-200 dark:border-emerald-800 text-xs flex items-center space-x-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>This dispute case has been marked as fully resolved.</span>
                </div>
              ) : (
                <div className="flex items-center justify-end space-x-2 pt-2 border-t border-stone-100 dark:border-stone-700">
                  <button
                    onClick={() => handleUpdateTicketStatus(activeTicket.id, 'resolved')}
                    disabled={updatingStatus}
                    className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-xl transition shadow-xs flex items-center space-x-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Mark as Resolved</span>
                  </button>
                </div>
              )}

            </div>
          ) : (
            <div className="bg-white dark:bg-stone-800 rounded-2xl border border-stone-200 dark:border-stone-700 p-6 sm:p-8 text-center text-xs text-stone-500">
              Select a support case from the left to view details and update resolution status.
            </div>
          )}
        </div>

      </div>

    </div>
  );
};
