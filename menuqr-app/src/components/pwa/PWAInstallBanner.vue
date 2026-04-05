<script setup lang="ts">
/**
 * PWA Install Banner
 * Prompts users to install the app with a native-feeling banner
 */
import { ref, onMounted, onUnmounted, computed } from 'vue';
import { usePWA } from '@/composables/usePWA';

const { isInstalled } = usePWA();

// Install prompt event
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const deferredPrompt = ref<BeforeInstallPromptEvent | null>(null);
const showBanner = ref(false);
const isInstalling = ref(false);
const showIOSInstructions = ref(false);

// Detect iOS
const isIOS = computed(() => {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !(window as Window & { MSStream?: unknown }).MSStream;
});

// Detect Safari
const isSafari = computed(() => {
  return /^((?!chrome|android).)*safari/i.test(navigator.userAgent);
});

// Should show iOS instructions instead of install button
const shouldShowIOSInstructions = computed(() => {
  return isIOS.value && !isInstalled.value;
});

// Handle beforeinstallprompt event
const handleBeforeInstallPrompt = (e: Event) => {
  // Prevent Chrome 67 and earlier from automatically showing the prompt
  e.preventDefault();

  // Store the event for later use
  deferredPrompt.value = e as BeforeInstallPromptEvent;

  // Check if user has dismissed before
  const dismissed = localStorage.getItem('menuqr_pwa_dismissed');
  const dismissedAt = dismissed ? parseInt(dismissed, 10) : 0;
  const daysSinceDismissed = (Date.now() - dismissedAt) / (1000 * 60 * 60 * 24);

  // Show banner if not dismissed recently (< 7 days)
  if (!dismissed || daysSinceDismissed > 7) {
    // Delay showing to not interrupt initial experience
    setTimeout(() => {
      showBanner.value = true;
    }, 5000);
  }
};

// Install the PWA
const installPWA = async () => {
  if (!deferredPrompt.value) { return; }

  isInstalling.value = true;

  try {
    // Show the install prompt
    await deferredPrompt.value.prompt();

    // Wait for user response
    const { outcome } = await deferredPrompt.value.userChoice;

    if (outcome === 'accepted') {
      // User accepted - hide banner
      showBanner.value = false;
      localStorage.removeItem('menuqr_pwa_dismissed');
    } else {
      // User dismissed
      dismissBanner();
    }
  } catch (error) {
    console.error('PWA install error:', error);
  } finally {
    isInstalling.value = false;
    deferredPrompt.value = null;
  }
};

// Dismiss the banner
const dismissBanner = () => {
  showBanner.value = false;
  localStorage.setItem('menuqr_pwa_dismissed', Date.now().toString());
};

// Show iOS instructions modal
const toggleIOSInstructions = () => {
  showIOSInstructions.value = !showIOSInstructions.value;
};

// Close iOS instructions
const closeIOSInstructions = () => {
  showIOSInstructions.value = false;
};

onMounted(() => {
  // Listen for beforeinstallprompt
  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

  // Listen for app installed
  window.addEventListener('appinstalled', () => {
    showBanner.value = false;
    deferredPrompt.value = null;
  });

  // Show iOS banner after delay if applicable
  if (shouldShowIOSInstructions.value && isSafari.value) {
    const dismissed = localStorage.getItem('menuqr_pwa_dismissed');
    const dismissedAt = dismissed ? parseInt(dismissed, 10) : 0;
    const daysSinceDismissed = (Date.now() - dismissedAt) / (1000 * 60 * 60 * 24);

    if (!dismissed || daysSinceDismissed > 7) {
      setTimeout(() => {
        showBanner.value = true;
      }, 5000);
    }
  }
});

onUnmounted(() => {
  window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
});
</script>

<template>
  <!-- Install Banner -->
  <Transition name="banner">
    <div v-if="showBanner && !isInstalled" class="pwa-banner">
      <div class="banner-content">
        <!-- App Icon -->
        <div class="app-icon">
          <img src="/pwa-192x192.svg" alt="MenuQR" width="48" height="48" />
        </div>

        <!-- Text -->
        <div class="banner-text">
          <h3>Installer MenuQR</h3>
          <p v-if="shouldShowIOSInstructions">
            Ajoutez à l'écran d'accueil pour un accès rapide
          </p>
          <p v-else>
            Installez l'app pour une meilleure expérience
          </p>
        </div>

        <!-- Actions -->
        <div class="banner-actions">
          <button
            v-if="shouldShowIOSInstructions"
            class="install-btn"
            @click="toggleIOSInstructions"
          >
            Comment faire
          </button>
          <button
            v-else
            class="install-btn"
            :disabled="isInstalling"
            @click="installPWA"
          >
            <span v-if="isInstalling">Installation...</span>
            <span v-else>Installer</span>
          </button>
          <button class="dismiss-btn" @click="dismissBanner" aria-label="Fermer">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      <!-- Features list -->
      <div class="features-list">
        <span class="feature">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
          Mode hors-ligne
        </span>
        <span class="feature">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
          Accès rapide
        </span>
        <span class="feature">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
            <polyline points="22 4 12 14.01 9 11.01" />
          </svg>
          Notifications
        </span>
      </div>
    </div>
  </Transition>

  <!-- iOS Instructions Modal -->
  <Teleport to="body">
    <Transition name="modal">
      <div v-if="showIOSInstructions" class="ios-modal-overlay" @click.self="closeIOSInstructions">
        <div class="ios-modal">
          <button class="modal-close" @click="closeIOSInstructions">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>

          <h2>Installer sur iPhone/iPad</h2>

          <div class="ios-steps">
            <div class="step">
              <span class="step-number">1</span>
              <div class="step-content">
                <p>Appuyez sur le bouton <strong>Partager</strong></p>
                <div class="step-icon">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                    <polyline points="16 6 12 2 8 6" />
                    <line x1="12" y1="2" x2="12" y2="15" />
                  </svg>
                </div>
              </div>
            </div>

            <div class="step">
              <span class="step-number">2</span>
              <div class="step-content">
                <p>Faites défiler et appuyez sur</p>
                <div class="action-button">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                    <line x1="12" y1="8" x2="12" y2="16" />
                    <line x1="8" y1="12" x2="16" y2="12" />
                  </svg>
                  Sur l'écran d'accueil
                </div>
              </div>
            </div>

            <div class="step">
              <span class="step-number">3</span>
              <div class="step-content">
                <p>Appuyez sur <strong>Ajouter</strong></p>
              </div>
            </div>
          </div>

          <button class="got-it-btn" @click="closeIOSInstructions">
            Compris !
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* Banner styles */
.pwa-banner {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 1000;
  background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%);
  padding: 16px;
  padding-bottom: max(16px, env(safe-area-inset-bottom));
  box-shadow: 0 -4px 20px rgba(0, 0, 0, 0.15);
}

