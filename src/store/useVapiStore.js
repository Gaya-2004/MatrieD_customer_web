/**
 * useVapiStore.js
 *
 * Unified Web Store managing:
 * 1. Real-time Vapi AI Voice Calling via @vapi-ai/web (VITE_VAPI_PUBLIC_KEY + VITE_VAPI_ASSISTANT_ID)
 * 2. Live execution of ALL MaitreD assistant tools against real web cart, menu, navigation, catering & tracking
 * 3. Shared chat transcript synced across Voice Call AND Text Chat (powered by backend Gemini MCP)
 */

import { create } from 'zustand';
import Vapi from '@vapi-ai/web';
import {
  executeWebAgentAction,
  getLiveMenu,
  getWebAgentContext,
} from '../utils/webAgentActionDispatcher';
import { emitMenuFilterEvent, resolveWebRoute } from '../utils/agentRegistry';
import { getCartBridge } from '../context/cartBridge';
import { useCheckoutStore } from './useCheckoutStore';
import { extractCheckoutDetailsFromUtterance } from '../utils/checkoutExtractor';
import { sendToCustomerMCP } from '../services/mcpCustomerService';
import { getSelectedRestaurantId } from '../config/api';

let vapiInstance = null;
let listenersBound = false;
const processedToolCallIds = new Set();

function getVapiClient() {
  const publicKey = import.meta.env.VITE_VAPI_PUBLIC_KEY;
  if (!publicKey) return null;
  if (!vapiInstance) {
    vapiInstance = new Vapi(publicKey);
  }
  return vapiInstance;
}

function extractToolCalls(message) {
  if (!message) return [];
  if (message.type === 'tool-calls') {
    return message.toolCallList || message.toolCalls || message.toolWithToolCallList || [];
  }
  if (message.type === 'function-call' && message.functionCall) {
    return [
      {
        id: message.functionCall.id || `fn_${Date.now()}`,
        function: {
          name: message.functionCall.name,
          arguments: message.functionCall.parameters || message.functionCall.arguments || {},
        },
      },
    ];
  }
  return [];
}

function parseToolArgs(rawArgs) {
  if (!rawArgs) return {};
  if (typeof rawArgs === 'object') return rawArgs;
  try {
    return JSON.parse(rawArgs);
  } catch {
    return {};
  }
}

