import { API_ENDPOINTS } from '@studywithus/shared/api';
import type {
  Comment,
  CreateCommentData,
  LikeToggleResponse,
  PagedCommentsResponse,
} from '@studywithus/shared/types';

import { api } from './api';

export interface CommentTree {
  topLevel: Comment[];
  repliesByParent: Map<string, Comment[]>;
}

export async function getComments(
  checkinId: string,
  page = 0,
  size = 50
): Promise<PagedCommentsResponse> {
  const response = await api.get<PagedCommentsResponse>(
    API_ENDPOINTS.COMMENTS.BY_CHECKIN(checkinId),
    { params: { page, size } }
  );
  return response.data;
}

export async function createComment(
  checkinId: string,
  data: CreateCommentData
): Promise<Comment> {
  const response = await api.post<Comment>(
    API_ENDPOINTS.COMMENTS.BY_CHECKIN(checkinId),
    data
  );
  return response.data;
}

export async function deleteComment(commentId: string): Promise<void> {
  await api.delete(API_ENDPOINTS.COMMENTS.BY_ID(commentId));
}

export async function toggleCommentLike(commentId: string): Promise<LikeToggleResponse> {
  const response = await api.post<LikeToggleResponse>(
    API_ENDPOINTS.COMMENTS.LIKE(commentId)
  );
  return response.data;
}

/**
 * Organizes a flat comment list into top-level comments and a map of replies by parent ID.
 * Orphan replies (whose parentCommentId is not present in the array) are promoted to top-level
 * so no comment disappears from the UI.
 */
export function buildCommentTree(comments: Comment[]): CommentTree {
  const existingIds = new Set(comments.map((comment) => comment.id));
  const topLevel: Comment[] = [];
  const repliesByParent = new Map<string, Comment[]>();

  for (const comment of comments) {
    const parentId = comment.parentCommentId;
    if (!parentId || !existingIds.has(parentId)) {
      topLevel.push(comment);
      continue;
    }

    const siblings = repliesByParent.get(parentId);
    if (siblings) {
      siblings.push(comment);
    } else {
      repliesByParent.set(parentId, [comment]);
    }
  }

  return { topLevel, repliesByParent };
}

/**
 * Collects a comment ID and all of its descendant reply IDs.
 * Uses a visited set so malformed parent cycles cannot cause infinite loops.
 */
export function collectDescendantCommentIds(
  commentId: string,
  comments: Comment[]
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const comment of comments) {
    const parentId = comment.parentCommentId;
    if (!parentId) {
      continue;
    }
    const existing = childrenByParent.get(parentId);
    if (existing) {
      existing.push(comment.id);
    } else {
      childrenByParent.set(parentId, [comment.id]);
    }
  }

  const visited = new Set<string>();
  const queue: string[] = [commentId];

  while (queue.length > 0) {
    const currentId = queue.shift();
    if (!currentId || visited.has(currentId)) {
      continue;
    }
    visited.add(currentId);

    const children = childrenByParent.get(currentId);
    if (children) {
      for (const childId of children) {
        if (!visited.has(childId)) {
          queue.push(childId);
        }
      }
    }
  }

  return visited;
}
