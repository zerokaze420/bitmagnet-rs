import { useEffect, useState, type KeyboardEvent } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Plus, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";
import { normalizeTagInput } from "@/lib/utils";

export function TorrentEditTags({
  torrentContent,
  onUpdated,
}: {
  torrentContent: generated.TorrentContentFragment;
  onUpdated?: () => void;
}) {
  const { t } = useTranslation();
  const [optimisticTags, setOptimisticTags] = useState<string[] | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [debouncedPrefix, setDebouncedPrefix] = useState("");

  const editedTags = optimisticTags ?? torrentContent.torrent.tagNames;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedPrefix(inputValue);
    }, 150);
    return () => clearTimeout(timer);
  }, [inputValue]);

  const suggestQuery = useQuery({
    queryKey: ["suggestTags", debouncedPrefix, editedTags],
    queryFn: ({ signal }) =>
      api.torrentSuggestTags(
        {
          input: {
            prefix: debouncedPrefix || undefined,
            exclusions: editedTags,
          },
        },
        signal,
      ),
    staleTime: 10_000,
  });

  const saveMutation = useMutation({
    mutationFn: (tagNames: string[]) =>
      api.torrentSetTags({
        infoHashes: [torrentContent.infoHash],
        tagNames,
      }),
    onSuccess: () => {
      setOptimisticTags(null);
      onUpdated?.();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : String(err));
      setOptimisticTags(null);
    },
  });

  const commitTags = (next: string[]) => {
    setOptimisticTags(next);
    saveMutation.mutate(next);
  };

  const addTag = (raw: string) => {
    const cleaned = normalizeTagInput(raw).replace(/-+$/, "");
    if (!cleaned) {
      return;
    }
    setInputValue("");
    if (editedTags.includes(cleaned)) {
      return;
    }
    commitTags([...editedTags, cleaned]);
  };

  const removeTag = (tag: string) => {
    commitTags(editedTags.filter((item) => item !== tag));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      addTag(inputValue);
    }
  };

  const suggestions = suggestQuery.data?.suggestions ?? [];

  return (
    <div className="space-y-3 py-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {editedTags.map((tag) => (
          <Badge key={tag} variant="default" className="gap-1 pr-1">
            <span>{tag}</span>
            <button
              type="button"
              className="rounded-xs p-0.5 hover:bg-primary-foreground/20 cursor-pointer"
              aria-label={`Remove ${tag}`}
              disabled={saveMutation.isPending}
              onClick={() => removeTag(tag)}
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
        {editedTags.length === 0 ? (
          <span className="text-xs text-muted-foreground">
            {t("general.none")}
          </span>
        ) : null}
      </div>

      <div className="flex max-w-md items-center gap-2">
        <Input
          value={inputValue}
          onChange={(e) => setInputValue(normalizeTagInput(e.target.value))}
          onKeyDown={handleKeyDown}
          placeholder={t("torrents.tags.placeholder")}
          disabled={saveMutation.isPending}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={!inputValue.trim() || saveMutation.isPending}
          onClick={() => addTag(inputValue)}
        >
          <Plus className="h-4 w-4" />
          <span>{t("torrents.new_tag")}</span>
        </Button>
      </div>

      {suggestions.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {suggestions.map((s) => (
            <Button
              key={s.name}
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              disabled={saveMutation.isPending}
              onClick={() => addTag(s.name)}
            >
              + {s.name}
            </Button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
