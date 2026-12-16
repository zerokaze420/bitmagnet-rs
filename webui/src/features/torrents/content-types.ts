import {
  BookOpen,
  Film,
  Gamepad2,
  HelpCircle,
  MessageSquareText,
  Mic,
  Monitor,
  Music,
  ShieldAlert,
  Tv,
  type LucideIcon,
} from "lucide-react";
import type * as generated from "@/lib/graphql/generated";

export type ContentTypeKey = generated.ContentType | "null";

export type ContentTypeInfo = {
  key: ContentTypeKey;
  icon: LucideIcon;
  singularKey: string;
  pluralKey: string;
};

export const contentTypeList: ContentTypeInfo[] = [
  {
    key: "movie",
    icon: Film,
    singularKey: "content_types.singular.movie",
    pluralKey: "content_types.plural.movie",
  },
  {
    key: "tv_show",
    icon: Tv,
    singularKey: "content_types.singular.tv_show",
    pluralKey: "content_types.plural.tv_show",
  },
  {
    key: "music",
    icon: Music,
    singularKey: "content_types.singular.music",
    pluralKey: "content_types.plural.music",
  },
  {
    key: "ebook",
    icon: BookOpen,
    singularKey: "content_types.singular.ebook",
    pluralKey: "content_types.plural.ebook",
  },
  {
    key: "comic",
    icon: MessageSquareText,
    singularKey: "content_types.singular.comic",
    pluralKey: "content_types.plural.comic",
  },
  {
    key: "audiobook",
    icon: Mic,
    singularKey: "content_types.singular.audiobook",
    pluralKey: "content_types.plural.audiobook",
  },
  {
    key: "software",
    icon: Monitor,
    singularKey: "content_types.singular.software",
    pluralKey: "content_types.plural.software",
  },
  {
    key: "game",
    icon: Gamepad2,
    singularKey: "content_types.singular.game",
    pluralKey: "content_types.plural.game",
  },
  {
    key: "xxx",
    icon: ShieldAlert,
    singularKey: "content_types.singular.xxx",
    pluralKey: "content_types.plural.xxx",
  },
  {
    key: "null",
    icon: HelpCircle,
    singularKey: "content_types.singular.null",
    pluralKey: "content_types.plural.null",
  },
];

export const contentTypeMap: Record<ContentTypeKey, ContentTypeInfo> =
  Object.fromEntries(contentTypeList.map((ct) => [ct.key, ct])) as Record<
    ContentTypeKey,
    ContentTypeInfo
  >;

export function getContentTypeInfo(
  ct?: generated.ContentType | "null" | null,
): ContentTypeInfo {
  if (!ct || !(ct in contentTypeMap)) {
    return contentTypeMap.null;
  }
  return contentTypeMap[ct];
}
