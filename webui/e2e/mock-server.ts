import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(__dirname, "../dist");
const port = Number(process.env.E2E_PORT ?? 4173);

type JsonRecord = Record<string, unknown>;

type MockTorrentFile = {
  __typename: "TorrentFile";
  infoHash: string;
  index: number;
  path: string;
  size: number;
  fileType: string | null;
  createdAt: string;
  updatedAt: string;
};

type MockTorrentContent = {
  __typename: "TorrentContent";
  id: string;
  infoHash: string;
  contentType: string | null;
  title: string;
  video3d: string | null;
  videoCodec: string | null;
  videoModifier: string | null;
  videoResolution: string | null;
  videoSource: string | null;
  seeders: number | null;
  leechers: number | null;
  peersUpdatedAt: string | null;
  publishedAt: string;
  createdAt: string;
  updatedAt: string;
  matchedFilesCount: number;
  matchedFiles: MockTorrentFile[];
  torrent: {
    __typename: "Torrent";
    infoHash: string;
    name: string;
    size: number;
    filesStatus: string;
    filesCount: number | null;
    hasFilesInfo: boolean;
    singleFile: boolean;
    fileType: string | null;
    seeders: number | null;
    leechers: number | null;
    tagNames: string[];
    magnetUri: string;
    createdAt: string;
    updatedAt: string;
    sources: Array<{
      __typename: "TorrentSourceInfo";
      key: string;
      name: string;
    }>;
  };
  content: {
    __typename: "Content";
    type: string;
    source: string;
    id: string;
    title: string;
    releaseDate: string | null;
    releaseYear: number | null;
    overview: string | null;
    runtime: number | null;
    voteAverage: number | null;
    voteCount: number | null;
    createdAt: string;
    updatedAt: string;
    metadataSource: {
      __typename: "MetadataSource";
      key: string;
      name: string;
    };
    originalLanguage: {
      __typename: "LanguageInfo";
      id: string;
      name: string;
    } | null;
    attributes: Array<{
      __typename: "ContentAttribute";
      source: string;
      key: string;
      value: string;
      createdAt: string;
      updatedAt: string;
      metadataSource: {
        __typename: "MetadataSource";
        key: string;
        name: string;
      };
    }>;
    collections: Array<{
      __typename: "ContentCollection";
      type: string;
      source: string;
      id: string;
      name: string;
      createdAt: string;
      updatedAt: string;
      metadataSource: {
        __typename: "MetadataSource";
        key: string;
        name: string;
      };
    }>;
    externalLinks: Array<{
      __typename: "ExternalLink";
      url: string;
      metadataSource: {
        __typename: "MetadataSource";
        key: string;
        name: string;
      };
    }>;
  } | null;
  languages: Array<{
    __typename: "LanguageInfo";
    id: string;
    name: string;
  }>;
  episodes: {
    __typename: "Episodes";
    label: string;
    seasons: Array<{
      __typename: "Season";
      season: number;
      episodes: number[];
    }>;
  } | null;
};

type MockSavedSearch = {
  __typename: "SavedSearch";
  id: string;
  name: string;
  slug: string;
  feedEnabled: boolean;
  feedLimit: number;
  createdAt: string;
  updatedAt: string;
  queryParams: JsonRecord;
};

type MockRssFeed = {
  __typename: "RssFeed";
  id: string;
  name: string;
  url: string;
  sourceKey: string;
  enabled: boolean;
  pollIntervalSeconds: number;
  fetchMetadata: boolean;
  defaultContentType: string | null;
  defaultTags: string[];
  hasHeaders: boolean;
  headerKeys: string[];
  lastPolledAt: string | null;
  lastError: string | null;
  lastItemCount: number;
  totalImported: number;
  createdAt: string;
  updatedAt: string;
};

type MockUser = {
  __typename: "AuthUser";
  id: string;
  username: string;
  role: "admin" | "read_only";
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  password: string;
};

type MockApiKey = {
  __typename: "AuthAPIKey";
  id: string;
  userId: string;
  username: string;
  name: string;
  keyPrefix: string;
  role: "admin" | "read_only";
  createdAt: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
};

type MockQueueJob = {
  __typename: "QueueJob";
  id: string;
  queue: string;
  status: "pending" | "processed" | "retry" | "failed";
  payload: string;
  priority: number;
  retries: number;
  maxRetries: number;
  runAfter: string;
  ranAt: string | null;
  error: string | null;
  createdAt: string;
};

type ResetConfig = {
  authEnabled?: boolean;
  allowAnonymousRead?: boolean;
  hasUsers?: boolean;
  healthStatus?: "up" | "down";
};

type MockState = {
  authEnabled: boolean;
  allowAnonymousRead: boolean;
  hasUsers: boolean;
  healthStatus: "up" | "down";
  torrents: MockTorrentContent[];
  savedSearches: MockSavedSearch[];
  rssFeeds: MockRssFeed[];
  users: MockUser[];
  apiKeys: MockApiKey[];
  queueJobs: MockQueueJob[];
  tokens: Map<string, string>;
  nextId: number;
};

const makeHash = (n: number) => n.toString(16).padStart(40, "a");

