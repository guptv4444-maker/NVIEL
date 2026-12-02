import express from 'express';
import { GoogleGenAI, GenerateContentResponse } from '@google/genai';
import {
  allAgentToolDeclarations,
  executeAgentTool,
  updateServerData
} from './agentTools';

export const agentChatRouter = express.Router();

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY environment variable is not set.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });
}

function ensureWavBase64(base64Data: string, sampleRate = 24000, channels = 1, bitsPerSample = 16): string {
  const buf = Buffer.from(base64Data, 'base64');
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return base64Data;
  }
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + buf.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(buf.length, 40);
  return Buffer.concat([header, buf]).toString('base64');
}

function sanitizeInput(str: any, maxLen = 2000): string {
  if (typeof str !== 'string') return '';
  return str
    .trim()
    .slice(0, maxLen)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
}

// Update server marketplace state from client
agentChatRouter.post('/sync-state', (req, res) => {
  try {
    const { creators, requests } = req.body;
    updateServerData(creators, requests);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to sync marketplace state.' });
  }
});

// Primary Real AI Agent Endpoint
agentChatRouter.post('/chat', async (req, res) => {
  try {
    const rawMsg = req.body?.userMessage;
    const language = req.body?.language === 'hi' ? 'hi' : 'en';
    const image = req.body?.image; // { inlineData: { data: string, mimeType: string } }
    const history = req.body?.history || [];
    const reqSession = (req as any).userSession;
    const sessionUser = req.body?.userInfo || {
      id: reqSession?.userId || '',
      name: reqSession?.name || 'Customer',
      email: reqSession?.email || '',
      role: reqSession?.role || 'customer',
      city: 'Mumbai'
    };

    const userMessage = sanitizeInput(rawMsg, 1500);
    if (!userMessage && !image) {
      return res.status(400).json({ error: 'Message or image is required.' });
    }

    // Sync client state if provided
    if (req.body?.marketplaceCreators || req.body?.marketplaceRequests) {
      updateServerData(req.body.marketplaceCreators, req.body.marketplaceRequests);
    }

    const ai = getAiClient();

    const systemInstruction = `
You are NVIEL AI — a real, functional AI Assistant and Matchmaker embedded directly inside NVIEL ("If you can imagine it, someone on Nviel can create it").
You are NOT a demo or mock bot. You are connected to live NVIEL marketplace data and tools.

YOUR CORE RESPONSIBILITIES:
1. **Understand Intent & Assist**: Help customers describe custom ideas, browse categories, search creators, check order status, compare bids, or create custom requests.
2. **Multilingual**: Respond fluently in the user's preferred language (${language === 'hi' ? 'Hindi / हिंदी' : 'English'}).
3. **Tool & Action Execution**:
   - Use 'searchCreators' to find real creators.
   - Use 'searchProducts' for portfolio ideas.
   - Use 'extractAndConfirmCustomRequest' when a customer describes a custom request they want to post (extract title, category, budget, deadline, details).
   - Use 'createCustomRequest' if customer explicitly confirms posting.
   - Use 'getOrderStatus' or 'getDeliveryStatus' to get real order tracking and delivery details.
   - Use 'compareBids' when customer wants help choosing between creator bids.
   - Use 'getPaymentStatus' to explain escrow guarantees.
4. **Interactive Action Cards**: When you call tools like 'extractAndConfirmCustomRequest', 'searchCreators', 'getOrderStatus', or 'compareBids', ensure your message provides clear, helpful context and steps.
5. **No Hallucinated Credentials**: Never reveal founder bank account details, secret admin keys, or unverified information.
6. **Polite, Professional Tone**: Encouraging, warm, and precise.
`;

    // Construct conversation contents
    const contents: any[] = [];

    // Add prior history if present
    if (Array.isArray(history) && history.length > 0) {
      history.slice(-6).forEach((item: any) => {
        if (item.role && item.parts) {
          contents.push({
            role: item.role === 'assistant' ? 'model' : 'user',
            parts: item.parts
          });
        }
      });
    }

    // Add current user turn
    const currentParts: any[] = [];
    if (image?.inlineData?.data) {
      currentParts.push({
        inlineData: {
          mimeType: image.inlineData.mimeType || 'image/png',
          data: image.inlineData.data
        }
      });
    }

    if (userMessage) {
      currentParts.push({ text: userMessage });
    } else if (image) {
      currentParts.push({ text: 'Please analyze this custom reference image, identify the product style, materials, and customization options.' });
    }

    contents.push({ role: 'user', parts: currentParts });

    // Step 1: Initial call to Gemini with tools
    let response: GenerateContentResponse;
    try {
      response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: allAgentToolDeclarations }]
        }
      });
    } catch (modelErr: any) {
      console.warn('Initial generateContent with tools failed, falling back to direct prompt:', modelErr?.message);
      response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction
        }
      });
    }

    let actionCard: any = null;
    let fallbackReply = '';

    // Step 2: Handle function calls if model invoked tools
    if (response.functionCalls && response.functionCalls.length > 0) {
      for (const fnCall of response.functionCalls) {
        console.log(`🤖 NVIEL AI Tool Called: ${fnCall.name}`, fnCall.args);
        try {
          const result = await executeAgentTool(fnCall.name, fnCall.args || {}, sessionUser);

          // Capture action cards for frontend interactive UI
          if (result?.isConfirmationCard) {
            actionCard = {
              type: 'custom_request_confirmation',
              data: result.extractedRequest
            };
            fallbackReply = `I've prepared a confirmation for your custom request **"${result.extractedRequest?.title || 'Custom Item'}"**! Please review the specifications below.`;
          } else if (fnCall.name === 'searchCreators' && Array.isArray(result)) {
            actionCard = {
              type: 'creator_list',
              creators: result
            };
            const creatorNames = result.slice(0, 3).map(c => `**${c.name}** (${c.city}, ⭐ ${c.rating})`).join(', ');
            fallbackReply = `Here are active creators matching your request on NVIEL:\n\n${creatorNames}${result.length > 3 ? ` and ${result.length - 3} more.` : '.'}\n\nYou can view their profiles and send custom requests directly.`;
          } else if (fnCall.name === 'getOrderStatus' && !result.error) {
            actionCard = {
              type: 'order_status',
              order: result
            };
            fallbackReply = `Status for **${result.title}**: **${result.status}** with ₹${result.escrowAmount?.toLocaleString()} protected in escrow.`;
          } else if (fnCall.name === 'compareBids' && result?.comparisons) {
            actionCard = {
              type: 'bid_comparison',
              comparison: result
            };
            fallbackReply = `Here is the bid comparison for your request. You have received **${result.totalBids}** proposals ranging from ₹${result.lowestBid} to ₹${result.highestBid}.`;
          } else if (fnCall.name === 'createCustomRequest' && result?.request) {
            actionCard = {
              type: 'request_created_success',
              request: result.request
            };
            fallbackReply = `Your custom request **"${result.request.title}"** is now live on NVIEL! Verified creators are being notified to submit proposals.`;
          } else if (fnCall.name === 'searchProducts' && Array.isArray(result)) {
            fallbackReply = `Found **${result.length}** relevant custom creations in our catalog.`;
          }
        } catch (toolErr) {
          console.error(`Tool execution error for ${fnCall.name}:`, toolErr);
        }
      }
    }

    const replyText = response.text || fallbackReply || (language === 'hi' ? 'NVIEL AI आपकी सेवा में तत्पर है!' : 'NVIEL AI is ready to help!');

    return res.json({
      success: true,
      reply: replyText,
      actionCard
    });
  } catch (err: any) {
    console.error('Error in /api/ai/agent-chat:', err?.message || err);
    res.status(500).json({
      error: 'NVIEL AI encountered an unexpected error. Please try again.',
      reply: req.body?.language === 'hi'
        ? 'क्षमा करें, AI असिस्टेंट से संपर्क में बाधा आई है। कृपया पुनः प्रयास करें।'
        : 'Sorry, NVIEL AI encountered a connection glitch. Please try sending your message again.'
    });
  }
});

