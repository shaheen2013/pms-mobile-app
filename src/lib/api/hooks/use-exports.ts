import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import {
  createProductExport,
  fetchExportHistoryPage,
  regenerateExportRun,
  type ExportRun,
  type ProductExportInput,
} from "../exports";
import { qk } from "../query-keys";

export function useExportHistory(unitId: number, enabled = true) {
  return useInfiniteQuery({
    queryKey: qk.exports(unitId),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      fetchExportHistoryPage(unitId, pageParam, signal),
    getNextPageParam: (lastPage) => lastPage.next,
    enabled: enabled && unitId > 0,
  });
}

export function useCreateProductExport(unitId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      input,
      productName,
    }: {
      input: ProductExportInput;
      productName: string;
    }) => createProductExport(unitId, input, productName),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.exports(unitId) });
    },
  });
}

export function useRegenerateExportRun(unitId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (run: Pick<ExportRun, "id" | "file_name" | "format">) =>
      regenerateExportRun(unitId, run),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: qk.exports(unitId) });
    },
  });
}
