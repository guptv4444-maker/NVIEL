import { FunctionDeclaration, Type } from '@google/genai';
import { CustomRequest, CreatorProfile } from '../../src/types';
import { syncMarketplaceAnalyticsState } from '../admin/adminAnalyticsService';

// Live In-Memory Data Repository for Marketplace (Zero mock seed data; synchronized with Firestore client state)
let serverCreators: CreatorProfile[] = [];
let serverRequests: CustomRequest[] = [];

export function updateServerData(creators?: CreatorProfile[], requests?: CustomRequest[]) {
  if (Array.isArray(creators)) {
    serverCreators = creators;
  }
  if (Array.isArray(requests)) {
    serverRequests = requests;
  }
  syncMarketplaceAnalyticsState(serverCreators, serverRequests);
}

export const searchCreatorsDeclaration: FunctionDeclaration = {
  name: 'searchCreators',
  description: 'Search for active NVIEL independent creators or small businesses by category, location city, skill, or keyword.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: { type: Type.STRING, description: 'Keyword query like "hand painted", "embroidery", "leather", "sketch"' },
      category: { type: Type.STRING, description: 'One of: Personalized Clothing, Personalized Phone Cases, Leather Bags & Goods, Woven & Handloomed Bags, Wall Art, Sketches, Resin Art, Handmade Crafts, Other' },
      city: { type: Type.STRING, description: 'City name like Mumbai, Delhi, Surat, Jaipur, Pune' },
      minRating: { type: Type.NUMBER, description: 'Minimum rating out of 5, e.g. 4.5' }
    }
  }
};

export const searchProductsDeclaration: FunctionDeclaration = {
  name: 'searchProducts',
  description: 'Search NVIEL product catalog and creator portfolio items for ideas and pricing.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: { type: Type.STRING, description: 'Product title or style keyword e.g. "denim jacket", "tote bag", "resin clock"' },
      category: { type: Type.STRING, description: 'NVIEL category name' }
    }
  }
};

export const getCreatorProfileDeclaration: FunctionDeclaration = {
  name: 'getCreatorProfile',
  description: 'Get detailed profile information, bio, rating, completed orders, and portfolio of a specific creator.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      creatorId: { type: Type.STRING, description: 'The unique creator ID' }
    },
    required: ['creatorId']
  }
};

export const extractAndConfirmCustomRequestDeclaration: FunctionDeclaration = {
  name: 'extractAndConfirmCustomRequest',
  description: 'Extract structured product specifications from customer prompt to present an interactive confirmation card for customer review.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING, description: 'Clear 4-8 word title for the request' },
      category: { type: Type.STRING, description: 'Category e.g. Personalized Clothing, Leather Bags & Goods' },
      subCategory: { type: Type.STRING, description: 'Subcategory e.g. Hand-painted Hoodie, Custom Resin Clock' },
      description: { type: Type.STRING, description: 'Detailed custom requirements' },
      keyDetails: { type: Type.ARRAY, items: { type: Type.STRING }, description: 'Specific key requirements extracted' },
      budgetMax: { type: Type.INTEGER, description: 'Maximum budget in INR (₹)' },
      deadlineDays: { type: Type.INTEGER, description: 'Expected delivery deadline in days' },
      requestedColor: { type: Type.STRING, description: 'Requested color if applicable' },
      requestedSize: { type: Type.STRING, description: 'Requested size e.g. S, M, L, XL, 12x18 inch' }
    },
    required: ['title', 'category', 'description', 'budgetMax', 'deadlineDays']
  }
};

export const createCustomRequestDeclaration: FunctionDeclaration = {
  name: 'createCustomRequest',
  description: 'Post and create a new custom request live on NVIEL marketplace for creators to bid on.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      title: { type: Type.STRING, description: 'Title of the request' },
      category: { type: Type.STRING, description: 'NVIEL Version 1 Category' },
      subCategory: { type: Type.STRING, description: 'Sub-category description' },
      rawDescription: { type: Type.STRING, description: 'Full description' },
      budgetMax: { type: Type.INTEGER, description: 'Budget limit in INR (₹)' },
      deadlineDays: { type: Type.INTEGER, description: 'Deadline in days' },
      customerCity: { type: Type.STRING, description: 'Customer location city' },
      customerState: { type: Type.STRING, description: 'Customer state' },
      requestedColor: { type: Type.STRING, description: 'Color choice' },
      requestedSize: { type: Type.STRING, description: 'Size choice' }
    },
    required: ['title', 'category', 'rawDescription', 'budgetMax', 'deadlineDays']
  }
};

export const getOrderStatusDeclaration: FunctionDeclaration = {
  name: 'getOrderStatus',
  description: 'Get real-time status of a customer order or request, including escrow payment, production progress, and courier tracking.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      requestId: { type: Type.STRING, description: 'The custom request or order ID' },
      customerEmail: { type: Type.STRING, description: 'Customer email to search active orders' }
    }
  }
};