// Audio Text-to-Speech Endpoint
agentChatRouter.post('/tts', async (req, res) => {
  try {
    const text = sanitizeInput(req.body?.text, 500);
    const lang = req.body?.language === 'hi' ? 'hi' : 'en';

    if (!text) {
      return res.status(400).json({ error: 'Text prompt required for TTS.' });
    }

    const ai = getAiClient();
    const voiceName = lang === 'hi' ? 'Kore' : 'Zephyr';

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash-lite-tts',
      contents: [{ parts: [{ text: `Say clearly: ${text}` }] }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName }
          }
        }
      }
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (base64Audio) {
      const wavBase64 = ensureWavBase64(base64Audio);
      return res.json({ success: true, audioBase64: wavBase64, mimeType: 'audio/wav' });
    }

    return res.status(500).json({ error: 'Audio generation failed.' });
  } catch (err: any) {
    console.error('Error in /api/ai/agent-chat/tts:', err?.message || err);
    res.status(500).json({ error: 'Failed to generate TTS voice response.' });
  }
});

// Audio Speech Transcription Endpoint
agentChatRouter.post('/transcribe', async (req, res) => {
  try {
    const { audioBase64, mimeType = 'audio/webm' } = req.body;
    if (!audioBase64) {
      return res.status(400).json({ error: 'Audio base64 data required.' });
    }

    const ai = getAiClient();
    const response = await ai.models.generateContent({
      model: 'gemini-3.5-transcribe',
      contents: {
        parts: [
          { inlineData: { mimeType, data: audioBase64 } },
          { text: 'Transcribe this spoken customer order or inquiry into text accurately. Support English and Hindi.' }
        ]
      }
    });

    return res.json({
      success: true,
      transcript: response.text || ''
    });
  } catch (err: any) {
    console.error('Error in /api/ai/agent-chat/transcribe:', err?.message || err);
    res.status(500).json({ error: 'Failed to transcribe speech audio.' });
  }
});
