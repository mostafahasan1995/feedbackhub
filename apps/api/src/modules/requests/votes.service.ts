import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service.js';
import type { VoteDto } from './requests.dto.js';
import { requestNotFound } from './requests.service.js';

/** Both calls end in the same state however often they come, also at the same time. */
@Injectable()
export class VotesService {
  constructor(private readonly prisma: PrismaService) {}

  async add(requestId: string, userId: string): Promise<VoteDto> {
    // One statement. The primary key (request, user) lets one vote through, and the lock waits
    // for somebody who deletes the request at this moment. Then there is nothing to vote for.
    await this.prisma.$executeRaw`
      INSERT INTO votes (request_id, user_id)
      SELECT id, ${userId}::uuid FROM requests WHERE id = ${requestId}::uuid
      FOR KEY SHARE
      ON CONFLICT DO NOTHING`;
    return this.count(requestId, userId);
  }

  async remove(requestId: string, userId: string): Promise<VoteDto> {
    await this.prisma.vote.deleteMany({ where: { requestId, userId } });
    return this.count(requestId, userId);
  }

  private async count(requestId: string, userId: string): Promise<VoteDto> {
    const [votes] = await this.prisma.$queryRaw<VoteDto[]>`
      SELECT
        count(v.user_id)::int AS "voteCount",
        coalesce(bool_or(v.user_id = ${userId}::uuid), false) AS "hasVoted"
      FROM requests r LEFT JOIN votes v ON v.request_id = r.id
      WHERE r.id = ${requestId}::uuid
      GROUP BY r.id`;
    if (!votes) throw requestNotFound();
    return votes;
  }
}