.banner-content {
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: 600px;
  margin: 0 auto;
}

.app-icon {
  width: 48px;
  height: 48px;
  background: white;
  border-radius: 12px;
  padding: 4px;
  flex-shrink: 0;
}

.app-icon img {
  width: 100%;
  height: 100%;
}

.banner-text {
  flex: 1;
  min-width: 0;
}

.banner-text h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: white;
}

.banner-text p {
  margin: 2px 0 0;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.85);
}

.banner-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.install-btn {
  padding: 10px 20px;
  background: white;
  color: #4f46e5;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.2s;
}

.install-btn:hover:not(:disabled) {
  transform: scale(1.02);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
}

.install-btn:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.dismiss-btn {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.2);
  border: none;
  border-radius: 50%;
  color: white;
  cursor: pointer;
  transition: background 0.2s;
}

.dismiss-btn:hover {
  background: rgba(255, 255, 255, 0.3);
}

.features-list {
  display: flex;
  justify-content: center;
  gap: 16px;
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid rgba(255, 255, 255, 0.2);
}

.feature {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.9);
}

.feature svg {
  color: #a5f3fc;
}

/* Banner animation */
.banner-enter-active {
  animation: slideUp 0.4s ease-out;
}

.banner-leave-active {
  animation: slideDown 0.3s ease-in forwards;
}

@keyframes slideUp {
  from {
    transform: translateY(100%);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

@keyframes slideDown {
  from {
    transform: translateY(0);
    opacity: 1;
  }
  to {
    transform: translateY(100%);
    opacity: 0;
  }
}

/* iOS Modal */
.ios-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 2000;
  background: rgba(0, 0, 0, 0.5);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.ios-modal {
  background: white;
  border-radius: 20px;
  padding: 24px;
  max-width: 360px;
  width: 100%;
  position: relative;
}

.modal-close {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f3f4f6;
  border: none;
  border-radius: 50%;
  color: #6b7280;
  cursor: pointer;
}

.ios-modal h2 {
  margin: 0 0 20px;
  font-size: 20px;
  font-weight: 700;
  color: #111827;
  text-align: center;
}

.ios-steps {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.step {
  display: flex;
  gap: 12px;
}

.step-number {
  width: 28px;
  height: 28px;
  background: linear-gradient(135deg, #4f46e5, #7c3aed);
  color: white;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 600;
  flex-shrink: 0;
}

.step-content {
  flex: 1;
}

.step-content p {
  margin: 0;
  font-size: 14px;
  color: #374151;
}

.step-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-top: 8px;
  padding: 8px;
  background: #f3f4f6;
  border-radius: 8px;
  color: #4f46e5;
}

.action-button {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
  padding: 8px 12px;
  background: #f3f4f6;
  border-radius: 8px;
  font-size: 13px;
  color: #111827;
}

.got-it-btn {
  width: 100%;
  margin-top: 24px;
  padding: 14px;
  background: linear-gradient(135deg, #4f46e5, #7c3aed);
  color: white;
  border: none;
  border-radius: 12px;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}

/* Modal animation */
.modal-enter-active {
  animation: modalIn 0.3s ease-out;
}

.modal-leave-active {
  animation: modalOut 0.2s ease-in forwards;
}

@keyframes modalIn {
  from {
    opacity: 0;
    transform: scale(0.95);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}

@keyframes modalOut {
  from {
    opacity: 1;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(0.95);
  }
}

/* Mobile adjustments */
@media (max-width: 480px) {
  .features-list {
    flex-wrap: wrap;
    gap: 8px 16px;
  }

  .banner-text h3 {
    font-size: 14px;
  }

  .banner-text p {
    font-size: 12px;
  }

  .install-btn {
    padding: 8px 16px;
    font-size: 13px;
  }
}
</style>
