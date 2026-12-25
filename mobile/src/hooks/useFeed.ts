import { useCallback, useMemo } from 'react';
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from '@tanstack/react-query';
import type { Checkin, Community, FeedItem, FeedResponse } from '@studywithus/shared/types';

import { useAuth } from '@/context/AuthContext';
import { useOfflineSync } from '@/context/OfflineSyncContext';
import { getFeedPage, getMyCommunities, type FeedScope } from '@/services/feedService';
import type { OfflineAction, OfflineCheckinAction } from '@/services/offlineQueue';

export interface FeedDisplayItem extends FeedItem {
  offlineStatus?: OfflineAction['status'];
  offlineActionId?: string;
  offlineError?: string | null;
}

export interface UseFeedResult {
  items: FeedDisplayItem[];
  communities: Community[];
  isLoading: boolean;
  isRefreshing: boolean;
  isFetchingNextPage: boolean;
  isError: boolean;
  error: unknown;
  hasMore: boolean;
  refresh: () => Promise<void>;
  fetchNextPage: () => Promise<void>;
  prependServerItem: (item: Checkin | FeedItem) => void;
}

function toFeedItem(item: Checkin | FeedItem): FeedItem {
  return {
    id: item.id,
    userId: item.userId,
    authorUsername: item.authorUsername ?? undefined,
    authorName: item.authorName ?? undefined,
    authorAvatarUrl: item.authorAvatarUrl ?? null,
    authorLevel: item.authorLevel ?? undefined,
    authorTitle: item.authorTitle ?? undefined,
    authorAvatarBorder: item.authorAvatarBorder ?? undefined,
    communityId: item.communityId ?? null,
    communityName: item.communityName ?? null,
    caption: item.caption ?? '',
    mediaKeys: item.mediaKeys ?? [],
    mediaUrls: item.mediaUrls,
    commentsCount: item.commentsCount ?? 0,
    likesCount: item.likesCount ?? 0,
    likedByCurrentUser: item.likedByCurrentUser ?? false,
    countsAsCheckin: item.countsAsCheckin ?? true,
    createdAt: item.createdAt,
  };
}

function isCheckinAction(action: OfflineAction): action is OfflineCheckinAction {
  return action.type === 'CREATE_CHECKIN';
}

export function useFeed(activeScope: FeedScope): UseFeedResult {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { actions } = useOfflineSync();

  const communitiesQuery = useQuery({
    queryKey: ['communities', 'me'],
    queryFn: () => getMyCommunities(0, 50),
  });

  const feedQuery = useInfiniteQuery<
    FeedResponse,
    Error,
    InfiniteData<FeedResponse, string | null>,
    readonly ['feed', FeedScope],
    string | null
  >({
    queryKey: ['feed', activeScope] as const,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => getFeedPage(activeScope, pageParam, 10),
    getNextPageParam: (lastPage) =>
      lastPage.hasMore ? (lastPage.nextCursor ?? undefined) : undefined,
  });

  const communities = useMemo(
    () => communitiesQuery.data?.content ?? [],
    [communitiesQuery.data]
  );

  const items = useMemo<FeedDisplayItem[]>(() => {
    const serverItems: FeedDisplayItem[] = [];
    const seenIds = new Set<string>();

    const pages = feedQuery.data?.pages ?? [];
    for (const page of pages) {
      for (const item of page.content) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          serverItems.push(item);
        }
      }
    }

    const communityNameById = new Map<string, string>();
    for (const community of communities) {
      communityNameById.set(community.id, community.name);
    }

    const pendingOfflineItems: FeedDisplayItem[] = [];
    for (const action of actions) {
      if (!isCheckinAction(action)) {
        continue;
      }
      if (action.status === 'published') {
        continue;
      }

      const publishedId = action.publishedItem?.id;
      if (publishedId && seenIds.has(publishedId)) {
        continue;
      }

      const actionCommunityId = action.payload.communityId ?? null;
      const matchesScope =
        activeScope === 'for-you' || actionCommunityId === activeScope;
      if (!matchesScope) {
        continue;
      }

      const localMediaUri = action.localMediaUri;
      pendingOfflineItems.push({
        ...action.optimisticItem,
        id: `offline-${action.id}`,
        userId: user?.id ?? action.optimisticItem.userId,
        authorUsername: user?.username ?? action.optimisticItem.authorUsername,
        authorName: user?.name ?? action.optimisticItem.authorName ?? 'Você',
        authorAvatarUrl:
          user?.avatarUrl ?? action.optimisticItem.authorAvatarUrl ?? null,
        authorLevel: user?.level ?? action.optimisticItem.authorLevel,
        authorTitle: user?.activeTitle ?? action.optimisticItem.authorTitle,
        authorAvatarBorder:
          user?.activeAvatarBorder ?? action.optimisticItem.authorAvatarBorder,
        communityId: actionCommunityId,
        communityName: actionCommunityId
          ? (communityNameById.get(actionCommunityId) ??
            action.optimisticItem.communityName ??
            null)
          : null,
        caption: action.payload.caption ?? '',
        mediaUrls: localMediaUri ? [localMediaUri] : action.optimisticItem.mediaUrls,
        countsAsCheckin: action.payload.countsAsCheckin ?? true,
        createdAt: action.createdAt,
        offlineStatus: action.status,
        offlineActionId: action.id,
        offlineError: action.lastError ?? null,
      });
    }

    return [...pendingOfflineItems, ...serverItems];
  }, [actions, activeScope, communities, feedQuery.data, user]);

  const refresh = useCallback(async () => {
    await Promise.all([feedQuery.refetch(), communitiesQuery.refetch()]);
  }, [communitiesQuery, feedQuery]);

  const fetchNextPage = useCallback(async () => {
    if (feedQuery.hasNextPage && !feedQuery.isFetchingNextPage) {
      await feedQuery.fetchNextPage();
    }
  }, [feedQuery]);

  const prependServerItem = useCallback(
    (rawItem: Checkin | FeedItem) => {
      const nextItem = toFeedItem(rawItem);
      const queryKey = ['feed', activeScope] as const;

      queryClient.setQueryData<InfiniteData<FeedResponse, string | null>>(
        queryKey,
        (current) => {
          if (!current || current.pages.length === 0) {
            return {
              pageParams: [null],
              pages: [{ content: [nextItem], nextCursor: null, hasMore: false }],
            };
          }

          const updatedPages = current.pages.map((page, index) => {
            const filtered = page.content.filter((item) => item.id !== nextItem.id);
            if (index === 0) {
              return {
                ...page,
                content: [nextItem, ...filtered],
              };
            }
            return {
              ...page,
              content: filtered,
            };
          });

          return {
            ...current,
            pages: updatedPages,
          };
        }
      );
    },
    [activeScope, queryClient]
  );

  return {
    items,
    communities,
    isLoading: feedQuery.isLoading,
    isRefreshing: feedQuery.isRefetching && !feedQuery.isFetchingNextPage,
    isFetchingNextPage: feedQuery.isFetchingNextPage,
    isError: feedQuery.isError,
    error: feedQuery.error,
    hasMore: Boolean(feedQuery.hasNextPage),
    refresh,
    fetchNextPage,
    prependServerItem,
  };
}
