import { useState, type KeyboardEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  Copy,
  Download,
  Plus,
  RefreshCw,
  Tag,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatIntEstimate } from "@/lib/format";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";
import { copyToClipboard, normalizeTagInput } from "@/lib/utils";
import { TorrentReprocess } from "./torrent-reprocess";

const MAX_BULK_PEER_REFRESH = 25;
const MAX_BULK_SEND = 50;

type BulkTab =
  | ""
  | "copy"
  | "tags"
  | "reprocess"
  | "refresh_peers"
  | "bittorrent"
  | "delete";

export function TorrentsBulkActions({
  selectedItems,
  searchInput,
  searchKey,
  totalCount,
  totalCountIsEstimate,
  hasNextPage,
  pageItemCount,
  onUpdated,
  onClearSelection,
}: {
  selectedItems: generated.TorrentContentFragment[];
  searchInput: generated.TorrentContentSearchQueryInput;
  searchKey: string;
  totalCount: number;
  totalCountIsEstimate: boolean;
  hasNextPage: boolean;
  pageItemCount: number;
  onUpdated: () => void;
  onClearSelection: () => void;
}) {
  const { t, i18n } = useTranslation();

  const [selectAllForKey, setSelectAllForKey] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<BulkTab>("");
  const [editedTags, setEditedTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [selectedClientId, setSelectedClientId] = useState<string>("");
  const [sendCategory, setSendCategory] = useState("");
  const [sendSavePath, setSendSavePath] = useState("");
  const [busy, setBusy] = useState(false);

  const clientsQuery = useQuery({
    queryKey: ["bittorrent", "clients"],
    queryFn: ({ signal }) => api.bittorrentClients(signal),
    staleTime: 60_000,
  });

  const enabledClients = (clientsQuery.data ?? []).filter(
    (c) => c.enabled && c.configured,
  );

  const effectiveClientId = selectedClientId || enabledClients[0]?.id || "";

  const suggestQuery = useQuery({
    queryKey: ["bulkSuggestTags", tagInput, editedTags],
    queryFn: ({ signal }) =>
      api.torrentSuggestTags(
        {
          input: {
            prefix: tagInput || undefined,
            exclusions: editedTags,
          },
        },
        signal,
      ),
    enabled: activeTab === "tags",
    staleTime: 10_000,
  });

  const canSelectAllMatching =
    pageItemCount > 0 &&
    selectedItems.length === pageItemCount &&
    (totalCount > pageItemCount || hasNextPage);

  const selectAllMatching =
    canSelectAllMatching && selectAllForKey === searchKey;

  const hasSelection = selectAllMatching || selectedItems.length > 0;
  const selectedInfoHashes = selectedItems.map((i) => i.infoHash);
  const activeBulkSearchInput = selectAllMatching ? searchInput : undefined;
  const formattedTotal = formatIntEstimate(
    totalCount,
    i18n.language,
    totalCountIsEstimate,
  );

  const handleClearAll = () => {
    setSelectAllForKey(null);
    onClearSelection();
  };

  const addTag = (raw: string): string[] => {
    const cleaned = normalizeTagInput(raw).replace(/-+$/, "");
    if (!cleaned) {
      return editedTags;
    }
    setTagInput("");
    if (editedTags.includes(cleaned)) {
      return editedTags;
    }
    const next = [...editedTags, cleaned];
    setEditedTags(next);
    return next;
  };

  const handleTagKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(tagInput);
    }
  };

  const runTagOp = async (op: "put" | "set" | "delete") => {
    if (!hasSelection || busy) return;
    const tagNames = tagInput.trim() ? addTag(tagInput) : editedTags;
    if (op !== "set" && tagNames.length === 0) return;
    setBusy(true);
    try {
      if (activeBulkSearchInput) {
        if (op === "put") {
          await api.torrentPutTagsBySearch({
            search: activeBulkSearchInput,
            tagNames,
          });
        } else if (op === "set") {
          await api.torrentSetTagsBySearch({
            search: activeBulkSearchInput,
            tagNames,
          });
        } else {
          await api.torrentDeleteTagsBySearch({
            search: activeBulkSearchInput,
            tagNames,
          });
        }
      } else {
        if (op === "put") {
          await api.torrentPutTags({
            infoHashes: selectedInfoHashes,
            tagNames,
          });
        } else if (op === "set") {
          await api.torrentSetTags({
            infoHashes: selectedInfoHashes,
            tagNames,
          });
        } else {
          await api.torrentDeleteTags({
            infoHashes: selectedInfoHashes,
            tagNames,
          });
        }
      }
      onUpdated();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const refreshPeersMutation = useMutation({
    mutationFn: () =>
      api.torrentRefreshPeers({
        infoHashes: selectedInfoHashes.slice(0, MAX_BULK_PEER_REFRESH),
      }),
    onSuccess: (res) => {
      const failed = res.items.filter((i) => i.error);
      if (failed.length > 0) {
        toast.error(
          `${failed.length} failed: ${failed[0]?.error ?? t("general.error")}`,
        );
      }
      onUpdated();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });

  const sendMutation = useMutation({
    mutationFn: () =>
      api.bittorrentSendTorrents({
        clientId: effectiveClientId,
        infoHashes: selectedInfoHashes.slice(0, MAX_BULK_SEND),
        category: sendCategory.trim() || undefined,
        savePath: sendSavePath.trim() || undefined,
      }),
    onSuccess: (res) => {
      if (res.failed > 0) {
        const firstErr = res.items.find((i) => i.error)?.error;
        toast.error(firstErr ?? t("general.error"));
      } else {
        toast.success(
          `${t("torrents.bittorrent.sent_ok")} (${res.client}: ${res.sent})`,
        );
      }
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      if (activeBulkSearchInput) {
        await api.torrentDeleteBySearch({
          search: activeBulkSearchInput,
        });
      } else {
        await api.torrentDelete({ infoHashes: selectedInfoHashes });
      }
    },
    onSuccess: () => {
      if (activeBulkSearchInput) {
        handleClearAll();
      }
      onUpdated();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
    },
  });

  if (!hasSelection) {
    return null;
  }

  return (
    <div className="space-y-2 rounded-lg border bg-card p-3 shadow-xs">
      {/* Selection Banner */}
      {selectAllMatching ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-primary/10 px-3 py-2 text-sm">
          <span>
            {t("torrents.bulk.all_matching_selected", {
              count: formattedTotal,
            })}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleClearAll}
          >
            {t("torrents.bulk.clear_selection")}
          </Button>
        </div>
      ) : canSelectAllMatching ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted px-3 py-2 text-sm">
          <span>
            {t("torrents.bulk.page_selected", { count: selectedItems.length })}
          </span>
          <Button
            type="button"
            variant="link"
            size="sm"
            className="h-auto p-0"
            onClick={() => setSelectAllForKey(searchKey)}
          >
            {t("torrents.bulk.select_all_matching", { count: formattedTotal })}
          </Button>
        </div>
      ) : null}

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as BulkTab)}>
        <div className="flex flex-wrap items-center gap-2">
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="copy">
              <Copy className="h-3.5 w-3.5" />
              <span>{t("torrents.copy")}</span>
            </TabsTrigger>
            <TabsTrigger value="tags">
              <Tag className="h-3.5 w-3.5" />
              <span>{t("torrents.edit_tags")}</span>
            </TabsTrigger>
            <TabsTrigger value="reprocess">
              <Wand2 className="h-3.5 w-3.5" />
              <span>{t("torrents.classification")}</span>
            </TabsTrigger>
            <TabsTrigger value="refresh_peers">
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t("torrents.refresh_peers")}</span>
            </TabsTrigger>
            <TabsTrigger value="bittorrent">
              <Download className="h-3.5 w-3.5" />
              <span>{t("torrents.send_to_client")}</span>
            </TabsTrigger>
            <TabsTrigger value="delete">
              <Trash2 className="h-3.5 w-3.5" />
              <span>{t("torrents.delete")}</span>
            </TabsTrigger>
          </TabsList>

          {activeTab ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setActiveTab("")}
              aria-label={t("general.dismiss")}
            >
              <X className="h-4 w-4" />
            </Button>
          ) : null}
        </div>

        {/* Copy */}
        <TabsContent value="copy" className="space-y-2">
          {selectAllMatching ? (
            <p className="text-xs text-muted-foreground">
              {t("torrents.bulk.copy_page_only_note", {
                count: selectedItems.length,
              })}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectedItems.length === 0}
              onClick={async () => {
                const ok = await copyToClipboard(
                  selectedItems.map((i) => i.torrent.magnetUri).join("\n"),
                );
                if (ok) toast.success(t("torrents.copy_to_clipboard"));
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              <span>{t("torrents.magnet_links")}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={selectedItems.length === 0}
              onClick={async () => {
                const ok = await copyToClipboard(selectedInfoHashes.join("\n"));
                if (ok) toast.success(t("torrents.copy_to_clipboard"));
              }}
            >
              <Copy className="h-3.5 w-3.5" />
              <span>{t("torrents.info_hashes")}</span>
            </Button>
          </div>
        </TabsContent>

        {/* Edit Tags */}
        <TabsContent value="tags" className="space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {editedTags.map((tag) => (
              <Badge key={tag} variant="default" className="gap-1 pr-1">
                <span>{tag}</span>
                <button
                  type="button"
                  onClick={() =>
                    setEditedTags(editedTags.filter((item) => item !== tag))
                  }
                  className="rounded-xs p-0.5 hover:bg-primary-foreground/20 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                </button>
              </Badge>
            ))}
          </div>

          <div className="flex max-w-md items-center gap-2">
            <Input
              value={tagInput}
              onChange={(e) => setTagInput(normalizeTagInput(e.target.value))}
              onKeyDown={handleTagKeyDown}
              placeholder={t("torrents.tags.placeholder")}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!tagInput.trim()}
              onClick={() => addTag(tagInput)}
            >
              <Plus className="h-4 w-4" />
              <span>{t("torrents.new_tag")}</span>
            </Button>
          </div>

          {(suggestQuery.data?.suggestions ?? []).length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {(suggestQuery.data?.suggestions ?? []).map((s) => (
                <Button
                  key={s.name}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs"
                  onClick={() => addTag(s.name)}
                >
                  + {s.name}
                </Button>
              ))}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={busy || (!editedTags.length && !tagInput.trim())}
              title={t("torrents.tags.put_tip")}
              onClick={() => runTagOp("put")}
            >
              {t("torrents.tags.put")}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={busy}
              title={t("torrents.tags.set_tip")}
              onClick={() => runTagOp("set")}
            >
              {t("torrents.tags.set")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={busy || (!editedTags.length && !tagInput.trim())}
              title={t("torrents.tags.delete_tip")}
              onClick={() => runTagOp("delete")}
            >
              {t("torrents.tags.delete")}
            </Button>
          </div>
        </TabsContent>

        {/* Reprocess */}
        <TabsContent value="reprocess">
          <TorrentReprocess
            infoHashes={selectedInfoHashes}
            searchInput={activeBulkSearchInput}
            onUpdated={onUpdated}
          />
        </TabsContent>

        {/* Refresh Peers */}
        <TabsContent value="refresh_peers" className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {t("torrents.bulk.refresh_peers_note", {
              max: MAX_BULK_PEER_REFRESH,
            })}
          </p>
          <Button
            type="button"
            size="sm"
            disabled={
              refreshPeersMutation.isPending || selectedItems.length === 0
            }
            onClick={() => refreshPeersMutation.mutate()}
          >
            <RefreshCw
              className={`h-4 w-4 ${
                refreshPeersMutation.isPending ? "animate-spin" : ""
              }`}
            />
            <span>{t("torrents.refresh_peers")}</span>
          </Button>
        </TabsContent>

        {/* Send to BitTorrent Client */}
        <TabsContent value="bittorrent" className="space-y-3">
          {enabledClients.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              {t("torrents.bittorrent.no_clients_enabled")}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>{t("torrents.bittorrent.client")}</Label>
                <Select
                  value={effectiveClientId}
                  onValueChange={setSelectedClientId}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {enabledClients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="bulk-bt-category">
                  {t("torrents.bittorrent.category")}
                </Label>
                <Input
                  id="bulk-bt-category"
                  value={sendCategory}
                  onChange={(e) => setSendCategory(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="bulk-bt-save-path">
                  {t("torrents.bittorrent.save_path")}
                </Label>
                <Input
                  id="bulk-bt-save-path"
                  value={sendSavePath}
                  onChange={(e) => setSendSavePath(e.target.value)}
                />
              </div>
              <div className="sm:col-span-3">
                <Button
                  type="button"
                  size="sm"
                  disabled={
                    sendMutation.isPending ||
                    !effectiveClientId ||
                    selectedItems.length === 0
                  }
                  onClick={() => sendMutation.mutate()}
                >
                  <Download className="h-4 w-4" />
                  <span>{t("torrents.send_to_client")}</span>
                </Button>
              </div>
            </div>
          )}
        </TabsContent>

        {/* Delete */}
        <TabsContent value="delete">
          <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3">
            <p className="text-sm font-medium">
              {selectAllMatching
                ? t("torrents.bulk.delete_all_matching_are_you_sure", {
                    count: formattedTotal,
                  })
                : t("torrents.delete_are_you_sure")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t("torrents.delete_action_cannot_be_undone")}
            </p>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate()}
            >
              <Trash2 className="h-4 w-4" />
              <span>{t("torrents.delete")}</span>
            </Button>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
