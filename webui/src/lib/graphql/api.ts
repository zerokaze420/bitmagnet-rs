import { graphqlRequest } from "./client";
import * as generated from "./generated";

export const api = {
  // Version & Health
  version: (signal?: AbortSignal) =>
    graphqlRequest(generated.VersionDocument, undefined, signal).then(
      (d) => d.version,
    ),

  healthCheck: (signal?: AbortSignal) =>
    graphqlRequest(generated.HealthCheckDocument, undefined, signal),

  // Auth
  authStatus: (signal?: AbortSignal) =>
    graphqlRequest(generated.AuthStatusDocument, undefined, signal).then(
      (d) => d.auth.status,
    ),

  authMe: (signal?: AbortSignal) =>
    graphqlRequest(generated.AuthMeDocument, undefined, signal).then(
      (d) => d.auth.me,
    ),

  authLogin: (username: string, password: string) =>
    graphqlRequest(generated.AuthLoginDocument, { username, password }).then(
      (d) => d.auth.login,
    ),

  authSetupInitialAdmin: (username: string, password: string) =>
    graphqlRequest(generated.AuthSetupInitialAdminDocument, {
      username,
      password,
    }).then((d) => d.auth.setupInitialAdmin),

  authChangePassword: (currentPassword: string, newPassword: string) =>
    graphqlRequest(generated.AuthChangePasswordDocument, {
      currentPassword,
      newPassword,
    }).then(() => undefined),

  authUsers: (signal?: AbortSignal) =>
    graphqlRequest(generated.AuthUsersDocument, undefined, signal).then(
      (d) => d.auth.users,
    ),

  authCreateUser: (input: generated.AuthCreateUserInput) =>
    graphqlRequest(generated.AuthCreateUserDocument, { input }).then(
      (d) => d.auth.createUser,
    ),

  authUpdateUser: (input: generated.AuthUpdateUserInput) =>
    graphqlRequest(generated.AuthUpdateUserDocument, { input }).then(
      (d) => d.auth.updateUser,
    ),

  authDeleteUser: (id: string) =>
    graphqlRequest(generated.AuthDeleteUserDocument, { id }).then(
      () => undefined,
    ),

  authAPIKeys: (allUsers?: boolean, signal?: AbortSignal) =>
    graphqlRequest(generated.AuthApiKeysDocument, { allUsers }, signal).then(
      (d) => d.auth.apiKeys,
    ),

  authCreateAPIKey: (input: generated.AuthCreateApiKeyInput) =>
    graphqlRequest(generated.AuthCreateApiKeyDocument, { input }).then(
      (d) => d.auth.createAPIKey,
    ),

  authDeleteAPIKey: (id: string) =>
    graphqlRequest(generated.AuthDeleteApiKeyDocument, { id }).then(
      () => undefined,
    ),

  // Torrents search & actions
  torrentContentSearch: (
    variables: generated.TorrentContentSearchQueryVariables,
    signal?: AbortSignal,
  ) =>
    graphqlRequest(
      generated.TorrentContentSearchDocument,
      variables,
      signal,
    ).then((d) => d.torrentContent.search),

  torrentFiles: (
    variables: generated.TorrentFilesQueryVariables,
    signal?: AbortSignal,
  ) =>
    graphqlRequest(generated.TorrentFilesDocument, variables, signal).then(
      (d) => d.torrent.files,
    ),

  torrentSuggestTags: (
    variables: generated.TorrentSuggestTagsQueryVariables,
    signal?: AbortSignal,
  ) =>
    graphqlRequest(
      generated.TorrentSuggestTagsDocument,
      variables,
      signal,
    ).then((d) => d.torrent.suggestTags),

  torrentDelete: (variables: generated.TorrentDeleteMutationVariables) =>
    graphqlRequest(generated.TorrentDeleteDocument, variables).then(
      () => undefined,
    ),

  torrentDeleteBySearch: (
    variables: generated.TorrentDeleteBySearchMutationVariables,
  ) =>
    graphqlRequest(generated.TorrentDeleteBySearchDocument, variables).then(
      (d) => d.torrent.deleteBySearch,
    ),

  torrentPutTags: (variables: generated.TorrentPutTagsMutationVariables) =>
    graphqlRequest(generated.TorrentPutTagsDocument, variables).then(
      () => undefined,
    ),

  torrentPutTagsBySearch: (
    variables: generated.TorrentPutTagsBySearchMutationVariables,
  ) =>
    graphqlRequest(generated.TorrentPutTagsBySearchDocument, variables).then(
      (d) => d.torrent.putTagsBySearch,
    ),

  torrentSetTags: (variables: generated.TorrentSetTagsMutationVariables) =>
    graphqlRequest(generated.TorrentSetTagsDocument, variables).then(
      () => undefined,
    ),

  torrentSetTagsBySearch: (
    variables: generated.TorrentSetTagsBySearchMutationVariables,
  ) =>
    graphqlRequest(generated.TorrentSetTagsBySearchDocument, variables).then(
      (d) => d.torrent.setTagsBySearch,
    ),

  torrentDeleteTags: (
    variables: generated.TorrentDeleteTagsMutationVariables,
  ) =>
    graphqlRequest(generated.TorrentDeleteTagsDocument, variables).then(
      () => undefined,
    ),

  torrentDeleteTagsBySearch: (
    variables: generated.TorrentDeleteTagsBySearchMutationVariables,
  ) =>
    graphqlRequest(generated.TorrentDeleteTagsBySearchDocument, variables).then(
      (d) => d.torrent.deleteTagsBySearch,
    ),

  torrentReprocess: (variables: generated.TorrentReprocessMutationVariables) =>
    graphqlRequest(generated.TorrentReprocessDocument, variables).then(
      () => undefined,
    ),

  torrentReprocessBySearch: (
    variables: generated.TorrentReprocessBySearchMutationVariables,
  ) =>
    graphqlRequest(generated.TorrentReprocessBySearchDocument, variables).then(
      (d) => d.torrent.reprocessBySearch,
    ),

  torrentRefreshPeers: (
    variables: generated.TorrentRefreshPeersMutationVariables,
  ) =>
    graphqlRequest(generated.TorrentRefreshPeersDocument, variables).then(
      (d) => d.torrent.refreshPeers,
    ),

  // Saved searches
  savedSearchList: (signal?: AbortSignal) =>
    graphqlRequest(generated.SavedSearchListDocument, undefined, signal).then(
      (d) => d.savedSearch.list.items,
    ),

  savedSearchCreate: (input: generated.SavedSearchCreateInput) =>
    graphqlRequest(generated.SavedSearchCreateDocument, { input }).then(
      (d) => d.savedSearch.create,
    ),

  savedSearchUpdate: (input: generated.SavedSearchUpdateInput) =>
    graphqlRequest(generated.SavedSearchUpdateDocument, { input }).then(
      (d) => d.savedSearch.update,
    ),

  savedSearchDelete: (id: string) =>
    graphqlRequest(generated.SavedSearchDeleteDocument, { id }).then(
      () => undefined,
    ),

  // Metrics & Queues
  torrentMetrics: (
    variables: generated.TorrentMetricsQueryVariables,
    signal?: AbortSignal,
  ) => graphqlRequest(generated.TorrentMetricsDocument, variables, signal),

  queueMetrics: (
    variables: generated.QueueMetricsQueryVariables,
    signal?: AbortSignal,
  ) =>
    graphqlRequest(generated.QueueMetricsDocument, variables, signal).then(
      (d) => d.queue.metrics,
    ),

  queueJobs: (
    variables: generated.QueueJobsQueryVariables,
    signal?: AbortSignal,
  ) =>
    graphqlRequest(generated.QueueJobsDocument, variables, signal).then(
      (d) => d.queue.jobs,
    ),

  queuePurgeJobs: (variables: generated.QueuePurgeJobsMutationVariables) =>
    graphqlRequest(generated.QueuePurgeJobsDocument, variables).then(
      () => undefined,
    ),

  queueEnqueueReprocessTorrentsBatch: (
    variables: generated.QueueEnqueueReprocessTorrentsBatchMutationVariables,
  ) =>
    graphqlRequest(
      generated.QueueEnqueueReprocessTorrentsBatchDocument,
      variables,
    ).then(() => undefined),

  // Feeds, Prowlarr, BitTorrent clients
  rssFeedList: (signal?: AbortSignal) =>
    graphqlRequest(generated.RssFeedListDocument, undefined, signal).then(
      (d) => d.rssFeed.list.items,
    ),

  rssFeedCreate: (input: generated.RssFeedCreateInput) =>
    graphqlRequest(generated.RssFeedCreateDocument, { input }).then(
      (d) => d.rssFeed.create,
    ),

  rssFeedUpdate: (input: generated.RssFeedUpdateInput) =>
    graphqlRequest(generated.RssFeedUpdateDocument, { input }).then(
      (d) => d.rssFeed.update,
    ),

  rssFeedDelete: (id: string) =>
    graphqlRequest(generated.RssFeedDeleteDocument, { id }).then(
      () => undefined,
    ),

  rssFeedPollNow: (id: string) =>
    graphqlRequest(generated.RssFeedPollNowDocument, { id }).then(
      (d) => d.rssFeed.pollNow,
    ),

  rssFeedTestUrl: (input: generated.RssFeedTestUrlInput) =>
    graphqlRequest(generated.RssFeedTestUrlDocument, { input }).then(
      (d) => d.rssFeed.testUrl,
    ),

  prowlarrStatus: (signal?: AbortSignal) =>
    graphqlRequest(generated.ProwlarrStatusDocument, undefined, signal).then(
      (d) => d.prowlarr.status,
    ),

  prowlarrSyncNow: (indexerId?: number) =>
    graphqlRequest(generated.ProwlarrSyncNowDocument, { indexerId }).then(
      (d) => d.prowlarr.syncNow,
    ),

  bittorrentClients: (signal?: AbortSignal) =>
    graphqlRequest(generated.BittorrentClientsDocument, undefined, signal).then(
      (d) => d.bittorrent.clients,
    ),

  bittorrentSendTorrents: (input: generated.BittorrentSendInput) =>
    graphqlRequest(generated.BittorrentSendTorrentsDocument, { input }).then(
      (d) => d.bittorrent.sendTorrents,
    ),

  bittorrentTestClient: (clientId: string) =>
    graphqlRequest(generated.BittorrentTestClientDocument, { clientId }).then(
      (d) => d.bittorrent.testClient,
    ),
};
