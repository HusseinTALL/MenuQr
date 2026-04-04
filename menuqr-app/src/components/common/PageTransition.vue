<script setup lang="ts">
/**
 * Page Transition Component
 * Smooth transitions between route views
 */
import { ref, watch } from 'vue';
import { useRoute } from 'vue-router';

defineProps<{
  mode?: 'fade' | 'slide' | 'scale' | 'slide-up';
}>();

const route = useRoute();
const transitionName = ref('page-fade');

// Determine transition based on route depth
watch(() => route.path, (_newPath, oldPath) => {
  if (!oldPath) {
    transitionName.value = 'page-fade';
    return;
  }

  // Can customize based on route patterns
  transitionName.value = 'page-fade';
});
</script>

<template>
  <Transition :name="mode ? `page-${mode}` : transitionName" mode="out-in">
    <slot />
  </Transition>
</template>

<style>
/* Fade transition */
.page-fade-enter-active,
.page-fade-leave-active {
  transition: opacity 0.2s ease;
}

.page-fade-enter-from,
.page-fade-leave-to {
  opacity: 0;
}

/* Slide transition */
.page-slide-enter-active,
.page-slide-leave-active {
  transition: all 0.3s ease-out;
}

.page-slide-enter-from {
  opacity: 0;
  transform: translateX(30px);
}

.page-slide-leave-to {
  opacity: 0;
  transform: translateX(-30px);
}

/* Scale transition */
.page-scale-enter-active,
.page-scale-leave-active {
  transition: all 0.25s ease-out;
}

.page-scale-enter-from {
  opacity: 0;
  transform: scale(0.96);
}

.page-scale-leave-to {
  opacity: 0;
  transform: scale(1.02);
}

/* Slide up transition (for modals/drawers) */
.page-slide-up-enter-active,
.page-slide-up-leave-active {
  transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
}

.page-slide-up-enter-from {
  opacity: 0;
  transform: translateY(20px);
}

.page-slide-up-leave-to {
  opacity: 0;
  transform: translateY(-10px);
}
</style>