async function handleVapiToolCall(tool) {
  const toolCallId = tool.id || tool.toolCallId || `tc_${Date.now()}`;
  const fnObj = tool.function || tool.toolCall?.function || tool;
  const fnName = String(fnObj?.name || tool.name || '').trim();
  const args = parseToolArgs(fnObj?.arguments || tool.arguments || tool.parameters);

  console.log(`[WebVapi] Tool Call -> ${fnName}`, args);

  let result;
  switch (fnName) {
    case 'menu_get_data':
    case 'menu_search':
      result = await executeWebAgentAction({ action: 'menu_search', ...args });
      break;

    case 'open_category':
    case 'filter_category':
    case 'open_variety':
      result = await executeWebAgentAction({ action: 'open_category', ...args });
      break;

    case 'add_to_cart':
      result = await executeWebAgentAction({ action: 'add_to_cart', ...args });
      break;

    case 'update_cart_item':
      result = await executeWebAgentAction({ action: 'update_cart_item', ...args });
      break;

    case 'remove_from_cart':
      result = await executeWebAgentAction({ action: 'remove_from_cart', ...args });
      break;

    case 'clear_cart':
      result = await executeWebAgentAction({ action: 'clear_cart', ...args });
      break;

    case 'open_cart':
    case 'show_cart':
    case 'view_cart':
      result = await executeWebAgentAction({ action: 'open_cart', ...args });
      break;

    case 'cart_update': {
      const sub = String(args.sub_action || 'add').toLowerCase();
      const map = {
        add: 'add_to_cart',
        remove: 'remove_from_cart',
        increment: 'increment_cart_item',
        decrement: 'decrement_cart_item',
        set_quantity: 'set_cart_quantity',
        clear: 'clear_cart',
        show: 'open_cart',
      };
      result = await executeWebAgentAction({ action: map[sub] || 'add_to_cart', ...args });
      break;
    }

    case 'proceed_to_checkout':
    case 'trigger_checkout':
      result = await executeWebAgentAction({ action: 'proceed_to_checkout', ...args });
      break;

    case 'set_order_type':
      result = await executeWebAgentAction({ action: 'set_order_type', ...args });
      break;

    case 'set_table_number':
      result = await executeWebAgentAction({ action: 'set_table_number', ...args });
      break;

    case 'dine_in_action':
      result = await executeWebAgentAction({ action: 'dine_in_action', ...args });
      break;

    case 'catering_get_data':
      result = await executeWebAgentAction({ action: 'catering_get_data', ...args });
      break;

    case 'catering_choose_package':
      result = await executeWebAgentAction({ action: 'catering_choose_package', ...args });
      break;

    case 'navigate':
    case 'app_navigate':
      result = await executeWebAgentAction({ action: 'navigate', ...args });
      break;

    case 'go_back':
    case 'app_go_back':
      result = await executeWebAgentAction({ action: 'go_back' });
      break;

    case 'order_get_tracking':
      result = await executeWebAgentAction({ action: 'order_get_tracking', ...args });
      break;

    case 'customer_get_rewards':
    case 'customer_get_orders':
    case 'customer_get_profile':
      result = await executeWebAgentAction({ action: fnName, arguments: args });
      break;

    case 'app_get_context':
      result = await executeWebAgentAction({ action: 'app_get_context' });
      break;

    case 'select_address':
    case 'set_delivery_address':
    case 'choose_address':
      result = await executeWebAgentAction({ action: 'set_delivery_address', ...args });
      break;

    case 'set_customer':
    case 'update_customer_info':
    case 'set_customer_details':
    case 'set_checkout_details':
    case 'update_checkout_fields':
      result = await executeWebAgentAction({ action: fnName, ...args });
      break;

    case 'select_payment_method':
    case 'set_payment_method':
    case 'payment_method':
      result = await executeWebAgentAction({ action: 'select_payment_method', ...args });
      break;

    case 'app_confirm_action':
      result = { success: true, message: 'Confirmation acknowledged.' };
      break;

    default:
      result = await executeWebAgentAction({ action: fnName, ...args });
      break;
  }

  return { toolCallId, result: JSON.stringify(result) };
}

function buildSystemInstructionOverrides(ctx) {
  return [
    `[LIVE WEB APP CONTEXT]`,
    `Current Page: ${ctx.currentScreen}`,
    `Order Mode: ${ctx.serviceType}`,
    `Table Number: ${ctx.tableNumber || 'Not set'}`,
    `Checkout Name: ${ctx.checkout?.customerName || 'Not provided'}`,
    `Checkout Phone: ${ctx.checkout?.customerPhone || 'Not provided'}`,
    `Delivery Address: ${ctx.checkout?.deliveryAddress || ctx.deliveryAddress || 'Not set'}`,
    `Payment Method: ${ctx.checkout?.paymentMethod || 'Not selected'}`,
    `Cart Items (${ctx.cart.itemCount}): ${ctx.cart.items.map((i) => `${i.quantity}x ${i.name}`).join(', ') || 'Empty'}`,
    `Cart Subtotal: Rs. ${ctx.cart.subtotal}`,
    `Active Order ID: ${ctx.activeOrderId || 'None'}`,
    ``,
    `[BEHAVIORAL DIRECTIVES]`,
    `- Greet first when starting fresh on home: "Hello! Welcome to MaitreD. I'm your personal restaurant assistant. How would you like to enjoy your food today?" offering Dine-In, Takeaway, Delivery, or Bulk Catering.`,
    `- Never ask for service mode or checkout fields already provided above.`,
    `- Whenever the customer gives or changes their name, phone number, delivery address, or payment method (Cash/COD, UPI, Card), immediately call the matching tool (update_customer_info / set_delivery_address / select_payment_method) so the checkout form populates in real time.`,
    `- Always verify menu items and availability via menu_get_data / menu_search BEFORE calling add_to_cart.`,
    `- MaitreD serves BOTH Vegetarian and Non-Vegetarian food (plus Egg). Respect Veg/Non-Veg preferences.`,
    `- Respond naturally in the customer's language (English, Tamil, Tanglish, Hindi, Hinglish, Kannada, Malayalam, Tulu) while keeping tool item names canonical English.`,
    `- Keep answers short, conversational, and ask one question at a time.`,
  ].join('\n');
}

