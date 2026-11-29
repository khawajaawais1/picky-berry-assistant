import { Controller, Get } from '@nestjs/common';
import { Public } from './common/decorators/public.decorator';
import { HealthService, type HealthResponse } from './health/health.service';

@Controller('health')
export class AppController {
  constructor(private readonly health: HealthService) {}

  @Get()
  @Public()
  getHealth(): Promise<HealthResponse> {
    return this.health.check();
  }
}
