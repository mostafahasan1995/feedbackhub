import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/auth/index.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { CommentStatus, Prisma } from '../../generated/prisma/client.js';
import { RequestsService } from '../requests/index.js';
import { SettingsService } from '../settings/index.js';
import type { CommentDto, QueuedCommentDto } from './comments.dto.js';

const columns = {
  id: true,
  body: true,
  status: true,
  author: { select: { id: true, displayName: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CommentSelect;

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: RequestsService,
    private readonly settings: SettingsService,
  ) {}

  /** The oldest first. A pending one only for its author and for admins. */
  async list(
    requestId: string,
    user: AuthenticatedUser,
  ): Promise<CommentDto[]> {
    await this.requests.mustExist(requestId);
    const comments = await this.prisma.comment.findMany({
      where: {
        requestId,
        ...(!isAdmin(user) && {
          OR: [{ status: 'visible' }, { authorId: user.id }],
        }),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: columns,
    });
    return comments.map(toDto);
  }

  async create(
    requestId: string,
    body: string,
    user: AuthenticatedUser,
  ): Promise<CommentDto> {
    // The same moment twice: "edited" is a later second one.
    const now = new Date();
    const status = await this.statusFor(user);
    const comment = await this.prisma.$transaction(async (transaction) => {
      await this.requests.hold(transaction, requestId);
      return transaction.comment.create({
        data: {
          requestId,
          authorId: user.id,
          body,
          status,
          createdAt: now,
          updatedAt: now,
        },
        select: columns,
      });
    });
    return toDto(comment);
  }

  async update(
    id: string,
    body: string,
    user: AuthenticatedUser,
  ): Promise<CommentDto> {
    if ((await this.authorOf(id)) !== user.id) {
      throw new ForbiddenException('Only the author may edit a comment.');
    }
    const [comment] = await this.prisma.comment.updateManyAndReturn({
      where: { id },
      data: { body, status: await this.statusFor(user) },
      select: columns,
    });
    if (!comment) throw notFound();
    return toDto(comment);
  }

  async remove(id: string, user: AuthenticatedUser): Promise<void> {
    if ((await this.authorOf(id)) !== user.id && !isAdmin(user)) {
      throw new ForbiddenException(
        'Only the author or an admin may delete a comment.',
      );
    }
    await this.prisma.comment.deleteMany({ where: { id } });
  }

  /** Everything that waits for approval, the oldest first. */
  async queue(): Promise<QueuedCommentDto[]> {
    const comments = await this.prisma.comment.findMany({
      where: { status: 'pending' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { ...columns, request: { select: { id: true, title: true } } },
    });
    return comments.map((comment) =>
      Object.assign(toDto(comment), {
        updatedAt: comment.updatedAt,
        request: comment.request,
      }),
    );
  }

  /** `seen` is the time of the last change that the admin knows. */
  async approve(id: string, seen?: string): Promise<CommentDto> {
    const comment = await this.find(id);
    if (comment.status === 'visible') return toDto(comment);
    const { updatedAt } = comment;
    if (seen && Date.parse(seen) !== updatedAt.getTime()) throw changed();
    // Only the text that was read here. Prisma would write a new time of change: not an edit.
    const [approved] = await this.prisma.comment.updateManyAndReturn({
      where: { id, updatedAt },
      data: { status: 'visible', updatedAt },
      select: columns,
    });
    if (approved) return toDto(approved);
    await this.find(id);
    throw changed();
  }

  /** The one rule: whose words others see at once. It is asked again for every edit. */
  private async statusFor(user: AuthenticatedUser): Promise<CommentStatus> {
    if (isAdmin(user)) return 'visible';
    return (await this.settings.get('comments.requireApproval'))
      ? 'pending'
      : 'visible';
  }

  private async find(id: string) {
    const comment = await this.prisma.comment.findUnique({
      where: { id },
      select: columns,
    });
    if (!comment) throw notFound();
    return comment;
  }

  private async authorOf(id: string): Promise<string | null> {
    return (await this.find(id)).author?.id ?? null;
  }
}

const isAdmin = ({ roles }: AuthenticatedUser) => roles.includes('admin');

const changed = () =>
  new ConflictException('The author has just changed this comment.', {
    errorCode: 'comment_changed',
  });

const notFound = () =>
  new NotFoundException('There is no comment with this id.');

const toDto = ({
  createdAt,
  updatedAt,
  ...comment
}: Prisma.CommentGetPayload<{ select: typeof columns }>): CommentDto => ({
  ...comment,
  createdAt,
  edited: updatedAt > createdAt,
});
