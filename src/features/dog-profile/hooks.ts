import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { DogWeightRow } from '../../lib/database.types';
import { useHouseholdId } from '../auth/AuthProvider';
import * as api from './api';

export function useDog() {
  const householdId = useHouseholdId();
  return useQuery({ queryKey: ['dog', householdId], queryFn: () => api.fetchDog(householdId) });
}

export function useDogWeights() {
  const householdId = useHouseholdId();
  return useQuery({ queryKey: ['dog-weights', householdId], queryFn: () => api.fetchWeights(householdId) });
}

export function useSaveDog() {
  const householdId = useHouseholdId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: api.DogInput) => api.saveDog(householdId, input),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['dog'] }),
  });
}

export function useSaveWeight() {
  const householdId = useHouseholdId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ input, replacing }: { input: { weighedOn: string; weightKg: number }; replacing?: DogWeightRow }) =>
      api.saveWeight(householdId, input, replacing),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['dog-weights'] }),
  });
}

export function useDeleteWeight() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteWeight(id),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['dog-weights'] }),
  });
}
