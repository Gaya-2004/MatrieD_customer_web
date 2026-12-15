import React, { useState, useRef, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { useVapiStore } from '../store/useVapiStore';
import { resolveWebRoute } from '../utils/agentRegistry';
import VoiceChatSidebar from './VoiceChatSidebar';
import './AIAssistantOverlay.css';
import '../styles/dinein.css';

const agentwaiterLogoImg = `/assets/images/chef_avatar_head.png`;

export const AIAssistantOverlay = () => {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { cart, orderType } = useCart();
  const { isConnected, agentState, startVoiceCall, stopVoiceCall } = useVapiStore();

  const sidebarRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (sidebarRef.current && !sidebarRef.current.contains(event.target) && isOpen) {
        if (!event.target.closest('.ai-trigger-btn')) {
          setIsOpen(false);
        }
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  useEffect(() => {
    const onOpenAgent = () => setIsOpen(true);
    window.addEventListener('maitred:open-agent', onOpenAgent);
    return () => window.removeEventListener('maitred:open-agent', onOpenAgent);
  }, []);

  // Dedicated menu pages render VoiceChatSidebar inline in their right column;
  // Home & Landing show the floating trigger button + expandable sidebar.
  const isExcludedPage =
    location.pathname === '/' ||
    location.pathname === '/dine-in' ||
    location.pathname === '/take-away' ||
    location.pathname === '/delivery';

  if (isExcludedPage) return null;

  const isListeningLive = isConnected || agentState === 'LISTENING' || agentState === 'SPEAKING';
  const sidebarMode = location.pathname.startsWith('/catering') || location.pathname.startsWith('/bulk-catering')
    ? 'catering'
    : location.pathname.startsWith('/delivery')
    ? 'delivery'
    : 'general';

  return (
    <>
      {!isOpen && (
        <div
          className={`ai-trigger-btn ${isListeningLive ? 'is-listening' : ''}`}
          onClick={() => setIsOpen(true)}
          title="Talk to Voice Agent"
        >
          <div
            className="ai-trigger-avatar-wrap"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#fff',
              borderRadius: '50%',
              width: '100%',
              height: '100%',
              overflow: 'hidden',
            }}
          >
            <img src={agentwaiterLogoImg} alt="Agent Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          </div>
          <div className="ai-trigger-text-wrap">
            <span className="ai-trigger-title">Talk to Your Agent</span>
            <span className="ai-trigger-subtitle">{isConnected ? 'Voice Call Active' : '⬇ Tap to speak'}</span>
          </div>
          <div className="ai-hover-tooltip">
            <div className="tooltip-line1">Hi! I&apos;m MaitreD AI.</div>
            <div className="tooltip-line2">Dine-In, Takeaway, Delivery &amp; Catering!</div>
          </div>
        </div>
      )}

      <div
        ref={sidebarRef}
        className={['ai-sidebar-overlay', isOpen ? 'active' : ''].join(' ')}
        style={{ background: 'transparent', boxShadow: 'none', padding: 0 }}
      >
        <VoiceChatSidebar
          mode={sidebarMode}
          cartCount={cart.length}
          onClose={() => {
            setIsOpen(false);
            if (isConnected) stopVoiceCall();
          }}
          onViewCart={() => {
            setIsOpen(false);
            navigate(resolveWebRoute('checkout', orderType) || '/checkout');
          }}
          style={{ height: '100%', width: '100%' }}
        />
      </div>
    </>
  );
};

export default AIAssistantOverlay;
