import { Module } from '@nestjs/common';
import { OperationsHealthService } from './operations-health.service';
import { OpsAlertsService } from './ops-alerts.service';

@Module({
  providers: [OperationsHealthService, OpsAlertsService],
  exports: [OperationsHealthService, OpsAlertsService],
})
export class OperationsModule {}
