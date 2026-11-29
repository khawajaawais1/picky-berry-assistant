import { Module } from '@nestjs/common';
import { JobsModule } from '../jobs/jobs.module';
import { MlModule } from '../ml/ml.module';
import { OperationsModule } from '../operations/operations.module';
import { SpeciesModule } from '../species/species.module';
import { AdminController } from './admin.controller';
import { AdminMapService } from './admin-map.service';
import { AdminService } from './admin.service';
import { ProductionConfirmationGuard } from './production-confirmation.guard';

@Module({
  imports: [SpeciesModule, JobsModule, MlModule, OperationsModule],
  controllers: [AdminController],
  providers: [AdminService, AdminMapService, ProductionConfirmationGuard],
})
export class AdminModule {}
