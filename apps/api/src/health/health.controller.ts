import {
  Controller,
  Get,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiOkResponse, ApiProperty, ApiTags } from '@nestjs/swagger';
import { ApiProblem } from '../common/api-problem.js';
import { Public } from '../common/auth/index.js';
import { PrismaService } from '../database/prisma.service.js';

/** A probe must wait longer than this to see the 503. Kubernetes waits 1 s by default. */
const databaseTimeoutMs = 2000;

class HealthDto {
  @ApiProperty({ enum: ['ok'] })
  status: 'ok';
}

@Public()
@ApiTags('health')
@Controller('health')
export class HealthController {
  private readonly logger = new Logger(HealthController.name);

  constructor(private readonly prisma: PrismaService) {}

  /** The process runs. A failure means: restart it. */
  @Get('live')
  @ApiOkResponse({ type: HealthDto })
  live(): HealthDto {
    return { status: 'ok' };
  }

  /** The database answers. A failure means: send no traffic, do not restart. */
  @Get('ready')
  @ApiOkResponse({ type: HealthDto })
  @ApiProblem(503, 'The database does not answer')
  async ready(): Promise<HealthDto> {
    try {
      await withTimeout(this.prisma.$queryRaw`SELECT 1`, databaseTimeoutMs);
    } catch (error) {
      this.logger.error(error);
      throw new ServiceUnavailableException('The database does not answer.');
    }
    return { status: 'ok' };
  }
}

/** A frozen database keeps the connection open and never answers. */
async function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error(`No answer in ${ms} ms`)), ms);
  });
  try {
    return await Promise.race([work, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
