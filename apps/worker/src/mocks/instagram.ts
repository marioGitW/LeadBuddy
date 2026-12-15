import { randomUUID } from "node:crypto";
import type { Logger } from "../logger.ts";
import type { ContainerStatus, IgComment, IgMessage, InstagramClient } from "../ports/instagram.ts";

/**
 * Stands in for the Instagram API until the real client is built. It returns no new
 * comments or messages and answers every write with a fake ID, so no request leaves
 * the machine.
 */
export class MockInstagramClient implements InstagramClient {
  constructor(private readonly log: Logger) {}

  async listComments(_token: string, _mediaId: string) {
    return { comments: [] as IgComment[], usagePercent: 0 };
  }

  async replyToComment(_token: string, commentId: string, _text: string) {
    this.log.info({ commentId }, "mock instagram: public reply");
    return { id: `mock_reply_${randomUUID()}` };
  }

  async hideComment(_token: string, commentId: string) {
    this.log.info({ commentId }, "mock instagram: hide comment");
  }

  async sendPrivateReply(_token: string, _igUserId: string, commentId: string, _text: string) {
    this.log.info({ commentId }, "mock instagram: private reply");
    return { messageId: `mock_message_${randomUUID()}` };
  }

  async listMessages(_token: string, _igUserId: string): Promise<IgMessage[]> {
    return [];
  }

  async createImageContainer(
    _token: string,
    _igUserId: string,
    _input: { imageUrl: string; caption?: string; isCarouselItem?: boolean },
  ) {
    return { id: `mock_container_${randomUUID()}` };
  }

  async createCarouselContainer(
    _token: string,
    _igUserId: string,
    _input: { children: string[]; caption: string },
  ) {
    return { id: `mock_container_${randomUUID()}` };
  }

  async getContainerStatus(_token: string, _containerId: string): Promise<ContainerStatus> {
    return "FINISHED";
  }

  async publish(_token: string, _igUserId: string, containerId: string) {
    this.log.info({ containerId }, "mock instagram: publish");
    return { mediaId: `mock_media_${randomUUID()}`, permalink: null };
  }

  async refreshToken(token: string) {
    return { accessToken: token, expiresInSeconds: 60 * 24 * 60 * 60 };
  }
}