function createInitialState(config: ResetConfig = {}): MockState {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();
  const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();

  const torrents: MockTorrentContent[] = [
    {
      __typename: "TorrentContent",
      id: `movie:${makeHash(1)}`,
      infoHash: makeHash(1),
      contentType: "movie",
      title: "Dune: Part Two (2024)",
      video3d: null,
      videoCodec: "x265",
      videoModifier: "REMUX",
      videoResolution: "V2160p",
      videoSource: "BluRay",
      seeders: 412,
      leechers: 38,
      peersUpdatedAt: hoursAgo(0.2),
      publishedAt: daysAgo(2),
      createdAt: daysAgo(2),
      updatedAt: hoursAgo(0.2),
      matchedFilesCount: 2,
      matchedFiles: [
        {
          __typename: "TorrentFile",
          infoHash: makeHash(1),
          index: 0,
          path: "Dune.Part.Two.2024.2160p.UHD.BluRay.REMUX.HEVC.Atmos.mkv",
          size: 68_450_000_000,
          fileType: "video",
          createdAt: daysAgo(2),
          updatedAt: daysAgo(2),
        },
        {
          __typename: "TorrentFile",
          infoHash: makeHash(1),
          index: 1,
          path: "Subtitles/English.srt",
          size: 142_000,
          fileType: "subtitles",
          createdAt: daysAgo(2),
          updatedAt: daysAgo(2),
        },
      ],
      torrent: {
        __typename: "Torrent",
        infoHash: makeHash(1),
        name: "Dune.Part.Two.2024.2160p.UHD.BluRay.REMUX.HDR.HEVC.TrueHD.Atmos-FGT",
        size: 68_452_142_000,
        filesStatus: "multi",
        filesCount: 4,
        hasFilesInfo: true,
        singleFile: false,
        fileType: "video",
        seeders: 412,
        leechers: 38,
        tagNames: ["4k", "hdr", "remux"],
        magnetUri: `magnet:?xt=urn:btih:${makeHash(1)}&dn=Dune.Part.Two.2024`,
        createdAt: daysAgo(2),
        updatedAt: daysAgo(2),
        sources: [{ __typename: "TorrentSourceInfo", key: "dht", name: "DHT" }],
      },
      content: {
        __typename: "Content",
        type: "movie",
        source: "tmdb",
        id: "693134",
        title: "Dune: Part Two",
        releaseDate: "2024-02-27",
        releaseYear: 2024,
        overview:
          "Follow the mythic journey of Paul Atreides as he unites with Chani and the Fremen while on a path of revenge.",
        runtime: 166,
        voteAverage: 8.3,
        voteCount: 5420,
        createdAt: daysAgo(2),
        updatedAt: daysAgo(2),
        metadataSource: {
          __typename: "MetadataSource",
          key: "tmdb",
          name: "TMDB",
        },
        originalLanguage: {
          __typename: "LanguageInfo",
          id: "en",
          name: "English",
        },
        attributes: [
          {
            __typename: "ContentAttribute",
            source: "tmdb",
            key: "poster_path",
            value: "/1pdfLvkbY9ohJlCjQH2CZjjYVvJ.jpg",
            createdAt: daysAgo(2),
            updatedAt: daysAgo(2),
            metadataSource: {
              __typename: "MetadataSource",
              key: "tmdb",
              name: "TMDB",
            },
          },
        ],
        collections: [
          {
            __typename: "ContentCollection",
            type: "genre",
            source: "tmdb",
            id: "878",
            name: "Science Fiction",
            createdAt: daysAgo(2),
            updatedAt: daysAgo(2),
            metadataSource: {
              __typename: "MetadataSource",
              key: "tmdb",
              name: "TMDB",
            },
          },
          {
            __typename: "ContentCollection",
            type: "genre",
            source: "tmdb",
            id: "12",
            name: "Adventure",
            createdAt: daysAgo(2),
            updatedAt: daysAgo(2),
            metadataSource: {
              __typename: "MetadataSource",
              key: "tmdb",
              name: "TMDB",
            },
          },
        ],
        externalLinks: [
          {
            __typename: "ExternalLink",
            url: "https://www.themoviedb.org/movie/693134",
            metadataSource: {
              __typename: "MetadataSource",
              key: "tmdb",
              name: "TMDB",
            },
          },
        ],
      },
      languages: [{ __typename: "LanguageInfo", id: "en", name: "English" }],
      episodes: null,
    },
    {
      __typename: "TorrentContent",
      id: `tv_show:${makeHash(2)}`,
      infoHash: makeHash(2),
      contentType: "tv_show",
      title: "Severance S02 Complete",
      video3d: null,
      videoCodec: "x265",
      videoModifier: null,
      videoResolution: "V1080p",
      videoSource: "WEB_DL",
      seeders: 289,
      leechers: 44,
      peersUpdatedAt: hoursAgo(1),
      publishedAt: daysAgo(1),
      createdAt: daysAgo(1),
      updatedAt: hoursAgo(1),
      matchedFilesCount: 0,
      matchedFiles: [],
      torrent: {
        __typename: "Torrent",
        infoHash: makeHash(2),
        name: "Severance.S02.1080p.ATVP.WEB-DL.DDP5.1.Atmos.H.265-NTb",
        size: 24_600_000_000,
        filesStatus: "multi",
        filesCount: 10,
        hasFilesInfo: true,
        singleFile: false,
        fileType: "video",
        seeders: 289,
        leechers: 44,
        tagNames: ["season-pack"],
        magnetUri: `magnet:?xt=urn:btih:${makeHash(2)}&dn=Severance.S02`,
        createdAt: daysAgo(1),
        updatedAt: daysAgo(1),
        sources: [
          {
            __typename: "TorrentSourceInfo",
            key: "prowlarr:1337x",
            name: "Prowlarr: 1337x",
          },
        ],
      },
      content: {
        __typename: "Content",
        type: "tv_show",
        source: "tmdb",
        id: "95396",
        title: "Severance",
        releaseDate: "2022-02-17",
        releaseYear: 2022,
        overview:
          "Mark leads a team of office workers whose memories have been surgically divided between work and personal lives.",
        runtime: 50,
        voteAverage: 8.4,
        voteCount: 2180,
        createdAt: daysAgo(1),
        updatedAt: daysAgo(1),
        metadataSource: {
          __typename: "MetadataSource",
          key: "tmdb",
          name: "TMDB",
        },
        originalLanguage: {
          __typename: "LanguageInfo",
          id: "en",
          name: "English",
        },
        attributes: [],
        collections: [
          {
            __typename: "ContentCollection",
            type: "genre",
            source: "tmdb",
            id: "18",
            name: "Drama",
            createdAt: daysAgo(1),
            updatedAt: daysAgo(1),
            metadataSource: {
              __typename: "MetadataSource",
              key: "tmdb",
              name: "TMDB",
            },
          },
        ],
        externalLinks: [
          {
            __typename: "ExternalLink",
            url: "https://www.themoviedb.org/tv/95396",
            metadataSource: {
              __typename: "MetadataSource",
              key: "tmdb",
              name: "TMDB",
            },
          },
        ],
      },
      languages: [{ __typename: "LanguageInfo", id: "en", name: "English" }],
      episodes: {
        __typename: "Episodes",
        label: "S02E01-E10",
        seasons: [
          {
            __typename: "Season",
            season: 2,
            episodes: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          },
        ],
      },
    },
    {
      __typename: "TorrentContent",
      id: `software:${makeHash(3)}`,
      infoHash: makeHash(3),
      contentType: "software",
      title: "ubuntu-24.04.2-desktop-amd64.iso",
      video3d: null,
      videoCodec: null,
      videoModifier: null,
      videoResolution: null,
      videoSource: null,
      seeders: 1850,
      leechers: 120,
      peersUpdatedAt: hoursAgo(0.5),
      publishedAt: daysAgo(5),
      createdAt: daysAgo(5),
      updatedAt: hoursAgo(0.5),
      matchedFilesCount: 0,
      matchedFiles: [],
      torrent: {
        __typename: "Torrent",
        infoHash: makeHash(3),
        name: "ubuntu-24.04.2-desktop-amd64.iso",
        size: 6_120_000_000,
        filesStatus: "single",
        filesCount: 1,
        hasFilesInfo: true,
        singleFile: true,
        fileType: "data",
        seeders: 1850,
        leechers: 120,
        tagNames: ["linux", "verified"],
        magnetUri: `magnet:?xt=urn:btih:${makeHash(3)}&dn=ubuntu-24.04.2-desktop-amd64.iso`,
        createdAt: daysAgo(5),
        updatedAt: daysAgo(5),
        sources: [
          {
            __typename: "TorrentSourceInfo",
            key: "rss:ubuntu",
            name: "Ubuntu Releases RSS",
          },
        ],
      },
      content: null,
      languages: [{ __typename: "LanguageInfo", id: "en", name: "English" }],
      episodes: null,
    },
    {
      __typename: "TorrentContent",
      id: `music:${makeHash(4)}`,
      infoHash: makeHash(4),
      contentType: "music",
      title: "Daft Punk - Random Access Memories (2013) [FLAC]",
      video3d: null,
      videoCodec: null,
      videoModifier: null,
      videoResolution: null,
      videoSource: null,
      seeders: 94,
      leechers: 6,
      peersUpdatedAt: hoursAgo(4),
      publishedAt: daysAgo(12),
      createdAt: daysAgo(12),
      updatedAt: hoursAgo(4),
      matchedFilesCount: 0,
      matchedFiles: [],
      torrent: {
        __typename: "Torrent",
        infoHash: makeHash(4),
        name: "Daft Punk - Random Access Memories (2013) [FLAC]",
        size: 2_380_000_000,
        filesStatus: "multi",
        filesCount: 15,
        hasFilesInfo: true,
        singleFile: false,
        fileType: "audio",
        seeders: 94,
        leechers: 6,
        tagNames: ["flac"],
        magnetUri: `magnet:?xt=urn:btih:${makeHash(4)}&dn=Daft+Punk+RAM+FLAC`,
        createdAt: daysAgo(12),
        updatedAt: daysAgo(12),
        sources: [{ __typename: "TorrentSourceInfo", key: "dht", name: "DHT" }],
      },
      content: null,
      languages: [{ __typename: "LanguageInfo", id: "en", name: "English" }],
      episodes: null,
    },
    {
      __typename: "TorrentContent",
      id: `unknown:${makeHash(5)}`,
      infoHash: makeHash(5),
      contentType: null,
      title: "archive-2025-dataset-bundle.tar.zst",
      video3d: null,
      videoCodec: null,
      videoModifier: null,
      videoResolution: null,
      videoSource: null,
      seeders: 14,
      leechers: 2,
      peersUpdatedAt: null,
      publishedAt: daysAgo(3),
      createdAt: daysAgo(3),
      updatedAt: daysAgo(3),
      matchedFilesCount: 0,
      matchedFiles: [],
      torrent: {
        __typename: "Torrent",
        infoHash: makeHash(5),
        name: "archive-2025-dataset-bundle.tar.zst",
        size: 14_200_000_000,
        filesStatus: "no_info",
        filesCount: null,
        hasFilesInfo: false,
        singleFile: false,
        fileType: "archive",
        seeders: 14,
        leechers: 2,
        tagNames: [],
        magnetUri: `magnet:?xt=urn:btih:${makeHash(5)}&dn=archive-2025`,
        createdAt: daysAgo(3),
        updatedAt: daysAgo(3),
        sources: [{ __typename: "TorrentSourceInfo", key: "dht", name: "DHT" }],
      },
      content: null,
      languages: [],
      episodes: null,
    },
  ];

  const savedSearches: MockSavedSearch[] = [
    {
      __typename: "SavedSearch",
      id: "ss-1",
      name: "4K BluRay Movies",
      slug: "4k-bluray-movies",
      feedEnabled: true,
      feedLimit: 50,
      createdAt: daysAgo(10),
      updatedAt: daysAgo(2),
      queryParams: {
        __typename: "SavedSearchParams",
        queryString: null,
        searchScope: null,
        partialMatch: null,
        contentType: "movie",
        sizeRange: null,
        seedersRange: { __typename: "SavedSearchIntRange", min: 5, max: null },
        publishedRange: null,
        facets: {
          __typename: "SavedSearchFacets",
          genre: null,
          language: null,
          fileType: null,
          torrentSource: null,
          torrentTag: null,
          videoResolution: ["V2160p"],
          videoSource: ["BluRay"],
        },
        orderBy: {
          __typename: "SavedSearchOrderBy",
          field: "published_at",
          descending: true,
        },
      },
    },
  ];

  const rssFeeds: MockRssFeed[] = [
    {
      __typename: "RssFeed",
      id: "feed-1",
      name: "Ubuntu Releases RSS",
      url: "https://releases.ubuntu.com/rss.xml",
      sourceKey: "rss:ubuntu",
      enabled: true,
      pollIntervalSeconds: 900,
      fetchMetadata: true,
      defaultContentType: "software",
      defaultTags: ["linux", "verified"],
      hasHeaders: false,
      headerKeys: [],
      lastPolledAt: hoursAgo(0.25),
      lastError: null,
      lastItemCount: 12,
      totalImported: 148,
      createdAt: daysAgo(30),
      updatedAt: hoursAgo(0.25),
    },
  ];

  const users: MockUser[] =
    config.hasUsers === false
      ? []
      : [
          {
            __typename: "AuthUser",
            id: "user-admin",
            username: "admin",
            role: "admin",
            enabled: true,
            createdAt: daysAgo(30),
            updatedAt: daysAgo(1),
            password: "adminpassword",
          },
          {
            __typename: "AuthUser",
            id: "user-reader",
            username: "reader",
            role: "read_only",
            enabled: true,
            createdAt: daysAgo(10),
            updatedAt: daysAgo(1),
            password: "readerpassword",
          },
        ];

  const apiKeys: MockApiKey[] = [
    {
      __typename: "AuthAPIKey",
      id: "key-1",
      userId: "user-admin",
      username: "admin",
      name: "Sonarr Integration",
      keyPrefix: "bm_live_1234",
      role: "read_only",
      createdAt: daysAgo(7),
      lastUsedAt: hoursAgo(2),
      expiresAt: null,
    },
  ];

  const queueJobs: MockQueueJob[] = [
    {
      __typename: "QueueJob",
      id: "7f4e91c0-3b2a-4c11-9d88-001122334455",
      queue: "process_torrent",
      status: "processed",
      payload: JSON.stringify({ infoHash: makeHash(1), apisDisabled: false }),
      priority: 10,
      retries: 0,
      maxRetries: 3,
      runAfter: hoursAgo(0.3),
      ranAt: hoursAgo(0.25),
      error: null,
      createdAt: hoursAgo(0.3),
    },
    {
      __typename: "QueueJob",
      id: "8a1c02d1-7e55-4f22-8a77-554433221100",
      queue: "process_torrent",
      status: "failed",
      payload: JSON.stringify({
        infoHash: makeHash(5),
        classifierRematch: true,
      }),
      priority: 5,
      retries: 3,
      maxRetries: 3,
      runAfter: hoursAgo(1.1),
      ranAt: hoursAgo(1.0),
      error: "tmdb: request timeout after 10s",
      createdAt: hoursAgo(1.2),
    },
    {
      __typename: "QueueJob",
      id: "9b2d13e2-8f66-4a33-7b66-667788990011",
      queue: "process_torrent_batch",
      status: "pending",
      payload: JSON.stringify({ batchSize: 100, orphans: true }),
      priority: 1,
      retries: 0,
      maxRetries: 3,
      runAfter: hoursAgo(0.05),
      ranAt: null,
      error: null,
      createdAt: hoursAgo(0.05),
    },
  ];

  return {
    authEnabled: config.authEnabled ?? false,
    allowAnonymousRead: config.allowAnonymousRead ?? false,
    hasUsers: config.hasUsers ?? true,
    healthStatus: config.healthStatus ?? "up",
    torrents,
    savedSearches,
    rssFeeds,
    users,
    apiKeys,
    queueJobs,
    tokens: new Map(),
    nextId: 100,
  };
}