export const getCreatorBidsDeclaration: FunctionDeclaration = {
  name: 'getCreatorBids',
  description: 'Fetch all bids/proposals submitted by independent creators for a specific custom request.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      requestId: { type: Type.STRING, description: 'The custom request ID' }
    },
    required: ['requestId']
  }
};

export const compareBidsDeclaration: FunctionDeclaration = {
  name: 'compareBids',
  description: 'Compare all received creator bids for a request on price, completion timeline, creator rating, and badge.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      requestId: { type: Type.STRING, description: 'The custom request ID to compare bids for' }
    },
    required: ['requestId']
  }
};

export const getDeliveryStatusDeclaration: FunctionDeclaration = {
  name: 'getDeliveryStatus',
  description: 'Fetch real-time delivery logistics and courier tracking info for an order.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      orderId: { type: Type.STRING, description: 'The order or request ID' }
    },
    required: ['orderId']
  }
};

export const getPaymentStatusDeclaration: FunctionDeclaration = {
  name: 'getPaymentStatus',
  description: 'Check escrow payment status, 100% money back guarantee, and financial breakdown for an order.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      orderId: { type: Type.STRING, description: 'The order ID' }
    },
    required: ['orderId']
  }
};

export const allAgentToolDeclarations = [
  searchCreatorsDeclaration,
  searchProductsDeclaration,
  getCreatorProfileDeclaration,
  extractAndConfirmCustomRequestDeclaration,
  createCustomRequestDeclaration,
  getOrderStatusDeclaration,
  getCreatorBidsDeclaration,
  compareBidsDeclaration,
  getDeliveryStatusDeclaration,
  getPaymentStatusDeclaration
];

