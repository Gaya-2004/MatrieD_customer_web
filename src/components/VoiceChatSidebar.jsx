import React, { useState, useEffect, useRef } from 'react';
import { useVapiStore } from '../store/useVapiStore';

const MODE_PROMPTS = {
  dinein: [
    'Show me popular items',
    'Add 2 Masala Dosa to my cart',
    "What are today's specials?",
    'Show vegetarian dishes',
  ],
  takeaway: [
    'Show me popular items',
    'Add 1 Chicken Biryani to my cart',
    "What are today's specials?",
    'Show my takeaway cart',
  ],
  delivery: [
    'Show me popular items',
    'Add 1 Chicken Biryani to my cart',
    "What are today's specials?",
    'Check my delivery address',
  ],
  catering: [
    'Show catering packages',
    'Pure Veg catering for 100 guests',
    'Mixed catering packages',
    'Check my catering orders',
  ],
  general: [
    "I'd like Dine-In",
    'Order for Delivery',
    'Order Takeaway',
    'Plan Bulk Catering',
  ],
};

function VoiceChatSidebar({
  mode = 'general',
  prompts,
  cartCount = 0,
  onClose,
  onViewCart,
  viewCartLabel,
  style,
}) {
  const {
    messages,
    isTyping,
    isConnected,
    isConnecting,
    agentState,
    partialUserTranscript,
    partialAgentTranscript,
    startVoiceCall,
    stopVoiceCall,
    sendChatTurn,
  } = useVapiStore();

  const [inputText, setInputText] = useState('');
  const [showPrompts, setShowPrompts] = useState(messages.length === 0);
  const [isWebListening, setIsWebListening] = useState(false);
  const chatStreamRef = useRef(null);
  const recognitionRef = useRef(null);

  const activePrompts = prompts || MODE_PROMPTS[mode] || MODE_PROMPTS.general;
  const isListeningLive = isConnected || isConnecting || isWebListening;

  useEffect(() => {
    if (messages.length > 0 && showPrompts) {
      setShowPrompts(false);
    }
  }, [messages.length]);

  useEffect(() => {
    if (chatStreamRef.current) {
      chatStreamRef.current.scrollTop = chatStreamRef.current.scrollHeight;
    }
  }, [messages, isTyping, partialUserTranscript, partialAgentTranscript]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop?.();
      } catch {}
    };
  }, []);

  const stopWebSpeech = () => {
    try {
      recognitionRef.current?.stop?.();
    } catch {}
    recognitionRef.current = null;
    setIsWebListening(false);
  };

  const startWebSpeechFallback = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      useVapiStore
        .getState()
        .addMessage('agent', 'Voice input is not supported in this browser. Please type your request below.');
      return;
    }
    try {
      const rec = new SR();
      rec.continuous = false;
      rec.interimResults = true;
      rec.lang = 'en-IN';
      rec.onstart = () => setIsWebListening(true);
      rec.onend = () => {
        setIsWebListening(false);
        recognitionRef.current = null;
      };
      rec.onerror = () => {
        setIsWebListening(false);
        recognitionRef.current = null;
      };
      rec.onresult = (event) => {
        const result = event.results[event.results.length - 1];
        const transcript = result?.[0]?.transcript || '';
        if (result.isFinal && transcript.trim()) {
          stopWebSpeech();
          sendChatTurn(transcript.trim(), { isVoiceTurn: true, onCartOpen: onViewCart });
        }
      };
      recognitionRef.current = rec;
      rec.start();
    } catch {
      setIsWebListening(false);
    }
  };

  const handleToggleVoice = async () => {
    if (isConnected || isConnecting) {
      stopVoiceCall();
      return;
    }
    if (isWebListening) {
      stopWebSpeech();
      return;
    }
    setShowPrompts(false);
    const res = await startVoiceCall();
    if (!res?.ok) {
      startWebSpeechFallback();
    }
  };

  const handleSubmit = async (e) => {
    e?.preventDefault();
    const clean = inputText.trim();
    if (!clean) {
      await handleToggleVoice();
      return;
    }
    setInputText('');
    setShowPrompts(false);
    await sendChatTurn(clean, { isVoiceTurn: false, onCartOpen: onViewCart });
  };

  const handlePromptClick = async (promptText) => {
    setShowPrompts(false);
    await sendChatTurn(promptText, { isVoiceTurn: false, onCartOpen: onViewCart });
  };

  const placeholderText = isConnected
    ? agentState === 'SPEAKING'
      ? 'Agent speaking... (tap mic to end)'
      : 'Voice active... Speak now'
    : isConnecting
    ? 'Connecting voice agent...'
    : isWebListening
    ? 'Listening... Speak now'
    : 'Tap To Speak Or Just Hey....';

  return (
    <div className="voice-agent-container" style={style}>
      {/* Top Pane: Header, Chef Avatar, Waveform & Quick Prompts */}
      <div className="voice-agent-top-pane">
        <div className="voice-agent-header-row">
          <span className="voice-agent-header-title">
            Talk to your agent
            {isConnected && (
              <span
                style={{
                  marginLeft: '8px',
                  fontSize: '0.68rem',
                  background: '#16a34a',
                  color: '#fff',
                  padding: '2px 7px',
                  borderRadius: '999px',
                  fontWeight: 700,
                }}
              >
                LIVE
              </span>
            )}
          </span>
          {onClose && (
            <button
              className="voice-agent-close-btn"
              onClick={onClose}
              title="Close Voice Assistant"
              type="button"
              aria-label="Close Voice Assistant"
            >
              ✕
            </button>
          )}
        </div>

        {/* Chef Avatar with Waveform */}
        <div className="voice-agent-visual-center compact">
          <div className="voice-agent-waveform-bars">
            {Array.from({ length: 28 }).map((_, i) => (
              <div
                key={i}
                className="voice-wave-bar"
                style={{
                  animationDelay: `${(i % 5) * 0.2}s`,
                  animationPlayState: isListeningLive || isTyping ? 'running' : 'paused',
                  height: `${8 + (Math.sin(i * 1.5) + 1) * 10}px`,
                }}
              />
            ))}
          </div>
          <img
            src="/assets/images/chef_avatar_bust.png"
            alt="AI Voice Agent"
            className="voice-agent-chef-img"
          />
          <button
            type="button"
            className="voice-agent-mic-badge"
            onClick={handleToggleVoice}
            title={isListeningLive ? 'Stop Voice Conversation' : 'Start Live Voice Conversation'}
            style={{
              border: 'none',
              cursor: 'pointer',
              background: isListeningLive ? '#ef4444' : undefined,
            }}
          >
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="23" />
            </svg>
          </button>
        </div>

        {/* Suggestion Prompts */}
        {showPrompts && (
          <div className="voice-prompt-list">
            {activePrompts.map((promptText, idx) => (
              <button
                key={idx}
                className="voice-prompt-pill"
                onClick={() => handlePromptClick(promptText)}
                type="button"
              >
                <div className="prompt-pill-icon">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none">
                    <circle cx="9.5" cy="7.5" r="3.5" fill="#EAA639" />
                    <path d="M3.5 18c0-3 2.7-5 6-5s6 2 6 5" fill="#EAA639" />
                    <path d="M17.5 9a3.5 3.5 0 0 1 0 5" stroke="#EAA639" strokeWidth="2.2" strokeLinecap="round" />
                    <path d="M20.5 7a6.5 6.5 0 0 1 0 9" stroke="#EAA639" strokeWidth="2.2" strokeLinecap="round" />
                  </svg>
                </div>
                <span className="prompt-pill-text">{promptText}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Middle Pane: Conversation Stream */}
      <div className="voice-chat-stream" ref={chatStreamRef}>
        {messages.map((msg) => {
          if (msg.sender !== 'user') {
            return (
              <div key={msg.id} className="chat-row-agent">
                <img
                  src="/assets/images/chef_avatar_head.png"
                  alt="Chef"
                  className="chat-avatar-chef"
                />
                <div className="chat-agent-bubble-wrap">
                  {msg.text && <div className="chat-bubble-agent-text">{msg.text}</div>}
                </div>
              </div>
            );
          }

          return (
            <div key={msg.id} className="chat-row-user">
              <div className="chat-bubble-user-text">{msg.text}</div>
              <div className="chat-avatar-user-badge">
                <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </div>
            </div>
          );
        })}

        {partialUserTranscript && (
          <div className="chat-row-user" style={{ opacity: 0.7 }}>
            <div className="chat-bubble-user-text">{partialUserTranscript}...</div>
          </div>
        )}

        {partialAgentTranscript && (
          <div className="chat-row-agent" style={{ opacity: 0.85 }}>
            <img src="/assets/images/chef_avatar_head.png" alt="Chef" className="chat-avatar-chef" />
            <div className="chat-agent-bubble-wrap">
              <div className="chat-bubble-agent-text">{partialAgentTranscript}...</div>
            </div>
          </div>
        )}

        {isTyping && (
          <div className="chat-row-agent">
            <img
              src="/assets/images/chef_avatar_head.png"
              alt="Chef"
              className="chat-avatar-chef"
            />
            <div className="chat-bubble-agent-typing">
              <span />
              <span />
              <span />
            </div>
          </div>
        )}
      </div>

      {/* Bottom Pane: Input Pill + View Cart Link */}
      <div className="voice-agent-bottom-pane">
        <form className="voice-bottom-input-wrap" onSubmit={handleSubmit}>
          <input
            type="text"
            className="voice-bottom-input"
            placeholder={placeholderText}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={isTyping}
          />
          <button
            className="voice-mic-submit-btn"
            type="submit"
            title={inputText.trim() ? 'Send message' : isListeningLive ? 'Stop Voice' : 'Tap to Speak'}
            style={
              !inputText.trim() && isListeningLive
                ? { background: '#fee2e2', borderRadius: '50%' }
                : undefined
            }
          >
            {inputText.trim() ? (
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#EAA639" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                width="16"
                height="16"
                fill="none"
                stroke={isListeningLive ? '#ef4444' : '#EAA639'}
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="23" />
              </svg>
            )}
          </button>
        </form>

        {!showPrompts && (
          <div style={{ display: 'flex', justifyContent: 'center', margin: '2px 0 0 0' }}>
            <button
              type="button"
              onClick={() => setShowPrompts(true)}
              style={{
                background: 'transparent',
                border: 'none',
                color: '#b47820',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
                padding: '2px 8px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
              title="Show suggestion prompts"
            >
              <span>💡 Suggestions</span>
            </button>
          </div>
        )}

        {onViewCart && (
          <div className="sidebar-panel-mode-switch">
            <button
              className="sidebar-switch-link"
              onClick={onViewCart}
              type="button"
            >
              {viewCartLabel || `View Cart & Place Order (${cartCount}) ➔`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default VoiceChatSidebar;