export const useVapiStore = create((set, get) => ({
  agentState: 'IDLE', // IDLE | CONNECTING | LISTENING | SPEAKING | PROCESSING
  isConnecting: false,
  isConnected: false,
  isMuted: false,
  isTyping: false,
  vapiAvailable: Boolean(import.meta.env.VITE_VAPI_PUBLIC_KEY && import.meta.env.VITE_VAPI_ASSISTANT_ID),
  messages: [],
  partialUserTranscript: '',
  partialAgentTranscript: '',
  foodPreference: null, // 'VEG' | 'NON_VEG' | 'EGG' | null
  sessionId: `web_${Date.now()}`,

  addMessage: (sender, text, extra = {}) => {
    if (!text) return;
    set((state) => ({
      messages: [
        ...state.messages,
        {
          id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          sender, // 'user' | 'agent'
          text,
          ...extra,
        },
      ],
    }));
  },

  clearMessages: () => set({ messages: [], partialUserTranscript: '', partialAgentTranscript: '' }),

  setFoodPreference: (foodPreference) => set({ foodPreference }),

  toggleMute: () => {
    const next = !get().isMuted;
    try {
      vapiInstance?.setMuted?.(next);
    } catch {}
    set({ isMuted: next });
  },

  setupListeners: () => {
    const vapi = getVapiClient();
    if (!vapi || listenersBound) return;
    listenersBound = true;

    vapi.on('call-start', () => {
      set({ isConnected: true, isConnecting: false, agentState: 'LISTENING' });
      getLiveMenu().catch(() => {});

      const ctx = getWebAgentContext();
      try {
        vapi.send({
          type: 'add-message',
          message: {
            role: 'system',
            content: buildSystemInstructionOverrides(ctx),
          },
        });
      } catch {}
    });

    vapi.on('call-end', () => {
      vapiInstance = null;
      listenersBound = false;
      set({
        isConnected: false,
        isConnecting: false,
        agentState: 'IDLE',
        partialUserTranscript: '',
        partialAgentTranscript: '',
      });
    });

    vapi.on('speech-start', () => set({ agentState: 'SPEAKING' }));
    vapi.on('speech-end', () => set({ agentState: 'LISTENING' }));

    vapi.on('message', async (message) => {
      if (!message) return;

      const toolCalls = extractToolCalls(message);
      if (toolCalls.length > 0) {
        const pending = toolCalls.filter((t) => {
          const id = t.id || t.toolCallId;
          if (id && processedToolCallIds.has(id)) return false;
          if (id) {
            processedToolCallIds.add(id);
            setTimeout(() => processedToolCallIds.delete(id), 120_000);
          }
          return true;
        });

        await Promise.all(
          pending.map(async (tool) => {
            const res = await handleVapiToolCall(tool);
            if (!res) return;
            try {
              const parsed = JSON.parse(res.result);
              vapi.send({
                type: 'add-message',
                message: {
                  role: 'system',
                  content: `[Action Result] ${parsed.message || res.result}`,
                },
              });
              vapi.send({
                type: 'add-message',
                message: {
                  role: 'tool',
                  tool_call_id: res.toolCallId,
                  content: res.result,
                },
              });
            } catch {}
          })
        );
      }

      if (message.type === 'transcript') {
        const text = (message.transcript || '').trim();
        const role = message.role === 'user' ? 'user' : 'agent';
        if (!text) return;

        if (message.transcriptType === 'partial') {
          set(role === 'user' ? { partialUserTranscript: text } : { partialAgentTranscript: text });
        } else if (message.transcriptType === 'final') {
          const prevMessages = get().messages;
          const lastAgentMsg = [...prevMessages].reverse().find((m) => m.sender === 'agent')?.text || '';

          set((state) => {
            const next = [...state.messages];
            const last = next[next.length - 1];
            if (last && last.sender === role && last.isVoiceFinal) {
              next[next.length - 1] = { ...last, text: `${last.text} ${text}` };
            } else {
              next.push({ id: `v_${Date.now()}`, sender: role, text, isVoiceFinal: true });
            }
            return {
              messages: next,
              partialUserTranscript: role === 'user' ? '' : state.partialUserTranscript,
              partialAgentTranscript: role === 'agent' ? '' : state.partialAgentTranscript,
            };
          });

          // Real-time checkout field extraction from user voice speech
          if (role === 'user') {
            const extracted = extractCheckoutDetailsFromUtterance(text, { lastAgentMessage: lastAgentMsg });
            if (Object.keys(extracted).length > 0) {
              console.log('[WebVapi] Syncing extracted voice checkout fields -> useCheckoutStore:', extracted);
              useCheckoutStore.getState().setCheckoutFields(extracted);
            }
          }
        }
      }
    });

    vapi.on('error', (err) => {
      console.error('[WebVapi] Error:', err);
      vapiInstance = null;
      listenersBound = false;
      set({ isConnected: false, isConnecting: false, agentState: 'IDLE' });
    });
  },

  startVoiceCall: async () => {
    const assistantId = import.meta.env.VITE_VAPI_ASSISTANT_ID;
    const publicKey = import.meta.env.VITE_VAPI_PUBLIC_KEY;

    if (!assistantId || !publicKey) {
      return { ok: false, reason: 'missing_keys' };
    }

    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const probe = await navigator.mediaDevices.getUserMedia({ audio: true });
        probe.getTracks().forEach((t) => t.stop());
      } catch {
        get().addMessage('agent', 'Microphone permission is required for live voice conversation. You can still type your request below.');
        return { ok: false, reason: 'mic_denied' };
      }
    }

    const vapi = getVapiClient();
    if (!vapi) return { ok: false, reason: 'init_failed' };

    set({ isConnecting: true, agentState: 'CONNECTING' });
    get().setupListeners();

    const ctx = getWebAgentContext();
    const firstMsg =
      ctx.cart.itemCount > 0
        ? `Welcome back to MaitreD! You have ${ctx.cart.itemCount} item${ctx.cart.itemCount > 1 ? 's' : ''} in your cart. How can I help you?`
        : ctx.currentScreen.includes('dine-in')
        ? "Hello! I'm your MaitreD Dine-In assistant. Would you like to explore our menu, check today's specials, or order something specific?"
        : ctx.currentScreen.includes('take-away')
        ? "Hello! I'm your MaitreD Takeaway assistant. What would you like to pick up today?"
        : ctx.currentScreen.includes('delivery')
        ? "Hello! I'm your MaitreD Delivery assistant. What would you like delivered today?"
        : ctx.currentScreen.includes('catering')
        ? "Hello! Welcome to MaitreD Bulk Catering. Tell me about your event or ask to see our packages."
        : "Hello! Welcome to MaitreD. I'm your personal restaurant assistant. How would you like to enjoy your food today? Dine-In, Takeaway, Delivery, or Bulk Catering?";

    try {
      await vapi.start(assistantId, {
        firstMessage: firstMsg,
        maxDurationSeconds: 1800,
        clientMessages: ['tool-calls', 'transcript', 'function-call', 'speech-update', 'conversation-update'],
      });
      set({ isConnected: true, isConnecting: false, agentState: 'LISTENING' });
      return { ok: true };
    } catch (err) {
      console.error('[WebVapi] startVoiceCall failed:', err);
      vapiInstance = null;
      listenersBound = false;
      set({ isConnected: false, isConnecting: false, agentState: 'IDLE' });
      return { ok: false, reason: err?.message || 'connect_failed' };
    }
  },

  stopVoiceCall: () => {
    try {
      vapiInstance?.stop?.();
    } catch {}
    vapiInstance = null;
    listenersBound = false;
    set({
      isConnected: false,
      isConnecting: false,
      agentState: 'IDLE',
      partialUserTranscript: '',
      partialAgentTranscript: '',
    });
  },

  /**
   * Unified handler for typed messages OR voice-fallback transcripts.
   * - If Vapi voice call is currently connected, injects user message right into Vapi!
   * - Otherwise calls real MatrieD_backend `/api/v1/public/mcp/customer-chat` and executes `ui_actions[]`.
   */
  sendChatTurn: async (rawText, { isVoiceTurn = false, onCartOpen } = {}) => {
    const cleanText = String(rawText || '').trim();
    if (!cleanText) return null;

    // Extract & sync any explicitly provided customer checkout fields in real time
    const prevMsgs = get().messages;
    const lastAgentMsg = [...prevMsgs].reverse().find((m) => m.sender === 'agent')?.text || '';
    const extractedFields = extractCheckoutDetailsFromUtterance(cleanText, { lastAgentMessage: lastAgentMsg });
    if (Object.keys(extractedFields).length > 0) {
      useCheckoutStore.getState().setCheckoutFields(extractedFields);
    }

    // Track veg/non-veg preference dynamically if stated
    const lower = cleanText.toLowerCase();
    if (/\b(only veg|pure veg|vegetarian only|veg only)\b/i.test(lower)) {
      set({ foodPreference: 'VEG' });
    } else if (/\b(non[- ]?veg)\b/i.test(lower)) {
      set({ foodPreference: 'NON_VEG' });
    }

    // If live Vapi call is active, send directly into the active voice session
    if (get().isConnected && vapiInstance) {
      get().addMessage('user', cleanText);
      try {
        vapiInstance.send({
          type: 'add-message',
          message: { role: 'user', content: cleanText },
        });
      } catch {}
      return { handledBy: 'vapi' };
    }

    // Otherwise process via real backend Gemini MCP endpoint
    get().addMessage('user', cleanText);
    set({ isTyping: true });

    const ctx = getWebAgentContext();
    const history = get()
      .messages.slice(-12)
      .map((m) => ({
        role: m.sender === 'user' ? 'user' : 'assistant',
        text: m.text,
      }));

    try {
      const response = await sendToCustomerMCP({
        prompt: cleanText,
        chatHistory: history.slice(0, -1),
        isVoice: isVoiceTurn,
        restaurantId: Number(ctx.restaurantId || getSelectedRestaurantId() || 1),
        orderId: ctx.activeOrderId,
        currentPage: ctx.currentScreen,
        orderType: ctx.serviceType,
        cartData: ctx.cart.items,
        customerName: ctx.customer.name,
        customerPhone: ctx.customer.phone,
        tableNumber: ctx.tableNumber,
        deliveryAddress: ctx.deliveryAddress,
        foodPreference: get().foodPreference,
        sessionId: get().sessionId,
      });

      const actionResults = [];
      let shouldOpenCartDrawer = false;
      for (const act of response.ui_actions || []) {
        if (act.action === 'open_cart' || act.action === 'view_cart' || act.action === 'show_cart') {
          shouldOpenCartDrawer = true;
        }
        const res = await executeWebAgentAction(act);
        actionResults.push(res);
      }

      if (shouldOpenCartDrawer && typeof onCartOpen === 'function') {
        onCartOpen();
      }

      // If any add_to_cart failed or hit ambiguity, surface real backend/matcher result!
      const ambiguousRes = actionResults.find((r) => r?.ambiguous);
      const itemError = actionResults.find((r) => r && !r.success && r.code === 'ITEM_NOT_FOUND');

      let replyText = response.assistant_text || "I'm here to help with your order.";
      if (ambiguousRes) {
        replyText = ambiguousRes.message;
      } else if (itemError && !replyText.toLowerCase().includes('not find') && !replyText.toLowerCase().includes("don't have")) {
        replyText = itemError.message;
      }

      get().addMessage('agent', replyText, {
        audioPayload: response.audio_payload || null,
      });

      if (isVoiceTurn && response.audio_payload) {
        try {
          const audio = new Audio(`data:audio/mp3;base64,${response.audio_payload}`);
          audio.play().catch(() => {});
        } catch {}
      }

      return { response, actionResults };
    } catch (err) {
      console.error('[WebAgent] Backend customer-chat failed:', err);
      get().addMessage('agent', "Sorry, I couldn't connect to the assistant right now. Please try again.");
      return { error: err };
    } finally {
      set({ isTyping: false });
    }
  },

  notifyRouteChanged: (path) => {
    if (get().isConnected && vapiInstance) {
      try {
        vapiInstance.send({
          type: 'add-message',
          message: { role: 'system', content: `[Navigation] Customer opened ${path}` },
        });
      } catch {}
    }
  },
}));