export async function executeAgentTool(name: string, args: any, sessionUser?: any): Promise<any> {
  switch (name) {
    case 'searchCreators': {
      const { query, category, city, minRating } = args;
      let results = [...serverCreators];

      if (category) {
        results = results.filter((c) => c.categories.includes(category as any));
      }
      if (city) {
        results = results.filter((c) => c.city.toLowerCase().includes(city.toLowerCase()));
      }
      if (minRating) {
        results = results.filter((c) => c.rating >= minRating);
      }
      if (query) {
        const q = query.toLowerCase();
        results = results.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.skills.some((s) => s.toLowerCase().includes(q)) ||
            c.bio.toLowerCase().includes(q)
        );
      }

      return results.map((c) => ({
        id: c.id,
        name: c.name,
        creatorType: c.creatorType,
        city: c.city,
        state: c.state,
        skills: c.skills,
        rating: c.rating,
        reviewsCount: c.reviewsCount,
        completedOrders: c.completedOrders,
        badge: c.badge,
        avatar: c.avatar,
        verified: c.verified
      }));
    }

    case 'searchProducts': {
      const { query, category } = args;
      const products: any[] = [];

      serverCreators.forEach((creator) => {
        creator.portfolio?.forEach((item) => {
          if (!category || item.category === category) {
            if (!query || item.title.toLowerCase().includes(query.toLowerCase())) {
              products.push({
                ...item,
                creatorId: creator.id,
                creatorName: creator.name,
                creatorRating: creator.rating
              });
            }
          }
        });
      });

      return products.slice(0, 8);
    }

    case 'getCreatorProfile': {
      const creator = serverCreators.find((c) => c.id === args.creatorId);
      if (!creator) return { error: `Creator with ID ${args.creatorId} not found.` };
      return creator;
    }

    case 'extractAndConfirmCustomRequest': {
      return {
        isConfirmationCard: true,
        extractedRequest: {
          title: args.title,
          category: args.category || 'Personalized Clothing',
          subCategory: args.subCategory || 'Custom Handcrafted Item',
          description: args.description,
          keyDetails: args.keyDetails || [],
          budgetMax: Number(args.budgetMax) || 1500,
          deadlineDays: Number(args.deadlineDays) || 5,
          requestedColor: args.requestedColor || '',
          requestedSize: args.requestedSize || ''
        }
      };
    }

    case 'createCustomRequest': {
      const newReq: CustomRequest = {
        id: `req-${Date.now().toString().slice(-6)}`,
        title: args.title,
        rawDescription: args.rawDescription,
        category: args.category as any,
        subCategory: args.subCategory || 'Custom Handcrafted Item',
        customerName: sessionUser?.name || 'Verified Customer',
        customerEmail: sessionUser?.email || '',
        customerId: sessionUser?.id || '',
        customerCity: args.customerCity || sessionUser?.city || 'Mumbai',
        customerState: args.customerState || sessionUser?.state || 'Maharashtra',
        budgetMax: Number(args.budgetMax) || 1500,
        deadlineDays: Number(args.deadlineDays) || 5,
        status: 'open',
        matchingRadiusStage: 'same_city',
        createdAt: new Date().toISOString(),
        bids: [],
        escrowStatus: 'unfunded',
        requestedColor: args.requestedColor || '',
        requestedSize: args.requestedSize || ''
      };

      serverRequests.unshift(newReq);
      syncMarketplaceAnalyticsState(serverCreators, serverRequests);

      return {
        success: true,
        message: `Custom request "${newReq.title}" posted live! Real verified creators matching your craft and city will now submit bids.`,
        request: newReq
      };
    }

    case 'getOrderStatus': {
      const targetId = args.requestId;
      const targetEmail = args.customerEmail;

      const matched = serverRequests.find(
        (r) =>
          (targetId && r.id === targetId) ||
          (targetEmail && r.customerEmail?.toLowerCase() === targetEmail.toLowerCase()) ||
          (sessionUser?.id && r.customerId === sessionUser.id)
      );

      if (!matched) {
        return { error: 'No matching active orders or custom requests found.' };
      }

      return {
        requestId: matched.id,
        title: matched.title,
        status: matched.status,
        category: matched.category,
        budgetMax: matched.budgetMax,
        deadlineDays: matched.deadlineDays,
        escrowStatus: matched.escrowStatus,
        customerCity: matched.customerCity,
        selectedBid: matched.bids.find((b) => b.id === matched.selectedBidId) || null,
        totalBids: matched.bids.length,
        deliveryLogistics: matched.deliveryLogistics || null
      };
    }

    case 'getCreatorBids': {
      const req = serverRequests.find((r) => r.id === args.requestId);
      if (!req) return { error: `Request ${args.requestId} not found.` };
      return {
        requestId: req.id,
        title: req.title,
        bidsCount: req.bids.length,
        bids: req.bids
      };
    }

    case 'compareBids': {
      const req = serverRequests.find((r) => r.id === args.requestId);
      if (!req || req.bids.length === 0) {
        return { message: 'No creator bids have been submitted for this request yet.' };
      }

      const comparisons = req.bids.map((b) => ({
        bidId: b.id,
        creatorName: b.creatorName,
        badge: b.creatorBadge,
        rating: b.creatorRating,
        reviews: b.creatorReviewsCount,
        priceQuote: `₹${b.priceQuote}`,
        completionDays: `${b.completionDays} days`,
        savingsFromBudget: `₹${Math.max(0, req.budgetMax - b.priceQuote)} under max budget`,
        proposalNote: b.proposalNote
      }));

      return {
        requestId: req.id,
        requestTitle: req.title,
        budgetMax: req.budgetMax,
        totalBids: req.bids.length,
        lowestBid: Math.min(...req.bids.map((b) => b.priceQuote)),
        highestBid: Math.max(...req.bids.map((b) => b.priceQuote)),
        comparisons
      };
    }

    case 'getDeliveryStatus': {
      const req = serverRequests.find((r) => r.id === args.orderId);
      if (!req) {
        return { error: `Order ${args.orderId} not found.` };
      }
      if (!req.deliveryLogistics) {
        return {
          orderId: req.id,
          orderTitle: req.title,
          status: req.status,
          message: 'Dispatch tracking details have not yet been uploaded by the creator.'
        };
      }
      return {
        orderId: req.id,
        orderTitle: req.title,
        deliveryMode: req.deliveryLogistics.mode,
        partner: req.deliveryLogistics.partner,
        riderName: req.deliveryLogistics.riderName || undefined,
        trackingNumber: req.deliveryLogistics.trackingNumber || 'Not assigned',
        status: req.deliveryLogistics.currentStatus,
        pickupVerified: Boolean(req.deliveryLogistics.pickupVerified),
        liveLocation: req.deliveryLogistics.liveLocation?.address || undefined,
        latestCheckpoint: req.deliveryLogistics.checkpoints?.[0] || undefined,
        estimatedDeliveryTime: req.deliveryLogistics.estimatedDeliveryTime
      };
    }

    case 'getPaymentStatus': {
      const req = serverRequests.find((r) => r.id === args.orderId);
      if (!req) {
        return { error: `Order ${args.orderId} not found.` };
      }
      const gross = Number(req.paidAmount || 0);
      return {
        orderId: req.id,
        orderTitle: req.title,
        escrowStatus: req.escrowStatus,
        grossAmount: gross,
        platformFee5Percent: Math.round(gross * 0.05),
        creatorPayout95Percent: Math.round(gross * 0.95),
        guarantee: '100% Escrow Protection - Funds are released to creator ONLY after customer confirms delivery.'
      };
    }

    default:
      return { error: `Tool ${name} not implemented.` };
  }
}
