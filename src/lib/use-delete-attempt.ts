import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteAttempt } from "./server";

export function useDeleteAttempt(examId: string, id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => deleteAttempt({ data: { examId, id } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["progress", examId] }),
  });
}
