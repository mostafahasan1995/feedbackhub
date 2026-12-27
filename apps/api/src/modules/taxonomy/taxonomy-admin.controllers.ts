import {
  applyDecorators,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ApiProblem } from '../../common/api-problem.js';
import { Roles } from '../../common/auth/index.js';
import { IdParam } from '../../common/id-param.js';
import {
  AdminCategoryDto,
  AdminStatusDto,
  CreateCategoryDto,
  CreateStatusDto,
  OrderDto,
  UpdateCategoryDto,
  UpdateStatusDto,
} from './taxonomy-admin.dto.js';
import { TaxonomyAdminService } from './taxonomy-admin.service.js';

const AdminRoutes = (path: string) =>
  applyDecorators(
    ApiTags('admin'),
    ApiBearerAuth(),
    ApiProblem(401),
    ApiProblem(403, 'Not an admin'),
    Roles('admin'),
    Controller(path),
  );

@AdminRoutes('admin/categories')
export class CategoriesAdminController {
  constructor(private readonly taxonomy: TaxonomyAdminService) {}

  /** Also the retired ones, in the order of the lists. */
  @Get()
  @ApiOkResponse({ type: [AdminCategoryDto] })
  list(): Promise<AdminCategoryDto[]> {
    return this.taxonomy.list('category');
  }

  @Post()
  @ApiCreatedResponse({ type: AdminCategoryDto })
  @ApiProblem(400)
  @ApiProblem(409, 'name_taken or name_ar_taken')
  add(@Body() body: CreateCategoryDto): Promise<AdminCategoryDto> {
    return this.taxonomy.add('category', body);
  }

  @Put('order')
  @ApiOkResponse({ type: [AdminCategoryDto] })
  @ApiProblem(400)
  @ApiProblem(409, 'list_changed: not the ids that are there now')
  order(@Body() { ids }: OrderDto): Promise<AdminCategoryDto[]> {
    return this.taxonomy.order('category', ids);
  }

  @Patch(':id')
  @ApiOkResponse({ type: AdminCategoryDto })
  @ApiProblem(400)
  @ApiProblem(404)
  @ApiProblem(409, 'name_taken, name_ar_taken or last_category')
  change(
    @IdParam() id: string,
    @Body() body: UpdateCategoryDto,
  ): Promise<AdminCategoryDto> {
    return this.taxonomy.change('category', id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiProblem(404)
  @ApiProblem(409, 'in_use, with the number of requests; or last_category')
  remove(@IdParam() id: string): Promise<void> {
    return this.taxonomy.remove('category', id);
  }
}

@AdminRoutes('admin/statuses')
export class StatusesAdminController {
  constructor(private readonly taxonomy: TaxonomyAdminService) {}

  /** Also the retired ones, in the order of the lists. */
  @Get()
  @ApiOkResponse({ type: [AdminStatusDto] })
  list(): Promise<AdminStatusDto[]> {
    return this.taxonomy.list('status');
  }

  @Post()
  @ApiCreatedResponse({ type: AdminStatusDto })
  @ApiProblem(400)
  @ApiProblem(409, 'name_taken or name_ar_taken')
  add(@Body() body: CreateStatusDto): Promise<AdminStatusDto> {
    return this.taxonomy.add('status', body);
  }

  @Put('order')
  @ApiOkResponse({ type: [AdminStatusDto] })
  @ApiProblem(400)
  @ApiProblem(409, 'list_changed: not the ids that are there now')
  order(@Body() { ids }: OrderDto): Promise<AdminStatusDto[]> {
    return this.taxonomy.order('status', ids);
  }

  @Patch(':id')
  @ApiOkResponse({ type: AdminStatusDto })
  @ApiProblem(400)
  @ApiProblem(404)
  @ApiProblem(409, 'name_taken, name_ar_taken or default_status')
  change(
    @IdParam() id: string,
    @Body() body: UpdateStatusDto,
  ): Promise<AdminStatusDto> {
    return this.taxonomy.change('status', id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiProblem(404)
  @ApiProblem(409, 'in_use, with the number of requests; or default_status')
  remove(@IdParam() id: string): Promise<void> {
    return this.taxonomy.remove('status', id);
  }
}
