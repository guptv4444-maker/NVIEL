import { AuthContext, hasPermission } from './adminAuthService';
import { logAuditEvent } from './auditService';
import { PlatformEditableContent, PlatformBannerItem, PlatformCategoryItem, PlatformFaqItem, PlatformNoticeItem } from '../../src/types';

// Default in-memory platform editable content repository
let platformContent: PlatformEditableContent = {
  banners: [
    {
      id: 'banner_live_festive_2026',
      title: '✨ Festive Custom Gift Workshop 2026',
      message: 'Explore artisan creations delivered within 48 hours across Mumbai, Delhi & Bangalore.',
      active: true,
      type: 'announcement',
      targetAudience: 'all',
      lastUpdated: '2026-08-01T10:00:00.000Z',
      updatedBy: 'Vikash Gupta (Founder)'
    },
    {
      id: 'banner_creator_express_dispatch',
      title: '⚡ Same-City Hyperlocal Dispatch Active',
      message: 'Verified creators can now offer same-day handcraft pickup in top metro zones.',
      active: true,
      type: 'info',
      targetAudience: 'creators',
      lastUpdated: '2026-08-10T14:30:00.000Z',
      updatedBy: 'NVIEL Platform Operations'
    }
  ],
  categories: [
    {
      id: 'cat_clothing',
      name: 'Personalized Clothing & Streetwear',
      description: 'Hand-painted denim, custom embroidered hoodies, tailored ethnic wear & sneaker art.',
      subCategories: ['Embroidered Hoodies', 'Hand-Painted Jackets', 'Custom Graphic Tees', 'Bridal Dupattas'],
      suggestedMinBudget: 799,
      averageTurnaroundDays: 4,
      active: true,
      lastUpdated: '2026-08-01T10:00:00.000Z',
      updatedBy: 'Vikash Gupta (Founder)'
    },
    {
      id: 'cat_phone_cases',
      name: 'Personalized Phone Cases & Tech Mods',
      description: '3D embossed leather, floral epoxy, anime prints & personalized monogram cases.',
      subCategories: ['Real Flower Epoxy', 'Laser Engraved Wood', '3D Textured Anime', 'Sublimation Gloss'],
      suggestedMinBudget: 349,
      averageTurnaroundDays: 2,
      active: true,
      lastUpdated: '2026-08-01T10:00:00.000Z',
      updatedBy: 'Vikash Gupta (Founder)'
    },
    {
      id: 'cat_resin_art',
      name: 'Resin Art & Preserved Flora',
      description: 'Preserved wedding varmala clocks, geode ocean coffee tables, custom nameplates & coasters.',
      subCategories: ['Wedding Varmala Clocks', 'Ocean Resin Tables', 'Golden Agate Coasters', 'LED Night Lamps'],
      suggestedMinBudget: 1299,
      averageTurnaroundDays: 6,
      active: true,
      lastUpdated: '2026-08-05T12:00:00.000Z',
      updatedBy: 'Vikash Gupta (Founder)'
    },
    {
      id: 'cat_sketches',
      name: 'Hand-Drawn Sketches & Oil Portraits',
      description: 'Charcoal sketches, oil on canvas, watercolor family portraits & digital vector illustrations.',
      subCategories: ['Charcoal Couple Portrait', 'Oil Color Canvas', 'Minimalist Line Art', 'Watercolor Pet Portrait'],
      suggestedMinBudget: 899,
      averageTurnaroundDays: 5,
      active: true,
      lastUpdated: '2026-08-01T10:00:00.000Z',
      updatedBy: 'Vikash Gupta (Founder)'
    },
    {
      id: 'cat_handmade_crafts',
      name: 'Handcrafted Gifts & Home Accents',
      description: 'Macrame hangings, brass filigree idols, ceramic pottery & customized wooden plaques.',
      subCategories: ['Macrame Boho Mirrors', 'Custom Clay Miniatures', 'Wooden Memory Boxes', 'Ceramic Tableware'],
      suggestedMinBudget: 499,
      averageTurnaroundDays: 3,
      active: true,
      lastUpdated: '2026-08-01T10:00:00.000Z',
      updatedBy: 'Vikash Gupta (Founder)'
    }
  ],
  faqs: [
    {
      id: 'faq_escrow_safety',
      question: 'How does NVIEL payment protection and escrow work?',
      answer: 'When a customer accepts a creator bid, payment is safely held in NVIEL secure escrow until the creator crafts and delivers the item. Once the customer confirms quality, funds are settled directly to the creator minus the 5% platform fee.',
      category: 'Payments & 5% Fee',
      order: 1,
      active: true,
      lastUpdated: '2026-08-01T10:00:00.000Z',
      updatedBy: 'Vikash Gupta (Founder)'
    },
    {
      id: 'faq_custom_request',
      question: 'How do custom requests match with local artisans?',
      answer: 'Customers describe their envisioned design or upload reference photos. NVIEL AI smart-analyzes the specifications and matches with nearby verified creators in the same city first, expanding statewide only if specialized talent is required.',
      category: 'Orders & Requests',
      order: 2,
      active: true,
      lastUpdated: '2026-08-01T10:00:00.000Z',
      updatedBy: 'Vikash Gupta (Founder)'
    },
    {
      id: 'faq_business_workshops',
      question: 'How do small businesses and studios receive bulk customized orders?',
      answer: 'Small businesses with specialized equipment (screen printers, laser engravers, casting studios) receive bulk batch requests directly with priority SLAs and verified MSME badges.',
      category: 'Artisans & MSME',
      order: 3,
      active: true,
      lastUpdated: '2026-08-01T10:00:00.000Z',
      updatedBy: 'Vikash Gupta (Founder)'
    }
  ],
  notices: [
    {
      id: 'notice_delhi_monsoon',
      title: 'Logistics SLA Update: High Rainfall Zone Dispatch',
      content: 'Local delivery partners in Mumbai & Coastal Maharashtra are operating on a +12 hour safe transit buffer for delicate resin & canvas orders.',
      severity: 'priority',
      enabled: true,
      lastUpdated: '2026-08-15T09:00:00.000Z',
      updatedBy: 'NVIEL Platform Operations'
    }
  ]
};

