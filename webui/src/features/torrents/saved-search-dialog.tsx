import { useState, type FormEvent } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/graphql/api";
import type * as generated from "@/lib/graphql/generated";
import { copyToClipboard } from "@/lib/utils";
import {
  buildFeedUrl,
  controlsToSavedSearchParams,
  slugifySavedSearchName,
  suggestSavedSearchName,
} from "./saved-search-utils";
import type { TorrentSearchControls } from "./search-state";

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

type SavedSearchDialogProps = {
  open: boolean;
  mode: "create" | "edit";
  currentControls: TorrentSearchControls;
  savedSearch?: generated.SavedSearchFieldsFragment;
  onOpenChange: (open: boolean) => void;
  onSaved: (saved: generated.SavedSearchFieldsFragment) => void;
};

export function SavedSearchDialog(props: SavedSearchDialogProps) {
  const { open, mode, savedSearch, onOpenChange } = props;
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {mode === "edit"
              ? t("torrents.saved_searches.edit_title")
              : t("torrents.saved_searches.create_title")}
          </DialogTitle>
        </DialogHeader>

        {open ? (
          <SavedSearchForm
            key={`${mode}:${savedSearch?.id ?? "new"}`}
            {...props}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function SavedSearchForm({
  mode,
  currentControls,
  savedSearch,
  onOpenChange,
  onSaved,
}: SavedSearchDialogProps) {
  const { t } = useTranslation();

  const initialName =
    mode === "edit" && savedSearch
      ? savedSearch.name
      : suggestSavedSearchName(currentControls);
  const initialSlug =
    mode === "edit" && savedSearch
      ? savedSearch.slug
      : slugifySavedSearchName(initialName);

  const [name, setName] = useState(initialName);
  const [slug, setSlug] = useState(initialSlug);
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(mode === "edit");
  const [feedEnabled, setFeedEnabled] = useState(
    mode === "edit" && savedSearch ? savedSearch.feedEnabled : false,
  );
  const [feedLimit, setFeedLimit] = useState(
    mode === "edit" && savedSearch ? String(savedSearch.feedLimit || 50) : "50",
  );
  const [replaceFilters, setReplaceFilters] = useState(false);
  const [copiedFeedUrl, setCopiedFeedUrl] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const trimmedName = name.trim();
  const trimmedSlug = slug.trim();
  const parsedLimit = Number(feedLimit);
  const nameValid = trimmedName.length > 0 && trimmedName.length <= 120;
  const slugValid =
    trimmedSlug.length > 0 &&
    trimmedSlug.length <= 80 &&
    slugPattern.test(trimmedSlug);
  const limitValid =
    Number.isInteger(parsedLimit) && parsedLimit >= 1 && parsedLimit <= 200;

  const canSubmit =
    nameValid &&
    (feedEnabled ? slugValid && limitValid : trimmedSlug === "" || slugValid);

  const mutation = useMutation({
    mutationFn: async () => {
      const resolvedSlug =
        trimmedSlug || slugifySavedSearchName(trimmedName) || "feed";
      const resolvedLimit = limitValid ? parsedLimit : 50;
      if (mode === "edit" && savedSearch) {
        return api.savedSearchUpdate({
          id: savedSearch.id,
          name: trimmedName,
          slug: resolvedSlug,
          feedEnabled,
          feedLimit: resolvedLimit,
          queryParams: replaceFilters
            ? controlsToSavedSearchParams(currentControls)
            : undefined,
        });
      }
      return api.savedSearchCreate({
        name: trimmedName,
        slug: resolvedSlug,
        feedEnabled,
        feedLimit: resolvedLimit,
        queryParams: controlsToSavedSearchParams(currentControls),
      });
    },
    onSuccess: (saved) => {
      onSaved(saved);
      onOpenChange(false);
    },
    onError: (err) => {
      setErrorMessage(err instanceof Error ? err.message : String(err));
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit || mutation.isPending) {
      return;
    }
    setErrorMessage(null);
    mutation.mutate();
  };

  const previewSlug =
    trimmedSlug || slugifySavedSearchName(trimmedName) || "feed";
  const previewFeedUrl = buildFeedUrl(previewSlug);

  const handleCopyFeedUrl = async () => {
    const ok = await copyToClipboard(previewFeedUrl);
    if (ok) {
      setCopiedFeedUrl(true);
      setTimeout(() => setCopiedFeedUrl(false), 2000);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {errorMessage ? (
        <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errorMessage}
        </div>
      ) : null}

      <div className="space-y-1.5">
        <Label htmlFor="saved-search-name">
          {t("torrents.saved_searches.name")}
        </Label>
        <Input
          id="saved-search-name"
          maxLength={120}
          placeholder={t("torrents.saved_searches.name_placeholder")}
          value={name}
          onChange={(e) => {
            const next = e.target.value;
            setName(next);
            if (!slugManuallyEdited) {
              setSlug(slugifySavedSearchName(next));
            }
          }}
          required
        />
      </div>

      <div className="flex items-center gap-2">
        <Checkbox
          id="saved-search-feed-enabled"
          checked={feedEnabled}
          onCheckedChange={(checked) => setFeedEnabled(Boolean(checked))}
        />
        <Label htmlFor="saved-search-feed-enabled" className="cursor-pointer">
          {t("torrents.saved_searches.enable_feed")}
        </Label>
      </div>

      {feedEnabled ? (
        <div className="space-y-3 rounded-md border bg-muted/30 p-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="saved-search-slug">
                {t("torrents.saved_searches.slug")}
              </Label>
              <Input
                id="saved-search-slug"
                maxLength={80}
                value={slug}
                onChange={(e) => {
                  setSlugManuallyEdited(true);
                  setSlug(e.target.value);
                }}
                required
              />
              <p className="text-xs text-muted-foreground">
                {t("torrents.saved_searches.slug_hint")}
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="saved-search-limit">
                {t("torrents.saved_searches.feed_limit")}
              </Label>
              <Input
                id="saved-search-limit"
                type="number"
                min={1}
                max={200}
                value={feedLimit}
                onChange={(e) => setFeedLimit(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">
              {t("torrents.saved_searches.feed_url")}
            </Label>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate rounded bg-background px-2 py-1 font-mono text-xs">
                {previewFeedUrl}
              </code>
              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={handleCopyFeedUrl}
                aria-label={t("torrents.saved_searches.copy_feed_url")}
                title={t("torrents.saved_searches.copy_feed_url")}
              >
                {copiedFeedUrl ? (
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {mode === "edit" ? (
        <div className="flex items-center gap-2">
          <Checkbox
            id="saved-search-replace-filters"
            checked={replaceFilters}
            onCheckedChange={(checked) => setReplaceFilters(Boolean(checked))}
          />
          <Label
            htmlFor="saved-search-replace-filters"
            className="cursor-pointer"
          >
            {t("torrents.saved_searches.replace_filters")}
          </Label>
        </div>
      ) : null}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={() => onOpenChange(false)}
        >
          {t("general.cancel")}
        </Button>
        <Button type="submit" disabled={!canSubmit || mutation.isPending}>
          {mode === "edit"
            ? t("torrents.saved_searches.save_changes")
            : t("torrents.saved_searches.save")}
        </Button>
      </DialogFooter>
    </form>
  );
}
