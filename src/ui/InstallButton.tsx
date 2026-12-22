import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const standaloneMedia =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches;
  const iosStandalone = Boolean(
    (window.navigator as unknown as { standalone?: boolean }).standalone,
  );
  return Boolean(standaloneMedia || iosStandalone);
}

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  return /iP(hone|ad|od)/.test(ua) && /WebKit/.test(ua) && !/CriOS|FxiOS/.test(ua);
}

export function InstallButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [hidden, setHidden] = useState(() => isRunningStandalone());

  useEffect(() => {
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setHidden(true);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (hidden) return null;

  const canShow = Boolean(deferredPrompt) || isIosSafari();
  if (!canShow) return null;

  const handleClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setHidden(true);
      }
      setDeferredPrompt(null);
      return;
    }
    setShowIosGuide(true);
  };

  return (
    <>
      <button type="button" className="card-corner-btn" onClick={handleClick}>
        앱 설치
      </button>

      {showIosGuide && (
        <div
          className="result-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="앱 설치 안내"
          onClick={() => setShowIosGuide(false)}
        >
          <div className="soft-card install-modal" onClick={(e) => e.stopPropagation()}>
            <h3 className="install-title">홈 화면에 추가</h3>
            <p className="install-desc">
              공유 버튼 → 홈 화면에 추가를 누르면 주소창 없이 앱처럼 실행됩니다.
            </p>
            <button
              type="button"
              className="soft-btn soft-btn-dark"
              onClick={() => setShowIosGuide(false)}
            >
              확인
            </button>
          </div>
        </div>
      )}
    </>
  );
}