// Content version history for rollback support
interface ContentHistoryEntry {
  versionId: string;
  timestamp: string;
  changedBy: string;
  categoryModified: 'banners' | 'categories' | 'faqs' | 'notices';
  action: 'UPDATE' | 'ADD' | 'DELETE';
  previousSnapshot: any;
  newSnapshot: any;
  notes?: string;
}

const contentHistory: ContentHistoryEntry[] = [];

/**
 * Fetch all platform editable content
 */
export function getPlatformContent(): PlatformEditableContent {
  return JSON.parse(JSON.stringify(platformContent));
}

/**
 * Fetch content change history
 */
export function getContentHistory(): ContentHistoryEntry[] {
  return JSON.parse(JSON.stringify(contentHistory)).slice(-30).reverse();
}

/**
 * Update Platform Content with Safety & Audit Logging
 */
export function updatePlatformContent(
  auth: AuthContext,
  section: 'banners' | 'categories' | 'faqs' | 'notices',
  updatedItems: any[],
  notes?: string
): { success: boolean; content: PlatformEditableContent; historyId: string } {
  if (!auth.isAuthenticated) {
    throw new Error('UNAUTHORIZED_ACTION: You must be logged in to modify platform content.');
  }

  // Employees can only update if they have operational permissions
  if (auth.role !== 'FOUNDER' && !hasPermission(auth, 'VIEW_USER_ANALYTICS')) {
    throw new Error('UNAUTHORIZED_ACTION: Insufficient operational clearance to edit platform content.');
  }

  const previousSnapshot = JSON.parse(JSON.stringify(platformContent[section]));
  const timestamp = new Date().toISOString();
  const historyId = `hist_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

  // Apply updates with metadata stamp
  const stampedItems = updatedItems.map(item => ({
    ...item,
    lastUpdated: timestamp,
    updatedBy: `${auth.name} (${auth.role})`
  }));

  (platformContent as any)[section] = stampedItems;

  const historyEntry: ContentHistoryEntry = {
    versionId: historyId,
    timestamp,
    changedBy: `${auth.name} (${auth.email})`,
    categoryModified: section,
    action: 'UPDATE',
    previousSnapshot,
    newSnapshot: stampedItems,
    notes: notes || `Updated ${section} list (${stampedItems.length} items)`
  };

  contentHistory.push(historyEntry);

  logAuditEvent({
    userId: auth.userId,
    userEmail: auth.email,
    userName: auth.name,
    userRole: auth.role,
    action: `LIVE_EDIT_${section.toUpperCase()}`,
    category: 'OPERATIONAL_QUERY',
    endpoint: '/api/admin/content/update',
    status: 'SUCCESS',
    ipAddress: '127.0.0.1',
    details: `Live edit saved for ${section}. Modified by ${auth.name}. Version: ${historyId}.`
  });

  return {
    success: true,
    content: getPlatformContent(),
    historyId
  };
}

/**
 * Rollback section to previous version
 */
export function rollbackPlatformContent(
  auth: AuthContext,
  historyVersionId: string
): { success: boolean; content: PlatformEditableContent } {
  if (auth.role !== 'FOUNDER' && !hasPermission(auth, 'VIEW_USER_ANALYTICS')) {
    throw new Error('UNAUTHORIZED_ACTION: Only authorized administrators can rollback live platform versions.');
  }

  const entry = contentHistory.find(h => h.versionId === historyVersionId);
  if (!entry) {
    throw new Error('History version not found.');
  }

  (platformContent as any)[entry.categoryModified] = JSON.parse(JSON.stringify(entry.previousSnapshot));

  logAuditEvent({
    userId: auth.userId,
    userEmail: auth.email,
    userName: auth.name,
    userRole: auth.role,
    action: `ROLLBACK_${entry.categoryModified.toUpperCase()}`,
    category: 'OPERATIONAL_QUERY',
    endpoint: '/api/admin/content/rollback',
    status: 'SUCCESS',
    ipAddress: '127.0.0.1',
    details: `Rolled back ${entry.categoryModified} to pre-${entry.versionId} state by ${auth.name}.`
  });

  return {
    success: true,
    content: getPlatformContent()
  };
}
