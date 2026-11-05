"use client";

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';

/**
 * Switches the data-breach monitoring on or off. Turning it ON sends the acknowledgement the API requires (the caller shows the consent
 * text first); turning it OFF deletes every stored result on the server. Used by the Risk page and by the organisation settings.
 */
export function useExposureSettings() {
  const toast = useToast();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => apiFetch<{ resultsDeleted?: number }>('/exposure/settings', { method: 'PUT', body: JSON.stringify(enabled ? { enabled: true, acknowledgeTransfer: true } : { enabled: false }) }),
    onSuccess: (_result, enabled) => {
      void queryClient.invalidateQueries({ queryKey: ['exposure'] });
      void queryClient.invalidateQueries({ queryKey: ['risk'] });
      toast.success(enabled ? 'Détection activée : l’analyse démarre en arrière-plan.' : 'Détection désactivée : tous les résultats ont été supprimés.');
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Action impossible'),
  });
}
