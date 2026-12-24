import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/auth/index.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { RequestsService } from '../requests/index.js';
import type { CommentDto } from './comments.dto.js';

const columns = {
  id: true,
  body: true,
  author: { select: { id: true, displayName: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CommentSelect;

@Injectable()
export class CommentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: RequestsService,
  ) {}

  /** The oldest first. */
  async list(requestId: string): Promise<CommentDto[]> {
    await this.requests.mustExist(requestId);
    const comments = await this.prisma.comment.findMany({
      where: { requestId, status: 'visible' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: columns,
    });
    return comments.map(toDto);
  }

  async create(
    requestId: string,
    body: string,
    authorId: string,
  ): Promise<CommentDto> {
    // The same moment twice: "edited" is a later second one.
    const now = new Date();
    const comment = await this.prisma.$transaction(async (transaction) => {
      await this.requests.hold(transaction, requestId);
      return transaction.comment.create({
        data: { requestId, authorId, body, createdAt: now, updatedAt: now },
        select: columns,
      });
    });
    return toDto(comment);
  }

  async update(id: string, body: string, userId: string): Promise<CommentDto> {
    if ((await this.authorOf(id)) !== userId) {
      throw new ForbiddenException('Only the author may edit a comment.');
    }
    const [comment] = await this.prisma.comment.updateManyAndReturn({
      where: { id },
      data: { body },
      select: columns,
    });
    if (!comment) throw notFound();
    return toDto(comment);
  }

  async remove(id: string, user: AuthenticatedUser): Promise<void> {
    if (
      (await this.authorOf(id)) !== user.id &&
      !user.roles.includes('admin')
    ) {
      throw new ForbiddenException(
        'Only the author or an admin may delete a comment.',
      );
    }
    await this.prisma.comment.deleteMany({ where: { id } });
  }

  private async authorOf(id: string): Promise<string | null> {
    const comment = await this.prisma.comment.findUnique({
      where: { id },
      select: { authorId: true },
    });
    if (!comment) throw notFound();
    return comment.authorId;
  }
}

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
