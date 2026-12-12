import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { shiftDays, todayIso } from '../../lib/format';
import { useHouseholdId } from '../auth/AuthProvider';
import * as api from './api';

/**
 * How far back the history and the per-command numbers reach. Longer than the
 * walks' 60 days: "Platz" practised 30 times since autumn is the point of the
 * list, and a session row is a few hundred bytes, not a route.
 */
const HISTORY_DAYS = 365;

export function useTrainings() {
  const householdId = useHouseholdId();
  return useQuery({
    queryKey: ['dog-trainings', 'list', householdId],
    queryFn: () => {
      const since = new Date(`${shiftDays(todayIso(), -HISTORY_DAYS)}T00:00:00`).toISOString();
      return api.fetchTrainings(householdId, since);
    },
  });
}

export function useTraining(trainingId: string) {
  return useQuery({
    queryKey: ['dog-trainings', 'detail', trainingId],
    queryFn: () => api.fetchTraining(trainingId),
  });
}

const invalidate = (queryClient: ReturnType<typeof useQueryClient>) =>
  queryClient.invalidateQueries({ queryKey: ['dog-trainings'] });

export function useAddTraining() {
  const householdId = useHouseholdId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: api.TrainingInput) => api.addTraining(householdId, input),
    onSettled: () => invalidate(queryClient),
  });
}

export function useUpdateTraining() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: api.TrainingInput }) => api.updateTraining(id, input),
    onSettled: () => invalidate(queryClient),
  });
}

export function useDeleteTraining() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteTraining(id),
    onSettled: () => invalidate(queryClient),
  });
}
