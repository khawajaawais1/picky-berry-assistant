import { Controller, Get, Header } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';
import { AppConfigService, type AppConfigResponse } from './app-config.service';

@Controller('app')
export class AppConfigController {
  constructor(private readonly appConfig: AppConfigService) {}

  @Get('config')
  @Public()
  @Header('Cache-Control', 'public, max-age=60')
  getConfig(): AppConfigResponse {
    return this.appConfig.config();
  }
}
