// What the worker needs from Instagram (TECH.md section 6.1). The real client with plain
// fetch comes later. Until then the worker runs with the mock in src/mocks/instagram.ts.

export type IgComment = {
  id: string;
  text: string;
  timestamp: Date;
  fromId: string;
  fromUsername: string | null;
};

export type IgMessage = {
  id: string;
  fromId: string;
  text: string;
  timestamp: Date;
};

export type ContainerStatus = "IN_PROGRESS" | "FINISHED" | "ERROR" | "EXPIRED" | "PUBLISHED";

export interface InstagramClient {
  /** Comments on one media. `usagePercent` is the highest value in X-Business-Use-Case-Usage. */
  listComments(
    token: string,
    mediaId: string,
  ): Promise<{ comments: IgComment[]; usagePercent: number }>;
  replyToComment(token: string, commentId: string, text: string): Promise<{ id: string }>;
  hideComment(token: string, commentId: string): Promise<void>;
  sendPrivateReply(
    token: string,
    igUserId: string,
    commentId: string,
    text: string,
  ): Promise<{ messageId: string }>;
  listMessages(token: string, igUserId: string): Promise<IgMessage[]>;
  createImageContainer(
    token: string,
    igUserId: string,
    input: { imageUrl: string; caption?: string; isCarouselItem?: boolean },
  ): Promise<{ id: string }>;
  createCarouselContainer(
    token: string,
    igUserId: string,
    input: { children: string[]; caption: string },
  ): Promise<{ id: string }>;
  getContainerStatus(token: string, containerId: string): Promise<ContainerStatus>;
  publish(
    token: string,
    igUserId: string,
    containerId: string,
  ): Promise<{ mediaId: string; permalink: string | null }>;
  refreshToken(token: string): Promise<{ accessToken: string; expiresInSeconds: number }>;
}

/** An error response from the Graph API. */
export class InstagramApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: number,
  ) {
    super(message);
    this.name = "InstagramApiError";
  }

  /** Error code 190: the token is invalid or expired, the owner must reconnect. */
  get tokenInvalid(): boolean {
    return this.code === 190;
  }

  /** 429 and 5xx are retried with backoff. Other 4xx are not (TECH.md section 6.4). */
  get retryable(): boolean {
    return this.status === 429 || this.status >= 500;
  }
}
