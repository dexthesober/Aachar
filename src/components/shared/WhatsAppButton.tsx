import React from 'react';
import { MessageCircle } from 'lucide-react';
import { siteConfig } from '../../config/site';
import { useHasHydrated } from '../../hooks/useHasHydrated';
import { useStore } from '../../store/useStore';

interface WhatsAppButtonProps {
  hideOnMobileProduct?: boolean;
}

export const WhatsAppButton: React.FC<WhatsAppButtonProps> = ({
  hideOnMobileProduct = false,
}) => {
  const hydrated = useHasHydrated();
  const { cookieAccepted, cookieConsent } = useStore();
  const cookieNoticeVisible = hydrated && cookieConsent.status === 'unset' && !cookieAccepted;

  const displayClass = hideOnMobileProduct
    ? 'hidden lg:inline-flex'
    : cookieNoticeVisible
    ? 'hidden sm:inline-flex'
    : 'inline-flex';

  return (
    <a
      href={siteConfig.whatsappUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with Rana Aachar on WhatsApp"
      title="WhatsApp Order Help"
      style={{ bottom: 'calc(var(--mobile-bottom-nav-h, 0px) + 1rem)' }}
      className={`fixed right-4 z-30 h-11 w-11 items-center justify-center rounded-full bg-[#3E5C3A] text-white shadow-lg transition-transform hover:scale-[1.05] hover:bg-[#314A2E] ${displayClass}`}
    >
      <MessageCircle className="h-5 w-5 shrink-0" />
    </a>
  );
};
