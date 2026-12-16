import { Binary, Disc, Languages, Maximize2, Tag } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import type * as generated from "@/lib/graphql/generated";

export function TorrentChips({
  torrentContent,
}: {
  torrentContent: generated.TorrentContentFragment;
}) {
  const { t } = useTranslation();

  const languageNames = torrentContent.languages?.map((l) =>
    t(`languages.${l.id}`, { defaultValue: l.name }),
  );

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1.5">
      {torrentContent.torrent.tagNames.map((tag) => (
        <Badge key={`tag-${tag}`} variant="default" className="gap-1">
          <Tag className="h-3 w-3" />
          <span>{tag}</span>
        </Badge>
      ))}
      {languageNames && languageNames.length > 0 ? (
        <Badge variant="secondary" className="gap-1">
          <Languages className="h-3 w-3" />
          <span>{languageNames.join(", ")}</span>
        </Badge>
      ) : null}
      {torrentContent.video3d ? (
        <Badge variant="secondary">{torrentContent.video3d.slice(1)}</Badge>
      ) : null}
      {torrentContent.videoResolution ? (
        <Badge variant="secondary" className="gap-1">
          <Maximize2 className="h-3 w-3" />
          <span>{torrentContent.videoResolution.slice(1)}</span>
        </Badge>
      ) : null}
      {torrentContent.videoSource ? (
        <Badge variant="secondary" className="gap-1">
          <Disc className="h-3 w-3" />
          <span>{torrentContent.videoSource}</span>
        </Badge>
      ) : null}
      {torrentContent.videoCodec ? (
        <Badge variant="secondary" className="gap-1">
          <Binary className="h-3 w-3" />
          <span>{torrentContent.videoCodec}</span>
        </Badge>
      ) : null}
      {torrentContent.videoModifier ? (
        <Badge variant="secondary">{torrentContent.videoModifier}</Badge>
      ) : null}
    </div>
  );
}
