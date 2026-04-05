import { ref, readonly, computed, onMounted, onUnmounted } from 'vue';
import { useConfigStore } from '@/stores/configStore';

// Network Information API types
interface NetworkInformation {
  effectiveType?: 'slow-2g' | '2g' | '3g' | '4g';
  downlink?: number;
  rtt?: number;
  saveData?: boolean;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

// Sync queue item
interface SyncItem {
  id: string;
  action: string;
  data: unknown;
  timestamp: number;
  retries: number;
}

// Storage key for sync queue
const SYNC_QUEUE_KEY = 'menuqr_sync_queue';

// Singleton state for sync queue
const syncQueue = ref<SyncItem[]>([]);
const connectionQuality = ref<'excellent' | 'good' | 'fair' | 'poor' | 'offline'>('good');
const effectiveType = ref<string>('4g');
const isSlowConnection = ref(false);

/**
 * Composable for offline detection and handling
 */
export function useOffline() {
  const configStore = useConfigStore();

  const isOffline = ref(!navigator.onLine);
  const wasOffline = ref(false);
  const showOnlineMessage = ref(false);
  const pendingSyncs = computed(() => syncQueue.value.length);

  let onlineMessageTimeout: ReturnType<typeof setTimeout> | null = null;

  const handleOnline = () => {
    isOffline.value = false;
    connectionQuality.value = 'good';
    configStore.setOfflineStatus(false);

    // Show "back online" message if was offline
    if (wasOffline.value) {
      showOnlineMessage.value = true;

      // Hide message after 3 seconds
      onlineMessageTimeout = setTimeout(() => {
        showOnlineMessage.value = false;
      }, 3000);

      // Process pending sync queue
      processSyncQueue();
    }

    wasOffline.value = false;
  };

  const handleOffline = () => {
    isOffline.value = true;
    wasOffline.value = true;
    connectionQuality.value = 'offline';
    configStore.setOfflineStatus(true);

    // Clear any pending online message
    if (onlineMessageTimeout) {
      clearTimeout(onlineMessageTimeout);
      onlineMessageTimeout = null;
    }
    showOnlineMessage.value = false;
  };

  // Check connection quality using Network Information API
  const checkConnectionQuality = () => {
    const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;

    if (connection) {
      effectiveType.value = connection.effectiveType || '4g';
      isSlowConnection.value = ['slow-2g', '2g'].includes(connection.effectiveType || '');

      // Determine quality
      if (connection.effectiveType === '4g' && (connection.rtt || 0) < 100) {
        connectionQuality.value = 'excellent';
      } else if (connection.effectiveType === '4g') {
        connectionQuality.value = 'good';
      } else if (connection.effectiveType === '3g') {
        connectionQuality.value = 'fair';
      } else {
        connectionQuality.value = 'poor';
      }
    }
  };

  // Load sync queue from localStorage
  const loadSyncQueue = () => {
    try {
      const stored = localStorage.getItem(SYNC_QUEUE_KEY);
      if (stored) {
        syncQueue.value = JSON.parse(stored);
      }
    } catch {
      syncQueue.value = [];
    }
  };

  // Save sync queue to localStorage
  const saveSyncQueue = () => {
    try {
      localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(syncQueue.value));
    } catch {
      // Storage might be full
    }
  };

  // Add item to sync queue (for offline actions)
  const addToSyncQueue = (action: string, data: unknown): string => {
    const item: SyncItem = {
      id: `sync-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      action,
      data,
      timestamp: Date.now(),
      retries: 0,
    };

    syncQueue.value.push(item);
    saveSyncQueue();

    return item.id;
  };

  // Process pending sync items when back online
  const processSyncQueue = async () => {
    if (syncQueue.value.length === 0) { return; }

    const queue = [...syncQueue.value];

    for (const item of queue) {
      try {
        // Dispatch event for external handlers to process
        const event = new CustomEvent('menuqr:sync', { detail: item });
        window.dispatchEvent(event);

        // Remove from queue on success
        syncQueue.value = syncQueue.value.filter(i => i.id !== item.id);
        saveSyncQueue();
      } catch {
        // Increment retries
        const index = syncQueue.value.findIndex(i => i.id === item.id);
        if (index > -1) {
          syncQueue.value[index].retries++;

          // Remove after 3 failed retries
          if (syncQueue.value[index].retries >= 3) {
            syncQueue.value.splice(index, 1);
          }
        }
        saveSyncQueue();
      }
    }
  };

  // Clear sync queue
  const clearSyncQueue = () => {
    syncQueue.value = [];
    saveSyncQueue();
  };

  onMounted(() => {
    // Set initial state
    isOffline.value = !navigator.onLine;
    configStore.setOfflineStatus(!navigator.onLine);

    // Add event listeners
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Load sync queue
    loadSyncQueue();

    // Check connection quality
    checkConnectionQuality();

    // Listen for connection changes
    const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
    if (connection) {
      connection.addEventListener('change', checkConnectionQuality);
    }
  });

  onUnmounted(() => {
    // Clean up event listeners
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('offline', handleOffline);

    // Clear timeout
    if (onlineMessageTimeout) {
      clearTimeout(onlineMessageTimeout);
    }
  });

  /**
   * Dismiss online message manually
   */
  const dismissOnlineMessage = () => {
    showOnlineMessage.value = false;
    if (onlineMessageTimeout) {
      clearTimeout(onlineMessageTimeout);
      onlineMessageTimeout = null;
    }
  };

  return {
    // State
    isOffline,
    showOnlineMessage,
    connectionQuality: readonly(connectionQuality),
    effectiveType: readonly(effectiveType),
    isSlowConnection: readonly(isSlowConnection),
    pendingSyncs,

    // Actions
    dismissOnlineMessage,
    addToSyncQueue,
    clearSyncQueue,
    processSyncQueue,
  };
}