let state = createInitialState();

function stripPassword(user: MockUser) {
  return {
    __typename: user.__typename,
    id: user.id,
    username: user.username,
    role: user.role,
    enabled: user.enabled,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function getAuthenticatedUser(authHeader: string | undefined): MockUser | null {
  if (!authHeader?.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.slice("Bearer ".length).trim();
  const userId = state.tokens.get(token);
  if (!userId) {
    return null;
  }
  return state.users.find((u) => u.id === userId && u.enabled) ?? null;
}

function filterTorrents(input: JsonRecord): MockTorrentContent[] {
  let filtered = [...state.torrents];
  const infoHashes = input.infoHashes as string[] | undefined;
  if (infoHashes && infoHashes.length > 0) {
    filtered = filtered.filter((t) => infoHashes.includes(t.infoHash));
  }

  const queryString = input.queryString as string | undefined;
  if (queryString) {
    const q = queryString.toLowerCase();
    filtered = filtered.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.torrent.name.toLowerCase().includes(q) ||
        t.matchedFiles.some((f) => f.path.toLowerCase().includes(q)),
    );
  }

  const facets = (input.facets ?? {}) as Record<
    string,
    { filter?: Array<string | null> } | undefined
  >;
  const ctFilter = facets.contentType?.filter;
  if (ctFilter && ctFilter.length > 0) {
    filtered = filtered.filter((t) => ctFilter.includes(t.contentType));
  }
  const tagFilter = facets.torrentTag?.filter;
  if (tagFilter && tagFilter.length > 0) {
    filtered = filtered.filter((t) =>
      tagFilter.some((tag) => tag !== null && t.torrent.tagNames.includes(tag)),
    );
  }
  const sourceFilter = facets.torrentSource?.filter;
  if (sourceFilter && sourceFilter.length > 0) {
    filtered = filtered.filter((t) =>
      t.torrent.sources.some((s) => sourceFilter.includes(s.key)),
    );
  }
  const resFilter = facets.videoResolution?.filter;
  if (resFilter && resFilter.length > 0) {
    filtered = filtered.filter((t) => resFilter.includes(t.videoResolution));
  }
  const vsFilter = facets.videoSource?.filter;
  if (vsFilter && vsFilter.length > 0) {
    filtered = filtered.filter((t) => vsFilter.includes(t.videoSource));
  }

  const sizeRange = input.sizeRange as
    { min?: number; max?: number } | undefined;
  if (sizeRange?.min != null) {
    filtered = filtered.filter((t) => t.torrent.size >= sizeRange.min!);
  }
  if (sizeRange?.max != null) {
    filtered = filtered.filter((t) => t.torrent.size <= sizeRange.max!);
  }

  const seedersRange = input.seedersRange as
    { min?: number; max?: number } | undefined;
  if (seedersRange?.min != null) {
    filtered = filtered.filter((t) => (t.seeders ?? 0) >= seedersRange.min!);
  }
  if (seedersRange?.max != null) {
    filtered = filtered.filter((t) => (t.seeders ?? 0) <= seedersRange.max!);
  }

  const orderBy = (
    input.orderBy as Array<{ field: string; descending: boolean }> | undefined
  )?.[0];
  if (orderBy) {
    const dir = orderBy.descending ? -1 : 1;
    filtered.sort((a, b) => {
      switch (orderBy.field) {
        case "size":
          return (a.torrent.size - b.torrent.size) * dir;
        case "seeders":
          return ((a.seeders ?? 0) - (b.seeders ?? 0)) * dir;
        case "leechers":
          return ((a.leechers ?? 0) - (b.leechers ?? 0)) * dir;
        case "name":
          return a.title.localeCompare(b.title) * dir;
        default:
          return (
            (new Date(a.publishedAt).getTime() -
              new Date(b.publishedAt).getTime()) *
            dir
          );
      }
    });
  }

  return filtered;
}

function buildAggregations() {
  const ctCounts = new Map<string | null, number>();
  const tagCounts = new Map<string, number>();
  const sourceCounts = new Map<string, { label: string; count: number }>();

  for (const t of state.torrents) {
    ctCounts.set(t.contentType, (ctCounts.get(t.contentType) ?? 0) + 1);
    for (const tag of t.torrent.tagNames) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
    for (const src of t.torrent.sources) {
      const existing = sourceCounts.get(src.key);
      if (existing) {
        existing.count += 1;
      } else {
        sourceCounts.set(src.key, { label: src.name, count: 1 });
      }
    }
  }

  return {
    __typename: "TorrentContentAggregations",
    contentType: Array.from(ctCounts.entries()).map(([value, count]) => ({
      __typename: "ContentTypeAgg",
      value,
      label: value ?? "unknown",
      count,
      isEstimate: false,
    })),
    torrentSource: Array.from(sourceCounts.entries()).map(
      ([value, { label, count }]) => ({
        __typename: "TorrentSourceAgg",
        value,
        label,
        count,
        isEstimate: false,
      }),
    ),
    torrentTag: Array.from(tagCounts.entries()).map(([value, count]) => ({
      __typename: "TorrentTagAgg",
      value,
      label: value,
      count,
      isEstimate: false,
    })),
    torrentFileType: [
      {
        __typename: "TorrentFileTypeAgg",
        value: "video",
        label: "Video",
        count: 2,
        isEstimate: false,
      },
      {
        __typename: "TorrentFileTypeAgg",
        value: "audio",
        label: "Audio",
        count: 1,
        isEstimate: false,
      },
    ],
    language: [
      {
        __typename: "LanguageAgg",
        value: "en",
        label: "English",
        count: 4,
        isEstimate: false,
      },
    ],
    genre: [
      {
        __typename: "GenreAgg",
        value: "Science Fiction",
        label: "Science Fiction",
        count: 1,
        isEstimate: false,
      },
      {
        __typename: "GenreAgg",
        value: "Drama",
        label: "Drama",
        count: 1,
        isEstimate: false,
      },
    ],
    releaseYear: null,
    videoResolution: [
      {
        __typename: "VideoResolutionAgg",
        value: "V2160p",
        label: "2160p",
        count: 1,
        isEstimate: false,
      },
      {
        __typename: "VideoResolutionAgg",
        value: "V1080p",
        label: "1080p",
        count: 1,
        isEstimate: false,
      },
    ],
    videoSource: [
      {
        __typename: "VideoSourceAgg",
        value: "BluRay",
        label: "BluRay",
        count: 1,
        isEstimate: false,
      },
      {
        __typename: "VideoSourceAgg",
        value: "WEB_DL",
        label: "WEB_DL",
        count: 1,
        isEstimate: false,
      },
    ],
  };
}

function buildTorrentMetricsBuckets() {
  const now = Date.now();
  const buckets = [];
  for (let i = 10; i >= 0; i--) {
    const bucket = new Date(now - i * 3 * 60_000).toISOString();
    buckets.push(
      {
        __typename: "TorrentMetricsBucket",
        source: "dht",
        updated: false,
        bucket,
        count: 100 + i * 7,
      },
      {
        __typename: "TorrentMetricsBucket",
        source: "rss:ubuntu",
        updated: false,
        bucket,
        count: 10 + i,
      },
    );
  }
  return buckets;
}

function buildQueueMetricsBuckets() {
  const now = Date.now();
  const buckets = [];
  for (let i = 8; i >= 0; i--) {
    const createdAtBucket = new Date(now - i * 5 * 60_000).toISOString();
    const ranAtBucket = new Date(now - i * 5 * 60_000 + 2000).toISOString();
    buckets.push(
      {
        __typename: "QueueMetricsBucket",
        queue: "process_torrent",
        status: "processed",
        createdAtBucket,
        ranAtBucket,
        count: 60 + i * 4,
        latency: "PT1.5S",
      },
      {
        __typename: "QueueMetricsBucket",
        queue: "process_torrent",
        status: "failed",
        createdAtBucket,
        ranAtBucket,
        count: 2,
        latency: "PT3.2S",
      },
    );
  }
  return buckets;
}

function handleGraphql(
  query: string,
  variables: JsonRecord,
  authHeader: string | undefined,
): { data?: JsonRecord; errors?: Array<{ message: string }> } {
  if (query.includes("query Version")) {
    return { data: { version: "v0.13.3-e2e" } };
  }

  if (query.includes("query AuthStatus")) {
    return {
      data: {
        auth: {
          __typename: "AuthQuery",
          status: {
            __typename: "AuthStatus",
            enabled: state.authEnabled,
            allowAnonymousRead: state.allowAnonymousRead,
            hasUsers: state.hasUsers,
            proxyEnabled: false,
          },
        },
      },
    };
  }

  if (query.includes("query AuthMe")) {
    if (!state.authEnabled) {
      return {
        data: {
          auth: {
            __typename: "AuthQuery",
            me: {
              __typename: "AuthMeResult",
              authenticated: true,
              authMethod: "disabled",
              role: "admin",
              username: "admin",
              user: null,
            },
          },
        },
      };
    }
    const user = getAuthenticatedUser(authHeader);
    if (!user) {
      return {
        data: {
          auth: {
            __typename: "AuthQuery",
            me: {
              __typename: "AuthMeResult",
              authenticated: false,
              authMethod: null,
              role: null,
              username: null,
              user: null,
            },
          },
        },
      };
    }
    return {
      data: {
        auth: {
          __typename: "AuthQuery",
          me: {
            __typename: "AuthMeResult",
            authenticated: true,
            authMethod: "jwt",
            role: user.role,
            username: user.username,
            user: stripPassword(user),
          },
        },
      },
    };
  }

  if (query.includes("mutation AuthLogin")) {
    const username = String(variables.username ?? "");
    const password = String(variables.password ?? "");
    const user = state.users.find(
      (u) => u.username === username && u.password === password && u.enabled,
    );
    if (!user) {
      return { errors: [{ message: "invalid username or password" }] };
    }
    const token = `e2e-token-${user.id}-${++state.nextId}`;
    state.tokens.set(token, user.id);
    return {
      data: {
        auth: {
          __typename: "AuthMutation",
          login: {
            __typename: "AuthLoginResult",
            token,
            expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            user: stripPassword(user),
          },
        },
      },
    };
  }

  if (query.includes("mutation AuthSetupInitialAdmin")) {
    const username = String(variables.username ?? "admin");
    const password = String(variables.password ?? "");
    const nowIso = new Date().toISOString();
    const user: MockUser = {
      __typename: "AuthUser",
      id: `user-${++state.nextId}`,
      username,
      role: "admin",
      enabled: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      password,
    };
    state.users.push(user);
    state.hasUsers = true;
    const token = `e2e-token-${user.id}-${++state.nextId}`;
    state.tokens.set(token, user.id);
    return {
      data: {
        auth: {
          __typename: "AuthMutation",
          setupInitialAdmin: {
            __typename: "AuthLoginResult",
            token,
            expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
            user: stripPassword(user),
          },
        },
      },
    };
  }

  if (query.includes("mutation AuthChangePassword")) {
    const user = getAuthenticatedUser(authHeader);
    if (!user) {
      return { errors: [{ message: "unauthorized" }] };
    }
    if (user.password !== String(variables.currentPassword ?? "")) {
      return { errors: [{ message: "invalid current password" }] };
    }
    user.password = String(variables.newPassword ?? "");
    return {
      data: { auth: { __typename: "AuthMutation", changePassword: true } },
    };
  }

  if (query.includes("query AuthUsers")) {
    return {
      data: {
        auth: {
          __typename: "AuthQuery",
          users: state.users.map(stripPassword),
        },
      },
    };
  }

  if (query.includes("mutation AuthCreateUser")) {
    const input = (variables.input ?? {}) as JsonRecord;
    const nowIso = new Date().toISOString();
    const user: MockUser = {
      __typename: "AuthUser",
      id: `user-${++state.nextId}`,
      username: String(input.username ?? ""),
      role: (input.role as "admin" | "read_only") ?? "read_only",
      enabled: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      password: String(input.password ?? ""),
    };
    state.users.push(user);
    return {
      data: {
        auth: {
          __typename: "AuthMutation",
          createUser: stripPassword(user),
        },
      },
    };
  }

  if (query.includes("mutation AuthUpdateUser")) {
    const input = (variables.input ?? {}) as JsonRecord;
    const user = state.users.find((u) => u.id === input.id);
    if (!user) {
      return { errors: [{ message: "user not found" }] };
    }
    if (typeof input.enabled === "boolean") {
      user.enabled = input.enabled;
    }
    if (input.role === "admin" || input.role === "read_only") {
      user.role = input.role;
    }
    return {
      data: {
        auth: {
          __typename: "AuthMutation",
          updateUser: stripPassword(user),
        },
      },
    };
  }

  if (query.includes("mutation AuthDeleteUser")) {
    state.users = state.users.filter((u) => u.id !== variables.id);
    return {
      data: { auth: { __typename: "AuthMutation", deleteUser: true } },
    };
  }

  if (query.includes("query AuthAPIKeys")) {
    return {
      data: {
        auth: {
          __typename: "AuthQuery",
          apiKeys: state.apiKeys,
        },
      },
    };
  }

  if (query.includes("mutation AuthCreateAPIKey")) {
    const input = (variables.input ?? {}) as JsonRecord;
    const id = `key-${++state.nextId}`;
    const user = getAuthenticatedUser(authHeader);
    const apiKey: MockApiKey = {
      __typename: "AuthAPIKey",
      id,
      userId: user?.id ?? "user-admin",
      username: user?.username ?? "admin",
      name: String(input.name ?? "API Key"),
      keyPrefix: `bm_e2e_${state.nextId}`,
      role: (input.role as "admin" | "read_only") ?? "read_only",
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
      expiresAt: null,
    };
    state.apiKeys.push(apiKey);
    return {
      data: {
        auth: {
          __typename: "AuthMutation",
          createAPIKey: {
            __typename: "AuthCreateAPIKeyResult",
            apiKey,
            token: `${apiKey.keyPrefix}_secret_token`,
          },
        },
      },
    };
  }

  if (query.includes("mutation AuthDeleteAPIKey")) {
    state.apiKeys = state.apiKeys.filter((k) => k.id !== variables.id);
    return {
      data: { auth: { __typename: "AuthMutation", deleteAPIKey: true } },
    };
  }

  if (query.includes("query HealthCheck")) {
    const isDown = state.healthStatus === "down";
    return {
      data: {
        health: {
          __typename: "HealthCheck",
          status: state.healthStatus,
          checks: [
            {
              __typename: "HealthCheckItem",
              key: "postgres",
              status: "up",
              timestamp: new Date().toISOString(),
              error: null,
            },
            {
              __typename: "HealthCheckItem",
              key: "dht",
              status: isDown ? "down" : "up",
              timestamp: new Date().toISOString(),
              error: isDown ? "bootstrap node unreachable" : null,
            },
          ],
        },
        workers: {
          __typename: "WorkersQuery",
          listAll: {
            __typename: "WorkersListAllResult",
            workers: [
              {
                __typename: "WorkerInfo",
                key: "dht_crawler",
                started: !isDown,
              },
              { __typename: "WorkerInfo", key: "http_server", started: true },
              { __typename: "WorkerInfo", key: "queue_server", started: true },
            ],
          },
        },
      },
    };
  }

  if (query.includes("query TorrentContentSearch")) {
    const input = (variables.input ?? {}) as JsonRecord;
    const filtered = filterTorrents(input);
    const limit = Number(input.limit ?? 20);
    const page = Number(input.page ?? 1);
    const start = (page - 1) * limit;
    const items = filtered.slice(start, start + limit);

    return {
      data: {
        torrentContent: {
          __typename: "TorrentContentQuery",
          search: {
            __typename: "TorrentContentSearchResult",
            totalCount: filtered.length,
            totalCountIsEstimate: false,
            hasNextPage: start + limit < filtered.length,
            items,
            aggregations: buildAggregations(),
          },
        },
      },
    };
  }

  if (query.includes("query TorrentFiles")) {
    const input = (variables.input ?? {}) as JsonRecord;
    const hash = (input.infoHashes as string[] | undefined)?.[0] ?? makeHash(1);
    const t = state.torrents.find((item) => item.infoHash === hash);
    const items: MockTorrentFile[] =
      t && t.matchedFiles.length > 0
        ? t.matchedFiles
        : [
            {
              __typename: "TorrentFile",
              infoHash: hash,
              index: 0,
              path: `${t?.torrent.name ?? "file"}/01.main.mkv`,
              size: Math.round((t?.torrent.size ?? 1_000_000) * 0.9),
              fileType: t?.torrent.fileType ?? "video",
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            },
          ];
    return {
      data: {
        torrent: {
          __typename: "TorrentQuery",
          files: {
            __typename: "TorrentFilesQueryResult",
            totalCount: items.length,
            hasNextPage: false,
            items,
          },
        },
      },
    };
  }

  if (query.includes("query TorrentSuggestTags")) {
    const input = (variables.input ?? {}) as JsonRecord;
    const prefix = String(input.prefix ?? "").toLowerCase();
    const exclusions = new Set(
      (input.exclusions as string[] | undefined) ?? [],
    );
    const all = [
      "4k",
      "hdr",
      "remux",
      "linux",
      "verified",
      "flac",
      "favorite",
      "season-pack",
      "archived",
    ];
    return {
      data: {
        torrent: {
          __typename: "TorrentQuery",
          suggestTags: {
            __typename: "TorrentSuggestTagsResult",
            suggestions: all
              .filter((n) => !exclusions.has(n) && n.startsWith(prefix))
              .map((name) => ({ __typename: "SuggestedTag", name, count: 5 })),
          },
        },
      },
    };
  }

  if (query.includes("mutation TorrentRefreshPeers")) {
    const hashes = (variables.infoHashes as string[] | undefined) ?? [];
    return {
      data: {
        torrent: {
          __typename: "TorrentMutation",
          refreshPeers: {
            __typename: "TorrentPeersRefreshResult",
            items: hashes.map((infoHash) => {
              const found = state.torrents.find((t) => t.infoHash === infoHash);
              const seeders = (found?.seeders ?? 10) + 10;
              const leechers = (found?.leechers ?? 2) + 1;
              const peersUpdatedAt = new Date().toISOString();
              if (found) {
                found.seeders = seeders;
                found.leechers = leechers;
                found.peersUpdatedAt = peersUpdatedAt;
              }
              return {
                __typename: "TorrentPeersRefreshItem",
                infoHash,
                seeders,
                leechers,
                peersUpdatedAt,
                error: null,
              };
            }),
          },
        },
      },
    };
  }

  if (query.includes("mutation TorrentSetTagsBySearch")) {
    const search = (variables.search ?? {}) as JsonRecord;
    const tagNames = (variables.tagNames as string[] | undefined) ?? [];
    const matches = filterTorrents(search);
    for (const t of matches) {
      t.torrent.tagNames = [...tagNames];
    }
    return {
      data: {
        torrent: {
          __typename: "TorrentMutation",
          setTagsBySearch: {
            __typename: "TorrentBulkActionResult",
            affected: matches.length,
          },
        },
      },
    };
  }

  if (query.includes("mutation TorrentPutTagsBySearch")) {
    const search = (variables.search ?? {}) as JsonRecord;
    const tagNames = (variables.tagNames as string[] | undefined) ?? [];
    const matches = filterTorrents(search);
    for (const t of matches) {
      t.torrent.tagNames = Array.from(
        new Set([...t.torrent.tagNames, ...tagNames]),
      );
    }
    return {
      data: {
        torrent: {
          __typename: "TorrentMutation",
          putTagsBySearch: {
            __typename: "TorrentBulkActionResult",
            affected: matches.length,
          },
        },
      },
    };
  }

  if (query.includes("mutation TorrentDeleteTagsBySearch")) {
    const search = (variables.search ?? {}) as JsonRecord;
    const tagNames = new Set(
      (variables.tagNames as string[] | undefined) ?? [],
    );
    const matches = filterTorrents(search);
    for (const t of matches) {
      t.torrent.tagNames = t.torrent.tagNames.filter((n) => !tagNames.has(n));
    }
    return {
      data: {
        torrent: {
          __typename: "TorrentMutation",
          deleteTagsBySearch: {
            __typename: "TorrentBulkActionResult",
            affected: matches.length,
          },
        },
      },
    };
  }

  if (query.includes("mutation TorrentReprocessBySearch")) {
    const search = (variables.search ?? {}) as JsonRecord;
    const matches = filterTorrents(search);
    return {
      data: {
        torrent: {
          __typename: "TorrentMutation",
          reprocessBySearch: {
            __typename: "TorrentBulkActionResult",
            affected: matches.length,
          },
        },
      },
    };
  }

  if (query.includes("mutation TorrentDeleteBySearch")) {
    const search = (variables.search ?? {}) as JsonRecord;
    const matches = new Set(filterTorrents(search).map((t) => t.infoHash));
    state.torrents = state.torrents.filter((t) => !matches.has(t.infoHash));
    return {
      data: {
        torrent: {
          __typename: "TorrentMutation",
          deleteBySearch: {
            __typename: "TorrentBulkActionResult",
            affected: matches.size,
          },
        },
      },
    };
  }

  if (query.includes("mutation TorrentSetTags")) {
    const hashes = (variables.infoHashes as string[] | undefined) ?? [];
    const tagNames = (variables.tagNames as string[] | undefined) ?? [];
    for (const t of state.torrents) {
      if (hashes.includes(t.infoHash)) {
        t.torrent.tagNames = [...tagNames];
      }
    }
    return {
      data: { torrent: { __typename: "TorrentMutation", setTags: null } },
    };
  }

  if (query.includes("mutation TorrentPutTags")) {
    const hashes = (variables.infoHashes as string[] | undefined) ?? [];
    const tagNames = (variables.tagNames as string[] | undefined) ?? [];
    for (const t of state.torrents) {
      if (hashes.includes(t.infoHash)) {
        t.torrent.tagNames = Array.from(
          new Set([...t.torrent.tagNames, ...tagNames]),
        );
      }
    }
    return {
      data: { torrent: { __typename: "TorrentMutation", putTags: null } },
    };
  }

  if (query.includes("mutation TorrentDeleteTags")) {
    const hashes = (variables.infoHashes as string[] | undefined) ?? [];
    const tagNames = new Set(
      (variables.tagNames as string[] | undefined) ?? [],
    );
    for (const t of state.torrents) {
      if (hashes.includes(t.infoHash)) {
        t.torrent.tagNames = t.torrent.tagNames.filter((n) => !tagNames.has(n));
      }
    }
    return {
      data: { torrent: { __typename: "TorrentMutation", deleteTags: null } },
    };
  }

  if (query.includes("mutation TorrentReprocess")) {
    return {
      data: { torrent: { __typename: "TorrentMutation", reprocess: null } },
    };
  }

  if (query.includes("mutation TorrentDelete")) {
    const hashes = new Set(
      (variables.infoHashes as string[] | undefined) ?? [],
    );
    state.torrents = state.torrents.filter((t) => !hashes.has(t.infoHash));
    return {
      data: { torrent: { __typename: "TorrentMutation", delete: null } },
    };
  }

  if (query.includes("query SavedSearchList")) {
    return {
      data: {
        savedSearch: {
          __typename: "SavedSearchQuery",
          list: {
            __typename: "SavedSearchListResult",
            items: state.savedSearches,
          },
        },
      },
    };
  }

  if (query.includes("mutation SavedSearchCreate")) {
    const input = (variables.input ?? {}) as JsonRecord;
    const qp = (input.queryParams ?? {}) as JsonRecord;
    const qpFacets = (qp.facets ?? {}) as JsonRecord;
    const nowIso = new Date().toISOString();
    const created: MockSavedSearch = {
      __typename: "SavedSearch",
      id: `ss-${++state.nextId}`,
      name: String(input.name ?? "Untitled"),
      slug: String(input.slug ?? `search-${state.nextId}`),
      feedEnabled: Boolean(input.feedEnabled),
      feedLimit: Number(input.feedLimit ?? 50),
      createdAt: nowIso,
      updatedAt: nowIso,
      queryParams: {
        __typename: "SavedSearchParams",
        queryString: qp.queryString ?? null,
        searchScope: qp.searchScope ?? null,
        partialMatch: qp.partialMatch ?? null,
        contentType: qp.contentType ?? null,
        sizeRange: qp.sizeRange ?? null,
        seedersRange: qp.seedersRange ?? null,
        publishedRange: qp.publishedRange ?? null,
        facets: {
          __typename: "SavedSearchFacets",
          genre: qpFacets.genre ?? null,
          language: qpFacets.language ?? null,
          fileType: qpFacets.fileType ?? null,
          torrentSource: qpFacets.torrentSource ?? null,
          torrentTag: qpFacets.torrentTag ?? null,
          videoResolution: qpFacets.videoResolution ?? null,
          videoSource: qpFacets.videoSource ?? null,
        },
        orderBy: qp.orderBy ?? null,
      },
    };
    state.savedSearches = [created, ...state.savedSearches];
    return {
      data: {
        savedSearch: { __typename: "SavedSearchMutation", create: created },
      },
    };
  }

  if (query.includes("mutation SavedSearchUpdate")) {
    const input = (variables.input ?? {}) as JsonRecord;
    const existing = state.savedSearches.find((s) => s.id === input.id);
    if (!existing) {
      return { errors: [{ message: "saved search not found" }] };
    }
    if (typeof input.name === "string") existing.name = input.name;
    if (typeof input.slug === "string") existing.slug = input.slug;
    if (typeof input.feedEnabled === "boolean") {
      existing.feedEnabled = input.feedEnabled;
    }
    if (typeof input.feedLimit === "number") {
      existing.feedLimit = input.feedLimit;
    }
    existing.updatedAt = new Date().toISOString();
    return {
      data: {
        savedSearch: { __typename: "SavedSearchMutation", update: existing },
      },
    };
  }

  if (query.includes("mutation SavedSearchDelete")) {
    state.savedSearches = state.savedSearches.filter(
      (s) => s.id !== variables.id,
    );
    return {
      data: {
        savedSearch: { __typename: "SavedSearchMutation", delete: null },
      },
    };
  }

  if (query.includes("query TorrentMetrics")) {
    return {
      data: {
        torrent: {
          __typename: "TorrentQuery",
          metrics: {
            __typename: "TorrentMetricsResult",
            buckets: buildTorrentMetricsBuckets(),
          },
          listSources: {
            __typename: "TorrentSourcesResult",
            sources: [
              { __typename: "TorrentSourceInfo", key: "dht", name: "DHT" },
              {
                __typename: "TorrentSourceInfo",
                key: "rss:ubuntu",
                name: "Ubuntu Releases RSS",
              },
            ],
          },
        },
      },
    };
  }

  if (query.includes("query QueueMetrics")) {
    return {
      data: {
        queue: {
          __typename: "QueueQuery",
          metrics: {
            __typename: "QueueMetricsResult",
            buckets: buildQueueMetricsBuckets(),
          },
        },
      },
    };
  }

  if (query.includes("query QueueJobs")) {
    const input = (variables.input ?? {}) as JsonRecord;
    const facets = (input.facets ?? {}) as Record<
      string,
      { filter?: string[] } | undefined
    >;
    const qFilter = facets.queue?.filter;
    const sFilter = facets.status?.filter;
    let items = [...state.queueJobs];
    if (qFilter?.length) {
      items = items.filter((j) => qFilter.includes(j.queue));
    }
    if (sFilter?.length) {
      items = items.filter((j) => sFilter.includes(j.status));
    }
    return {
      data: {
        queue: {
          __typename: "QueueQuery",
          jobs: {
            __typename: "QueueJobsQueryResult",
            totalCount: items.length,
            hasNextPage: false,
            items,
            aggregations: {
              __typename: "QueueJobsAggregations",
              queue: [
                {
                  __typename: "QueueJobQueueAgg",
                  value: "process_torrent",
                  label: "process_torrent",
                  count: state.queueJobs.filter(
                    (j) => j.queue === "process_torrent",
                  ).length,
                },
                {
                  __typename: "QueueJobQueueAgg",
                  value: "process_torrent_batch",
                  label: "process_torrent_batch",
                  count: state.queueJobs.filter(
                    (j) => j.queue === "process_torrent_batch",
                  ).length,
                },
              ],
              status: [
                {
                  __typename: "QueueJobStatusAgg",
                  value: "processed",
                  label: "processed",
                  count: state.queueJobs.filter((j) => j.status === "processed")
                    .length,
                },
                {
                  __typename: "QueueJobStatusAgg",
                  value: "failed",
                  label: "failed",
                  count: state.queueJobs.filter((j) => j.status === "failed")
                    .length,
                },
                {
                  __typename: "QueueJobStatusAgg",
                  value: "pending",
                  label: "pending",
                  count: state.queueJobs.filter((j) => j.status === "pending")
                    .length,
                },
              ],
            },
          },
        },
      },
    };
  }

  if (query.includes("mutation QueuePurgeJobs")) {
    const input = (variables.input ?? {}) as JsonRecord;
    const statuses = (input.statuses as string[] | undefined) ?? [];
    if (statuses.length > 0) {
      state.queueJobs = state.queueJobs.filter(
        (j) => !statuses.includes(j.status),
      );
    } else {
      state.queueJobs = [];
    }
    return {
      data: { queue: { __typename: "QueueMutation", purgeJobs: null } },
    };
  }

  if (query.includes("mutation QueueEnqueueReprocessTorrentsBatch")) {
    return {
      data: {
        queue: {
          __typename: "QueueMutation",
          enqueueReprocessTorrentsBatch: null,
        },
      },
    };
  }

  if (query.includes("query RssFeedList")) {
    return {
      data: {
        rssFeed: {
          __typename: "RssFeedQuery",
          list: { __typename: "RssFeedListResult", items: state.rssFeeds },
        },
      },
    };
  }

  if (query.includes("mutation RssFeedCreate")) {
    const input = (variables.input ?? {}) as JsonRecord;
    const nowIso = new Date().toISOString();
    const created: MockRssFeed = {
      __typename: "RssFeed",
      id: `feed-${++state.nextId}`,
      name: String(input.name ?? "New Feed"),
      url: String(input.url ?? ""),
      sourceKey: String(input.sourceKey ?? `rss:custom-${state.nextId}`),
      enabled: input.enabled !== false,
      pollIntervalSeconds: Number(input.pollIntervalSeconds ?? 900),
      fetchMetadata: input.fetchMetadata !== false,
      defaultContentType: (input.defaultContentType as string | null) ?? null,
      defaultTags: (input.defaultTags as string[] | undefined) ?? [],
      hasHeaders: false,
      headerKeys: [],
      lastPolledAt: null,
      lastError: null,
      lastItemCount: 0,
      totalImported: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    state.rssFeeds = [created, ...state.rssFeeds];
    return {
      data: { rssFeed: { __typename: "RssFeedMutation", create: created } },
    };
  }

  if (query.includes("mutation RssFeedUpdate")) {
    const input = (variables.input ?? {}) as JsonRecord;
    const feed = state.rssFeeds.find((f) => f.id === input.id);
    if (!feed) {
      return { errors: [{ message: "feed not found" }] };
    }
    if (typeof input.name === "string") feed.name = input.name;
    if (typeof input.enabled === "boolean") feed.enabled = input.enabled;
    feed.updatedAt = new Date().toISOString();
    return {
      data: { rssFeed: { __typename: "RssFeedMutation", update: feed } },
    };
  }

  if (query.includes("mutation RssFeedDelete")) {
    state.rssFeeds = state.rssFeeds.filter((f) => f.id !== variables.id);
    return {
      data: { rssFeed: { __typename: "RssFeedMutation", delete: null } },
    };
  }

  if (query.includes("mutation RssFeedPollNow")) {
    const feed =
      state.rssFeeds.find((f) => f.id === variables.id) ?? state.rssFeeds[0];
    if (feed) {
      feed.lastPolledAt = new Date().toISOString();
      feed.totalImported += 3;
    }
    return {
      data: {
        rssFeed: {
          __typename: "RssFeedMutation",
          pollNow: {
            __typename: "RssFeedPollResult",
            feed,
            itemsFound: 10,
            imported: 3,
            error: null,
          },
        },
      },
    };
  }

  if (query.includes("mutation RssFeedTestUrl")) {
    return {
      data: {
        rssFeed: {
          __typename: "RssFeedMutation",
          testUrl: {
            __typename: "RssFeedTestUrlResult",
            ok: true,
            itemsFound: 18,
            sampleTitles: ["Sample Release 1", "Sample Release 2"],
            error: null,
          },
        },
      },
    };
  }

  if (query.includes("query ProwlarrStatus")) {
    return {
      data: {
        prowlarr: {
          __typename: "ProwlarrQuery",
          status: {
            __typename: "ProwlarrStatus",
            enabled: true,
            configured: true,
            url: "http://prowlarr:9696",
            pollIntervalSeconds: 900,
            syncing: false,
            indexers: [
              {
                __typename: "ProwlarrIndexerState",
                indexerId: 1,
                name: "1337x",
                slug: "1337x",
                lastGuid: "guid-100",
                lastPubDate: new Date().toISOString(),
                lastSyncedAt: new Date().toISOString(),
                lastError: null,
                lastItemCount: 42,
                totalImported: 1840,
                updatedAt: new Date().toISOString(),
              },
            ],
          },
        },
      },
    };
  }

  if (query.includes("mutation ProwlarrSyncNow")) {
    return {
      data: {
        prowlarr: {
          __typename: "ProwlarrMutation",
          syncNow: {
            __typename: "ProwlarrSyncResult",
            started: true,
            alreadyRunning: false,
            errors: [],
          },
        },
      },
    };
  }

  if (query.includes("query BittorrentClients")) {
    return {
      data: {
        bittorrent: {
          __typename: "BittorrentQuery",
          clients: [
            {
              __typename: "BittorrentClientInfo",
              id: "qbittorrent",
              name: "qBittorrent",
              enabled: true,
              configured: true,
              url: "http://qbittorrent:8080",
              defaultCategory: "bitmagnet",
              defaultSavePath: "/downloads",
              defaultPaused: false,
            },
          ],
        },
      },
    };
  }

  if (query.includes("mutation BittorrentTestClient")) {
    return {
      data: {
        bittorrent: {
          __typename: "BittorrentMutation",
          testClient: {
            __typename: "BittorrentTestResult",
            ok: true,
            version: "qBittorrent v5.0.3",
            error: null,
          },
        },
      },
    };
  }

  if (query.includes("mutation BittorrentSendTorrents")) {
    const input = (variables.input ?? {}) as JsonRecord;
    const hashes = (input.infoHashes as string[] | undefined) ?? [];
    return {
      data: {
        bittorrent: {
          __typename: "BittorrentMutation",
          sendTorrents: {
            __typename: "BittorrentSendResult",
            client: String(input.clientId ?? "qbittorrent"),
            sent: hashes.length,
            failed: 0,
            items: hashes.map((infoHash) => ({
              __typename: "BittorrentSendItem",
              infoHash,
              ok: true,
              error: null,
            })),
          },
        },
      },
    };
  }

  return { data: {} };
}

const mimeTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
};

function rewriteBaseHref(html: string, basePath: string): string {
  const replacement = `<base href="${basePath}/webui/">`;
  for (const target of [
    '<base href="/webui/">',
    '<base href="/webui/" />',
    '<base href="/webui">',
    '<base href="/webui" />',
  ]) {
    if (html.includes(target)) {
      return html.replace(target, replacement);
    }
  }
  return html;
}

function serveWebui(
  res: http.ServerResponse,
  relPath: string,
  basePath: string,
) {
  const normalized = path.posix.normalize(`/${relPath}`).replace(/^\/+/, "");
  const candidate = path.join(distDir, normalized);
  const insideDist = candidate.startsWith(distDir);

  if (
    normalized &&
    insideDist &&
    fs.existsSync(candidate) &&
    fs.statSync(candidate).isFile()
  ) {
    const ext = path.extname(candidate).toLowerCase();
    res.writeHead(200, {
      "Content-Type": mimeTypes[ext] ?? "application/octet-stream",
    });
    fs.createReadStream(candidate).pipe(res);
    return;
  }

  const indexPath = path.join(distDir, "index.html");
  if (!fs.existsSync(indexPath)) {
    res.writeHead(500, { "Content-Type": "text/plain" });
    res.end("webui/dist/index.html not found; run `bun run build` first.");
    return;
  }

  let html = fs.readFileSync(indexPath, "utf8");
  if (basePath) {
    html = rewriteBaseHref(html, basePath);
  }
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(html);
}

function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
  const pathname = url.pathname;

  if (pathname === "/__e2e/health") {
    res.writeHead(200, { "Content-Type": "text/plain" });
    res.end("ok");
    return;
  }

  if (pathname === "/__e2e/reset" && req.method === "POST") {
    const raw = await readBody(req);
    const config = raw ? (JSON.parse(raw) as ResetConfig) : {};
    state = createInitialState(config);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (
    (pathname === "/graphql" || pathname === "/subpath/graphql") &&
    req.method === "POST"
  ) {
    const raw = await readBody(req);
    const body = JSON.parse(raw) as {
      query?: string;
      variables?: JsonRecord;
    };
    const result = handleGraphql(
      body.query ?? "",
      body.variables ?? {},
      req.headers.authorization,
    );
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(result));
    return;
  }

  if (
    (pathname === "/auth/logout" || pathname === "/subpath/auth/logout") &&
    req.method === "POST"
  ) {
    res.writeHead(204);
    res.end();
    return;
  }

  if (
    pathname.startsWith("/feeds/") ||
    pathname.startsWith("/subpath/feeds/")
  ) {
    res.writeHead(200, {
      "Content-Type": "application/rss+xml; charset=utf-8",
    });
    res.end(
      '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>bitmagnet</title></channel></rss>',
    );
    return;
  }

  if (pathname === "/" || pathname === "/webui") {
    res.writeHead(302, { Location: "/webui/" });
    res.end();
    return;
  }

  if (pathname === "/subpath" || pathname === "/subpath/webui") {
    res.writeHead(302, { Location: "/subpath/webui/" });
    res.end();
    return;
  }

  if (pathname.startsWith("/webui/")) {
    serveWebui(res, pathname.slice("/webui/".length), "");
    return;
  }

  if (pathname.startsWith("/subpath/webui/")) {
    serveWebui(res, pathname.slice("/subpath/webui/".length), "/subpath");
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not Found");
});

server.listen(port, "127.0.0.1", () => {
  console.log(`E2E mock server listening on http://127.0.0.1:${port}/webui/`);
});
